# Review Report — CHANGE split-9: extract enforceExitRules from claude-agent.ts (pure move)

**Date**: 2026-11-24
**Reviewer**: Claude (automated)
**Status**: APPROVED

Verified at implementation time: `git status`/`git diff`, SHA-256 of every `src/lib/*.ts`, of the 81 goldens, of `docs-5` `tasks.md` and of the four registration files before and after, a byte comparison of the moved text against `HEAD`, the full `claude-agent.ts` diff against HEAD minus the block, CR counts, `tsc`, the characterization file three times, the full suite with coverage, ESLint and a YAML parse of `pr-review.yml`. Run `/review` for an independent second pass.

An independent second pass (/review, 2026-11-24) re-checked the result against `git show HEAD` and the current tree, without reusing the implementation run's saved files: `exit-rules.ts:12-363` is byte-identical to HEAD `claude-agent.ts:86-437` (CRLF to LF), and `exit-rules.ts:1-10` has the ten specified imports in order; `claude-agent.ts` equals HEAD with `:86-438` deleted plus the import at `:29`, the name appended to the export line at `:37` and the 16 name trims, and nothing else (diff shown line by line), at 1582 lines with CR equal to lines; only `claude-agent.ts` and the new test import the module, and the module has no `claude-agent` import; no golden is in `git diff` (81 tracked) and the `docs-5` `tasks.md` SHA-256 still starts `a94014bf`; among production files only `claude-agent.ts` is modified (no existing test in `git diff`); the registration diff is one line in `pr-review.yml` (no comma, YAML parses), one entry in `vitest.config.ts`, two rows plus the `, exit rules` trim in `CLAUDE.md`, and one path in `search-first.md`; `tsc` is clean; the new test, the characterization file, the four direct exit-rules test files and `ioc-fill-verification.test.ts` pass together (154 tests); ESLint shows 0 errors and the same 3 warnings; `tasks.md` has no open implementation box. It matched the spec and found no CRITICAL, HIGH or MEDIUM issue. Not re-run in this pass: the full suite and the coverage run (taken from the implementation run: 1273 in 83 files; 138/141 statements and 150/163 branches for the module).

---

## Requirements Verification

| ID | Requirement (summary) | Status | Notes |
|----|----------------------|--------|-------|
| FR-01 | Create `exit-rules.ts` | ✅ | 363 lines, LF |
| FR-02 | Move `:86-437` | ✅ | Now `exit-rules.ts:12-363` (banner `:12-14`, function `:16-363`) |
| FR-03, FR-04 | Export only `enforceExitRules`; no other top-level symbol | ✅ | One `export`; the only top-level declarations are the ten imports and the function |
| FR-05 | Delete `:86-438` | ✅ | 353 lines removed; the "EXECUTION GATES" banner is now at `:75-77` |
| FR-06 | Gates banner, `checkOvertradingLimit`, `COOLDOWN_UNKNOWN_EXIT_REASON` and the three thresholds stay | ✅ | `mrRangingAdxFloor` and the two other thresholds at `:71-73`; `checkOvertradingLimit` at `:79` |
| FR-07 | Call site unchanged | ✅ | The diff touches no line of `runAgentCycle`; the call is now at `:322` |
| FR-08, FR-09 | Copy unchanged except the import block; only CRLF to LF | ✅ | `cmp` of `exit-rules.ts:12-363` with the saved HEAD `:86-437`: identical |
| FR-10, FR-11 | Logic, texts, literals, order, signature, name unchanged | ✅ | Inside the byte-compared block |
| FR-12, FR-13 | Ten imports in the specified order and specifiers; one blank line before the banner | ✅ | `exit-rules.ts:1-10`, blank `:11` |
| FR-14, FR-15 | No import of `claude-agent`; no cycle | ✅ | grep: only `claude-agent.ts` and the new test import the module; none of the eight modules it imports mentions `claude-agent` |
| FR-16 | LF and one trailing newline | ✅ | 0 CR; file ends `}\n` |
| FR-17 | Nothing fixed | ✅ | See Findings |
| FR-18 | Import after `./stop-loss-enforcement` | ✅ | `claude-agent.ts:29` |
| FR-19 | Name added to the existing `export { ... }` | ✅ | `claude-agent.ts:37`, appended at the end; no second export statement |
| FR-20 | Remove exactly the 16 names | ✅ | The diff against HEAD shows only those removals |
| FR-21 | Whole `./protective-stop` and `./peak-high` imports deleted | ✅ | 7 + 1 lines removed |
| FR-22 | Mixed lines trimmed, not deleted | ✅ | `./alpaca`, `./db`, `./protective-orders`, `./sma5-exit`, `./exit-cooldown` and the type block keep their other names |
| FR-23 | Kept names stay | ✅ | `randomUUID`, `closePosition`, `getLatestSellOrder`, `insertAgentLogEntry`, `saveOpenPositionContext`, `evaluateClosedTrade`, `removeOpenPositionContext`, `getTradingDaysOpen`, `submitStopWithRetry`, `AgentLogEntry`, `OpenPositionContext`, `TechnicalIndicators`, `ExitReason` |
| FR-24 | Another newly unused import | ✅ | None: `tsc` clean, ESLint shows the same 3 warnings |
| FR-25 | No other line of `claude-agent.ts` changed | ✅ | numstat `6 370`: 1 new import + 5 modified lines added; 353 + 7 + 1 + 1 + 3 deleted + the same 5 modified |
| FR-26 | CRLF and CR = lines | ✅ | 1582 / 1582 (was 1946 / 1946; 1582 was the predicted size) |
| FR-27 | `run-cycle.ts` and existing tests unedited | ✅ | Not in `git diff` |
| FR-28 | `vitest.config.ts` entry | ✅ | After `stop-loss-enforcement.ts` |
| FR-29 | `pr-review.yml` entry, no comma | ✅ | `:90`, same indent; the array has no commas |
| FR-30, FR-31, FR-32 | CLAUDE.md rows and reason text | ✅ | File Structure row after `:93`, matrix row after the `stop-loss-enforcement.ts` row; same text in both |
| FR-33 | Only ", exit rules" removed from the `claude-agent.ts` row | ✅ | Row now reads "...signal detection; calls ..." |
| FR-34 | One path in `search-first.md` `:14` | ✅ | `claude-agent.ts` to `exit-rules.ts`; `(`enforceExitRules`)` kept |
| FR-35 | CR counts before and after | ✅ | CLAUDE.md 323/323 -> 325/325; vitest 0/22 -> 0/22; pr-review 0/258 -> 0/259; search-first 0/44 -> 0/44 |
| FR-36 | No other line of those files | ✅ | numstat: search-first `1 1`, pr-review `1 0`, CLAUDE.md `3 1`, vitest `1 1` |
| FR-37 | YAML parses | ✅ | `js-yaml` |
| FR-38 | No other doc edited | ✅ | `SDD.md` untouched |
| FR-39, FR-40 | Baseline recorded and matched | ✅ | HEAD `a2db83c`; tsc clean; characterization 87/87 x3; full 1263 in 82 files; 3 known ESLint warnings; 131 hashes (45 `src/lib/*.ts`, 81 goldens, `docs-5`, 4 registration files); `claude-agent.ts` 1946/1946; nothing differed |
| FR-41 | HEAD text saved | ✅ | `:86-438` saved outside the repo and compared |
| FR-42, FR-43 | Goldens unchanged; stop on a difference | ✅ | N/A: none changed |
| FR-44 | Existing tests unedited | ✅ | |
| FR-45 | `docs-5` `tasks.md` untouched | ✅ | `a94014bf...` before and after (its `2 2` numstat is the change it had before this work) |
| FR-46 | Observe first with hoisted mocks | ✅ | A disposable test called the current function directly (fake timers, fixed system time); deleted afterwards |
| FR-47 to FR-53 | Cases a to g | ✅ | Values in `design.md`; case f (`[EXIT_REASON_CONFLICT]`) is reachable with the same symbol twice |
| FR-54, FR-55 | Values recorded; throwaway deleted | ✅ | Not in `git status` |
| FR-56 | RED for the right reason | ✅ | `Cannot find module '/src/lib/exit-rules'` |
| FR-57, FR-58 | Hoisted mocks, fake timers, console spies, restored | ✅ | `afterEach`: `useRealTimers` and `restoreAllMocks` |
| FR-59 | Cases covered | ✅ | 10 tests: close OK (order and fields), cleanup fails, close fails, ATR null and zero, corrupt stop, conflict, three log rejections |
| FR-60 | No network or key | ✅ | |
| FR-61 | `tsc` passes | ✅ | |
| FR-62 | Characterization x3 | ✅ | 87/87 each |
| FR-63 | Full suite and count | ✅ | 1273 in 83 files (1263 + 10) |
| FR-64 | ESLint, nothing new | ✅ | 0 errors; the same 3 warnings, now at `:79`, `:821`, `:1235`; none in the new files |
| FR-65 | Goldens identical | ✅ | 81 tracked, none in `git diff` |
| FR-66 | Byte comparison | ✅ | Equal |
| FR-67 | `claude-agent.ts` diff against HEAD | ✅ | `diff` of HEAD minus `:86-438` against the current file shows only the import, export-line and name-trim edits |
| FR-68 | Coverage of `exit-rules.ts` | ✅ | Full suite: 138/141 statements, 150/163 branches; uncovered statements at `:81`, `:221`, `:279`. Its own test alone: 106/141 statements, 104/163 branches. Before the move the block had 130/141 and 146/163 |
| FR-69 | CR per file | ✅ | `claude-agent.ts` 1582/1582, `CLAUDE.md` 325/325; the LF files and the new files 0 |
| FR-70 | Only allowed files | ✅ | Modified: `claude-agent.ts`, `pr-review.yml`, `vitest.config.ts`, `CLAUDE.md`, `search-first.md` (and `docs-5` `tasks.md`, modified before this change); new: module, test, spec files |
| FR-71 | Other hashes unchanged | ✅ | Only `claude-agent.ts` differs among the `src/lib/*.ts`; `exit-rules.ts` is new |
| FR-72 | This review | ✅ | |
| FR-73 | Old and new `file:line`; observed values | ✅ | See FR-02 to FR-07 and `design.md` |
| FR-74 | List documents and observations | ✅ | See Findings L-1 and L-2 |
| FR-75 | Temporary files deleted | ✅ | Disposable test, saved HEAD text, hash baseline and coverage output removed |
| FR-76 | No commit or push | ✅ | |
| NFR-01 to NFR-04 | No behaviour change, no network, no secret, coverage reported | ✅ | |
| C-01 to C-06 | Constraints | ✅ | |

## Protected Zone Audit

| File | Status | Notes |
|------|--------|-------|
| src/lib/config.ts | UNTOUCHED | |
| src/lib/claude-agent.ts | MODIFIED (authorized) | Block deletion, one import, one export-list name, 16 import-name trims |
| src/lib/risk-manager.ts | UNTOUCHED | |
| src/lib/indicators.ts | UNTOUCHED | |
| src/lib/news-intelligence.ts | UNTOUCHED | |
| src/lib/watchlist-monitor.ts | UNTOUCHED | |
| src/lib/learning.ts | UNTOUCHED | |
| .github/workflows/pr-review.yml | MODIFIED (authorized) | One line |
| vitest.config.ts | MODIFIED (authorized) | One entry |
| CLAUDE.md | MODIFIED (authorized) | Two rows added, one description trimmed |
| .claude/skills/search-first.md | MODIFIED (authorized) | One path in one row |

## Pattern Compliance

| Check | Status | Notes |
|-------|--------|-------|
| Analyst purity | ✅ | No change to the Claude call, prompt, parameters or the forced `HOLD`; the moved code makes no Claude call |
| Supabase patterns | ✅ | No new query; the moved code keeps calling `insertAgentLogEntry` and `updatePositionContext` unchanged |
| TypeScript quality | ✅ | No `any` in the new test; the moved function is 348 lines (pre-existing, see L-1); module 363 lines (< 800) |
| Security | ✅ | No secrets |

## Task Checklist

- Completed: 33/35 boxes in `tasks.md` (4 pre-implementation, 29 implementation tasks). The 2 Post-Implementation boxes (`/review` and the Protected Zone confirmation) stay open for the independent review.

## Findings

### CRITICAL (blocks merge)
- None

### HIGH (should fix)
- None

### MEDIUM (consider fixing)
- None

### LOW (optional)
- **L-1** Pending observations (not changed):
  - `enforceExitRules` has 348 lines, far above the 50-line guideline; the move does not reduce it.
  - `cooldown-stop-loss-ghost-close`, `trailing-stop-exit-reason-guard` and `trend-zle05-exit-rules-trial` replicate logic and import no real code, so they give no protection for this move.
  - 3 statements and 13 branches of the function are still uncovered from the full suite: `:81` (the `catch` that derives the buy timestamp from the order history), `:221` and `:279` (the `.catch` callbacks that persist the trailing context) and `??` or condition alternatives at `:74`, `:118-119`, `:225-226`, `:239`, `:244`, `:314`, `:339`, `:343`.
  - The new tests also pin that `[EXIT_REASON_CONFLICT]` is reachable when the same symbol is passed twice, and that a failed cleanup keeps the SELL entry but leaves the context in place for `detectClosedPositions()` to retry.
  - `run-cycle.ts` loads the whole `claude-agent.ts` graph just to call this function (`run-cycle.ts:4`).
  - The `'0.05'` literal for `STOP_LOSS_PCT` is read at `exit-rules.ts:56` (moved) and at three places in `claude-agent.ts`.
  - `checkOvertradingLimit` and two unused variables remain the three known ESLint warnings.
- **L-2** Documents that mention the symbol (not fixed): `SDD.md:28` and `:199`; `CLAUDE.md:90` and `:95` (still accurate: they name the function, not the file); and about 90 old files under `specs/` (for example `characterization-harness-0d-1` and `0d-2`, `extract-protective-orders`, `extract-stop-loss-enforcement`, `orphaned-position-reconciliation`, the `trend-*`, `cooldown-*` and `mr-*` families), many of which cite `claude-agent.ts` line numbers that were already stale.
- **L-3** `specs/docs-5-selector-criteria/tasks.md` is still modified and uncommitted.

---

## Decision

**APPROVED** — No CRITICAL or HIGH findings. Ready to commit.
