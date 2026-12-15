import type { ExitReason } from './types'

const COOLDOWN_UNKNOWN_EXIT_REASON = false
// Set true to also cooldown symbols with unmapped exit reasons.
// Default false to avoid blocking valid re-entries from unknown exits.

export function buildCooldownSets({ exitReasons, persistentCooldowns }: {
  exitReasons: ReadonlyMap<string, ExitReason>
  persistentCooldowns: ReadonlyArray<{ symbol: string; exit_reason: string; cooldown_until: string }>
}): { cooldownSymbols: Set<string>; cooldownReasons: Map<string, ExitReason> } {
  const cooldownSymbols = new Set<string>()
  const cooldownReasons = new Map<string, ExitReason>()

  for (const [symbol, reason] of exitReasons.entries()) {
    cooldownReasons.set(symbol, reason)
    if (reason === 'UNKNOWN') {
      console.warn(`[EXIT_COOLDOWN_UNKNOWN_REASON] symbol=${symbol}`)
      if (COOLDOWN_UNKNOWN_EXIT_REASON) {
        cooldownSymbols.add(symbol)
      }
      continue
    }
    if (reason !== 'TIME_STOP') {
      cooldownSymbols.add(symbol)
    }
  }
  // TIME_STOP → no cooldown (thesis expired naturally)
  // UNKNOWN → warn; cooldown only if COOLDOWN_UNKNOWN_EXIT_REASON=true

  const inMemoryCooldownCount = cooldownSymbols.size
  let restoredCount = 0

  for (const row of persistentCooldowns) {
    if (cooldownSymbols.has(row.symbol)) {
      console.log(
        `[COOLDOWN_RESTORE_SKIP] symbol=${row.symbol}` +
        ` reason=${row.exit_reason}` +
        ` source=in_memory`
      )
    } else {
      cooldownSymbols.add(row.symbol)
      cooldownReasons.set(row.symbol, row.exit_reason as ExitReason)
      restoredCount++
      console.log(
        `[COOLDOWN_RESTORE] symbol=${row.symbol}` +
        ` reason=${row.exit_reason}` +
        ` until=${row.cooldown_until}`
      )
    }
  }

  console.log(
    `[EXIT_COOLDOWN_READY]` +
    ` inMemory=${inMemoryCooldownCount}` +
    ` persistent=${persistentCooldowns.length}` +
    ` restored=${restoredCount}` +
    ` total=${cooldownSymbols.size}`
  )

  return { cooldownSymbols, cooldownReasons }
}
