# Review Report — CHANGE A5: the three remaining cooldown callers use the write result (F-1)

**Date**: 2026-12-15
**Reviewer**: Claude (automated)
**Status**: APPROVED WITH WARNINGS

Written by the same session that made the change, so it is not a fresh pair of eyes. Baseline: HEAD `dbd0f94` (A4 is committed there; the prompt said "not committed"). `db-cooldowns.ts`, `exit-cooldown-persistence.ts` and `claude-agent.ts` are unchanged against HEAD. Authorization: "Amaury autoriza" for `ghost-close.ts` and `stop-loss-enforcement.ts`. The warnings are the two pre-existing observations below and the corrected EOL claim.

---

## What changed

| Before | After |
|--------|-------|
| `ghost-close.ts:81-87` awaited the STOP_LOSS write and always logged `[COOLDOWN_PERSIST]` | `:81-90`: `isPersisted === true` logs the same success line; otherwise `console.error('[COOLDOWN_PERSIST_FAILED] <symbol> STOP_LOSS')` |
| `ghost-close.ts:103-109` same for the profit write | `:107-117`: same branch; the failure line carries `<reason>` (`TRAILING_STOP` or `GHOST_CLOSE_PROFIT`) |
| `stop-loss-enforcement.ts:32-38` same for STOP_LOSS | `:32-43`: same branch, `[COOLDOWN_PERSIST_FAILED] <symbol> STOP_LOSS` |

Same wording and `console.error` as `exit-cooldown-persistence.ts`. No other line of the two files changed; the order of operations is untouched.

Test changes: `ghost-close.test.ts` (+114 lines, the double at `:101` now resolves `true`; new describe with 7 cases) and `stop-loss-enforcement.test.ts` (+44, the double at `:34` now resolves `true`; 3 new cases). The other test files that mention the function already return `true` or do not use these paths; the suite passes without touching them.

## Requirements Verification

| ID | Status | Notes |
|----|--------|-------|
| FR-01, FR-02 | ✅ | ghost STOP_LOSS true / false cases |
| FR-03, FR-04 | ✅ | profit true / false, for both `TRAILING_STOP` and `GHOST_CLOSE_PROFIT` |
| FR-05, FR-06 | ✅ | stop-loss-enforcement true / false cases |
| FR-07, FR-08 | ✅ | a false write still ran evaluation, context removal and the SELL log; the second symbol is processed (STOP_LOSS and profit) |
| FR-09 | ✅ | `enforceStopLosses` resolves, `closePosition` ran once and before the failure line; the next position is closed too |
| FR-10 | ✅ | the three success lines are asserted with their exact text |
| FR-11 | ✅ | the existing order tests (`ghost-close.test.ts` sequence test, `stop-loss-enforcement.test.ts` close-then-write-then-log) pass unchanged |
| NFR-01 | ✅ | SHA-256 of 49 `src/lib/*.ts`: only `ghost-close.ts` and `stop-loss-enforcement.ts` differ |
| NFR-02 | ✅ | characterization 87/87 x3; no golden file in `git status` |
| NFR-03 | ✅ | `console.error`, text `[COOLDOWN_PERSIST_FAILED] <symbol> <reason>` |
| NFR-04 | ✅ | all four touched files are LF and stay LF (see W-1) |
| C-01 to C-04 | ✅ | `claude-agent.ts`, `db-cooldowns.ts`, `exit-cooldown-persistence.ts` untouched; no SQL or `CLAUDE.md` edit; HEAD still `dbd0f94`; nothing committed |

## Verification

| Check | Before | After |
|-------|--------|-------|
| `tsc --noEmit` | 0 | 0 |
| Characterization (x3) | 87/87 | 87/87 |
| Goldens | 81 | unchanged (none in `git status`) |
| Suite | 1345 in 91 files | 1357 in 91 files |
| ESLint, the four touched files | 0 problems | 0 problems |
| ESLint `claude-agent.ts` | 3 warnings at `:76`, `:717`, `:1131` | same (the file is unchanged) |

| File | CR / LF before | after |
|------|----------------|-------|
| `ghost-close.ts` | 0 / 123 | 0 / 131 |
| `stop-loss-enforcement.ts` | 0 / 45 | 0 / 49 |
| `ghost-close.test.ts` | 0 / 333 | 0 / 447 |
| `stop-loss-enforcement.test.ts` | 0 / 202 | 0 / 246 |

RED before the code: 7 tests failed (all the `false` cases); the 32 that already passed were the unchanged behavior. The type errors found by `tsc` in my first test draft were fixed before the final run.

## Mutation check

Disposable copy outside the repo (`node_modules` by junction, no `.git`), the two test files only, one mutant at a time. The unmutated copy passes 39/39.

| Mutant | ghost STOP_LOSS | ghost profit | stop-loss-enforcement |
|--------|-----------------|--------------|-----------------------|
| Log success regardless of the result | KILLED (2) | KILLED (3) | KILLED (2) |
| Skip the failure line | KILLED (2) | KILLED (3) | KILLED (2) |
| Failure line to `console.log` | KILLED (2) | KILLED (3) | KILLED (2) |
| Throw on false | KILLED (2) | KILLED (3) | KILLED (2) |
| Return right after the failure line (stops later work) | KILLED (1) | KILLED (1) | KILLED (1) |

15 of 15 killed; none invalid or surviving. The "return before closing the position" mutant of the prompt cannot be built literally: at all three sites the close (`closePosition`, `removeOpenPositionContext`) already ran before the write, so the equivalent is the "return after the failure" row.

## Findings

### CRITICAL / HIGH
- None.

### MEDIUM
- None.

### LOW
- **W-1 (my own earlier error):** the baseline and the design draft said these files were CRLF. That came from a `grep -c` that counted every line; a byte count shows 0 CR in all four files. Corrected in `design.md` and `spec.md`; the edits kept LF. The CR counts in the A4 review came from a different tool and are not affected.
- **L-1** Success needs exactly `true`; any future double that resolves `undefined` prints the failure line.
- **L-2** The three failure lines now say the same thing as the upsert's own `[COOLDOWN_WRITE_ERROR]` line, so one failed write prints two error lines.

### Pending observations (not fixed)
- In `stop-loss-enforcement.ts` the write sits inside the `try` that logs `Failed to close <symbol>`; a rejected write would carry that label (the real upsert never rejects). Existing test `stop-loss-enforcement.test.ts` pins it.
- Nothing retries a failed write (the same cycle is still covered by the in-memory set).
- The `Promise.all` fail-fast (F4), the dashboard `api/cooldowns` fail-open route and the stale comment at `claude-agent.ts:401` stay open.
- Not verified: a real Supabase error end to end, and the SQL of `upsert_symbol_cooldown`.
- `CLAUDE.md`: no row became false.
- Nothing is committed.

---

## Decision

**APPROVED WITH WARNINGS** — No CRITICAL or HIGH findings. Not committed.
