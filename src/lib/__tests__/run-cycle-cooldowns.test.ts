import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { ExitReason } from '../types'

const { mockExitRules, mockNextTradingDay, mockUpsert } = vi.hoisted(() => ({
  mockExitRules: vi.fn(),
  mockNextTradingDay: vi.fn(),
  mockUpsert: vi.fn(),
}))

vi.mock('../claude-agent', () => ({ enforceExitRules: mockExitRules }))
vi.mock('../alpaca', () => ({
  getClock: async () => ({ is_open: true }),
  getAccount: async () => ({}),
  getPositions: async () => [{ symbol: 'AAA' }],
  getBars: async () => [],
  getNextTradingDay: mockNextTradingDay,
}))
vi.mock('../indicators', () => ({ calculateAllIndicators: () => null }))
vi.mock('../db', () => ({ getOpenPositionContexts: async () => [] }))
vi.mock('../db-cooldowns', () => ({ upsertSymbolCooldown: mockUpsert }))

import { runExitOnly } from '../run-cycle'

const NOW = new Date('2026-11-24T19:55:00.000Z')
const END_OF_DAY = new Date('2026-11-24T21:00:00.000Z')
const NEXT_DAY_1 = new Date('2026-11-25T00:00:00.000Z')
const NEXT_DAY_3 = new Date('2026-11-27T00:00:00.000Z')
const COMPLETE = '[EXIT-ONLY] Complete'

function sweepCloses(...exits: [string, ExitReason][]): void {
  mockExitRules.mockResolvedValue({ decisions: [], exitReasons: new Map(exits) })
}

describe('runExitOnly — exit-reason cooldowns', () => {
  let logSpy: ReturnType<typeof vi.spyOn>
  let errorSpy: ReturnType<typeof vi.spyOn>
  const logged = () => logSpy.mock.calls.map((call: unknown[]) => call[0])

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    mockExitRules.mockReset()
    mockUpsert.mockReset().mockResolvedValue(true)
    mockNextTradingDay.mockReset()
    mockNextTradingDay.mockImplementation(async (_from: Date, days: number) =>
      days === 1 ? NEXT_DAY_1 : NEXT_DAY_3
    )
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('writes one cooldown per exit reason with its end date', async () => {
    sweepCloses(['AAA', 'Z_SCORE_EXIT'], ['BBB', 'TRAILING_STOP'])

    await runExitOnly()

    expect(mockUpsert.mock.calls).toEqual([
      ['AAA', 'Z_SCORE_EXIT', END_OF_DAY],
      ['BBB', 'TRAILING_STOP', NEXT_DAY_1],
    ])
    expect(logged()).toContain(
      `[COOLDOWN_PERSIST] symbol=AAA reason=Z_SCORE_EXIT until=${END_OF_DAY.toISOString()} source=enforceExitRules`
    )
    expect(logged()).toContain(
      `[COOLDOWN_PERSIST] symbol=BBB reason=TRAILING_STOP until=${NEXT_DAY_1.toISOString()} source=enforceExitRules`
    )
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('logs the failure line, not the success line, and still completes when a cooldown write returns false', async () => {
    mockUpsert.mockResolvedValue(false)
    sweepCloses(['AAA', 'Z_SCORE_EXIT'], ['BBB', 'TRAILING_STOP'])

    await runExitOnly()

    expect(errorSpy.mock.calls).toEqual([
      ['[COOLDOWN_PERSIST_FAILED] AAA Z_SCORE_EXIT'],
      ['[COOLDOWN_PERSIST_FAILED] BBB TRAILING_STOP'],
    ])
    expect(logged().some((line: unknown) => String(line).startsWith('[COOLDOWN_PERSIST]'))).toBe(false)
    expect(logged()).toContain(COMPLETE)
  })

  it('writes nothing for TIME_STOP and UNKNOWN', async () => {
    sweepCloses(['AAA', 'TIME_STOP'], ['BBB', 'UNKNOWN'])

    await runExitOnly()

    expect(mockUpsert).not.toHaveBeenCalled()
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('does not touch the calendar or the cooldowns when nothing was closed', async () => {
    sweepCloses()

    await runExitOnly()

    expect(mockNextTradingDay).not.toHaveBeenCalled()
    expect(mockUpsert).not.toHaveBeenCalled()
    expect(errorSpy).not.toHaveBeenCalled()
    expect(logged()).toContain(COMPLETE)
  })

  it('logs both errors, writes nothing and still completes when the calendar fails', async () => {
    const failure = new Error('calendar down')
    mockNextTradingDay.mockRejectedValue(failure)
    sweepCloses(['AAA', 'Z_SCORE_EXIT'])

    await runExitOnly()

    expect(errorSpy.mock.calls).toEqual([
      ['[COOLDOWN_DATES_ERROR]', failure],
      ['[COOLDOWN_PERSIST_ERROR] skipped — cooldown dates unavailable this cycle'],
    ])
    expect(mockUpsert).not.toHaveBeenCalled()
    expect(logged()).toContain(COMPLETE)
  })

  it('does not complete until the cooldown write has finished', async () => {
    let finishWrite = () => {}
    mockUpsert.mockReturnValue(new Promise<boolean>((resolve) => { finishWrite = () => resolve(true) }))
    sweepCloses(['AAA', 'Z_SCORE_EXIT'])

    const run = runExitOnly()
    await vi.advanceTimersByTimeAsync(0)

    expect(mockUpsert).toHaveBeenCalledTimes(1)
    expect(logged()).not.toContain(COMPLETE)
    finishWrite()
    await run
    expect(logged()).toContain(COMPLETE)
  })
})
