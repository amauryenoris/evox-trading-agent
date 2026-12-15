import { randomUUID } from 'crypto'
import { getLatestSellOrder, normalizeTimestampPrecision } from './alpaca'
import { insertAgentLogEntry, tradeEvaluationExists } from './db'
import { evaluateClosedTrade, removeOpenPositionContext } from './learning'
import { getTradingDaysOpen } from './exit-cooldown'
import { recordSelectionOutcome } from './stock-selector'
import { upsertSymbolCooldown } from './db-cooldowns'
import type { AlpacaAccount, AlpacaPosition, OpenPositionContext, TechnicalIndicators, TradeEvaluation } from './types'

export async function processClosedPositions({
  closedContexts,
  existingCooldowns,
  cooldownDates,
  account,
  positions,
  timestamp,
  evaluations,
}: {
  closedContexts: OpenPositionContext[]
  existingCooldowns: Map<string, string>
  cooldownDates: { endOfTradingDay: Date; nextTradingDay1: Date; nextTradingDay3: Date } | null
  account: AlpacaAccount
  positions: AlpacaPosition[]
  timestamp: string
  evaluations: TradeEvaluation[]
}): Promise<void> {
  for (const ctx of closedContexts) {
    try {
      const alreadyEvaluated = await tradeEvaluationExists(ctx.symbol, ctx.buyTimestamp)

      const sellOrder = await getLatestSellOrder(ctx.symbol, ctx.buyTimestamp)
      const sellPrice = sellOrder?.filled_avg_price
        ? parseFloat(sellOrder.filled_avg_price)
        : ctx.buyPrice
      const sellTimestamp = normalizeTimestampPrecision(sellOrder?.filled_at ?? timestamp)
      const pnlPct = (sellPrice - ctx.buyPrice) / ctx.buyPrice

      if (alreadyEvaluated) {
        console.log(`[DETECT-CLOSED] ${ctx.symbol}: already evaluated by enforceExitRules() — logging audit trail only`)
      } else {
        const evaluation = await evaluateClosedTrade(ctx, sellPrice, sellTimestamp)
        evaluations.push(evaluation)
        await recordSelectionOutcome(ctx.symbol, evaluation)
      }

      await removeOpenPositionContext(ctx.symbol)

      // Log ghost close to agent_log so it appears in Agent Decisions dashboard
      // — runs even when alreadyEvaluated, so this closure always leaves an audit trail
      const daysOpen = getTradingDaysOpen(ctx.buyTimestamp)
      await insertAgentLogEntry({
        id: randomUUID(),
        timestamp: sellTimestamp,
        symbol: ctx.symbol,
        decision: {
          action: 'SELL',
          symbol: ctx.symbol,
          quantity: ctx.quantity,
          reasoning: `Position closed by Alpaca automatically (stop loss or external order). Entry: $${ctx.buyPrice.toFixed(2)} Exit: $${sellPrice.toFixed(2)} P&L: ${pnlPct > 0 ? '+' : ''}${(pnlPct * 100).toFixed(2)}% Signal type: ${ctx.signalType} Days open: ${daysOpen}`,
          confidence: 1.0,
        },
        indicators: {
          ...ctx.indicators,
          entryPrice: ctx.buyPrice,
          exitPrice: sellPrice,
          pnlPct,
          signalType: ctx.signalType,
          daysOpen,
          closedBy: 'alpaca_gtc',
        } as unknown as TechnicalIndicators,
        portfolioSnapshot: {
          equity: account.equity,
          cash: account.cash,
          positionCount: positions.length,
        },
        orderExecuted: true,
        error: 'ghost_close',
      }).catch((err) => console.error(`[GHOST-CLOSE] Failed to insert agent_log for ${ctx.symbol}:`, err))

      if (pnlPct < 0 && cooldownDates !== null && !existingCooldowns.has(ctx.symbol)) {
        const isPersisted = await upsertSymbolCooldown(ctx.symbol, 'STOP_LOSS', cooldownDates.nextTradingDay3)
        if (isPersisted === true) {
          console.log(
            `[COOLDOWN_PERSIST] symbol=${ctx.symbol}` +
            ` reason=STOP_LOSS` +
            ` until=${cooldownDates.nextTradingDay3.toISOString()}` +
            ` source=ghost_close`
          )
        } else {
          console.error(`[COOLDOWN_PERSIST_FAILED] ${ctx.symbol} STOP_LOSS`)
        }
      } else if (pnlPct < 0 && cooldownDates !== null) {
        console.log(
          `[COOLDOWN_SKIP] symbol=${ctx.symbol}` +
          ` reason=already_has_active_cooldown` +
          ` source=ghost_close`
        )
      } else if (pnlPct >= 0 && cooldownDates !== null && !existingCooldowns.has(ctx.symbol)) {
        const isConfirmedTrailingStopFill =
          sellOrder?.id != null &&
          ctx.trailingStopOrderId != null &&
          sellOrder.id === ctx.trailingStopOrderId
        const reason = isConfirmedTrailingStopFill ? 'TRAILING_STOP' : 'GHOST_CLOSE_PROFIT'
        const cooldownUntil = isConfirmedTrailingStopFill
          ? cooldownDates.nextTradingDay1
          : cooldownDates.endOfTradingDay
        const isPersisted = await upsertSymbolCooldown(ctx.symbol, reason, cooldownUntil)
        if (isPersisted === true) {
          console.log(
            `[COOLDOWN_PERSIST] symbol=${ctx.symbol}` +
            ` reason=${reason}` +
            ` until=${cooldownUntil.toISOString()}` +
            ` source=ghost_close_profit` +
            ` confirmed=${isConfirmedTrailingStopFill}`
          )
        } else {
          console.error(`[COOLDOWN_PERSIST_FAILED] ${ctx.symbol} ${reason}`)
        }
      } else if (pnlPct >= 0 && cooldownDates !== null) {
        console.log(
          `[COOLDOWN_SKIP] symbol=${ctx.symbol}` +
          ` reason=already_has_active_cooldown` +
          ` source=ghost_close_profit` +
          ` pnl=${(pnlPct * 100).toFixed(2)}%`
        )
      }
    } catch (err) {
      console.error(`Failed to evaluate closed trade for ${ctx.symbol}:`, err)
    }
  }
}
