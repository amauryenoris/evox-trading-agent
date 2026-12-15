# STEP 0 — move #12: extract block B16 (cooldown sets) from `runAgentCycle`

Read only. Written by the same session that will probably do the CHANGE, so it is not a fresh pair of eyes. Everything below was read from the current `src/lib/claude-agent.ts` (HEAD `1aa1158`); the line numbers of `mutation-report.md` are stale and are matched here by content.

## 0. Baseline

| Check | Result |
|-------|--------|
| HEAD | `1aa1158` (A5). Uncommitted: `specs/docs-5-selector-criteria/tasks.md` and `specs/extract-exit-rules/review.md` modified, `specs/thin-run-agent-cycle/` untracked. None touches `claude-agent.ts` or its tests, so I continued |
| `specs/thin-run-agent-cycle/mutation-report.md` | exists; B16 at its block map row and mutants M031-M034 |
| `tsc --noEmit` | 0 |
| Characterization x3 | 87/87, 87/87, 87/87 |
| Suite | 1357 in 91 files |
| ESLint `claude-agent.ts` | 3 warnings at `:76`, `:717`, `:1131` (same as the A5 review) |

## 1. Boundaries of B16 in the current file

The report's B16 is "cooldown set build + persistent restore + READY log" (old `:425-471`, with the two containers declared just before at old `:422-423`). The current code still matches that description.

- **First line, `claude-agent.ts:406`:** `  const cooldownSymbols = new Set<string>()`
- **Containers:** `:406` and `:407` (`const cooldownReasons = new Map<string, ExitReason>()`)
- **In-memory loop:** `:409-421`, then the comments `:422-423`
- **Counters:** `:425-426`
- **Persistent read + restore loop:** `:428-451`
- **Last line, `:459`:** `  )` (closes the `[EXIT_COOLDOWN_READY]` `console.log` that starts at `:453`)
- **Line before:** `:405` is the end of "NOTE 2" comment (`  // execution confirmation. A rejected Alpaca SELL may still create` / `  // cooldown state.`); `:395-405` are comments, and `:393` is `const closedThisCycle = ...`
- **Lines after:** `:460` blank, `:461` `let trendPullbackBlockedMacd = 0`
- **Constant that moves with it:** `COOLDOWN_UNKNOWN_EXIT_REASON`, `:81`, with its two comment lines `:82-83`; used only at `:413`

Verbatim first and last lines are the two quoted above. The mutation report's old numbers map to: M031 `:427` -> `:411`, M032 `:429` -> `:413`, M033 `:434` -> `:418`, M034 `:446` -> `:435`, and the old `:486/:492-493` read -> `:475/:487`.

## 2. Inputs and outputs

**Reads (inputs):**

| Name | Type | Defined |
|------|------|---------|
| `exitReasons` | `ReadonlyMap<string, ExitReason>` (from `enforceExitRules`, `types.ts:463`; empty `Map` when the call throws) | `:316`, `:322` |
| `COOLDOWN_UNKNOWN_EXIT_REASON` | `false` (module const) | `:81` |
| `getActiveCooldownsStrict` | `() => Promise<Array<{symbol; exit_reason: string; cooldown_until: string}>>` (`db-cooldowns.ts:48`) | import `:54` |
| `failCooldownRead` | `(err: unknown) => void` (A3 closure that sets the flag and logs `[COOLDOWN_READ_FAILED]`) | `:350` |

**Outputs used after the block:**

| Name | Used at |
|------|---------|
| `cooldownSymbols: Set<string>` | `:487` only (`cooldownSymbols.has(symbol)`) |
| `cooldownReasons: Map<string, ExitReason>` | `:487` only (`cooldownReasons.get(symbol) ?? 'UNKNOWN'`) |

Nothing else reads them (grep over `src/` outside tests finds no other use). Both are mutated in place inside the block.

**Dead or log-only values:**
- `inMemoryCooldownCount` (`:425`), `restoredCount` (`:426`) and `persistentCooldowns` (`:428`) are used only by the `[EXIT_COOLDOWN_READY]` log (`:455-458`) and the loop. They do not outlive the block.
- `cooldownReasons.set(symbol, reason)` at `:410` also runs for `TIME_STOP` and (flag off) `UNKNOWN` symbols, which are never in `cooldownSymbols`, so those map entries are never read (dead writes).
- The `?? 'UNKNOWN'` fallback at `:487` is never evaluated: every `cooldownSymbols.add` is preceded or accompanied by a `cooldownReasons.set` (`:410`, `:443`). This is mutation-report M037 (survives by coverage); it stays in `claude-agent.ts`.
- `row.exit_reason as ExitReason` (`:443`) is an unchecked cast of a DB string.

## 3. Side effects and the parameter object

Side effects inside the block:
- `console.warn('[EXIT_COOLDOWN_UNKNOWN_REASON] symbol=...')` (`:412`), once per UNKNOWN reason.
- `console.log('[COOLDOWN_RESTORE_SKIP] ...')` (`:436-440`), `console.log('[COOLDOWN_RESTORE] ...')` (`:445-449`), `console.log('[EXIT_COOLDOWN_READY] ...')` (`:453-459`).
- One `await getActiveCooldownsStrict()` (`:430`) inside `try/catch` that calls `failCooldownRead` (`:432`). This is the only DB call and the only await.

Without the read, the rest of the block is pure apart from the console calls, so only the read needs to stay behind. The extracted function would be synchronous if it receives the rows:

```ts
buildCooldownSets(input: {
  exitReasons: ReadonlyMap<string, ExitReason>
  persistentCooldowns: ReadonlyArray<{ symbol: string; exit_reason: string; cooldown_until: string }>
}): { cooldownSymbols: Set<string>; cooldownReasons: Map<string, ExitReason> }
```

Inline type, no new exported type. `COOLDOWN_UNKNOWN_EXIT_REASON` moves with it (it has no other user).

## 4. Interaction with A3 (fail-closed)

- The block contains the **second** of the two cooldown reads (`:430`); the first (`:357`, feeds `existingCooldowns` for ghost-close) is outside B16.
- If the read at `:430` throws, `failCooldownRead` sets `isCooldownReadFailed` (`:351`) and logs once, `persistentCooldowns` stays `[]`, and **the block still runs**: the in-memory loop runs, no restore, and `[EXIT_COOLDOWN_READY] ... persistent=0 restored=0` is logged.
- The flag acts later, at `:480-483`, inside the watchlist loop and before `:485-493`, so on a failed read every symbol is skipped before `cooldownSymbols` is consulted. The sets are irrelevant in that cycle.
- The extracted function would receive `persistentCooldowns: []` in that case. The try/catch and `failCooldownRead` stay in `claude-agent.ts`, so A3 is untouched and the pin tests (`cooldown-fail-closed.test.ts`) keep exercising the real path.

## 5. Interaction with the exit cooldowns

- `persistExitReasonCooldowns({ cooldownDates, exitReasons })` runs earlier at `:328` and is awaited. It writes rows for exit reasons except `TIME_STOP` and `UNKNOWN`. B16 does not use `cooldownDates`.
- The read at `:430` then normally returns those fresh rows. Each symbol with a written row is already in `cooldownSymbols` (in-memory loop), so it logs `[COOLDOWN_RESTORE_SKIP] ... source=in_memory`, not `[COOLDOWN_RESTORE]`. If the write failed (A4/A5 `false`), the row is absent and only the in-memory entry exists.
- **No effect inside the same cycle.** `exitReasons` is filled only at `exit-rules.ts:330`, for `position.symbol` of the `positions` array, and `openPositionSymbols` (`:168`) is built from the same `positions` at the start of the cycle. The watchlist loop skips those symbols at `:475` before `:487`. So the in-memory set built from this cycle's exits never changes a decision; only the persisted row (read by the next cycle) matters. This confirms the pending-list note in the mutation report.

## 6. Mutants inside B16

| ID | Current line | Mutation | Result | Killed by |
|----|--------------|----------|--------|-----------|
| M031 | `:411` | `reason === 'UNKNOWN'` -> `!==` | KILLED | characterization `(am)` (the `[EXIT_COOLDOWN_UNKNOWN_REASON]` warn and no upsert) |
| M032 | `:413` | `if (COOLDOWN_UNKNOWN_EXIT_REASON)` -> `if (!...)` | EQUIVALENT | none through `runAgentCycle` |
| M033 | `:418` | `reason !== 'TIME_STOP'` -> `===` | EQUIVALENT | none through `runAgentCycle` |
| M034 | `:435` | `if (cooldownSymbols.has(row.symbol))` -> `if (!...)` | KILLED | characterization `(t)` (a persistent cooldown skips the symbol) |

Totals match the block map: 4 mutants, 2 killed, 0 survived, 2 equivalent, 0 by coverage. M032 and M033 are equivalent only because of section 5 (the sets for exit symbols never reach `:487`); a unit test on the extracted function that asserts the returned sets would kill both. M037 (B18, `?? 'UNKNOWN'`) is outside B16 and would stay outside.

## 7. Existing tests that touch this logic

| Test | What it does | Change needed |
|------|--------------|---------------|
| `claude-agent.characterization.test.ts` `(t)` `:367`, `(am)` `:914` | run the real cycle; `(am)` asserts the warn; goldens record only mock calls (`cooldown.getActive` x2 per cycle), not console output | none, as long as both reads keep their order and count |
| `cooldown-gate-fase-1b.test.ts` (CRLF, 211) | a **replica** of the in-memory build and the skip-reason ternary | none; could be repointed to the real function later |
| `cooldown-merge-fase-2b-c.test.ts` (CRLF, 201) | a **replica** of the restore loop (`mergePersistentCooldowns`) | none; could be repointed later |
| `cooldown-stop-loss-ghost-close.test.ts` (LF, 534) | a replica of the build plus ghost-close tests | none |
| `cooldown-fail-closed.test.ts`, `cooldown-pin-*.test.ts` | the A2/A3 read-failure behavior through the real cycle | none |
| `support/claude-agent/world.ts:250-251` | the `getActiveCooldowns*` doubles, one recorded call each | none |

None of the replicas imports `claude-agent.ts`, so they keep passing. They are the reason the unit coverage of B16 is currently only "by replica".

## 8. Proposed test plan for `src/lib/__tests__/cooldown-restore.test.ts`

Inputs written as `(exitReasons, rows)`; `NOW` rows use `cooldown_until` ISO strings; the function does not filter by date (the DB query already did), so "expired" rows are a caller concern and are not passed in.

| # | Input | Expected |
|---|-------|----------|
| 1 | empty map, `[]` | both containers empty; one log `[EXIT_COOLDOWN_READY] inMemory=0 persistent=0 restored=0 total=0` |
| 2 | `Z_SCORE_EXIT`, `TRAILING_STOP`, `PROFIT_TARGET`, `STOP_LOSS`, `EMA_FAILURE`, `SMA5_RECLAIM` (one symbol each) | each symbol in `cooldownSymbols` and in `cooldownReasons` with its reason |
| 3 | `TIME_STOP` | symbol not in `cooldownSymbols`; present in `cooldownReasons` (dead write, pinned) |
| 4 | `UNKNOWN` | symbol not in `cooldownSymbols`; `console.warn('[EXIT_COOLDOWN_UNKNOWN_REASON] symbol=X')` once; in `cooldownReasons` (kills M031, M032) |
| 5 | one row `AAA`, `STOP_LOSS`, until `2026-12-16T00:00:00.000Z`, no in-memory | `AAA` added with `STOP_LOSS`; `[COOLDOWN_RESTORE] symbol=AAA reason=STOP_LOSS until=2026-12-16T00:00:00.000Z`; READY `restored=1 total=1` (kills M034) |
| 6 | in-memory `AAA` (`Z_SCORE_EXIT`) and a row `AAA` `STOP_LOSS` | `[COOLDOWN_RESTORE_SKIP] symbol=AAA reason=STOP_LOSS source=in_memory`; reason stays `Z_SCORE_EXIT`; `restored=0 inMemory=1 persistent=1 total=1` |
| 7 | the same symbol twice in `rows` (`AAA` `STOP_LOSS`, then `AAA` `TRAILING_STOP`) | first adds and logs `[COOLDOWN_RESTORE]`, the second logs `[COOLDOWN_RESTORE_SKIP]`; reason stays the first one; `restored=1 persistent=2 total=1` |
| 8 | `TIME_STOP` in-memory for `AAA` and a row `AAA` | the row adds `AAA` (it was not in `cooldownSymbols`), reason overwritten by the row's; `restored=1` (kills M033) |
| 9 | read-failed case: `exitReasons` with one `STOP_LOSS`, `rows = []` | only the in-memory symbol; READY `persistent=0 restored=0 total=1` (this is what the function receives after A3's catch) |
| 10 | order of logs: `warn` before the restore logs, READY last | `mock.invocationCallOrder` |
| 11 | a mixed batch (2 exits, 1 skipped row, 1 restored row) | exact set, exact map, exact READY counts |
| 12 | the input map and rows are not mutated | the caller's `exitReasons` and `rows` are unchanged |

A source-level check in the characterization file already covers the wiring (`(t)`, `(am)`); one extra case with a real cycle where an exit symbol also has a row would pin the `[COOLDOWN_RESTORE_SKIP]` path through `runAgentCycle` but it is not required.

## 9. Registration checklist and byte-level EOL

New files would be LF like the other extracted modules (`cooldown-dates.ts` and `exit-cooldown-persistence.ts` are LF).

| File | Edit | CR / LF now |
|------|------|-------------|
| `src/lib/claude-agent.ts` | remove `:81-83`, replace `:406-459` (minus the read and the flag logic) with the call; add the import | 1478 / 1478 (**CRLF**) |
| `src/lib/cooldown-restore.ts` | new | n/a (LF) |
| `src/lib/__tests__/cooldown-restore.test.ts` | new | n/a (LF) |
| `vitest.config.ts` | add `'src/lib/cooldown-restore.ts'` to `coverage.include` (single-line array, `:19`) | 0 / 22 |
| `.github/workflows/pr-review.yml` | add `"src/lib/cooldown-restore.ts"` after `:93` (no comma) | 0 / 262 |
| `CLAUDE.md` | add a File Structure row (near `:96-97`) and a Confirm-with-Amaury row (near `:243-244`); the `claude-agent.ts` row stays true | 331 / 331 (**CRLF**) |
| `src/lib/db-cooldowns.ts`, `exit-cooldown.ts`, `exit-cooldown-persistence.ts`, `cooldown-dates.ts` | untouched | 74/74, 0/55, 0/44, 0/19 |
| `cooldown-gate-fase-1b.test.ts`, `cooldown-merge-fase-2b-c.test.ts` | untouched (CRLF 211 and 201) | |
| `claude-agent.characterization.test.ts`, `cooldown-fail-closed.test.ts`, `support/.../world.ts` | untouched | 0/1268, 0/205, 0/287 |

All counts are byte counts from a Node read, not `grep -c`.

`claude-agent.ts` is in the Confirm-with-Amaury table, and the CHANGE adds a new module that decides which symbols are blocked from re-entry, so the new `CLAUDE.md` row must carry that reason.

## 10. Risks and open questions

1. **Order of one console line.** Today the order is: in-memory loop (including the UNKNOWN warn), then the read (and `[COOLDOWN_READ_FAILED]` on failure), then the restore loop. If the read is done before calling the function, a failed read plus an UNKNOWN exit would print the error before the warn instead of after. Recorded mock calls do not change (the warn is not a recorded call), so goldens stay identical; only the raw log order in that corner case differs. **Decision for Amaury:** accept it (recommended, log-only, failure path), or keep the exact order by splitting into two functions or by passing the read as a callback.
2. **In-place mutation vs returning new sets.** The old plan said the caller keeps the two containers and the function mutates them. Nothing else reads them, so returning new objects (immutability rule) is safe and simpler. If shared identity is wanted, it is a different shape. Recommendation: return new objects.
3. **Two reads must stay.** The goldens record `cooldown.getActive` twice per cycle; moving or merging the reads changes them. The CHANGE must leave both reads where they are.
4. **`exitReasons` is a `ReadonlyMap`** at the type level and the block only iterates it; no copy is needed.
5. **Closure variable:** the block uses `failCooldownRead`; it stays in `claude-agent.ts` with the try/catch, so the function has no closure dependence.
6. **Constant `COOLDOWN_UNKNOWN_EXIT_REASON = false`** moves; its two comment lines go with it. With the flag fixed at `false`, the `true` branch (M032) can only be tested if the function exposes the flag as an argument or the test mocks the module; a parameter with default `false` is the smallest option, but it adds an argument that production never sets. Open question: accept the argument, or leave `if (COOLDOWN_UNKNOWN_EXIT_REASON)` untested on its true side (it is dead code today).
7. **Dead writes** (`cooldownReasons` for `TIME_STOP`/`UNKNOWN`) must be preserved for a no-behavior-change move; they are pinned by test 3-4 so a later cleanup is deliberate.
8. **Same-cycle effect is nil** (section 5), so a behavior difference in the sets could only show up in the next cycle through the DB, not through this block.
9. Not verified: a real Supabase read inside the cycle; only the harness doubles were exercised.

## Ready for CHANGE: yes

Nothing blocks it. Two decisions are needed before the CHANGE (risk 1: log order; risk 6: whether the unknown-reason flag becomes an argument). Everything else follows the pattern of moves 9 and 10.
