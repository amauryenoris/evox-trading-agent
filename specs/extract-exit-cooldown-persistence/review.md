# Review Report — CHANGE move-11: extract the exit-reason cooldown persistence from runAgentCycle (pure move)

**Date**: 2026-12-07
**Reviewer**: Claude (automated)
**Status**: APPROVED

This pass compared the working tree with `git show HEAD` (`531bc11`) and re-ran `tsc`, the characterization file three times, the full suite with coverage and ESLint. It was done in the same session that wrote the change, so it is not a fresh pair of eyes. The ten module mutations were not re-run; their results come from the implementation run.

Authorization: Amaury confirmed in the conversation, before any edit, the change to `src/lib/claude-agent.ts` and to `vitest.config.ts`, `pr-review.yml` and `CLAUDE.md`, including D-2.

---

## Requirements Verification

| ID | Requirement (summary) | Status | Notes |
|----|----------------------|--------|-------|
| FR-01, FR-04, FR-05 | New module with one export and nothing else | ✅ | 40 lines; three imports and `persistExitReasonCooldowns` |
| FR-02 | Move HEAD `:328-355` | ✅ | `exit-cooldown-persistence.ts:12-39` |
| FR-03 | The two comments stay above the call | ✅ | `claude-agent.ts:326-327` |
| FR-06, FR-07, FR-08 | Inline parameter type; `cooldownDates`; `ReadonlyMap` | ✅ | `:8-11` |
| FR-09, FR-10 | Copy without textual change | ✅ | `cmp` with HEAD `:328-355` (CRLF to LF): identical |
| FR-11, FR-12, FR-13, FR-14 | Imports; no `claude-agent` import | ✅ | `:1-3` |
| FR-15 | LF | ✅ | 0 CR |
| FR-16 | Nothing fixed | ✅ | See Findings |
| FR-17, FR-19, FR-20, FR-21, FR-22 | Call, import, two import removals, nothing else | ✅ | The file equals HEAD with exactly those edits applied (`cmp`); numstat `3 30` |
| FR-18 | Call before the `getActiveCooldowns()` hoist | ✅ | `:328` before `:349`. No test pins it, see M-1 |
| FR-23 | 1457 lines, CR = lines | ✅ | 1457 / 1457 |
| FR-24, FR-25 | Coverage and Protected Zone registration | ✅ | One entry each; the YAML parses |
| FR-26, FR-27, FR-28 | Two `CLAUDE.md` rows and the parenthetical | ✅ | `:96`, `:242`, `:87`; 329 / 329 CR. The new wording matches the importers (`exit-rules`, `ghost-close`, the new module) |
| FR-29, FR-46 | Observation before expected values; RED only for the missing module | ➖ | Done in PART A; not re-checkable from the tree. Values and method are in `design.md` |
| FR-30 | 11 cases recorded | ✅ | `design.md`, "Observation" |
| FR-31 | Disposable files deleted | ✅ | No stray file in `git status` |
| FR-32 to FR-35 | Test imports, single mock, deferred promises, restore | ✅ | `exit-cooldown-persistence.test.ts` |
| FR-36 to FR-45 | The behaviour of cases 1 to 11 | ✅ | 11/11 pass inside the full suite |
| FR-47 | Byte comparison | ✅ | Identical |
| FR-48 | `tsc` | ✅ | Exit 0 |
| FR-49 | Characterization x3 | ✅ | 87/87 each |
| FR-50 | Full suite | ✅ | 1300 in 85 files (1289 + 11) |
| FR-51 | Goldens unchanged | ✅ | 81 tracked; nothing under `__tests__` differs from HEAD |
| FR-52 | No new ESLint finding | ✅ | The 3 known warnings, now `:76`, `:696`, `:1110` |
| FR-53 | Coverage of the module | ✅ | 10/10 statements, 4/4 branches, 2/2 functions |
| FR-54 | Mutation check | ✅ | 10 of 10 killed (implementation run) |
| FR-55, FR-56 | Review written; no commit or push | ✅ | HEAD still `531bc11` |
| NFR-01 | No behaviour change | ✅ | Byte-identical body, same call position, goldens unchanged |
| NFR-02, NFR-03 | No network; `.env.local` not read or copied | ✅ | Disposable copies held no `.env*` file |
| C-01 | Authorized Protected Zone edit only | ✅ | |
| C-02 | No other existing production file, test, golden or package file | ✅ | `claude-agent.ts` is the only tracked file changed under `src/` |
| C-03, C-04 | PART A edited no existing file and created no module | ➖ | Historical; recorded in PART A with hashes |
| C-05 | Uppercase drive letter | ✅ | |

## Protected Zone Audit

| File | Status | Notes |
|------|--------|-------|
| src/lib/config.ts | UNTOUCHED | — |
| src/lib/claude-agent.ts | MODIFIED | Listed in `design.md`; authorized |
| src/lib/risk-manager.ts | UNTOUCHED | — |
| src/lib/indicators.ts | UNTOUCHED | — |
| src/lib/news-intelligence.ts | UNTOUCHED | — |
| src/lib/watchlist-monitor.ts | UNTOUCHED | — |
| src/lib/learning.ts | UNTOUCHED | — |

## Pattern Compliance

| Check | Status | Notes |
|-------|--------|-------|
| Analyst purity | ✅ | The diff touches no Claude call, parsing or prompt; the forced `HOLD` is at `claude-agent.ts:986` |
| Supabase patterns | ✅ | No new query; the same `upsertSymbolCooldown` helper |
| TypeScript quality | ✅ | No `any`; no mutation of the inputs; function 36 lines; module 40 lines; test dates and texts are named constants |
| Security | ✅ | No secret; the log lines carry symbol, reason and date only |

## Task Checklist

- Completed: 22/22 implementation tasks, the 5 pre-implementation boxes and the 2 post-implementation boxes (ticked by this review). Incomplete: 0.

## Findings

### CRITICAL (blocks merge)
- None

### HIGH (should fix)
- None

### MEDIUM (consider fixing)
- **M-1 (inherited, not introduced): no test requires the cycle to wait for the cooldown writes.** In a complete disposable copy, removing the `await` at `claude-agent.ts:328` left all 1300 tests passing. The equivalent mutation on HEAD (dropping the `await` of `Promise.all` inside `runAgentCycle`) also left all 1289 passing. Without the wait, `getActiveCooldowns()` at `:349` could run before the rows are written. The new test pins the waits inside the module, not the one at the call site. A fix would be a cycle-level test with a deferred upsert that asserts the cooldown read has not happened yet. Outside the scope of this move.

### LOW (optional)
- **L-1** `design.md` still lists Q-1 and Q-2 under "Open Questions"; both were answered (checked boxes and the in-conversation confirmation).
- **L-2** Behaviour carried over unchanged (not fixed):
  - `upsertSymbolCooldown` resolves when the RPC returns an error (`db-cooldowns.ts:21-23`), so `[COOLDOWN_PERSIST]` is printed for a row that was not written (from reading).
  - One rejected write ends the wait for all of them; the others finish after the cycle has moved on.
  - With `cooldownDates` null the error line is printed even with no exit to persist.
  - `exitReasons` cannot hold `STOP_LOSS` in a real cycle.
  - The goldens mask the cooldown dates and record no console output.
- **L-3** `cooldown-stop-loss-ghost-close.test.ts:256-301` replicates this guard and cites stale line numbers; the comment at `claude-agent.ts:218-220` mentions a "cooldown-write block below" that is now a call.
- **L-4** `specs/docs-5-selector-criteria/tasks.md` and `specs/extract-exit-rules/review.md` were modified before this change and are not part of it; `specs/thin-run-agent-cycle/` is untracked.

Not verified: no live or paper cycle was run; the SQL of `upsert_symbol_cooldown` was not found under `supabase/`.

---

## Decision

**APPROVED** — No CRITICAL or HIGH findings. Ready to commit.
