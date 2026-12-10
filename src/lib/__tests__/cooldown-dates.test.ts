import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const { mockNextTradingDay } = vi.hoisted(() => ({ mockNextTradingDay: vi.fn() }))

vi.mock('../alpaca', () => ({ getNextTradingDay: mockNextTradingDay }))

import { computeCooldownDates } from '../cooldown-dates'

const BEFORE_CLOSE = new Date('2026-11-24T19:55:00.000Z')
const AT_CLOSE = new Date('2026-11-24T21:00:00.000Z')
const NEXT_DAY_1 = new Date('2026-11-25T00:00:00.000Z')
const NEXT_DAY_3 = new Date('2026-11-27T00:00:00.000Z')

describe('computeCooldownDates', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(BEFORE_CLOSE)
    mockNextTradingDay.mockReset()
    mockNextTradingDay.mockImplementation(async (_from: Date, days: number) =>
      days === 1 ? NEXT_DAY_1 : NEXT_DAY_3
    )
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('returns the three dates, ending the trading day at 21:00 UTC', async () => {
    const dates = await computeCooldownDates()

    expect(dates).toEqual({
      endOfTradingDay: AT_CLOSE,
      nextTradingDay1: NEXT_DAY_1,
      nextTradingDay3: NEXT_DAY_3,
    })
    expect(mockNextTradingDay.mock.calls).toEqual([[BEFORE_CLOSE, 1], [BEFORE_CLOSE, 3]])
  })

  it('ends the trading day on the next trading day from 21:00 UTC on', async () => {
    vi.setSystemTime(AT_CLOSE)

    const dates = await computeCooldownDates()

    expect(dates?.endOfTradingDay).toEqual(NEXT_DAY_1)
  })

  it('logs the error and returns null when the calendar fails', async () => {
    const failure = new Error('calendar down')
    mockNextTradingDay.mockRejectedValue(failure)
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const dates = await computeCooldownDates()

    expect(dates).toBeNull()
    expect(errorSpy.mock.calls).toEqual([['[COOLDOWN_DATES_ERROR]', failure]])
  })
})
