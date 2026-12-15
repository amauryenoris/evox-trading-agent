import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { buildCooldownSets } from '../cooldown-restore'
import type { ExitReason } from '../types'

type Row = { symbol: string; exit_reason: string; cooldown_until: string }

const UNTIL = '2026-12-16T00:00:00.000Z'

function row(symbol: string, exit_reason: string, cooldown_until = UNTIL): Row {
  return { symbol, exit_reason, cooldown_until }
}

function reasons(entries: Array<[string, ExitReason]>): Map<string, ExitReason> {
  return new Map(entries)
}

describe('buildCooldownSets', () => {
  let log: ReturnType<typeof vi.spyOn>
  let warn: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    log = vi.spyOn(console, 'log').mockImplementation(() => {})
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  const logged = () => log.mock.calls.map((call: unknown[]) => String(call[0]))

  it('1) empty exits and no rows: both containers empty and one READY line with zeros', () => {
    // Arrange / Act
    const { cooldownSymbols, cooldownReasons } = buildCooldownSets({ exitReasons: new Map(), persistentCooldowns: [] })

    // Assert
    expect(cooldownSymbols.size).toBe(0)
    expect(cooldownReasons.size).toBe(0)
    expect(logged()).toEqual(['[EXIT_COOLDOWN_READY] inMemory=0 persistent=0 restored=0 total=0'])
    expect(warn).not.toHaveBeenCalled()
  })

  it.each<ExitReason>(['Z_SCORE_EXIT', 'TRAILING_STOP', 'PROFIT_TARGET', 'STOP_LOSS', 'EMA_FAILURE', 'SMA5_RECLAIM'])(
    '2) an exit with reason %s goes into both containers',
    (reason) => {
      // Arrange / Act
      const { cooldownSymbols, cooldownReasons } = buildCooldownSets({ exitReasons: reasons([['AAA', reason]]), persistentCooldowns: [] })

      // Assert
      expect([...cooldownSymbols]).toEqual(['AAA'])
      expect(cooldownReasons.get('AAA')).toBe(reason)
      expect(logged()).toEqual(['[EXIT_COOLDOWN_READY] inMemory=1 persistent=0 restored=0 total=1'])
    }
  )

  it('3) TIME_STOP is not a cooldown but its reason is still recorded', () => {
    // Arrange / Act
    const { cooldownSymbols, cooldownReasons } = buildCooldownSets({ exitReasons: reasons([['AAA', 'TIME_STOP']]), persistentCooldowns: [] })

    // Assert
    expect(cooldownSymbols.has('AAA')).toBe(false)
    expect(cooldownReasons.get('AAA')).toBe('TIME_STOP')
    expect(logged()).toEqual(['[EXIT_COOLDOWN_READY] inMemory=0 persistent=0 restored=0 total=0'])
  })

  it('4) UNKNOWN warns once with the symbol and is not a cooldown', () => {
    // Arrange / Act
    const { cooldownSymbols, cooldownReasons } = buildCooldownSets({ exitReasons: reasons([['AAA', 'UNKNOWN']]), persistentCooldowns: [] })

    // Assert
    expect(warn).toHaveBeenCalledExactlyOnceWith('[EXIT_COOLDOWN_UNKNOWN_REASON] symbol=AAA')
    expect(cooldownSymbols.has('AAA')).toBe(false)
    expect(cooldownReasons.get('AAA')).toBe('UNKNOWN')
  })

  it('5) a persistent row for a symbol with no in-memory exit is restored and logged', () => {
    // Arrange / Act
    const { cooldownSymbols, cooldownReasons } = buildCooldownSets({
      exitReasons: new Map(),
      persistentCooldowns: [row('AAA', 'STOP_LOSS')],
    })

    // Assert
    expect([...cooldownSymbols]).toEqual(['AAA'])
    expect(cooldownReasons.get('AAA')).toBe('STOP_LOSS')
    expect(logged()).toEqual([
      '[COOLDOWN_RESTORE] symbol=AAA reason=STOP_LOSS until=2026-12-16T00:00:00.000Z',
      '[EXIT_COOLDOWN_READY] inMemory=0 persistent=1 restored=1 total=1',
    ])
  })

  it('6) a persistent row for a symbol already in memory is skipped and the in-memory reason is kept', () => {
    // Arrange / Act
    const { cooldownSymbols, cooldownReasons } = buildCooldownSets({
      exitReasons: reasons([['AAA', 'Z_SCORE_EXIT']]),
      persistentCooldowns: [row('AAA', 'STOP_LOSS')],
    })

    // Assert
    expect([...cooldownSymbols]).toEqual(['AAA'])
    expect(cooldownReasons.get('AAA')).toBe('Z_SCORE_EXIT')
    expect(logged()).toEqual([
      '[COOLDOWN_RESTORE_SKIP] symbol=AAA reason=STOP_LOSS source=in_memory',
      '[EXIT_COOLDOWN_READY] inMemory=1 persistent=1 restored=0 total=1',
    ])
  })

  it('7) the same symbol twice in the rows: the first is restored, the second is skipped', () => {
    // Arrange / Act
    const { cooldownSymbols, cooldownReasons } = buildCooldownSets({
      exitReasons: new Map(),
      persistentCooldowns: [row('AAA', 'STOP_LOSS'), row('AAA', 'TRAILING_STOP')],
    })

    // Assert
    expect([...cooldownSymbols]).toEqual(['AAA'])
    expect(cooldownReasons.get('AAA')).toBe('STOP_LOSS')
    expect(logged()).toEqual([
      '[COOLDOWN_RESTORE] symbol=AAA reason=STOP_LOSS until=2026-12-16T00:00:00.000Z',
      '[COOLDOWN_RESTORE_SKIP] symbol=AAA reason=TRAILING_STOP source=in_memory',
      '[EXIT_COOLDOWN_READY] inMemory=0 persistent=2 restored=1 total=1',
    ])
  })

  it('8) a TIME_STOP symbol with a persistent row: the row adds the cooldown and overwrites the reason', () => {
    // Arrange / Act
    const { cooldownSymbols, cooldownReasons } = buildCooldownSets({
      exitReasons: reasons([['AAA', 'TIME_STOP']]),
      persistentCooldowns: [row('AAA', 'STOP_LOSS')],
    })

    // Assert
    expect(cooldownSymbols.has('AAA')).toBe(true)
    expect(cooldownReasons.get('AAA')).toBe('STOP_LOSS')
    expect(logged()).toEqual([
      '[COOLDOWN_RESTORE] symbol=AAA reason=STOP_LOSS until=2026-12-16T00:00:00.000Z',
      '[EXIT_COOLDOWN_READY] inMemory=0 persistent=1 restored=1 total=1',
    ])
  })

  it('9) read failed (the caller passes []): only the in-memory exits remain', () => {
    // Arrange / Act
    const { cooldownSymbols } = buildCooldownSets({ exitReasons: reasons([['AAA', 'STOP_LOSS']]), persistentCooldowns: [] })

    // Assert
    expect([...cooldownSymbols]).toEqual(['AAA'])
    expect(logged()).toEqual(['[EXIT_COOLDOWN_READY] inMemory=1 persistent=0 restored=0 total=1'])
  })

  it('10) log order: the UNKNOWN warn before the restore logs, READY last', () => {
    // Arrange / Act
    buildCooldownSets({ exitReasons: reasons([['UNK', 'UNKNOWN']]), persistentCooldowns: [row('AAA', 'STOP_LOSS')] })

    // Assert
    const warnOrder = warn.mock.invocationCallOrder[0]
    const restoreOrder = log.mock.invocationCallOrder[0]
    const readyOrder = log.mock.invocationCallOrder[1]
    expect(warnOrder).toBeLessThan(restoreOrder)
    expect(restoreOrder).toBeLessThan(readyOrder)
    expect(logged()[1]).toMatch(/^\[EXIT_COOLDOWN_READY\]/)
  })

  it('11) a mixed batch: exact sets, exact reasons and exact READY counts', () => {
    // Arrange
    const exitReasons = reasons([['AAA', 'Z_SCORE_EXIT'], ['BBB', 'TIME_STOP'], ['CCC', 'UNKNOWN'], ['DDD', 'TRAILING_STOP']])
    const persistentCooldowns = [row('AAA', 'STOP_LOSS'), row('EEE', 'EMA_FAILURE'), row('BBB', 'PROFIT_TARGET')]

    // Act
    const { cooldownSymbols, cooldownReasons } = buildCooldownSets({ exitReasons, persistentCooldowns })

    // Assert
    expect([...cooldownSymbols].sort()).toEqual(['AAA', 'BBB', 'DDD', 'EEE'])
    expect(Object.fromEntries(cooldownReasons)).toEqual({
      AAA: 'Z_SCORE_EXIT',
      BBB: 'PROFIT_TARGET',
      CCC: 'UNKNOWN',
      DDD: 'TRAILING_STOP',
      EEE: 'EMA_FAILURE',
    })
    expect(logged().at(-1)).toBe('[EXIT_COOLDOWN_READY] inMemory=2 persistent=3 restored=2 total=4')
  })

  it('12) the inputs are not mutated and the returned objects are new on every call', () => {
    // Arrange
    const exitReasons = reasons([['AAA', 'STOP_LOSS']])
    const persistentCooldowns = Object.freeze([Object.freeze(row('BBB', 'STOP_LOSS'))])

    // Act
    const first = buildCooldownSets({ exitReasons, persistentCooldowns })
    const second = buildCooldownSets({ exitReasons, persistentCooldowns })

    // Assert
    expect([...exitReasons]).toEqual([['AAA', 'STOP_LOSS']])
    expect(persistentCooldowns).toEqual([row('BBB', 'STOP_LOSS')])
    expect(first.cooldownSymbols).not.toBe(second.cooldownSymbols)
    expect(first.cooldownReasons).not.toBe(second.cooldownReasons)
    expect([...first.cooldownSymbols].sort()).toEqual(['AAA', 'BBB'])
    expect([...second.cooldownSymbols].sort()).toEqual(['AAA', 'BBB'])
  })
})
