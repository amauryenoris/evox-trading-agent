import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { persistExitReasonCooldowns } from '../exit-cooldown-persistence'
import type { ExitReason } from '../types'

const mocks = vi.hoisted(() => ({ upsertSymbolCooldown: vi.fn() }))

vi.mock('../db-cooldowns', () => ({ upsertSymbolCooldown: mocks.upsertSymbolCooldown }))

const END_OF_DAY = new Date('2026-11-24T21:00:00.000Z')
const DAY_1 = new Date('2026-11-25T00:00:00.000Z')
const DAY_3 = new Date('2026-11-27T00:00:00.000Z')
const DATES = { endOfTradingDay: END_OF_DAY, nextTradingDay1: DAY_1, nextTradingDay3: DAY_3 }
const SKIPPED_TEXT = '[COOLDOWN_PERSIST_ERROR] skipped — cooldown dates unavailable this cycle'
const FAILED_TEXT = '[COOLDOWN_PERSIST_ERROR] cooldown-persistence block failed:'

type Entry = [string, ExitReason]

function persisted(symbol: string, reason: ExitReason, until: Date): string {
  return `[COOLDOWN_PERSIST] symbol=${symbol} reason=${reason} until=${until.toISOString()} source=enforceExitRules`
}

function writeFailed(symbol: string, reason: ExitReason): string {
  return `[COOLDOWN_PERSIST_FAILED] ${symbol} ${reason}`
}

function deferred() {
  let resolve!: () => void
  const promise = new Promise<boolean>((done) => { resolve = () => done(true) })
  return { promise, resolve }
}

describe('persistExitReasonCooldowns', () => {
  let log: ReturnType<typeof vi.spyOn>
  let warn: ReturnType<typeof vi.spyOn>
  let error: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    mocks.upsertSymbolCooldown.mockReset()
    mocks.upsertSymbolCooldown.mockResolvedValue(true)
    log = vi.spyOn(console, 'log').mockImplementation(() => {})
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    error = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  function run(entries: Entry[], cooldownDates: typeof DATES | null = DATES) {
    return persistExitReasonCooldowns({ cooldownDates, exitReasons: new Map(entries) })
  }

  function expectSilence() {
    expect(mocks.upsertSymbolCooldown).not.toHaveBeenCalled()
    expect(log).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
  }

  it.each<[string, Entry[], Date]>([
    ['case 1: the same-day reasons until the end of the trading day', [['S0', 'Z_SCORE_EXIT'], ['S1', 'PROFIT_TARGET'], ['S2', 'SMA5_RECLAIM']], END_OF_DAY],
    ['case 2: trailing stop and EMA failure until the next trading day', [['S3', 'TRAILING_STOP'], ['S4', 'EMA_FAILURE']], DAY_1],
    ['case 3: stop loss until the third trading day', [['S5', 'STOP_LOSS']], DAY_3],
  ])('%s', async (_label, entries, until) => {
    // Act
    await run(entries)

    // Assert
    expect(mocks.upsertSymbolCooldown.mock.calls).toEqual(entries.map(([symbol, reason]) => [symbol, reason, until]))
    expect(log.mock.calls).toEqual(entries.map(([symbol, reason]) => [persisted(symbol, reason, until)]))
    expect(error).not.toHaveBeenCalled()
  })

  it('case 4: TIME_STOP and UNKNOWN write nothing and print nothing', async () => {
    await run([['S6', 'TIME_STOP'], ['S7', 'UNKNOWN']])

    expectSilence()
  })

  it('case 5: an empty map with dates does nothing', async () => {
    await run([])

    expectSilence()
  })

  it.each<[string, Entry[]]>([
    ['case 6: with one exit', [['AAA', 'STOP_LOSS']]],
    ['case 7: with no exit', []],
  ])('without cooldown dates, %s, it writes nothing and prints the skipped error', async (_label, entries) => {
    await expect(run(entries, null)).resolves.toBeUndefined()

    expect(mocks.upsertSymbolCooldown).not.toHaveBeenCalled()
    expect(log).not.toHaveBeenCalled()
    expect(error.mock.calls).toEqual([[SKIPPED_TEXT]])
  })

  it('case 8: starts every write in map order before any log, and resolves only after the last one', async () => {
    // Arrange
    const first = deferred()
    const second = deferred()
    const third = deferred()
    mocks.upsertSymbolCooldown
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
      .mockReturnValueOnce(third.promise)
    let isResolved = false

    // Act
    const call = run([['AAA', 'STOP_LOSS'], ['BBB', 'PROFIT_TARGET'], ['CCC', 'TRAILING_STOP']]).then(() => { isResolved = true })

    // Assert
    expect(mocks.upsertSymbolCooldown.mock.calls).toEqual([
      ['AAA', 'STOP_LOSS', DAY_3],
      ['BBB', 'PROFIT_TARGET', END_OF_DAY],
      ['CCC', 'TRAILING_STOP', DAY_1],
    ])
    expect(log).not.toHaveBeenCalled()

    first.resolve()
    await first.promise
    second.resolve()
    await second.promise
    expect(log.mock.calls).toEqual([[persisted('AAA', 'STOP_LOSS', DAY_3)], [persisted('BBB', 'PROFIT_TARGET', END_OF_DAY)]])
    expect(isResolved).toBe(false)

    third.resolve()
    await call
    expect(log).toHaveBeenLastCalledWith(persisted('CCC', 'TRAILING_STOP', DAY_1))
    expect(isResolved).toBe(true)
  })

  it('case 9: a rejected write is caught while another is still pending, which logs after the call resolved', async () => {
    // Arrange
    const failure = new Error('rpc boom')
    const slow = deferred()
    mocks.upsertSymbolCooldown.mockRejectedValueOnce(failure).mockReturnValueOnce(slow.promise)

    // Act
    await expect(run([['AAA', 'STOP_LOSS'], ['BBB', 'STOP_LOSS']])).resolves.toBeUndefined()

    // Assert
    expect(error.mock.calls).toEqual([[FAILED_TEXT, failure]])
    expect(log).not.toHaveBeenCalled()

    slow.resolve()
    await slow.promise
    expect(log.mock.calls).toEqual([[persisted('BBB', 'STOP_LOSS', DAY_3)]])
  })

  it('case 10: a write that throws synchronously does not stop the next one', async () => {
    // Arrange
    const failure = new Error('sync boom')
    mocks.upsertSymbolCooldown.mockImplementationOnce(() => { throw failure })

    // Act
    await expect(run([['AAA', 'STOP_LOSS'], ['BBB', 'STOP_LOSS']])).resolves.toBeUndefined()

    // Assert
    expect(mocks.upsertSymbolCooldown.mock.calls).toEqual([['AAA', 'STOP_LOSS', DAY_3], ['BBB', 'STOP_LOSS', DAY_3]])
    expect(error.mock.calls).toEqual([[FAILED_TEXT, failure]])
    expect(log.mock.calls).toEqual([[persisted('BBB', 'STOP_LOSS', DAY_3)]])
  })

  it('case 11: leaves the input map unchanged', async () => {
    const entries: Entry[] = [['AAA', 'STOP_LOSS'], ['BBB', 'TIME_STOP']]
    const exitReasons = new Map(entries)

    await persistExitReasonCooldowns({ cooldownDates: DATES, exitReasons })

    expect(exitReasons.size).toBe(2)
    expect([...exitReasons]).toEqual(entries)
  })

  it('case 12: logs the success line only for a write that returned true and a failure line for one that returned false', async () => {
    // Arrange
    mocks.upsertSymbolCooldown.mockResolvedValueOnce(true).mockResolvedValueOnce(false)

    // Act
    await run([['AAA', 'STOP_LOSS'], ['BBB', 'TRAILING_STOP']])

    // Assert
    expect(log.mock.calls).toEqual([[persisted('AAA', 'STOP_LOSS', DAY_3)]])
    expect(error.mock.calls).toEqual([[writeFailed('BBB', 'TRAILING_STOP')]])
  })

  it('case 13: a write that returned false does not stop the others', async () => {
    // Arrange
    mocks.upsertSymbolCooldown.mockResolvedValueOnce(false)

    // Act
    await run([['AAA', 'STOP_LOSS'], ['BBB', 'PROFIT_TARGET'], ['CCC', 'TRAILING_STOP']])

    // Assert
    expect(mocks.upsertSymbolCooldown).toHaveBeenCalledTimes(3)
    expect(log.mock.calls).toEqual([[persisted('BBB', 'PROFIT_TARGET', END_OF_DAY)], [persisted('CCC', 'TRAILING_STOP', DAY_1)]])
    expect(error.mock.calls).toEqual([[writeFailed('AAA', 'STOP_LOSS')]])
  })

  it('case 14: when every write returns false there is no success line and no block error', async () => {
    // Arrange
    mocks.upsertSymbolCooldown.mockResolvedValue(false)

    // Act
    await expect(run([['AAA', 'STOP_LOSS'], ['BBB', 'TRAILING_STOP']])).resolves.toBeUndefined()

    // Assert
    expect(log).not.toHaveBeenCalled()
    expect(error.mock.calls).toEqual([[writeFailed('AAA', 'STOP_LOSS')], [writeFailed('BBB', 'TRAILING_STOP')]])
  })
})
