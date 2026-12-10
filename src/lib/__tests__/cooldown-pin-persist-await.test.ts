import { describe, it, expect, vi } from 'vitest'
import { pump, installHarness, world } from './support/claude-agent/harness'
import { runAgentCycle } from '../claude-agent'

const { mockPersist } = vi.hoisted(() => ({ mockPersist: vi.fn() }))
vi.mock('../exit-cooldown-persistence', () => ({ persistExitReasonCooldowns: mockPersist }))

installHarness()

const TIMER_STEP_MS = 2000
const SETTLE_ROUNDS = 20
const calledFn = (fn: string) => world.calls.some((call) => call.fn === fn)

async function letTheCycleRun(): Promise<void> {
  for (let round = 0; round < SETTLE_ROUNDS; round++) await vi.advanceTimersByTimeAsync(TIMER_STEP_MS)
}

describe('PIN: runAgentCycle waits for the exit cooldown writes (F1, claude-agent.ts:328)', () => {
  it('PIN: does not read the active cooldowns until the persist call has settled', async () => {
    world.reset({ watchlist: [], contexts: [], positions: [], marketOpen: true })
    let finishPersist = () => {}
    mockPersist.mockReturnValue(new Promise<void>((resolve) => { finishPersist = () => resolve() }))

    const run = runAgentCycle()
    await letTheCycleRun()

    expect(mockPersist).toHaveBeenCalledTimes(1)
    expect(calledFn('cooldown.getActive')).toBe(false)
    finishPersist()
    await pump(run)
    expect(calledFn('cooldown.getActive')).toBe(true)
  })

  // claude-agent.ts:328 has no try/catch around the call (the real function catches its own errors, so this only
  // happens if it is replaced): today the rejection ends the cycle, nothing else runs and the agent log is not written.
  it('PIN: a rejected persist call ends the cycle with that error and nothing after it runs', async () => {
    world.reset({ watchlist: [], contexts: [], positions: [], marketOpen: true })
    const failure = new Error('persist failed')
    mockPersist.mockRejectedValue(failure)

    const run = runAgentCycle()
    const outcome = expect(run).rejects.toBe(failure)
    await letTheCycleRun()
    await outcome

    expect(calledFn('cooldown.getActive')).toBe(false)
    expect(calledFn('agentLog.append')).toBe(false)
  })
})
