# Review Report — CHANGE A4: the cooldown upsert reports its result (F3)

**Date**: 2026-12-15
**Reviewer**: Claude (automated)
**Status**: APPROVED WITH WARNINGS

Written by the same session that made the change, so it is not a fresh pair of eyes. Baseline: HEAD `a46a72c`; `db-cooldowns.ts` and `exit-cooldown-persistence.ts` unchanged since that commit and clean in the tree. Authorization: the prompt carries "Amaury autoriza" for the two files. The warning is that three callers outside the allowed files still log success unconditionally (F-1).

---

## What changed

| Before | After |
|--------|-------|
| `db-cooldowns.ts:10-24` `upsertSymbolCooldown(): Promise<void>` | `:10-26` returns `Promise<boolean>`: `false` after the `[COOLDOWN_WRITE_ERROR]` log, `true` otherwise. It still never throws |
| `exit-cooldown-persistence.ts:24-30` awaited the write and always logged `[COOLDOWN_PERSIST]` | `:24-30` keeps the result in `isPersisted`; if it is not `true` it logs `[COOLDOWN_PERSIST_FAILED] <symbol> <reason>` with `console.error` and returns; the success line is unchanged |

The exit-only sweep (A1) and the full cycle both go through `persistExitReasonCooldowns`, so both get the failure line.

Test changes: `cooldown-db.test.ts` (true on success, false on RPC error); `exit-cooldown-persistence.test.ts` (mocks resolve `true`, cases 12-14); `run-cycle-cooldowns.test.ts` (mocks resolve `true`, one new sweep test); `support/claude-agent/world.ts` (the harness double returns `true`).

## Requirements Verification

| ID | Status | Notes |
|----|--------|-------|
| FR-01 | ✅ | `cooldown-db.test.ts`: "returns true when the RPC returns no error" |
| FR-02, FR-03 | ✅ | "logs [COOLDOWN_WRITE_ERROR], does not throw and returns false on DB error" |
| FR-04 | ✅ | Same test: the console spy still sees `[COOLDOWN_WRITE_ERROR]` with the message |
| FR-05, FR-06 | ✅ | Case 12 (one true, one false): one success line, one failure line |
| FR-07 | ✅ | Case 13 (the first write false): three writes, two success lines, one failure line |
| FR-08 | ✅ | The pre-existing cases 1-11 pass with the success line unchanged |
| FR-09 | ✅ | `run-cycle-cooldowns.test.ts`: a failed write in the sweep logs the failure lines, no `[COOLDOWN_PERSIST]`, and the sweep completes |
| NFR-01 | ✅ | `src/lib/*.ts` SHA-256: only the two allowed files differ |
| NFR-02 | ✅ | Case 14 and the sweep test: no throw, no `[COOLDOWN_PERSIST_ERROR]` block line |
| NFR-03 | ✅ | 81 goldens identical; characterization 87/87 x3 |
| NFR-04 | ✅ | No network; no `.env*` |
| C-01 to C-04 | ✅ | No SQL or migration; `ghost-close.ts`, `stop-loss-enforcement.ts`, `claude-agent.ts` and `CLAUDE.md` untouched; HEAD still `a46a72c` |

## Verification

| Check | Before | After |
|-------|--------|-------|
| `tsc --noEmit` | 0 | 0 |
| Characterization (x3) | 87/87 | 87/87 |
| Goldens | 81 | identical |
| Suite | 1340 in 91 files | 1345 in 91 files |
| ESLint on the six touched files | 0 problems | 0 problems |

| File | CR / lines before | after |
|------|-------------------|-------|
| `db-cooldowns.ts` | 72 / 72 | 74 / 74 |
| `exit-cooldown-persistence.ts` | 0 / 40 | 0 / 44 |
| `cooldown-db.test.ts` | 151 / 151 | 156 / 156 |
| `exit-cooldown-persistence.test.ts` | 0 / 169 | 0 / 210 |
| `run-cycle-cooldowns.test.ts` | 0 / 124 | 0 / 138 |
| `support/claude-agent/world.ts` | 0 / 287 | 0 / 287 |

RED before the code: 6 tests failed (the upsert returned nothing; the batch could not tell a failed write from a good one). The 22 that already passed were the unchanged behavior.

## Mutation check

Disposable copy outside the repo, the three updated test files only, one mutant at a time.

| Mutant | Result | Failing tests |
|--------|--------|---------------|
| upsert returns `true` always | KILLED | 1 |
| upsert returns `false` always | KILLED | 1 |
| upsert throws on RPC error | KILLED | 1 |
| log success regardless of the result | KILLED | 4 |
| stop the batch at the first `false` (the failure is logged, then the batch throws) | KILLED | 4 |
| extra: the success line is also printed after a failure | KILLED | 4 |
| extra: the failure line swaps symbol and reason | KILLED | 4 |
| extra: the failure goes to `console.log` | KILLED | 4 |

No mutant was invalid or survived.

## Findings

### CRITICAL / HIGH
- None.

### MEDIUM
- **F-1 (outside the allowed files, not fixed):** three callers still ignore the result and log `[COOLDOWN_PERSIST]` unconditionally: `ghost-close.ts:81-87` (STOP_LOSS), `ghost-close.ts:103-109` (profit) and `stop-loss-enforcement.ts:32-38` (STOP_LOSS). A failed STOP_LOSS write on those paths still looks like a success next to the `[COOLDOWN_WRITE_ERROR]` line that the upsert already printed. They need their own CHANGE (the prompt forbids editing them here).

### LOW
- **L-1** Success now requires exactly `true`. Four test doubles returned nothing and were changed to `true` (three test files and the harness double). Any future double that resolves `undefined` will print the failure line.
- **L-2** The failure line is `console.error`; the success line stays `console.log`.
- **L-3** Nothing retries a failed write, so a symbol whose write failed has no stored cooldown for later cycles (the same cycle is still covered by the in-memory set). The change only makes the failure visible, as asked.
- **L-4** The original problem text says there was "no trace": there already was a `[COOLDOWN_WRITE_ERROR]` line; what was missing was a failure line next to the misleading success one.

### Pending observations (not fixed)
- `CLAUDE.md`: no row became false (`exit-cooldown-persistence.ts` row still describes it correctly; `db-cooldowns.ts` has no row).
- `Promise.all` in the batch still fails fast on a throw (F4); `false` results do not trigger it.
- Not verified: a real RPC error against Supabase; the SQL of `upsert_symbol_cooldown`.
- Nothing is committed.

---

## Decision

**APPROVED WITH WARNINGS** — No CRITICAL or HIGH findings. F-1 should get its own CHANGE. Not committed.
