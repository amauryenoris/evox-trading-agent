# Review Report — CHANGE A3: cooldown reads fail closed (F8 + F2)

**Date**: 2026-12-11
**Reviewer**: Claude (automated)
**Status**: APPROVED WITH WARNINGS

Written by the same session that made the change, so it is not a fresh pair of eyes. Baseline: HEAD `b7de7e2`. Authorization: Amaury confirmed in the conversation ("autorizado") the edits to `claude-agent.ts` and `db-cooldowns.ts`. The warning is one file outside the expected list (W-1).

---

## What changed

| Before | After |
|--------|-------|
| `db-cooldowns.ts`: only `getActiveCooldowns` (fail-open) | `getActiveCooldownsStrict` added at `:46-60`; `getActiveCooldowns` untouched |
| `claude-agent.ts:54` imports `getActiveCooldowns` | `:54` imports `getActiveCooldownsStrict` |
| `:348-350` unguarded read for ghost-close | `:348-361` flag, `failCooldownRead` helper and a `try/catch`; a failed read leaves the map empty (as before) |
| `:417` unguarded read for the cooldown set | `:428-433` guarded read; a failure sets the flag and logs |
| Loop skip at `:464-472` | New skip at `:480-483`, before the existing skip at `:485`: `if (isCooldownReadFailed)` logs and continues |

All of `claude-agent.ts` after `:347` moved down 21 lines. The three ESLint warnings are at `:76`, `:717`, `:1131` (were `:76`, `:696`, `:1110`).

Test changes: `world.ts` got a harness double for the strict function; `cooldown-pin-read-failure.test.ts` keeps the old-function pins and adds four strict tests; `cooldown-pin-cycle-read.test.ts` flips the failure case; `cooldown-fail-closed.test.ts` is new.

## Requirements Verification

| ID | Status | Notes |
|----|--------|-------|
| FR-01, FR-02 | ✅ | `cooldown-pin-read-failure.test.ts`, strict `describe` (4 tests) |
| FR-03 | ✅ | The old function's three PIN tests still pass unchanged in behavior |
| FR-04, FR-05 | ✅ | `cooldown-fail-closed.test.ts`: first read fails, second read fails, second read rejected; each for four paths |
| FR-06 | ✅ | Immediate BUY, ranked BUY, auto-entry and rotation close; each test also proves the path is reached when both reads succeed |
| FR-07 | ✅ | A cycle with a sale by the exit rules, a ghost-close and a candidate: the recorded `closePosition`, `cooldown.upsert`, context delete and evaluation calls are identical with and without a failed read |
| FR-08 | ✅ | "is reached when both reads succeed with no rows", no failure log |
| FR-09 | ✅ | One line for one failure, two for two |
| FR-10 | ✅ | The cycle resolves and still contains the SELL decision |
| FR-11 | ✅ | A rejected query logs `network down` and blocks |
| FR-12 | ✅ | 81 goldens identical; characterization 87/87 x3 |
| NFR-01 | ⚠️ | `src/` changes are the two allowed files, the tests and `world.ts` (W-1) |
| NFR-02, NFR-03 | ✅ | Happy path unchanged (goldens); no network, no `.env*` |
| C-01, C-02, C-03 | ✅ | CRLF kept (below); nothing else edited; HEAD still `b7de7e2` |

## Verification

| Check | Before | After |
|-------|--------|-------|
| `tsc --noEmit` | 0 | 0 |
| Characterization (x3) | 87/87 | 87/87 |
| Goldens | 81 | identical |
| Suite | 1315 in 90 files | 1340 in 91 files |
| ESLint `claude-agent.ts` | 3 warnings (`:76`, `:696`, `:1110`) | 3 warnings (`:76`, `:717`, `:1131`) |
| ESLint other touched files | — | 0 |
| `src/lib/*.ts` SHA-256 | — | only `claude-agent.ts` and `db-cooldowns.ts` differ |

| File | CR / lines before | after |
|------|-------------------|-------|
| `claude-agent.ts` | 1457 / 1457 | 1478 / 1478 |
| `db-cooldowns.ts` | 55 / 55 | 72 / 72 |
| `world.ts` | 0 / unchanged style | 0 |
| the new and edited tests | LF | LF |

RED before the code: 21 tests failed (strict function missing; the cycle still bought on a failed read). The 11 that passed were the controls that show each scenario reaches its path with working reads.

## Mutation check

Disposable copy outside the repo, the three updated or new test files only, one mutant at a time.

| Mutant | Result | Failing tests |
|--------|--------|---------------|
| remove the `try/catch` around read 1 | KILLED | 9 |
| remove the `try/catch` around read 2 | KILLED | 12 |
| flag set but auto-entry not skipped | KILLED | 3 |
| flag checked only after the rotation block | KILLED | 3 |
| strict helper returns `[]` on error again | KILLED | 14 |
| a failed first read also skips ghost-close (blocks exits) | KILLED | 1 |
| invert the flag in the entry skip | KILLED | 20 |
| extra: read 1 failure does not set the flag | KILLED | 7 |
| extra: read 2 failure does not set the flag | KILLED | 10 |
| extra: the failure is not logged | KILLED | 3 |

No mutant was invalid or survived. The mutant that blocks exits can only be written on the ghost-close path: the stop-loss and exit rules run before the cooldown reads, so a failed read cannot reach them.

## Findings

### CRITICAL / HIGH
- None.

### MEDIUM
- **W-1 (warning, one file outside the expected list):** `src/lib/__tests__/support/claude-agent/world.ts` changed by one line. The harness doubles `db-cooldowns`; the cycle now imports `getActiveCooldownsStrict`, so without a double every characterization test would call the real database. The double records the same `cooldown.getActive` call, which is why the goldens did not change. It is under `__tests__`, which the scope allowed, but it is not in the expected git diff.

### LOW
- **L-1** Blocking is for the whole cycle: no analysis, near-miss detection or per-symbol log entry for any watchlist symbol while a read fails. A symbol is skipped with `[AGENT] <symbol> skipped — cooldown read failed`.
- **L-2** If only the first read fails and the second works, entries are still blocked (the flag is not reset). Conservative on purpose.
- **L-3** The strict function repeats the query of the old one so the old one stays untouched (about 8 lines).

### Report: BUY paths without cooldown protection
- None. The only two order sites (`claude-agent.ts` immediate BUY and ranked BUY) and the rotation close are downstream of the loop skip; `order-execution.ts` is called only from them. Details in `design.md`.

### Pending observations (not fixed)
- `src/app/api/cooldowns/route.ts` still uses the fail-open function: during a database outage the dashboard shows "no cooldowns" with a 200.
- `claude-agent.ts` has a comment (`:400`) that still names `getActiveCooldowns()`; comment only, left as is.
- The A2 pin test for the old function stays on purpose; it will need a change if the route is moved to the strict function.
- Not verified: a real Supabase outage; the SQL of `upsert_symbol_cooldown`. A4 (write result) is still open.
- Nothing from A1/A2 changed; none of this is committed.

---

## Decision

**APPROVED WITH WARNINGS** — No CRITICAL or HIGH findings; W-1 is a file outside the expected diff, needed to keep the goldens identical. Not committed.
