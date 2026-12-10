# Review Report — CHANGE A1: the exit-only sweep persists the exit-reason cooldowns

**Date**: 2026-12-07
**Reviewer**: Claude (automated)
**Status**: APPROVED

Written by the same session that made the change, so it is not a fresh pair of eyes. Baseline: HEAD `91fc54e`.

---

## What changed

| Before | After |
|--------|-------|
| `run-cycle.ts:38` `const { decisions: _exitDecisions } = await enforceExitRules(...)` | `run-cycle.ts:40` `const { exitReasons } = await enforceExitRules(...)` |
| (nothing) | `run-cycle.ts:42-45` `if (exitReasons.size > 0)` → `computeCooldownDates()` → `persistExitReasonCooldowns(...)` |
| (nothing) | `run-cycle.ts:5-6` two imports |
| `claude-agent.ts:221-234` inline date lines | Unchanged; copied to `cooldown-dates.ts:4-17` |

Registration: `vitest.config.ts:19`, `.github/workflows/pr-review.yml:93`, `CLAUDE.md:97` (new row), `:98` (changed row), `:244` (new matrix row).

## Requirements Verification

| ID | Status | Notes |
|----|--------|-------|
| FR-01, FR-02 | ✅ | `cooldown-dates.ts:4-17` is byte-identical to HEAD `claude-agent.ts:221-234` (CRLF to LF) |
| FR-03, FR-04, FR-05 | ✅ | `cooldown-dates.test.ts` |
| FR-06, FR-07 | ✅ | `run-cycle.ts:42-45`; test "writes one cooldown per exit reason" |
| FR-08, FR-09, FR-10, FR-11 | ✅ | `run-cycle-cooldowns.test.ts` |
| FR-12, FR-13 | ✅ | YAML parses; CRLF kept in `CLAUDE.md` (329 → 331 lines, CR = lines) |
| NFR-01 | ✅ | The `run-cycle.ts` diff is 8 added and 1 removed line |
| NFR-02, C-03 | ✅ | All imports with I/O are mocked; no `.env*` file was read or copied |
| C-01, C-02, C-04 | ✅ | SHA-256 of `src/lib/*.ts`: only `run-cycle.ts` differs and `cooldown-dates.ts` is new; HEAD still `91fc54e` |

## Verification

| Check | Before | After |
|-------|--------|-------|
| `tsc --noEmit` | 0 | 0 |
| Characterization (x3) | 87/87 | 87/87 |
| Suite | 1300 in 85 files | 1308 in 87 files |
| ESLint `claude-agent.ts` | 3 warnings (`:76`, `:696`, `:1110`) | same |
| ESLint `run-cycle.ts` | 1 warning (`_exitDecisions`) | 0 |
| ESLint new files | — | 0 |
| Goldens | 81 | identical |

| File | CR / lines before | after |
|------|-------------------|-------|
| `run-cycle.ts` | 41 / 41 | 48 / 48 |
| `cooldown-dates.ts` | — | 0 / 19 |
| `vitest.config.ts` | 0 / 22 | 0 / 22 |
| `pr-review.yml` | 0 / 261 | 0 / 262 |
| `CLAUDE.md` | 329 / 329 | 331 / 331 |
| `claude-agent.ts` | 1457 / 1457 | unchanged |

numstat of the tracked files changed here: `run-cycle.ts` 8/1 (two imports, one replaced line, the guarded block), `pr-review.yml` 1/0, `vitest.config.ts` 1/1 (one entry on the same line), `CLAUDE.md` 3/1 (two new rows, one changed).

RED before the code: `cooldown-dates.test.ts` failed with "Cannot find module"; 3 of the 5 sweep tests failed because nothing was written. The other 2 assert that nothing is written, which was already true.

Coverage: `cooldown-dates.ts` 10/10 statements, 2/2 branches. `run-cycle.ts` 70.83 % statements: lines 14-15, 22-23 and 33-34 (market closed, no positions, bars present) were not covered before and are not part of this change.

Mutation check (disposable copy, new tests only), all KILLED: drop the size guard; swap the order of the two calendar calls; remove the persist call; change the helper's error text; return dates when the calendar fails; plus one extra, drop the `await` of the persist call.

Skipped: no live or paper sweep, no network. The SQL of `upsert_symbol_cooldown` is not in the repo.

## Findings

### CRITICAL / HIGH / MEDIUM
- None introduced by this change.

### Pending observations (not fixed)
- **Sweep sales are not written to the agent log** (from reading, not run): `exit-rules.ts:317-326` returns the SELL entry in `decisions`, and `run-cycle.ts` does not use `decisions`. Present before this change.
- A cooldown write that fails is still logged as `[COOLDOWN_PERSIST]` (F3), and a failed cooldown read ignores the rows (F8). Both limit what this fix guarantees.
- If `enforceExitRules` throws after a sale, the sweep writes no cooldown.
- The date logic now exists twice (`claude-agent.ts:221-234` and `cooldown-dates.ts`) until the later pure move.
- `run-cycle.ts` drives live sales but is in neither the `PROTECTED_ZONE` list of `pr-review.yml` nor the "Confirm with Amaury" table.
- `src/scripts/exit-only.ts` exits 0 on failure.

Checked and not a problem: `agent-cron.yml` and `agent-exits.yml` share the concurrency group `trading-positions`, so a cycle cannot read the cooldowns while the sweep is still writing them.

---

## Decision

**APPROVED** — No CRITICAL or HIGH findings. Not committed.
