import { describe, it, expect, beforeEach, vi } from 'vitest'
import { pump, installHarness, world } from './support/claude-agent/harness'
import { mrIndicators, quote } from './support/claude-agent/builders'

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

// The harness doubles the whole db-cooldowns module. Here the real getActiveCooldowns runs against the mocked
// Supabase client, so the cycle sees exactly what the database layer returns. The module is imported after the
// doMock on purpose: a static import would take the harness double.
vi.doMock('../db-cooldowns', async () => {
  const actual = await vi.importActual<typeof import('../db-cooldowns')>('../db-cooldowns')
  return {
    ...actual,
    upsertSymbolCooldown: world.cooldowns.upsertSymbolCooldown,
    cleanExpiredCooldowns: world.cooldowns.cleanExpiredCooldowns,
  }
})
const { runAgentCycle } = await import('../claude-agent')

const SYMBOL = 'AAA'
const COOLDOWN_ROW = { symbol: SYMBOL, exit_reason: 'STOP_LOSS', cooldown_until: '2026-11-09T00:00:00.000Z' }
const READ_FAILURE = 'db failure'
const EXPECTED_READS = 2
const reachedAnalysis = () => world.calls.some((call) => call.fn === 'claude.create')
const reachedBuy = () => world.calls.some((call) => call.fn === 'submitLimitOrder')

function scriptCooldownRead(result: { data: unknown; error: { message: string } | null }): void {
  mockLimit.mockResolvedValue(result)
  mockGt.mockReturnValue({ limit: mockLimit })
  mockSelect.mockReturnValue({ gt: mockGt })
  mockFrom.mockReturnValue({ select: mockSelect })
}

function arrangeEntrySetup(): void {
  world.reset({
    watchlist: [SYMBOL],
    indicators: { [SYMBOL]: mrIndicators() },
    quotes: { [SYMBOL]: quote() },
  })
}

describe('what the cycle does with the cooldown read (F8; the failure case was flipped to fail closed by A3)', () => {
  beforeEach(() => {
    mockFrom.mockReset()
    mockSelect.mockReset()
    mockGt.mockReset()
    mockLimit.mockReset()
  })

  // Flipped by A3: this was a PIN of the fail-open behavior (the symbol was analysed and bought).
  it('A3: when the cooldown read fails, a symbol with an active cooldown in the database is not analysed and no order is sent', async () => {
    scriptCooldownRead({ data: null, error: { message: READ_FAILURE } })
    arrangeEntrySetup()

    await pump(runAgentCycle())

    expect(mockLimit).toHaveBeenCalledTimes(EXPECTED_READS)
    expect(console.error).toHaveBeenCalledWith(`[COOLDOWN_READ_FAILED] entries blocked this cycle: symbol_cooldowns read failed: ${READ_FAILURE}`)
    expect(reachedAnalysis()).toBe(false)
    expect(reachedBuy()).toBe(false)
  })

  it('PIN: when the cooldown read returns the row, the same symbol is skipped before analysis and no order is sent', async () => {
    scriptCooldownRead({ data: [COOLDOWN_ROW], error: null })
    arrangeEntrySetup()

    await pump(runAgentCycle())

    expect(mockLimit).toHaveBeenCalledTimes(EXPECTED_READS)
    expect(console.log).toHaveBeenCalledWith(`[AGENT] ${SYMBOL} skipped — cooldown: STOP_LOSS`)
    expect(reachedAnalysis()).toBe(false)
    expect(reachedBuy()).toBe(false)
  })
})
