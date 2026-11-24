import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { enforceExitRules } from '../exit-rules'
import type { AlpacaAccount, AlpacaPosition, OpenPositionContext, TechnicalIndicators } from '../types'

const mocks = vi.hoisted(() => ({
  cancelOrder: vi.fn(),
  submitStopOrder: vi.fn(),
  submitStopLimitOrder: vi.fn(),
  closePosition: vi.fn(),
  getLatestSellOrder: vi.fn(),
  getOrders: vi.fn(),
  updatePositionContext: vi.fn(),
  updatePositionProtectiveStop: vi.fn(),
  insertAgentLogEntry: vi.fn(),
  evaluateClosedTrade: vi.fn(),
  removeOpenPositionContext: vi.fn(),
  saveOpenPositionContext: vi.fn(),
  getPeakHighSinceLastCheck: vi.fn(),
}))

vi.mock('../alpaca', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../alpaca')>()
  return {
    ...actual,
    cancelOrder: mocks.cancelOrder,
    submitStopOrder: mocks.submitStopOrder,
    submitStopLimitOrder: mocks.submitStopLimitOrder,
    closePosition: mocks.closePosition,
    getLatestSellOrder: mocks.getLatestSellOrder,
    getOrders: mocks.getOrders,
  }
})

vi.mock('../db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../db')>()
  return {
    ...actual,
    updatePositionContext: mocks.updatePositionContext,
    updatePositionProtectiveStop: mocks.updatePositionProtectiveStop,
    insertAgentLogEntry: mocks.insertAgentLogEntry,
  }
})

vi.mock('../learning', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../learning')>()
  return {
    ...actual,
    evaluateClosedTrade: mocks.evaluateClosedTrade,
    removeOpenPositionContext: mocks.removeOpenPositionContext,
    saveOpenPositionContext: mocks.saveOpenPositionContext,
  }
})

vi.mock('../peak-high', () => ({ getPeakHighSinceLastCheck: mocks.getPeakHighSinceLastCheck }))

const ENTRY = 100
const CYCLE_TIME = '2026-11-24T15:00:00.000Z'
const ACCOUNT = { id: 'a', cash: '1000', equity: '50000' } as AlpacaAccount

function makePosition(price: number, symbol = 'SOFI'): AlpacaPosition {
  return {
    asset_id: 'asset-1', symbol, exchange: 'NASDAQ', asset_class: 'us_equity', avg_entry_price: String(ENTRY), qty: '10', side: 'long',
    market_value: String(price * 10), cost_basis: String(ENTRY * 10), unrealized_pl: String((price - ENTRY) * 10),
    unrealized_plpc: String((price - ENTRY) / ENTRY), unrealized_intraday_pl: '0', unrealized_intraday_plpc: '0',
    current_price: String(price), lastday_price: String(ENTRY), change_today: '0',
  }
}

function makeIndicators(overrides: Partial<TechnicalIndicators> = {}): TechnicalIndicators {
  return {
    rsi: 50, macd: null, bollingerBands: null, sma50: 90, sma200: 80, ema50: 90, ema200: 80, distanceToEma50Pct: 5,
    kalman: { stateEstimate: 100, forecastError: 0, errorStdDev: 1, zScore: -0.1, signal: 'NEUTRAL' },
    currentPrice: ENTRY, volume: 1_000_000, prevDayVolume: 1_000_000, adx: 25, atr: 2, atrPercentile: 50, marketRegime: 'RANGING',
    ...overrides,
  }
}

function makeCtx(overrides: Partial<OpenPositionContext> = {}): OpenPositionContext {
  return {
    symbol: 'SOFI', buyTimestamp: '2026-11-20T15:00:00.000Z', buyPrice: ENTRY, quantity: 10, indicators: makeIndicators(),
    claudeReasoning: '', patternIdsUsed: [], stopOrderId: 'capa-a-1', trailingStopOrderId: null, signalType: 'TREND_PULLBACK',
    highSinceEntry: ENTRY, trailingStop: null, trailingActivated: false,
    ...overrides,
  }
}

async function run(positions: AlpacaPosition[], cache: Map<string, TechnicalIndicators>, contexts: OpenPositionContext[]) {
  const promise = enforceExitRules(positions, cache, contexts, ACCOUNT)
  await vi.runAllTimersAsync()
  return promise
}

const sofiCache = (indicators: TechnicalIndicators = makeIndicators()) => new Map([['SOFI', indicators]])
const order = (fn: ReturnType<typeof vi.fn>) => fn.mock.invocationCallOrder[0]

describe('enforceExitRules', () => {
  let log: ReturnType<typeof vi.spyOn>
  let warn: ReturnType<typeof vi.spyOn>
  let error: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    vi.setSystemTime(new Date(CYCLE_TIME))
    mocks.closePosition.mockResolvedValue(undefined)
    mocks.getLatestSellOrder.mockResolvedValue(null)
    mocks.getOrders.mockResolvedValue([])
    mocks.updatePositionContext.mockResolvedValue(undefined)
    mocks.updatePositionProtectiveStop.mockResolvedValue(undefined)
    mocks.insertAgentLogEntry.mockResolvedValue(undefined)
    mocks.evaluateClosedTrade.mockResolvedValue(undefined)
    mocks.removeOpenPositionContext.mockResolvedValue(undefined)
    mocks.saveOpenPositionContext.mockResolvedValue(undefined)
    mocks.getPeakHighSinceLastCheck.mockResolvedValue(null)
    log = vi.spyOn(console, 'log').mockImplementation(() => {})
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    error = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('closes first, then looks up the sell order, evaluates the trade and removes the context; returns the SELL entry and the exit reason', async () => {
    // Arrange
    const positions = [makePosition(112)]

    // Act
    const result = await run(positions, sofiCache(), [makeCtx()])

    // Assert
    expect(order(mocks.updatePositionContext)).toBeLessThan(order(mocks.closePosition))
    expect(order(mocks.closePosition)).toBeLessThan(order(mocks.getLatestSellOrder))
    expect(order(mocks.getLatestSellOrder)).toBeLessThan(order(mocks.evaluateClosedTrade))
    expect(order(mocks.evaluateClosedTrade)).toBeLessThan(order(mocks.removeOpenPositionContext))
    expect(mocks.updatePositionContext).toHaveBeenCalledWith('SOFI', { highSinceEntry: 112, trailingStop: 109, trailingActivated: true })
    expect(mocks.closePosition).toHaveBeenCalledExactlyOnceWith('SOFI')
    expect(mocks.getLatestSellOrder).toHaveBeenCalledExactlyOnceWith('SOFI', '2026-11-20T15:00:00.000Z')
    expect(mocks.evaluateClosedTrade).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ symbol: 'SOFI' }), 112, CYCLE_TIME)
    expect(mocks.removeOpenPositionContext).toHaveBeenCalledExactlyOnceWith('SOFI')
    expect(mocks.insertAgentLogEntry).not.toHaveBeenCalled()
    expect(result.decisions).toHaveLength(1)
    expect(result.decisions[0]).toMatchObject({
      symbol: 'SOFI',
      decision: { action: 'SELL', symbol: 'SOFI', quantity: 0, reasoning: 'Exit rule: profit target reached (12.0% >= 10%)', confidence: 1 },
      portfolioSnapshot: { equity: '1120', cash: '0', positionCount: 1 },
      orderExecuted: true,
      timestamp: CYCLE_TIME,
    })
    expect(result.decisions[0].error).toBeUndefined()
    expect(result.decisions[0].id).toHaveLength(36)
    expect([...result.exitReasons.entries()]).toEqual([['SOFI', 'PROFIT_TARGET']])
    expect(log.mock.calls.map((c: unknown[]) => c[0])).toEqual([
      '[EXIT-RULES] Closing SOFI [TREND_PULLBACK]: Exit rule: profit target reached (12.0% >= 10%)',
      '[EXIT-RULES] Cleanup complete: SOFI',
    ])
    expect(warn).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
  })

  it('when the cleanup fails after a successful close, it still returns the SELL entry, keeps the context and logs "Cleanup failed"', async () => {
    // Arrange
    const cleanupError = new Error('eval boom')
    mocks.evaluateClosedTrade.mockRejectedValue(cleanupError)

    // Act
    const result = await run([makePosition(112)], sofiCache(), [makeCtx()])

    // Assert
    expect(mocks.closePosition).toHaveBeenCalledTimes(1)
    expect(mocks.removeOpenPositionContext).not.toHaveBeenCalled()
    expect(result.decisions).toHaveLength(1)
    expect(result.decisions[0].decision.action).toBe('SELL')
    expect(result.decisions[0].orderExecuted).toBe(true)
    expect([...result.exitReasons.entries()]).toEqual([['SOFI', 'PROFIT_TARGET']])
    expect(log).toHaveBeenCalledTimes(1)
    expect(error).toHaveBeenCalledExactlyOnceWith('[EXIT-RULES] Cleanup failed: SOFI', cleanupError)
  })

  it('when the close fails, it returns no entry, makes no cleanup call and logs "Failed to close"', async () => {
    // Arrange
    const closeError = new Error('close boom')
    mocks.closePosition.mockRejectedValue(closeError)

    // Act
    const result = await run([makePosition(112)], sofiCache(), [makeCtx()])

    // Assert
    expect(mocks.closePosition).toHaveBeenCalledTimes(1)
    expect(result.decisions).toEqual([])
    expect(result.exitReasons.size).toBe(0)
    expect(mocks.getLatestSellOrder).not.toHaveBeenCalled()
    expect(mocks.evaluateClosedTrade).not.toHaveBeenCalled()
    expect(mocks.removeOpenPositionContext).not.toHaveBeenCalled()
    expect(error).toHaveBeenCalledExactlyOnceWith('[EXIT-RULES] Failed to close SOFI:', closeError)
  })

  it.each([
    ['null', null],
    ['zero', 0],
  ])('with an ATR of %s on a non-profit-floor setup it persists only the high, moves no order and logs a HOLD check', async (_label, atr) => {
    // Arrange
    const indicators = makeIndicators({ atr })

    // Act
    const result = await run([makePosition(101)], sofiCache(indicators), [makeCtx()])

    // Assert
    expect(mocks.updatePositionContext).toHaveBeenCalledExactlyOnceWith('SOFI', { highSinceEntry: 101 })
    expect(mocks.cancelOrder).not.toHaveBeenCalled()
    expect(mocks.submitStopOrder).not.toHaveBeenCalled()
    expect(mocks.submitStopLimitOrder).not.toHaveBeenCalled()
    expect(mocks.closePosition).not.toHaveBeenCalled()
    expect(result.decisions).toEqual([])
    expect(mocks.insertAgentLogEntry).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      symbol: 'SOFI',
      decision: expect.objectContaining({
        action: 'HOLD',
        reasoning: 'EXIT-RULES: no exit triggered — pnlPct=0.0100, zScore=-0.100, signalType=TREND_PULLBACK, daysOpen=2, highSinceEntry=$101.00',
      }),
      error: 'exit_rules_check',
    }))
    expect(log).toHaveBeenCalledExactlyOnceWith('[EXIT-RULES] No exit for SOFI: pnlPct=0.0100, zScore=-0.100, signalType=TREND_PULLBACK, daysOpen=2')
  })

  it('replaces a corrupt stored trailing stop (at or above the high) with the recomputed floored stop', async () => {
    // Arrange
    const ctx = makeCtx({ highSinceEntry: 110, trailingStop: 115, trailingActivated: true, trailingStopOrderId: 'tso-1' })

    // Act
    const result = await run([makePosition(108)], sofiCache(), [ctx])

    // Assert
    expect(mocks.updatePositionContext).toHaveBeenCalledExactlyOnceWith('SOFI', { highSinceEntry: 110, trailingStop: 107, trailingActivated: true })
    expect(mocks.cancelOrder).not.toHaveBeenCalled()
    expect(mocks.submitStopLimitOrder).not.toHaveBeenCalled()
    expect(mocks.closePosition).not.toHaveBeenCalled()
    expect(result.decisions).toEqual([])
    expect(mocks.insertAgentLogEntry).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      decision: expect.objectContaining({
        reasoning: 'EXIT-RULES: no exit triggered — pnlPct=0.0800, zScore=-0.100, signalType=TREND_PULLBACK, daysOpen=2, highSinceEntry=$110.00',
      }),
      error: 'exit_rules_check',
    }))
  })

  it('when the same symbol appears twice, the second exit logs [EXIT_REASON_CONFLICT] and keeps the first reason', async () => {
    // Arrange
    const positions = [makePosition(112), makePosition(112)]

    // Act
    const result = await run(positions, sofiCache(), [makeCtx()])

    // Assert
    expect(mocks.closePosition).toHaveBeenCalledTimes(2)
    expect(mocks.evaluateClosedTrade).toHaveBeenCalledTimes(2)
    expect(mocks.removeOpenPositionContext).toHaveBeenCalledTimes(2)
    expect(result.decisions).toHaveLength(2)
    expect(result.decisions[0].portfolioSnapshot).toEqual({ equity: '1120', cash: '0', positionCount: 2 })
    expect([...result.exitReasons.entries()]).toEqual([['SOFI', 'PROFIT_TARGET']])
    expect(error).toHaveBeenCalledExactlyOnceWith(
      '[EXIT_REASON_CONFLICT] symbol=SOFI existing=PROFIT_TARGET attemptedRaw="Exit rule: profit target reached (12.0% >= 10%)"'
    )
  })

  describe('when the agent log insert rejects', () => {
    const logError = new Error('log boom')

    beforeEach(() => {
      mocks.insertAgentLogEntry.mockRejectedValue(logError)
    })

    it('on the skip path (no kalman indicators) it logs the skip failure and does not throw', async () => {
      // Arrange
      const emptyCache = new Map<string, TechnicalIndicators>()

      // Act
      const result = await run([makePosition(101)], emptyCache, [makeCtx()])

      // Assert
      expect(result.decisions).toEqual([])
      expect(mocks.insertAgentLogEntry).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
        decision: expect.objectContaining({ action: 'HOLD', reasoning: 'EXIT-RULES: skipped — no kalman indicators in cache' }),
        error: 'exit_rules_skip',
      }))
      expect(log).toHaveBeenCalledExactlyOnceWith('[EXIT-RULES] Skipping SOFI: no kalman indicators in cache')
      expect(error).toHaveBeenCalledExactlyOnceWith('[EXIT-RULES] Failed to log skip for SOFI:', logError)
    })

    it('on the HOLD check path it persists the context, then logs the check failure and does not throw', async () => {
      // Arrange
      const positions = [makePosition(101)]

      // Act
      const result = await run(positions, sofiCache(), [makeCtx()])

      // Assert
      expect(result.decisions).toEqual([])
      expect(mocks.updatePositionContext).toHaveBeenCalledExactlyOnceWith('SOFI', { highSinceEntry: 101, trailingStop: null, trailingActivated: false })
      expect(error).toHaveBeenCalledExactlyOnceWith('[EXIT-RULES] Failed to log check for SOFI:', logError)
    })

    it('on the orphan path it backfills the context first, then logs the alert failure and does not throw', async () => {
      // Arrange
      mocks.getOrders.mockImplementation(async (status: string) => (status === 'open' ? [{ id: 'o1', symbol: 'GOOGL', side: 'sell' }] : []))
      const cache = new Map([['GOOGL', makeIndicators()]])

      // Act
      const result = await run([makePosition(101, 'GOOGL')], cache, [])

      // Assert
      expect(result.decisions).toEqual([])
      expect(order(mocks.saveOpenPositionContext)).toBeLessThan(order(mocks.insertAgentLogEntry))
      expect(mocks.insertAgentLogEntry).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
        symbol: 'GOOGL',
        decision: expect.objectContaining({
          reasoning: `EXIT-RULES: orphaned position reconciled — existing protective order found, context backfilled with buyTimestamp=${CYCLE_TIME}`,
        }),
        error: 'orphaned_position_reconciled',
      }))
      expect(log).toHaveBeenCalledExactlyOnceWith('[RECONCILE] GOOGL orphaned position already has an existing sell order — skipping new stop submission')
      expect(warn).toHaveBeenCalledExactlyOnceWith('[RECONCILE] GOOGL no matching filled buy order found — using current cycle timestamp as buyTimestamp fallback')
      expect(error).toHaveBeenCalledExactlyOnceWith('[EXIT-RULES] Failed to log orphaned-position alert for GOOGL:', logError)
    })
  })
})
