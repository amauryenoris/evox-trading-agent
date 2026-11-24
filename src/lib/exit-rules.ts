import { randomUUID } from 'crypto'
import { getOrders, closePosition, getLatestSellOrder } from './alpaca'
import { insertAgentLogEntry, updatePositionContext } from './db'
import { evaluateClosedTrade, removeOpenPositionContext, saveOpenPositionContext } from './learning'
import { getProfitFloorSettings, getProfitTargetPct, isHigherByTick, roundDownToTick, TRAILING_ACTIVATION_PCT } from './protective-stop'
import { getPeakHighSinceLastCheck } from './peak-high'
import { applyProfitFloor, replaceProtectiveOrder, resolveEntryPrice, submitStopWithRetry } from './protective-orders'
import { isSma5ExitConditionMet } from './sma5-exit'
import { getTradingDaysOpen, toExitReason } from './exit-cooldown'
import type { AgentLogEntry, AlpacaAccount, AlpacaPosition, OpenPositionContext, TechnicalIndicators, ExitReason, EnforceExitResult } from './types'

// ============================================================
// EXIT RULES — deterministic exits run before Claude analysis
// ============================================================

export async function enforceExitRules(
  positions: AlpacaPosition[],
  indicatorsCache: Map<string, TechnicalIndicators>,
  openContexts: OpenPositionContext[],
  account: AlpacaAccount,
): Promise<EnforceExitResult> {
  const exitEntries: AgentLogEntry[] = []
  const exitReasons = new Map<string, ExitReason>()
  const timestamp = new Date().toISOString()

  for (const position of positions) {
    const ind = indicatorsCache.get(position.symbol)
    if (!ind?.kalman) {
      console.log(`[EXIT-RULES] Skipping ${position.symbol}: no kalman indicators in cache`)
      await insertAgentLogEntry({
        id: randomUUID(),
        timestamp,
        symbol: position.symbol,
        decision: { action: 'HOLD', symbol: position.symbol, quantity: 0, reasoning: 'EXIT-RULES: skipped — no kalman indicators in cache', confidence: 0 },
        indicators: ind ?? { rsi: null, macd: null, bollingerBands: null, sma50: null, sma200: null, ema50: null, ema200: null, distanceToEma50Pct: null, kalman: null, currentPrice: 0, volume: 0, prevDayVolume: 0, adx: null, atr: null, atrPercentile: null, marketRegime: null },
        portfolioSnapshot: { equity: account.equity, cash: account.cash, positionCount: positions.length },
        orderExecuted: false,
        error: 'exit_rules_skip',
      }).catch((err) => console.error(`[EXIT-RULES] Failed to log skip for ${position.symbol}:`, err))
      continue
    }

    const zScore = ind.kalman.zScore
    const pnlPct = parseFloat(position.unrealized_plpc)
    const ctx = openContexts.find((c) => c.symbol === position.symbol)

    if (!ctx) {
      let stopOrderIdForBackfill: string | undefined
      try {
        const openOrders = await getOrders('open', 100)
        const alreadyProtected = openOrders.some(
          (o) => o.symbol === position.symbol && o.side === 'sell'
        )

        if (!alreadyProtected) {
          const stopLossPct = parseFloat(process.env.STOP_LOSS_PCT ?? '0.05')
          const avgEntryPrice = parseFloat(position.avg_entry_price)
          const qty = parseInt(position.qty, 10)
          const stopPrice = avgEntryPrice * (1 - stopLossPct)
          const { stopOrderId, failureReason } = await submitStopWithRetry(position.symbol, qty, stopPrice)
          stopOrderIdForBackfill = stopOrderId
          if (failureReason) {
            console.error(`[RECONCILE] ${position.symbol} orphaned position found, but protective stop submission FAILED: ${failureReason}`)
          }
        } else {
          console.log(`[RECONCILE] ${position.symbol} orphaned position already has an existing sell order — skipping new stop submission`)
        }

        let buyTimestamp = timestamp
        try {
          const filledOrders = await getOrders('filled', 200)
          const matchingBuys = filledOrders
            .filter((o) => o.symbol === position.symbol && o.side === 'buy')
            .sort((a, b) => new Date(b.filled_at ?? 0).getTime() - new Date(a.filled_at ?? 0).getTime())
          if (matchingBuys.length > 0 && matchingBuys[0].filled_at) {
            buyTimestamp = matchingBuys[0].filled_at
          } else {
            console.warn(`[RECONCILE] ${position.symbol} no matching filled buy order found — using current cycle timestamp as buyTimestamp fallback`)
          }
        } catch (err) {
          console.warn(`[RECONCILE] ${position.symbol} failed to derive buyTimestamp from order history — using current cycle timestamp:`, err)
        }

        await saveOpenPositionContext({
          symbol: position.symbol,
          buyTimestamp,
          buyPrice: parseFloat(position.avg_entry_price),
          quantity: parseInt(position.qty, 10),
          indicators: ind,
          claudeReasoning: `[AUTO-RECONCILED] Position found open on Alpaca with no matching context row — backfilled automatically by the orphaned-position safety net.`,
          patternIdsUsed: [],
          stopOrderId: stopOrderIdForBackfill,
          signalType: null,
        })

        await insertAgentLogEntry({
          id: randomUUID(),
          timestamp,
          symbol: position.symbol,
          decision: {
            action: 'HOLD',
            symbol: position.symbol,
            quantity: 0,
            reasoning: `EXIT-RULES: orphaned position reconciled — ${alreadyProtected ? 'existing protective order found' : stopOrderIdForBackfill ? `new stop order ${stopOrderIdForBackfill} submitted` : 'stop submission FAILED, position may still be naked'}, context backfilled with buyTimestamp=${buyTimestamp}`,
            confidence: 0,
          },
          indicators: ind,
          portfolioSnapshot: { equity: account.equity, cash: account.cash, positionCount: positions.length },
          orderExecuted: false,
          error: 'orphaned_position_reconciled',
        }).catch((err) => console.error(`[EXIT-RULES] Failed to log orphaned-position alert for ${position.symbol}:`, err))
      } catch (err) {
        console.error(`[RECONCILE] ${position.symbol} orphaned-position reconciliation failed unexpectedly:`, err)
      }
      continue
    }

    const daysOpen = ctx ? getTradingDaysOpen(ctx.buyTimestamp) : 0
    const signalType = ctx?.signalType ?? null

    let exitReason: string | null = null

    // Mirrors the TREND_ZLE05 entry ceiling (zScore <= 1.25 in trendZLE05Setup) — revisit if that literal changes.
    const TREND_ZLE05_Z_EXIT = 1.25

    // Universal exits — checked first, always take priority over signal-type rules
    const profitTargetPct = getProfitTargetPct(signalType)
    if (pnlPct >= profitTargetPct) {
      exitReason = `Exit rule: profit target reached (${(pnlPct * 100).toFixed(1)}% >= ${(profitTargetPct * 100).toFixed(0)}%)`
    }
    if (!exitReason && !Number.isFinite(daysOpen)) {
      console.warn('[TIME_STOP_SKIPPED_INVALID_TIMESTAMP] symbol=' + position.symbol + ' buyTimestamp=' + ctx.buyTimestamp)
    }
    if (!exitReason && daysOpen >= 20) {
      exitReason = `Exit rule: 20-day time stop (${daysOpen} trading days open)`
    }

    // Mean Reversion exits
    if (!exitReason && signalType === 'MEAN_REVERSION') {
      if (ind.kalman.signal === 'EXIT_LONG') {
        exitReason = `Exit rule: z-score ${zScore.toFixed(3)} reverted to fair value (kalman signal EXIT_LONG)`
      }
    }

    // Trend exits (covers legacy TREND + new TREND_PULLBACK) — TREND_ZLE05 uses the z-score exhaustion rule below instead
    if (!exitReason && (signalType === 'TREND' || signalType === 'TREND_PULLBACK')) {
      if (ind.ema50 !== null && ind.currentPrice < ind.ema50) {
        exitReason = `Exit rule: price $${ind.currentPrice.toFixed(2)} fell below EMA50 $${ind.ema50.toFixed(2)}`
      }
    }

    // TREND_ZLE05 exit — z-score reached the entry ceiling, move exhausted (trial, replaces EMA50 break for this setup only)
    if (!exitReason && signalType === 'TREND_ZLE05') {
      if (Number.isFinite(zScore) && zScore >= TREND_ZLE05_Z_EXIT) {
        exitReason = `Exit rule: z-score ${zScore.toFixed(2)} reached 1.25 (entry ceiling) — move exhausted`
      }
    }

    // EMA Reclaim exit — reclaim failed if price falls back below EMA50
    if (!exitReason && signalType === 'EMA_RECLAIM') {
      if (ind.ema50 !== null && ind.currentPrice < ind.ema50) {
        exitReason = `Exit rule: EMA Reclaim failed — price $${ind.currentPrice.toFixed(2)} fell below EMA50 $${ind.ema50.toFixed(2)}`
      }
    }

    // TREND_PULLBACK_3DAY exit — price reclaims SMA5
    if (!exitReason && signalType === 'TREND_PULLBACK_3DAY') {
      if (isSma5ExitConditionMet(ind.currentPrice, ind.sma5)) {
        exitReason = `Exit rule: price $${ind.currentPrice.toFixed(2)} closed above SMA5 $${ind.sma5?.toFixed(2)}`
      }
    }

    // Legacy positions (signal_type === null): profit target + time stop only
    // z-score exit NOT applied to unknown entries

    // ── TRAILING STOP ──────────────────────────────────────────
    const ATR_MULT: Record<string, number> = {
      TREND:          1.5,
      TREND_PULLBACK: 1.5,
      TREND_ZLE05:    1.0,
      EMA_RECLAIM:    1.0,
      TREND_PULLBACK_3DAY: 1.5,
      default:        1.2,
    }
    const MIN_DISTANCE_PCT = 0.015
    const currentPrice = parseFloat(position.current_price)
    const atr = ind.atr ?? null
    const isProfitFloorSetup = getProfitFloorSettings(signalType) !== null

    // PASO 1 — Update high_since_entry first
    let highSinceEntry = ctx?.highSinceEntry ?? currentPrice
    if (isProfitFloorSetup) {
      const peakHigh = await getPeakHighSinceLastCheck(position.symbol, ctx.buyTimestamp, new Date(), {
        storedHigh: highSinceEntry,
        entry: resolveEntryPrice(position, ctx),
      })
      if (peakHigh !== null && peakHigh > highSinceEntry) highSinceEntry = peakHigh
    }
    const madeNewHigh = currentPrice > highSinceEntry
    if (madeNewHigh) highSinceEntry = currentPrice

    let profitFloorStop: number | null = null

    if (isProfitFloorSetup) {
      const floor = await applyProfitFloor({
        position,
        ctx,
        ind,
        account,
        positionCount: positions.length,
        timestamp,
        highSinceEntry,
        currentPrice,
        exitAlreadySet: exitReason !== null,
      })
      profitFloorStop = floor.stopPrice
      if (!exitReason) exitReason = floor.exitReason
    } else if (!atr || atr <= 0) {
      // PASO 2 — Skip if ATR invalid
      await updatePositionContext(position.symbol, { highSinceEntry }).catch(
        (err: unknown) => console.error(`[EXIT-RULES] Failed to update trailing context for ${position.symbol}:`, err)
      )
    } else {
      // PASO 3 — Activate trailing (once only)
      const activationPct = TRAILING_ACTIVATION_PCT[signalType ?? 'default'] ?? TRAILING_ACTIVATION_PCT['default']
      let trailingActivated = ctx?.trailingActivated ?? false
      let justActivated = false

      if (!trailingActivated && pnlPct >= activationPct) {
        trailingActivated = true
        justActivated = true
      }

      // PASO 4 — Calculate trailing stop (calculate immediately on activation, only rises after)
      const previousStop = ctx?.trailingStop ?? null
      let trailingStop = ctx?.trailingStop ?? null

      if (trailingActivated) {
        const mult = ATR_MULT[signalType ?? 'default'] ?? ATR_MULT['default']
        const distance = Math.max(mult * atr, highSinceEntry * MIN_DISTANCE_PCT)
        const newStop = highSinceEntry - distance

        // Floor at buy_price — activation already guarantees profit, never give it back
        const flooredStop = roundDownToTick(Math.max(newStop, ctx?.buyPrice ?? 0))

        // Guardrail: ignore if stop is corrupt
        if (trailingStop !== null && trailingStop >= highSinceEntry) {
          trailingStop = flooredStop
        } else {
          trailingStop = Math.max(trailingStop ?? 0, flooredStop)
        }

        // ── TRAILING STOP-LIMIT ORDER REPLACEMENT ──────────────
        const stopIncreased = trailingStop !== null && (previousStop === null || isHigherByTick(trailingStop, previousStop))
        const needsSelfHeal = trailingActivated && !justActivated && !ctx?.trailingStopOrderId
        const shouldReplaceStopOrder = (justActivated || stopIncreased || needsSelfHeal) && !exitReason

        if (shouldReplaceStopOrder && trailingStop !== null) {
          await replaceProtectiveOrder({
            position,
            ctx,
            ind,
            account,
            positionCount: positions.length,
            timestamp,
            targetStop: trailingStop,
            limitPrice: roundDownToTick(trailingStop * (1 - 0.005)),
          })
        }
        // ────────────────────────────────────────────────────────
      }

      // Save updated context
      await updatePositionContext(position.symbol, {
        highSinceEntry,
        trailingStop,
        trailingActivated,
      }).catch(
        (err: unknown) => console.error(`[EXIT-RULES] Failed to update trailing context for ${position.symbol}:`, err)
      )

      // PASO 5 — Evaluate exit
      if (
        !exitReason &&
        trailingActivated &&
        !justActivated &&
        !madeNewHigh &&
        trailingStop !== null &&
        currentPrice <= trailingStop
      ) {
        exitReason = `Trailing stop triggered: ` +
          `price $${currentPrice.toFixed(2)} ` +
          `<= stop $${trailingStop.toFixed(2)} ` +
          `(high: $${highSinceEntry.toFixed(2)})`
      }
    }
    // ──────────────────────────────────────────────────────────

    if (!exitReason) {
      console.log(`[EXIT-RULES] No exit for ${position.symbol}: pnlPct=${pnlPct.toFixed(4)}, zScore=${zScore.toFixed(3)}, signalType=${signalType}, daysOpen=${daysOpen}`)
      await insertAgentLogEntry({
        id: randomUUID(),
        timestamp,
        symbol: position.symbol,
        decision: { action: 'HOLD', symbol: position.symbol, quantity: 0, reasoning: `EXIT-RULES: no exit triggered — pnlPct=${pnlPct.toFixed(4)}, zScore=${zScore.toFixed(3)}, signalType=${signalType}, daysOpen=${daysOpen}, highSinceEntry=$${highSinceEntry.toFixed(2)}${profitFloorStop !== null ? `, profitFloor=$${profitFloorStop.toFixed(2)}` : ''}`, confidence: 0 },
        indicators: ind,
        portfolioSnapshot: { equity: account.equity, cash: account.cash, positionCount: positions.length },
        orderExecuted: false,
        error: 'exit_rules_check',
      }).catch((err) => console.error(`[EXIT-RULES] Failed to log check for ${position.symbol}:`, err))
      continue
    }

    console.log(`[EXIT-RULES] Closing ${position.symbol} [${signalType ?? 'legacy'}]: ${exitReason}`)
    try {
      await closePosition(position.symbol)
      exitEntries.push({
        id: randomUUID(),
        timestamp,
        symbol: position.symbol,
        decision: { action: 'SELL', symbol: position.symbol, quantity: 0, reasoning: exitReason, confidence: 1.0 },
        indicators: ind,
        portfolioSnapshot: { equity: position.market_value, cash: '0', positionCount: positions.length },
        orderExecuted: true,
        error: undefined,
      })

      if (!exitReasons.has(position.symbol)) {
        const mapped = toExitReason(exitReason)
        exitReasons.set(position.symbol, mapped)
      } else {
        console.error(
          `[EXIT_REASON_CONFLICT] symbol=${position.symbol}` +
          ` existing=${exitReasons.get(position.symbol)}` +
          ` attemptedRaw="${exitReason}"`
        )
      }

      if (ctx) {
        try {
          const sellOrder = await getLatestSellOrder(position.symbol, ctx.buyTimestamp)
          const exitPrice = sellOrder?.filled_avg_price
            ? parseFloat(sellOrder.filled_avg_price)
            : parseFloat(position.current_price)
          const exitTimestamp = sellOrder?.filled_at ?? timestamp

          await evaluateClosedTrade(ctx, exitPrice, exitTimestamp)
          await removeOpenPositionContext(position.symbol)

          console.log(`[EXIT-RULES] Cleanup complete: ${position.symbol}`)
        } catch (cleanupErr) {
          console.error(`[EXIT-RULES] Cleanup failed: ${position.symbol}`, cleanupErr)
          // Do not rethrow — Alpaca already closed
          // detectClosedPositions() will retry next cycle
        }
      }
    } catch (err) {
      console.error(`[EXIT-RULES] Failed to close ${position.symbol}:`, err)
    }
  }

  return { decisions: exitEntries, exitReasons: new Map(exitReasons) }
}
