import { computeCooldownUntil } from './exit-cooldown'
import { upsertSymbolCooldown } from './db-cooldowns'
import type { ExitReason } from './types'

export async function persistExitReasonCooldowns({
  cooldownDates,
  exitReasons,
}: {
  cooldownDates: { endOfTradingDay: Date; nextTradingDay1: Date; nextTradingDay3: Date } | null
  exitReasons: ReadonlyMap<string, ExitReason>
}): Promise<void> {
  try {
    if (cooldownDates !== null) {
      const { endOfTradingDay, nextTradingDay1, nextTradingDay3 } = cooldownDates
      await Promise.all(
        [...exitReasons.entries()].map(async ([symbol, reason]) => {
          const cooldownUntil = computeCooldownUntil(
            reason,
            endOfTradingDay,
            nextTradingDay1,
            nextTradingDay3
          )
          if (cooldownUntil !== null) {
            const isPersisted = await upsertSymbolCooldown(symbol, reason, cooldownUntil)
            if (!isPersisted) {
              console.error(`[COOLDOWN_PERSIST_FAILED] ${symbol} ${reason}`)
              return
            }
            console.log(
              `[COOLDOWN_PERSIST] symbol=${symbol}` +
              ` reason=${reason}` +
              ` until=${cooldownUntil.toISOString()}` +
              ` source=enforceExitRules`
            )
          }
        })
      )
    } else {
      console.error('[COOLDOWN_PERSIST_ERROR] skipped — cooldown dates unavailable this cycle')
    }
  } catch (err) {
    console.error('[COOLDOWN_PERSIST_ERROR] cooldown-persistence block failed:', err)
  }
}
