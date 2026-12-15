import { describe, it, expect, beforeEach, vi } from 'vitest'
import { pump, installHarness, world } from './support/claude-agent/harness'
import { context, kalman, makeIndicators, mrIndicators, position, quote } from './support/claude-agent/builders'
import { PINS } from './support/claude-agent/world'

const { mockFrom, mockSelect, mockGt, mockLimit } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
  mockSelect: vi.fn(),
  mockGt: vi.fn(),
  mockLimit: vi.fn(),
}))

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ from: mockFrom }),
}))

installHarness()

// The harness doubles db-cooldowns as a whole. Here the real read function runs against a scripted Supabase client,
// so each of the cycle's two reads can succeed or fail on its own. Imported after the doMock on purpose.
vi.doMock('../db-cooldowns', async () => {
  const actual = await vi.importActual<typeof import('../db-cooldowns')>('../db-cooldowns')
  return {
    ...actual,
    upsertSymbolCooldown: world.cooldowns.upsertSymbolCooldown,
    cleanExpiredCooldowns: world.cooldowns.cleanExpiredCooldowns,
  }
})
const { runAgentCycle } = await import('../claude-agent')

type Read = 'ok' | 'fail' | 'reject'
const SYMBOL = 'AAA'
const HELD = 'HLD'
const GHOST = 'GHO'
const DB_FAILURE = 'db failure'
const FAILED_LOG = `[COOLDOWN_READ_FAILED] entries blocked this cycle: symbol_cooldowns read failed: ${DB_FAILURE}`
const REJECTED_LOG = '[COOLDOWN_READ_FAILED] entries blocked this cycle: network down'
const FAILED_PREFIX = '[COOLDOWN_READ_FAILED]'

function scriptReads(reads: Read[]): void {
  mockGt.mockReturnValue({ limit: mockLimit })
  mockSelect.mockReturnValue({ gt: mockGt })
  mockFrom.mockReturnValue({ select: mockSelect })
  mockLimit.mockResolvedValue({ data: [], error: null })
  for (const read of reads) {
    if (read === 'ok') mockLimit.mockResolvedValueOnce({ data: [], error: null })
    if (read === 'fail') mockLimit.mockResolvedValueOnce({ data: null, error: { message: DB_FAILURE } })
    if (read === 'reject') mockLimit.mockRejectedValueOnce(new Error('network down'))
  }
}

const heldIndicators = (zScore: number) => makeIndicators({ kalman: kalman(zScore), ema50: 95, ema200: 90 })
const called = (fn: string) => world.calls.some((call) => call.fn === fn)
const failedLogs = () => vi.mocked(console.error).mock.calls.map((args) => String(args[0])).filter((line) => line.startsWith(FAILED_PREFIX))

interface EntryPath {
  name: string
  arrange: () => void
  isReached: () => boolean
}

const orderSent = () => called('submitLimitOrder')
const entryPaths: EntryPath[] = [
  {
    name: 'immediate BUY',
    arrange: () => world.reset({ watchlist: [SYMBOL], indicators: { [SYMBOL]: mrIndicators() }, quotes: { [SYMBOL]: quote() } }),
    isReached: orderSent,
  },
  {
    name: 'ranked BUY',
    arrange: () => {
      const held = ['P1', 'P2', 'P3', 'P4']
      world.reset({
        watchlist: [SYMBOL],
        positions: held.map((s) => position(s)),
        contexts: held.map((s) => context(s)),
        indicators: { P1: heldIndicators(-1), P2: heldIndicators(-1), P3: heldIndicators(-1), P4: heldIndicators(-1), [SYMBOL]: mrIndicators() },
        quotes: { [SYMBOL]: quote() },
      })
    },
    isReached: orderSent,
  },
  {
    name: 'auto-entry from the near-miss watchlist',
    arrange: () => world.reset({ watchlist: [SYMBOL], autoEntry: [SYMBOL], indicators: { [SYMBOL]: mrIndicators() }, quotes: { [SYMBOL]: quote() } }),
    isReached: () => called('watchlist.markTriggered'),
  },
  {
    name: 'rotation close',
    arrange: () => {
      const held = ['P1', 'P2', 'P3', 'P4', 'P5']
      world.reset({
        watchlist: [SYMBOL],
        positions: held.map((s) => position(s)),
        contexts: held.map((s) => context(s)),
        indicators: { P1: heldIndicators(-0.2), P2: heldIndicators(-1), P3: heldIndicators(-1), P4: heldIndicators(-1), P5: heldIndicators(-1), [SYMBOL]: mrIndicators() },
        quotes: { [SYMBOL]: quote() },
      })
    },
    isReached: () => world.calls.some((call) => call.fn === 'closePosition' && call.args.symbol === 'P1'),
  },
]

function arrangeExitsAndCandidate(): void {
  world.reset({
    watchlist: [SYMBOL],
    positions: [position(HELD, { unrealized_plpc: '0.02', current_price: '102' })],
    contexts: [context(HELD, { signalType: 'MEAN_REVERSION' }), context(GHOST, { buyPrice: 100 })],
    indicators: { [HELD]: makeIndicators({ kalman: kalman(-0.4, 'EXIT_LONG'), ema50: 95, ema200: 90 }), [SYMBOL]: mrIndicators() },
    quotes: { [SYMBOL]: quote() },
    sellOrders: { [GHOST]: { id: 'sell-gho', filledAvgPrice: '90', filledAt: PINS.nowIso } },
  })
}

const EXIT_FNS = ['closePosition', 'cooldown.upsert', 'db.deleteOpenPositionContext', 'learning.evaluateClosedTrade']
const exitCalls = () => world.calls.filter((call) => EXIT_FNS.includes(call.fn)).map((call) => ({ fn: call.fn, args: call.args }))

describe('cooldown reads fail closed (A3: F8 + F2)', () => {
  beforeEach(() => {
    mockFrom.mockReset()
    mockSelect.mockReset()
    mockGt.mockReset()
    mockLimit.mockReset()
  })

  describe.each(entryPaths)('$name', ({ arrange, isReached }) => {
    it('is reached when both reads succeed with no rows', async () => {
      scriptReads(['ok', 'ok'])
      arrange()

      await pump(runAgentCycle())

      expect(isReached()).toBe(true)
      expect(failedLogs()).toEqual([])
    })

    it.each<[string, Read[]]>([
      ['the first read fails', ['fail', 'ok']],
      ['the second read fails', ['ok', 'fail']],
      ['the second read is rejected', ['ok', 'reject']],
    ])('is blocked when %s', async (_label, reads) => {
      scriptReads(reads)
      arrange()

      await pump(runAgentCycle())

      expect(isReached()).toBe(false)
      expect(orderSent()).toBe(false)
      expect(called('claude.create')).toBe(false)
    })
  })

  describe.each<[string, Read[]]>([
    ['the first read', ['fail', 'ok']],
    ['the second read', ['ok', 'fail']],
  ])('exits when %s fails', (_label, reads) => {
    it('run exactly as when the reads succeed, and nothing is bought', async () => {
      scriptReads(['ok', 'ok'])
      arrangeExitsAndCandidate()
      await pump(runAgentCycle())
      const expected = exitCalls()
      expect(expected.map((call) => call.fn)).toEqual(expect.arrayContaining(EXIT_FNS))

      scriptReads(reads)
      arrangeExitsAndCandidate()
      await pump(runAgentCycle())

      expect(exitCalls()).toEqual(expected)
      expect(orderSent()).toBe(false)
      expect(called('claude.create')).toBe(false)
    })
  })

  it('writes one log line for each failed read', async () => {
    scriptReads(['fail', 'ok'])
    arrangeExitsAndCandidate()
    await pump(runAgentCycle())
    expect(failedLogs()).toEqual([FAILED_LOG])

    vi.mocked(console.error).mockClear()
    scriptReads(['fail', 'fail'])
    arrangeExitsAndCandidate()
    await pump(runAgentCycle())
    expect(failedLogs()).toEqual([FAILED_LOG, FAILED_LOG])
  })

  it('logs the message of a rejected query', async () => {
    scriptReads(['reject', 'ok'])
    arrangeExitsAndCandidate()

    await pump(runAgentCycle())

    expect(failedLogs()).toEqual([REJECTED_LOG])
  })

  it('resolves with the cycle result when both reads fail', async () => {
    scriptReads(['fail', 'fail'])
    arrangeExitsAndCandidate()

    const result = await pump(runAgentCycle())

    expect(result.marketOpen).toBe(true)
    expect(result.decisions.some((entry) => entry.symbol === HELD && entry.decision.action === 'SELL')).toBe(true)
  })
})
