import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { getActiveCooldowns, getActiveCooldownsStrict } from '../db-cooldowns'

const { mockFrom, mockSelect, mockGt, mockLimit } = vi.hoisted(() => ({
  mockFrom: vi.fn(),
  mockSelect: vi.fn(),
  mockGt: vi.fn(),
  mockLimit: vi.fn(),
}))

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ from: mockFrom }),
}))

const ROWS = [{ symbol: 'AAA', exit_reason: 'STOP_LOSS', cooldown_until: '2026-11-09T00:00:00.000Z' }]
const FAILURE = { message: 'db failure' }

describe('PIN: getActiveCooldowns still fails open (the dashboard route relies on it; the cycle uses the strict variant since A3)', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.clearAllMocks()
    mockGt.mockReturnValue({ limit: mockLimit })
    mockSelect.mockReturnValue({ gt: mockGt })
    mockFrom.mockReturnValue({ select: mockSelect })
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('PIN: resolves to [] and does not throw when the select returns an error', async () => {
    mockLimit.mockResolvedValue({ data: null, error: FAILURE })

    await expect(getActiveCooldowns()).resolves.toEqual([])

    expect(errorSpy).toHaveBeenCalledWith('[COOLDOWN_READ_ERROR]', FAILURE.message)
  })

  it('PIN: drops the rows when the select returns rows together with an error', async () => {
    mockLimit.mockResolvedValue({ data: ROWS, error: FAILURE })

    await expect(getActiveCooldowns()).resolves.toEqual([])
  })

  it('PIN: returns the rows when the select succeeds (so the [] above is not the only outcome)', async () => {
    mockLimit.mockResolvedValue({ data: ROWS, error: null })

    await expect(getActiveCooldowns()).resolves.toEqual(ROWS)
  })
})

describe('getActiveCooldownsStrict fails closed (A3)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGt.mockReturnValue({ limit: mockLimit })
    mockSelect.mockReturnValue({ gt: mockGt })
    mockFrom.mockReturnValue({ select: mockSelect })
  })

  it('throws an error that carries the database message when the select returns an error', async () => {
    mockLimit.mockResolvedValue({ data: null, error: FAILURE })

    await expect(getActiveCooldownsStrict()).rejects.toThrow(`symbol_cooldowns read failed: ${FAILURE.message}`)
  })

  it('throws even when rows arrive together with an error', async () => {
    mockLimit.mockResolvedValue({ data: ROWS, error: FAILURE })

    await expect(getActiveCooldownsStrict()).rejects.toThrow('symbol_cooldowns read failed')
  })

  it('returns the rows when the select succeeds', async () => {
    mockLimit.mockResolvedValue({ data: ROWS, error: null })

    await expect(getActiveCooldownsStrict()).resolves.toEqual(ROWS)
  })

  it('returns [] when the select succeeds with no rows', async () => {
    mockLimit.mockResolvedValue({ data: null, error: null })

    await expect(getActiveCooldownsStrict()).resolves.toEqual([])
  })
})
