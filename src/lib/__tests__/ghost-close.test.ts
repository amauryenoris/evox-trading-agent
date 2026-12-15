import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { processClosedPositions } from '../ghost-close'
import type { AlpacaAccount, OpenPositionContext, TechnicalIndicators, TradeEvaluation } from '../types'

const mocks = vi.hoisted(() => ({
  getLatestSellOrder: vi.fn(),
  insertAgentLogEntry: vi.fn(),
  tradeEvaluationExists: vi.fn(),
  upsertSymbolCooldown: vi.fn(),
  getTradingDaysOpen: vi.fn(),
  evaluateClosedTrade: vi.fn(),
  removeOpenPositionContext: vi.fn(),
  recordSelectionOutcome: vi.fn(),
}))

vi.mock('../alpaca', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../alpaca')>()
  return { ...actual, getLatestSellOrder: mocks.getLatestSellOrder }
})

vi.mock('../db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../db')>()
  return { ...actual, insertAgentLogEntry: mocks.insertAgentLogEntry, tradeEvaluationExists: mocks.tradeEvaluationExists }
})

vi.mock('../db-cooldowns', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../db-cooldowns')>()
  return { ...actual, upsertSymbolCooldown: mocks.upsertSymbolCooldown }
})

vi.mock('../exit-cooldown', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../exit-cooldown')>()
  return { ...actual, getTradingDaysOpen: mocks.getTradingDaysOpen }
})

vi.mock('../learning', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../learning')>()
  return { ...actual, evaluateClosedTrade: mocks.evaluateClosedTrade, removeOpenPositionContext: mocks.removeOpenPositionContext }
})

vi.mock('../stock-selector', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../stock-selector')>()
  return { ...actual, recordSelectionOutcome: mocks.recordSelectionOutcome }
})

const NOW = '2026-11-24T15:00:00.000Z'
const END_OF_DAY = new Date('2026-11-24T21:00:00.000Z')
const DAY_1 = new Date('2026-11-25T00:00:00.000Z')
const DAY_3 = new Date('2026-11-27T00:00:00.000Z')
const DATES = { endOfTradingDay: END_OF_DAY, nextTradingDay1: DAY_1, nextTradingDay3: DAY_3 }
const ACCOUNT = { equity: '50000', cash: '1000' } as unknown as AlpacaAccount
const SELL_REASONING_PREFIX = 'Position closed by Alpaca automatically (stop loss or external order).'

type Dates = typeof DATES | null
type Sell = { id: string; filled_avg_price: string | null; filled_at: string | null } | null

function makeCtx(symbol: string, overrides: Partial<OpenPositionContext> = {}): OpenPositionContext {
  return {
    symbol, buyTimestamp: '2026-11-20T15:00:00.000Z', buyPrice: 100, quantity: 10, indicators: { rsi: 50 } as unknown as TechnicalIndicators,
    claudeReasoning: '', patternIdsUsed: [], stopOrderId: 's', trailingStopOrderId: null, signalType: 'TREND_PULLBACK', highSinceEntry: 100,
    trailingStop: null, trailingActivated: false,
    ...overrides,
  }
}

const sellAt = (price: string, id = 'sell-1'): Sell => ({ id, filled_avg_price: price, filled_at: NOW })

let evaluations: TradeEvaluation[]

async function run(contexts: OpenPositionContext[], options: { dates?: Dates; existing?: [string, string][] } = {}) {
  await processClosedPositions({
    closedContexts: contexts,
    existingCooldowns: new Map(options.existing ?? []),
    cooldownDates: options.dates === undefined ? DATES : options.dates,
    account: ACCOUNT,
    positions: [],
    timestamp: NOW,
    evaluations,
  })
}

function callOrder(fn: ReturnType<typeof vi.fn>) {
  return fn.mock.invocationCallOrder
}

describe('processClosedPositions', () => {
  let log: ReturnType<typeof vi.spyOn>
  let warn: ReturnType<typeof vi.spyOn>
  let error: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.clearAllMocks()
    evaluations = []
    mocks.tradeEvaluationExists.mockResolvedValue(false)
    mocks.getLatestSellOrder.mockResolvedValue(sellAt('90'))
    mocks.evaluateClosedTrade.mockImplementation(async (ctx: OpenPositionContext) => ({ symbol: ctx.symbol }) as unknown as TradeEvaluation)
    mocks.recordSelectionOutcome.mockResolvedValue(undefined)
    mocks.removeOpenPositionContext.mockResolvedValue(undefined)
    mocks.getTradingDaysOpen.mockReturnValue(2)
    mocks.insertAgentLogEntry.mockResolvedValue(undefined)
    mocks.upsertSymbolCooldown.mockResolvedValue(true)
    log = vi.spyOn(console, 'log').mockImplementation(() => {})
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    error = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('a position with no usable sell price is evaluated at the buy price (P&L 0) and treated as a profit', () => {
    it.each([
      ['no sell order', null],
      ['a sell order at exactly the buy price', sellAt('100')],
      ['a sell order without a filled price', { id: 's1', filled_avg_price: null, filled_at: null } as Sell],
    ])('%s: GHOST_CLOSE_PROFIT until the end of the trading day, confirmed=false', async (_label, sell) => {
      // Arrange
      mocks.getLatestSellOrder.mockResolvedValue(sell)

      // Act
      await run([makeCtx('AAA')])

      // Assert
      expect(mocks.evaluateClosedTrade).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ symbol: 'AAA' }), 100, NOW)
      expect(mocks.upsertSymbolCooldown).toHaveBeenCalledExactlyOnceWith('AAA', 'GHOST_CLOSE_PROFIT', END_OF_DAY)
      expect(log).toHaveBeenCalledExactlyOnceWith(
        '[COOLDOWN_PERSIST] symbol=AAA reason=GHOST_CLOSE_PROFIT until=2026-11-24T21:00:00.000Z source=ghost_close_profit confirmed=false'
      )
      expect(mocks.insertAgentLogEntry).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
        symbol: 'AAA',
        decision: expect.objectContaining({
          action: 'SELL',
          quantity: 10,
          confidence: 1.0,
          reasoning: `${SELL_REASONING_PREFIX} Entry: $100.00 Exit: $100.00 P&L: 0.00% Signal type: TREND_PULLBACK Days open: 2`,
        }),
        timestamp: NOW,
        portfolioSnapshot: { equity: '50000', cash: '1000', positionCount: 0 },
        orderExecuted: true,
        error: 'ghost_close',
        indicators: expect.objectContaining({ entryPrice: 100, exitPrice: 100, pnlPct: 0, daysOpen: 2, closedBy: 'alpaca_gtc', signalType: 'TREND_PULLBACK' }),
      }))
    })

    it('a loss of 0.01% (sell at 99.99) is still a loss: STOP_LOSS until the next trading day 3', async () => {
      // Arrange
      mocks.getLatestSellOrder.mockResolvedValue(sellAt('99.99'))

      // Act
      await run([makeCtx('AAA')])

      // Assert
      expect(mocks.upsertSymbolCooldown).toHaveBeenCalledExactlyOnceWith('AAA', 'STOP_LOSS', DAY_3)
      expect(mocks.insertAgentLogEntry).toHaveBeenCalledWith(expect.objectContaining({
        decision: expect.objectContaining({ reasoning: `${SELL_REASONING_PREFIX} Entry: $100.00 Exit: $99.99 P&L: -0.01% Signal type: TREND_PULLBACK Days open: 2` }),
      }))
    })
  })

  describe('without cooldown dates (getNextTradingDay failed earlier in the cycle)', () => {
    it.each([
      ['a loss', '90', 90],
      ['a profit', '110', 110],
    ])('%s: the bookkeeping is done, no cooldown is written and nothing is logged or thrown', async (_label, price, exitPrice) => {
      // Arrange
      mocks.getLatestSellOrder.mockResolvedValue(sellAt(price))

      // Act
      await run([makeCtx('AAA')], { dates: null })

      // Assert
      expect(mocks.upsertSymbolCooldown).not.toHaveBeenCalled()
      expect(mocks.evaluateClosedTrade).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ symbol: 'AAA' }), exitPrice, NOW)
      expect(mocks.removeOpenPositionContext).toHaveBeenCalledExactlyOnceWith('AAA')
      expect(mocks.insertAgentLogEntry).toHaveBeenCalledTimes(1)
      expect(log).not.toHaveBeenCalled()
      expect(warn).not.toHaveBeenCalled()
      expect(error).not.toHaveBeenCalled()
    })
  })

  describe('cooldown branches and their log texts', () => {
    it('a loss without a previous cooldown writes STOP_LOSS until day 3', async () => {
      // Act
      await run([makeCtx('AAA')])

      // Assert
      expect(mocks.upsertSymbolCooldown).toHaveBeenCalledExactlyOnceWith('AAA', 'STOP_LOSS', DAY_3)
      expect(log).toHaveBeenCalledExactlyOnceWith('[COOLDOWN_PERSIST] symbol=AAA reason=STOP_LOSS until=2026-11-27T00:00:00.000Z source=ghost_close')
    })

    it('a loss with a previous cooldown writes nothing and logs [COOLDOWN_SKIP]', async () => {
      // Act
      await run([makeCtx('AAA')], { existing: [['AAA', 'Z_SCORE_EXIT']] })

      // Assert
      expect(mocks.upsertSymbolCooldown).not.toHaveBeenCalled()
      expect(log).toHaveBeenCalledExactlyOnceWith('[COOLDOWN_SKIP] symbol=AAA reason=already_has_active_cooldown source=ghost_close')
    })

    it('a profit confirmed as the trailing stop order writes TRAILING_STOP until day 1', async () => {
      // Arrange
      mocks.getLatestSellOrder.mockResolvedValue(sellAt('110', 'trail-1'))

      // Act
      await run([makeCtx('AAA', { trailingStopOrderId: 'trail-1' })])

      // Assert
      expect(mocks.upsertSymbolCooldown).toHaveBeenCalledExactlyOnceWith('AAA', 'TRAILING_STOP', DAY_1)
      expect(log).toHaveBeenCalledExactlyOnceWith(
        '[COOLDOWN_PERSIST] symbol=AAA reason=TRAILING_STOP until=2026-11-25T00:00:00.000Z source=ghost_close_profit confirmed=true'
      )
    })

    it('a profit not confirmed as the trailing stop order writes GHOST_CLOSE_PROFIT until the end of the day', async () => {
      // Arrange
      mocks.getLatestSellOrder.mockResolvedValue(sellAt('110', 'some-other-sell'))

      // Act
      await run([makeCtx('AAA', { trailingStopOrderId: 'trail-1' })])

      // Assert
      expect(mocks.upsertSymbolCooldown).toHaveBeenCalledExactlyOnceWith('AAA', 'GHOST_CLOSE_PROFIT', END_OF_DAY)
      expect(log).toHaveBeenCalledExactlyOnceWith(
        '[COOLDOWN_PERSIST] symbol=AAA reason=GHOST_CLOSE_PROFIT until=2026-11-24T21:00:00.000Z source=ghost_close_profit confirmed=false'
      )
    })

    it('a profit with a previous cooldown writes nothing and logs [COOLDOWN_SKIP] with the P&L', async () => {
      // Arrange
      mocks.getLatestSellOrder.mockResolvedValue(sellAt('110'))

      // Act
      await run([makeCtx('AAA')], { existing: [['AAA', 'Z_SCORE_EXIT']] })

      // Assert
      expect(mocks.upsertSymbolCooldown).not.toHaveBeenCalled()
      expect(log).toHaveBeenCalledExactlyOnceWith('[COOLDOWN_SKIP] symbol=AAA reason=already_has_active_cooldown source=ghost_close_profit pnl=10.00%')
    })

    it('a trade already evaluated by the exit rules logs [DETECT-CLOSED] and skips the evaluation and the outcome, but still clears, logs and writes the cooldown', async () => {
      // Arrange
      mocks.tradeEvaluationExists.mockResolvedValue(true)

      // Act
      await run([makeCtx('AAA')])

      // Assert
      expect(log.mock.calls[0]).toEqual(['[DETECT-CLOSED] AAA: already evaluated by enforceExitRules() — logging audit trail only'])
      expect(mocks.evaluateClosedTrade).not.toHaveBeenCalled()
      expect(mocks.recordSelectionOutcome).not.toHaveBeenCalled()
      expect(evaluations).toEqual([])
      expect(mocks.removeOpenPositionContext).toHaveBeenCalledExactlyOnceWith('AAA')
      expect(mocks.insertAgentLogEntry).toHaveBeenCalledTimes(1)
      expect(mocks.upsertSymbolCooldown).toHaveBeenCalledExactlyOnceWith('AAA', 'STOP_LOSS', DAY_3)
    })
  })

  describe('failures', () => {
    it('when the agent log insert rejects it logs the failure and still writes the cooldown', async () => {
      // Arrange
      const insertError = new Error('log boom')
      mocks.insertAgentLogEntry.mockRejectedValue(insertError)

      // Act
      await run([makeCtx('AAA')])

      // Assert
      expect(error).toHaveBeenCalledExactlyOnceWith('[GHOST-CLOSE] Failed to insert agent_log for AAA:', insertError)
      expect(mocks.upsertSymbolCooldown).toHaveBeenCalledExactlyOnceWith('AAA', 'STOP_LOSS', DAY_3)
      expect(callOrder(mocks.insertAgentLogEntry)[0]).toBeLessThan(callOrder(mocks.upsertSymbolCooldown)[0])
    })

    it('when evaluateClosedTrade throws for the first context it logs the failure, leaves that symbol untouched and processes the next one', async () => {
      // Arrange
      const evalError = new Error('eval boom')
      mocks.evaluateClosedTrade.mockImplementation(async (ctx: OpenPositionContext) => {
        if (ctx.symbol === 'AAA') throw evalError
        return { symbol: ctx.symbol } as unknown as TradeEvaluation
      })

      // Act
      await run([makeCtx('AAA'), makeCtx('BBB')])

      // Assert
      expect(error).toHaveBeenCalledExactlyOnceWith('Failed to evaluate closed trade for AAA:', evalError)
      expect(mocks.removeOpenPositionContext.mock.calls).toEqual([['BBB']])
      expect(mocks.upsertSymbolCooldown.mock.calls).toEqual([['BBB', 'STOP_LOSS', DAY_3]])
      expect(mocks.recordSelectionOutcome).toHaveBeenCalledTimes(1)
      expect(evaluations.map((e) => e.symbol)).toEqual(['BBB'])
    })

    it('when removeOpenPositionContext throws for the first context it logs the failure, writes no log or cooldown for it and processes the next one', async () => {
      // Arrange
      const removeError = new Error('remove boom')
      mocks.removeOpenPositionContext.mockImplementation(async (symbol: string) => {
        if (symbol === 'AAA') throw removeError
      })

      // Act
      await run([makeCtx('AAA'), makeCtx('BBB')])

      // Assert
      expect(error).toHaveBeenCalledExactlyOnceWith('Failed to evaluate closed trade for AAA:', removeError)
      expect(mocks.insertAgentLogEntry.mock.calls.map((c) => c[0].symbol)).toEqual(['BBB'])
      expect(mocks.upsertSymbolCooldown.mock.calls).toEqual([['BBB', 'STOP_LOSS', DAY_3]])
      expect(evaluations.map((e) => e.symbol)).toEqual(['AAA', 'BBB'])
    })
  })

  it('processes two contexts one after the other in a fixed order and pushes into the array it receives', async () => {
    // Arrange
    const received = evaluations

    // Act
    await run([makeCtx('AAA'), makeCtx('BBB')])

    // Assert
    const sequence = [
      mocks.tradeEvaluationExists, mocks.getLatestSellOrder, mocks.evaluateClosedTrade, mocks.recordSelectionOutcome,
      mocks.removeOpenPositionContext, mocks.getTradingDaysOpen, mocks.insertAgentLogEntry, mocks.upsertSymbolCooldown,
    ]
    for (const index of [0, 1]) {
      const orders = sequence.map((fn) => callOrder(fn)[index])
      expect(orders).toEqual([...orders].sort((a, b) => a - b))
    }
    expect(callOrder(mocks.upsertSymbolCooldown)[0]).toBeLessThan(callOrder(mocks.tradeEvaluationExists)[1])
    expect(mocks.upsertSymbolCooldown.mock.calls).toEqual([['AAA', 'STOP_LOSS', DAY_3], ['BBB', 'STOP_LOSS', DAY_3]])
    expect(evaluations).toBe(received)
    expect(received.map((e) => e.symbol)).toEqual(['AAA', 'BBB'])
    expect(error).not.toHaveBeenCalled()
  })

  describe('the cooldown write result decides which line is logged', () => {
    const persistLines = () => log.mock.calls.map((call: unknown[]) => String(call[0])).filter((line: string) => line.startsWith('[COOLDOWN_PERSIST]'))

    it('a STOP_LOSS write that returns true logs [COOLDOWN_PERSIST] and no failure line', async () => {
      // Arrange
      mocks.upsertSymbolCooldown.mockResolvedValue(true)

      // Act
      await run([makeCtx('AAA')])

      // Assert
      expect(persistLines()).toEqual([
        '[COOLDOWN_PERSIST] symbol=AAA reason=STOP_LOSS until=2026-11-27T00:00:00.000Z source=ghost_close',
      ])
      expect(error).not.toHaveBeenCalled()
    })

    it('a STOP_LOSS write that returns false logs [COOLDOWN_PERSIST_FAILED] with console.error and no success line', async () => {
      // Arrange
      mocks.upsertSymbolCooldown.mockResolvedValue(false)

      // Act
      await run([makeCtx('AAA')])

      // Assert
      expect(error).toHaveBeenCalledExactlyOnceWith('[COOLDOWN_PERSIST_FAILED] AAA STOP_LOSS')
      expect(persistLines()).toEqual([])
      expect(log.mock.calls.map((call: unknown[]) => String(call[0])).some((line: string) => line.includes('COOLDOWN_PERSIST_FAILED'))).toBe(false)
    })

    it('a false STOP_LOSS write still completes the close: evaluation, context removal and the SELL log ran', async () => {
      // Arrange
      mocks.upsertSymbolCooldown.mockResolvedValue(false)

      // Act
      await run([makeCtx('AAA')])

      // Assert
      expect(mocks.evaluateClosedTrade).toHaveBeenCalledTimes(1)
      expect(mocks.removeOpenPositionContext).toHaveBeenCalledExactlyOnceWith('AAA')
      expect(mocks.insertAgentLogEntry).toHaveBeenCalledTimes(1)
      expect(evaluations.map((e) => e.symbol)).toEqual(['AAA'])
    })

    it('a false STOP_LOSS write for the first symbol does not stop the second one', async () => {
      // Arrange
      mocks.upsertSymbolCooldown.mockResolvedValueOnce(false).mockResolvedValueOnce(true)

      // Act
      await run([makeCtx('AAA'), makeCtx('BBB')])

      // Assert
      expect(mocks.upsertSymbolCooldown.mock.calls).toEqual([['AAA', 'STOP_LOSS', DAY_3], ['BBB', 'STOP_LOSS', DAY_3]])
      expect(error).toHaveBeenCalledExactlyOnceWith('[COOLDOWN_PERSIST_FAILED] AAA STOP_LOSS')
      expect(persistLines()).toEqual([
        '[COOLDOWN_PERSIST] symbol=BBB reason=STOP_LOSS until=2026-11-27T00:00:00.000Z source=ghost_close',
      ])
      expect(evaluations.map((e) => e.symbol)).toEqual(['AAA', 'BBB'])
    })

    it.each([
      ['TRAILING_STOP', 'trail-1', 'trail-1', true],
      ['GHOST_CLOSE_PROFIT', 'other-sell', 'trail-1', false],
    ])('a profit write for %s that returns true logs [COOLDOWN_PERSIST] and no failure line', async (reason, sellId, trailingId, isConfirmed) => {
      // Arrange
      mocks.getLatestSellOrder.mockResolvedValue(sellAt('110', sellId))
      mocks.upsertSymbolCooldown.mockResolvedValue(true)

      // Act
      await run([makeCtx('AAA', { trailingStopOrderId: trailingId })])

      // Assert
      const until = isConfirmed ? '2026-11-25T00:00:00.000Z' : '2026-11-24T21:00:00.000Z'
      expect(persistLines()).toEqual([
        `[COOLDOWN_PERSIST] symbol=AAA reason=${reason} until=${until} source=ghost_close_profit confirmed=${isConfirmed}`,
      ])
      expect(error).not.toHaveBeenCalled()
    })

    it.each([
      ['TRAILING_STOP', 'trail-1', 'trail-1'],
      ['GHOST_CLOSE_PROFIT', 'other-sell', 'trail-1'],
    ])('a profit write for %s that returns false logs [COOLDOWN_PERSIST_FAILED] with console.error and no success line', async (reason, sellId, trailingId) => {
      // Arrange
      mocks.getLatestSellOrder.mockResolvedValue(sellAt('110', sellId))
      mocks.upsertSymbolCooldown.mockResolvedValue(false)

      // Act
      await run([makeCtx('AAA', { trailingStopOrderId: trailingId })])

      // Assert
      expect(error).toHaveBeenCalledExactlyOnceWith(`[COOLDOWN_PERSIST_FAILED] AAA ${reason}`)
      expect(persistLines()).toEqual([])
      expect(mocks.removeOpenPositionContext).toHaveBeenCalledExactlyOnceWith('AAA')
      expect(mocks.insertAgentLogEntry).toHaveBeenCalledTimes(1)
    })

    it('a false profit write for the first symbol does not stop the second one', async () => {
      // Arrange
      mocks.getLatestSellOrder.mockResolvedValue(sellAt('110'))
      mocks.upsertSymbolCooldown.mockResolvedValueOnce(false).mockResolvedValueOnce(true)

      // Act
      await run([makeCtx('AAA'), makeCtx('BBB')])

      // Assert
      expect(mocks.upsertSymbolCooldown).toHaveBeenCalledTimes(2)
      expect(error).toHaveBeenCalledExactlyOnceWith('[COOLDOWN_PERSIST_FAILED] AAA GHOST_CLOSE_PROFIT')
      expect(persistLines()).toEqual([
        '[COOLDOWN_PERSIST] symbol=BBB reason=GHOST_CLOSE_PROFIT until=2026-11-24T21:00:00.000Z source=ghost_close_profit confirmed=false',
      ])
    })
  })
})
