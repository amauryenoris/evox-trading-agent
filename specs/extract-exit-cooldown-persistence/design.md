# Design — CHANGE move-11: extract the exit-reason cooldown persistence from runAgentCycle (pure move, no behaviour change)

## Architecture Decision

Move 11 of the `claude-agent.ts` split. After the exit rules run (step 4e), `runAgentCycle` writes one re-entry cooldown for each position they closed, using the trading-day dates computed earlier in the cycle ("Fase 2b"). That statement is a single `try/catch` that reads two outer variables, `cooldownDates` and `exitReasons`, and assigns none. It becomes the body of one exported function, `persistExitReasonCooldowns`, in `src/lib/exit-cooldown-persistence.ts`, which receives both as an object whose property names equal the variable names, so the statement is copied byte for byte and only the imports, the signature and the closing brace are new. The two comment lines above the statement stay in `runAgentCycle` (D-1, option A): they describe the step and refer to the dates "hoisted earlier in the cycle", which only makes sense there. `claude-agent.ts` imports the function back; nothing else imports it, so there is no re-export.

## What moves (HEAD `531bc11`)

| Item | Lines | Becomes |
|------|-------|---------|
| `// Write persistent cooldowns — Fase 2b` and the line after it | `:326-327` | stay |
| `try {` … closing `}` of the `catch` | `:328-355` (28 lines) | the body of `persistExitReasonCooldowns`, copied unchanged |
| Blank line and step 5 | `:356-357` | stay |

## Data Flow

1. `runAgentCycle` computes `cooldownDates` (`:221-235`; null if `getNextTradingDay` fails).
2. The async IIFE of step 4e yields `exitReasons` from `enforceExitRules`, or an empty map if it throws (`:316-324`).
3. `await persistExitReasonCooldowns({ cooldownDates, exitReasons })`: one write per symbol whose reason maps to a date, all started together.
4. The cycle continues with `detectClosedPositions`, then `getActiveCooldowns()` (`:376`) reads those rows back for the ghost-close handler, and again at `:444` for the cooldown restore.

## Dependency audit

| Name | Source today | In the new module |
|------|--------------|-------------------|
| `cooldownDates` (`let`, `:221`, assigned once at `:231`) | outer variable | property of the parameter object |
| `exitReasons` (`const`, `:316`; checker type `ReadonlyMap<string, ExitReason>`) | outer variable | property of the parameter object |
| `computeCooldownUntil` | `./exit-cooldown` (`:39`) | import |
| `upsertSymbolCooldown` | `./db-cooldowns` (`:54`) | import |
| `ExitReason` (signature only) | `./types` | `import type` |
| `Promise`, `console` | globals | none |

No import cycle: `exit-cooldown`, `db-cooldowns` and `types` do not import `claude-agent.ts`. `Map<string, ExitReason>` would not type-check (`types.ts:461-464` declares `ReadonlyMap`).

## Module shape (PART B)

```ts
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
  // claude-agent.ts:328-355, byte for byte
}
```

## Edits to claude-agent.ts (PART B, and only these)

1. Replace `:328-355` with `  await persistExitReasonCooldowns({ cooldownDates, exitReasons })`.
2. Add `import { persistExitReasonCooldowns } from './exit-cooldown-persistence'` after the `./ghost-close` import (`:28`).
3. Delete `import { computeCooldownUntil } from './exit-cooldown'` (`:39`).
4. `:54` becomes `import { getActiveCooldowns, cleanExpiredCooldowns } from './db-cooldowns'`.

Size: 1484 − 28 + 1 (call) + 1 (import) − 1 (own-line import) = 1457. The step 0 dry run in memory gave 1457 lines, `tsc` clean and ESLint warnings at `:76`, `:696`, `:1110`.

## Observation (done before any expected value)

Method: a disposable Vitest file outside the repo wrapped the saved HEAD text of `:328-355` (checked to be included verbatim) in a local async function, with the real `computeCooldownUntil`, a `vi.fn` as `upsertSymbolCooldown` and spies on `console.log`, `warn` and `error` that recorded one ordered event list. Dates: end of day `2026-11-24T21:00:00.000Z` (EOD), next trading day 1 `2026-11-25T00:00:00.000Z` (D1), third `2026-11-27T00:00:00.000Z` (D3). Deferred promises, no timers. "returned" is the moment the caller gets the promise back. `PERSIST(S, R, U)` stands for the exact line `[COOLDOWN_PERSIST] symbol=S reason=R until=U source=enforceExitRules`. No case called `console.warn`. The disposable folder was deleted.

| Case | Input | Observed, in order |
|------|-------|--------------------|
| 1 | S0 `Z_SCORE_EXIT`, S1 `PROFIT_TARGET`, S2 `SMA5_RECLAIM` | `upsert(S0, Z_SCORE_EXIT, EOD)`, `upsert(S1, PROFIT_TARGET, EOD)`, `upsert(S2, SMA5_RECLAIM, EOD)`; returned; `PERSIST` for S0, S1, S2; resolved |
| 2 | S3 `TRAILING_STOP`, S4 `EMA_FAILURE` | `upsert(S3, …, D1)`, `upsert(S4, …, D1)`; returned; `PERSIST` S3, S4; resolved |
| 3 | S5 `STOP_LOSS` | `upsert(S5, STOP_LOSS, D3)`; returned; `PERSIST` S5; resolved |
| 4 | S6 `TIME_STOP`, S7 `UNKNOWN` | returned; resolved. No write, no console line |
| 5 | empty map, dates present | returned; resolved. No write, no console line |
| 6 | dates null, AAA `STOP_LOSS` | `console.error('[COOLDOWN_PERSIST_ERROR] skipped — cooldown dates unavailable this cycle')`; returned; resolved. No write |
| 7 | dates null, empty map | the same as case 6 |
| 8 | AAA `STOP_LOSS`, BBB `PROFIT_TARGET`, CCC `TRAILING_STOP`; deferred writes | `upsert` AAA (D3), BBB (EOD), CCC (D1); returned; resolve AAA → `PERSIST` AAA; resolve BBB → `PERSIST` BBB; resolve CCC → `PERSIST` CCC; resolved (only after the last write) |
| 9 | AAA, BBB `STOP_LOSS`; AAA rejects `rpc boom`, BBB deferred | both writes started; returned; `console.error('[COOLDOWN_PERSIST_ERROR] cooldown-persistence block failed:', Error('rpc boom'))`; resolved; then BBB resolves → `PERSIST` BBB |
| 10 | AAA, BBB `STOP_LOSS`; AAA throws `sync boom` synchronously | both writes started; returned; `PERSIST` BBB; the "block failed" line with `Error('sync boom')`; resolved |
| 11 | AAA `STOP_LOSS`, BBB `TIME_STOP` | the map has the same entries and size after the call (also true in cases 1 to 10) |

All values equal the step 0 report (section 8, cases 1 to 11, and section 5, "If it throws").

## Tests (new)

`src/lib/__tests__/exit-cooldown-persistence.test.ts` (LF), written before the module. Hoisted `vi.mock` of `../db-cooldowns` only; `computeCooldownUntil` stays real; console spies restored in `afterEach`; deferred promises, no timers. One `it` or `it.each` row per case. Case 8 also asserts that the call has not resolved while one write is pending, which pins the `await` that keeps the writes ahead of the `getActiveCooldowns()` read.

## Registration (PART B)

| File | EOL | Edit |
|------|-----|------|
| `vitest.config.ts` (`:19`) | LF | append `'src/lib/exit-cooldown-persistence.ts'` after `'src/lib/ghost-close.ts'` |
| `.github/workflows/pr-review.yml` | LF | `"src/lib/exit-cooldown-persistence.ts"` after `"src/lib/ghost-close.ts"` (`:91`), no comma |
| `CLAUDE.md` | CRLF | File Structure row after `:95`; "Confirm with Amaury" row after `:240`; parenthetical of `:87` |

Row text (both tables): "Writes the re-entry cooldown for every position the exit rules closed — an error can let a just-sold symbol be bought again". `:87` parenthetical: "(pure helpers used by the exit and cooldown modules)".

## Mutation check (PART B, proposed)

In a copy outside the repo, one at a time, running the new test only: invert `cooldownDates !== null`; invert `cooldownUntil !== null`; swap the date arguments of `computeCooldownUntil`; drop the `await` of `Promise.all`; change each of the three console texts.

## Alternatives Considered

| Option | Pros | Cons | Decision |
|--------|------|------|---------|
| Move `:328-355`, comments stay (D-1 A) | The step description stays at the call site; no comment pointing outside the module | The module has no header comment | Chosen |
| Move `:326-355` (D-1 B) | Two fewer lines in `claude-agent.ts` | The comment refers to a variable of `runAgentCycle` | Rejected |
| Put the function in `exit-cooldown.ts` | No new file | Adds database I/O to a module of pure helpers | Rejected |
| Positional parameters | Shorter call | Differs from the series pattern | Rejected |

## Impact on Existing Files

| File | Change Type | Description |
|------|------------|-------------|
| `src/lib/exit-cooldown-persistence.ts` | CREATE (PART B) | The moved statement inside one exported function |
| `src/lib/__tests__/exit-cooldown-persistence.test.ts` | CREATE (PART A) | Direct tests |
| `src/lib/claude-agent.ts` | MODIFY (PART B) | One statement replaced by a call; import changes; CRLF |
| `vitest.config.ts`, `pr-review.yml`, `CLAUDE.md` | MODIFY (PART B) | Registration |

Not touched: goldens, existing tests, every other production file, `SDD.md`, `.claude/`, the other spec folders.

## Risks

- Live-capital path: a lost or misdated write lets a just-sold symbol be bought again. Mitigation: byte comparison and the direct tests, since the goldens mask the dates and ignore the console.
- Order: the call must stay awaited before `:376`. Mitigation: same position; case 8.
- The extracted `await` adds one microtask tick, including on the null-dates path. No other work of the cycle is in flight there, so no observable effect is expected (inference).

## Pending observations (to be listed in `review.md`, not fixed)

- `upsertSymbolCooldown` resolves when the RPC returns an error (`db-cooldowns.ts:21-23`), so `[COOLDOWN_PERSIST]` is printed for a row that was not written (from reading).
- One rejected write ends the wait for all of them; the others finish after the cycle has moved on (case 9).
- With `cooldownDates` null the error line is printed even with no exit to persist (case 7).
- `exitReasons` cannot hold `STOP_LOSS` in a real cycle, because `toExitReason` never returns it.
- The goldens mask the cooldown dates and record no console output.
- `cooldown-stop-loss-ghost-close.test.ts:256-301` replicates this guard and cites stale line numbers.
- The comment at `:218-220` mentions a "cooldown-write block below" that becomes a call.

## Protected Zone Impact

⚠️ `src/lib/claude-agent.ts` is edited in PART B (FR-17 to FR-23). PART A touches no Protected Zone file.

## Database Changes

None.

## Open Questions

- **Q-1 (authorization):** the Protected Zone and registration authorization appeared in the first, cut copy of the move-11 request; PART A does not repeat it. PART B should state it.
- **Q-2 (D-2):** that same cut copy said D-2 = yes (fix `CLAUDE.md:87`); PART A lists D-1 and the type only. FR-28 assumes yes. Confirm in PART B.
