# Review Report — CHANGE A2: pin the cooldown pipeline behavior with tests

**Date**: 2026-12-10
**Reviewer**: Claude (automated)
**Status**: APPROVED

Written by the same session that wrote the tests, so it is not a fresh pair of eyes. Baseline: HEAD `91fc54e` plus the uncommitted A1 files. Tests only: no production file was edited.

---

## What changed

Three new test files; nothing else outside `specs/cooldown-pipeline-pins/`.

| File | Tests | Pins |
|------|-------|------|
| `src/lib/__tests__/cooldown-pin-persist-await.test.ts` | 2 | FR-01, FR-02 |
| `src/lib/__tests__/cooldown-pin-read-failure.test.ts` | 3 | FR-03 |
| `src/lib/__tests__/cooldown-pin-cycle-read.test.ts` | 2 | FR-04, FR-05 |

Every `describe` and `it` text starts with `PIN:`. A3 can find them with `grep -rn "PIN:" src/lib/__tests__`.

Design notes:
- The first file reuses the characterization harness (`installHarness`, `world`, `pump`) and replaces only `../exit-cooldown-persistence`.
- The third file also uses the harness, but the harness doubles the whole `db-cooldowns` module. The file registers a `vi.doMock` that keeps the real `getActiveCooldowns` (against a mocked Supabase client) and the harness doubles for the two writers, then imports `claude-agent` dynamically afterwards. So the cycle sees exactly what the database layer returns on an error.

## Requirements Verification

| ID | Status | Notes |
|----|--------|-------|
| FR-01 | ✅ | A persist promise that stays pending: `cooldown.getActive` (`claude-agent.ts:349`) is not recorded; after it resolves it is. Killed by removing the `await` at `:328` |
| FR-02 | ✅ | A rejected persist call makes `runAgentCycle` reject with that same error; no cooldown read, no agent-log write. `:328` has no `try/catch`. The real function never rejects (it catches its own errors), so this only matters if it is replaced |
| FR-03 | ✅ | `getActiveCooldowns()` resolves to `[]` and logs `[COOLDOWN_READ_ERROR]`; it also drops rows that arrive together with an error |
| FR-04 | ✅ | Read fails: both reads (`:349`, `:417`) hit the failing select, and the symbol is analysed and a limit order is sent |
| FR-05 | ✅ | Read returns the row: `[AGENT] AAA skipped — cooldown: STOP_LOSS`, no Claude call, no order |
| NFR-01, NFR-02 | ✅ | SHA-256 of all 49 `src/lib/*.ts` identical before and after; `git status` shows no other source, workflow or doc change from this CHANGE |
| NFR-03 | ✅ | No network; no `.env*` read or copied |
| C-01, C-03 | ✅ | `claude-agent.ts` read-only; HEAD still `91fc54e`; nothing committed |

## Verification

| Check | Before | After |
|-------|--------|-------|
| `tsc --noEmit` | 0 | 0 |
| Characterization (x3) | 87/87 | 87/87 |
| Suite | 1308 in 87 files | 1315 in 90 files |
| ESLint on the 3 new files (`--max-warnings 0`) | — | 0 problems |
| `src/lib/*.ts` SHA-256 | — | identical |
| Goldens | unchanged | unchanged |

| New file | CR / lines |
|----------|------------|
| `cooldown-pin-persist-await.test.ts` | 0 / 49 |
| `cooldown-pin-read-failure.test.ts` | 0 / 52 |
| `cooldown-pin-cycle-read.test.ts` | 0 / 85 |

No RED phase: these tests describe code that already exists, so they pass on the first run. What shows they bite is the mutation table.

## Mutation check

Disposable copy outside the repo (no `.git`, `node_modules` by junction), new tests only, one mutant at a time.

| Mutant | Result | Killed by |
|--------|--------|-----------|
| (a) remove the `await` at `claude-agent.ts:328` | KILLED | FR-01 and FR-02 (2 tests) |
| (b) `getActiveCooldowns` throws instead of returning `[]` on error | KILLED | FR-03 (2 tests) and FR-04 |
| (c) `getActiveCooldowns` ignores the rows (`return []`) | KILLED | FR-03 happy path and FR-05 |
| (d) the cycle drops the cooldown exclusion (`cooldownSymbols.has(symbol)` → `false`) | KILLED | FR-05 |
| extra: the persist rejection is swallowed with `.catch` | KILLED | FR-02 |
| extra: the error branch no longer logs `[COOLDOWN_READ_ERROR]` | KILLED | FR-03 and FR-04 |

Correction made during the run: my first version of mutant (b) produced a syntax error (`$1` was not expanded), which showed up as "no tests" and counted as a false kill. It was fixed and rerun; the table shows the valid result. The other mutants all failed named assertions.

## Findings

### CRITICAL / HIGH / MEDIUM
- None.

### LOW
- **L-1** Overlap with existing tests: `cooldown-db.test.ts:86` already pins "returns `[]` and logs on a DB error", and the characterization scenario `(t)` already covers a symbol skipped for an active cooldown. FR-03 adds the "rows plus error are dropped" case and FR-04/FR-05 add the end-to-end link (real read function, cycle outcome). A3 will have to update all of them: `cooldown-db.test.ts:86`, `cooldown-pin-read-failure.test.ts`, and the failure case in `cooldown-pin-cycle-read.test.ts`.
- **L-2** FR-01 observes the first recorded call after `:328`, which is the cooldown read at `:349`. `detectClosedPositions` (`:334`) runs in between but is not recorded by the harness, so the pin cannot tell whether the cycle waited at `:328` for it alone; it pins the await as a whole.
- **L-3** FR-02 needs a mocked persist function. With the real one the rejection cannot happen, so the pin documents the behavior if it is ever replaced or changed.

### Pending observations (not fixed)
- `cooldown-dates.ts` and the A1 files are still uncommitted, together with these tests.
- The two cooldown reads at `:349` and `:417` both fail open (pinned by FR-04: two reads, two failures, the symbol is still bought).
- Not verified: the SQL of `upsert_symbol_cooldown`; behavior against a real Supabase.

---

## Decision

**APPROVED** — No CRITICAL or HIGH findings. Not committed.
