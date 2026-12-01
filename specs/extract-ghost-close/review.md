# Review Report — CHANGE split-10: extract the ghost-close loop from runAgentCycle (pure move)

**Date**: 2026-12-01
**Reviewer**: Claude (automated)
**Status**: APPROVED

Verified at implementation time: `git status`/`git diff`, SHA-256 of every `src/lib/*.ts`, of the 81 goldens, of `docs-5` `tasks.md` and of the three registration files before and after, a byte comparison of the moved loop against `HEAD`, the full `claude-agent.ts` diff against HEAD, CR counts, `tsc`, the characterization file three times, the full suite with coverage, ESLint, a YAML parse of `pr-review.yml` and the four step 0 mutations re-run against the new module. Run `/review` for an independent second pass.

An independent second pass (/review, 2026-12-01) re-checked the result against `git show HEAD` and the current tree, without reusing the implementation run's saved files: `ghost-close.ts:27-122` is byte-identical to HEAD `claude-agent.ts:382-477` (CRLF to LF); the module has the eight specified imports (`:1-8`), one exported function with the seven-property parameter and the inline type (`:10-26`) and the closing brace at `:123`; the diff of `claude-agent.ts` against HEAD is exactly the two own-line `./alpaca` and two own-line `./learning` imports removed, the `./ghost-close` import added, the `./db`, `./exit-cooldown` and `./stock-selector` lines trimmed, and the loop replaced by the call, at 1484 lines with CR equal to lines; only `claude-agent.ts` and the new test import the module and the module has no `claude-agent` import; no golden is in `git diff` (81 tracked) and the `docs-5` `tasks.md` SHA-256 still starts `a94014bf`; among production files only `claude-agent.ts` is modified and no existing test is in `git diff`; the registration diff is one line in `pr-review.yml` (no comma, YAML parses), one entry in `vitest.config.ts` and two rows in `CLAUDE.md`; `tsc` is clean; the new test, the characterization file and the replica `cooldown-stop-loss-ghost-close` test pass together (131 tests); ESLint shows 0 errors and the same 3 warnings at `:76`, `:723` and `:1137`. It matched the spec and found no CRITICAL, HIGH or MEDIUM issue. Not re-run in this pass: the full suite, the coverage run and the four mutations (taken from the implementation run: 1289 in 84 files; 30/30 statements and 33/33 branches; the four mutations killed).

---

## Requirements Verification

| ID | Requirement (summary) | Status | Notes |
|----|----------------------|--------|-------|
| FR-01 | Create `ghost-close.ts` | ✅ | 123 lines, LF |
| FR-02 | Move `:382-477` | ✅ | Now `ghost-close.ts:27-122` (96 lines) |
| FR-03, FR-04 | One export, no other top-level declaration; inline parameter type | ✅ | Only `processClosedPositions` is exported; the type is written inline in the signature |
| FR-05 | One call replaces the loop | ✅ | `claude-agent.ts:379` |
| FR-06 | Detection block, hoist and blank line stay | ✅ | `claude-agent.ts:357-377` (step comment, `evaluations`, `closedContexts`, the detection `try/catch` and the hoist) unchanged; the call is at `:379`, then the blank line and `// 6. Analysis cycle` at `:381` |
| FR-07 | The `getActiveCooldowns` await stays before the call | ✅ | `claude-agent.ts:375-377`, the diff shows no change there |
| FR-08, FR-09 | Loop copied without change; only CRLF to LF | ✅ | `cmp` of `ghost-close.ts:27-122` with the saved HEAD `:382-477`: identical |
| FR-10 | Logic, texts, literals, order unchanged | ✅ | Inside the byte-compared block |
| FR-11 | Signature and closing brace are the only added lines of the function | ✅ | `ghost-close.ts:10-26` (signature, laid out over several lines per Q-1) and `:123` |
| FR-12, FR-13 | Parameter types and names | ✅ | Seven properties named as the old variables, with the types of the spec |
| FR-14 | Pushes into the received array | ✅ | The test asserts `evaluations` is the same array object |
| FR-15, FR-16 | Eight imports in order; one blank line | ✅ | `ghost-close.ts:1-8`, blank `:9` |
| FR-17, FR-18 | No import of `claude-agent`; no cycle | ✅ | grep: 0; only `claude-agent.ts` and the new test import the module; none of the modules it imports mentions `claude-agent` |
| FR-19 | LF and one trailing newline | ✅ | 0 CR; file ends `}\n` |
| FR-20 | Nothing fixed | ✅ | See Findings |
| FR-21 | One statement at the same indent | ✅ | `claude-agent.ts:379` |
| FR-22 | Import after `./exit-rules` | ✅ | `claude-agent.ts:28` (the spec said `:30` at HEAD numbering; the two own-line `./alpaca` imports removed above it move it up by two) |
| FR-23 to FR-26 | Remove exactly the eight names; trim mixed lines; keep the rest | ✅ | The diff against HEAD shows only those removals; `./db` keeps three names, `./exit-cooldown` keeps `computeCooldownUntil`, `./stock-selector` keeps two names |
| FR-27 | Another newly unused import | ✅ | None: `tsc` clean, ESLint shows the same 3 warnings |
| FR-28 | No other line of `claude-agent.ts` changed | ✅ | numstat `5 103`: 1 call + 1 import + 3 trimmed lines added; 96 loop + 4 own-line + 3 trimmed lines removed |
| FR-29 | CRLF and CR = lines | ✅ | 1484 / 1484 (was 1582 / 1582; 1484 was the predicted size) |
| FR-30 | No re-export | ✅ | |
| FR-31 | `vitest.config.ts` entry | ✅ | After `exit-rules.ts` |
| FR-32 | `pr-review.yml` entry, no comma | ✅ | `:91`, same indent; YAML parses |
| FR-33, FR-34, FR-35 | CLAUDE.md rows and reason text | ✅ | After the `exit-rules.ts` rows (`:95` and `:240`); the same text in both |
| FR-36 | CR counts before and after | ✅ | CLAUDE.md 325/325 -> 327/327; vitest 0/22 -> 0/22; pr-review 0/259 -> 0/260 |
| FR-37 | No other line or document changed | ✅ | numstat: pr-review `1 0`, CLAUDE.md `2 0`, vitest `1 1` |
| FR-38 | YAML parses | ✅ | `js-yaml` |
| FR-39, FR-40 | Baseline recorded and matched | ✅ | HEAD `3defc7c`; tsc clean; characterization 87/87 x3; full 1273 in 83 files; 3 known ESLint warnings; 131 hashes (46 `src/lib/*.ts`, 81 goldens, `docs-5`, 3 registration files); nothing differed |
| FR-41 | HEAD text saved | ✅ | `:382-477` saved outside the repo and compared |
| FR-42, FR-43 | Goldens unchanged; stop on a difference | ✅ | N/A: none changed |
| FR-44 | Existing tests unedited | ✅ | |
| FR-45 | Three spec files untouched | ✅ | `docs-5` `tasks.md` `a94014bf...` before and after; `extract-exit-rules/review.md` and `step0-report.md` not touched by this change |
| FR-46 | Observe first | ✅ | Harness for a, b, d; a disposable test wrapping a verbatim copy of the loop for the rest; both deleted |
| FR-47 to FR-53 | Cases | ✅ | Values in `design.md` |
| FR-54, FR-55 | Values recorded; disposable files deleted | ✅ | Not in `git status` |
| FR-56 | RED for the right reason | ✅ | `Cannot find module '/src/lib/ghost-close'` |
| FR-57, FR-58 | Hoisted partial mocks of the six modules; console spies; restored | ✅ | `afterEach`: `restoreAllMocks` |
| FR-59, FR-60 | Cases a to g and the four step 0 branches | ✅ | 16 tests |
| FR-61 | No network or key | ✅ | |
| FR-62 | `tsc` passes | ✅ | |
| FR-63 | Characterization x3 | ✅ | 87/87 each |
| FR-64 | Full suite and count | ✅ | 1289 in 84 files (1273 + 16) |
| FR-65 | ESLint, nothing new | ✅ | 0 errors; the same 3 warnings, now at `:76`, `:723` and `:1137` as predicted |
| FR-66 | Goldens identical | ✅ | 81 tracked, none changed |
| FR-67 | Byte comparison | ✅ | Equal |
| FR-68 | `claude-agent.ts` diff against HEAD | ✅ | Only the loop-to-call replacement, the import and the eight name trims |
| FR-69 | Expected 1484 lines | ✅ | |
| FR-70 | Coverage of `ghost-close.ts` | ✅ | Full suite and own test alone: 30/30 statements and 33/33 branches (before the move the loop had 28/30 and 30/33) |
| FR-71 | CR per file | ✅ | `claude-agent.ts` 1484/1484, `CLAUDE.md` 327/327; the LF files and the new files 0 |
| FR-72 | Only allowed files | ✅ | Modified: `claude-agent.ts`, `pr-review.yml`, `vitest.config.ts`, `CLAUDE.md` (and `docs-5` `tasks.md` and `extract-exit-rules/review.md`, modified before this change); new: module, test, spec files |
| FR-73 | Other hashes unchanged | ✅ | Only `claude-agent.ts` differs among the `src/lib/*.ts`; `ghost-close.ts` is new |
| FR-74, FR-75 | The four step 0 mutations are killed | ✅ | See below |
| FR-76 | Copy and temporary files deleted | ✅ | The `node_modules` link was removed before the folder; the repo `node_modules` is intact |
| FR-77 to FR-79 | This review; old and new lines; lists | ✅ | See Findings |
| FR-80 | No commit or push | ✅ | |
| NFR-01 to NFR-04 | No behaviour change, no network, no secret, coverage | ✅ | |
| C-01 to C-06 | Constraints | ✅ | |

**Mutation re-check** (against `ghost-close.ts` in a copy outside the repo, `ghost-close.test.ts` only; the copy passed 16/16 before mutating):

| Mutation | Result | Tests that fail |
|----------|--------|-----------------|
| `pnlPct < 0` to `<= 0` (first branch) | killed | 3: no sell order, sell at the buy price, sell order without a price |
| fallback `: ctx.buyPrice` to `: 0` | killed | 2: no sell order, sell order without a price |
| drop `cooldownDates !== null` (first branch) | killed | 1: loss without cooldown dates |
| loss `[COOLDOWN_SKIP]` text changed | killed | 1: loss with a previous cooldown |

## Protected Zone Audit

| File | Status | Notes |
|------|--------|-------|
| src/lib/config.ts | UNTOUCHED | |
| src/lib/claude-agent.ts | MODIFIED (authorized) | One loop replaced by a call, one import, three trimmed import lines and four deleted import lines |
| src/lib/risk-manager.ts | UNTOUCHED | |
| src/lib/indicators.ts | UNTOUCHED | |
| src/lib/news-intelligence.ts | UNTOUCHED | |
| src/lib/watchlist-monitor.ts | UNTOUCHED | |
| src/lib/learning.ts | UNTOUCHED | |
| .github/workflows/pr-review.yml | MODIFIED (authorized) | One line |
| vitest.config.ts | MODIFIED (authorized) | One entry |
| CLAUDE.md | MODIFIED (authorized) | Two table rows |

## Pattern Compliance

| Check | Status | Notes |
|-------|--------|-------|
| Analyst purity | ✅ | No change to the Claude call, prompt, parameters or the forced `HOLD`; the moved code makes no Claude call |
| Supabase patterns | ✅ | No new query; the loop keeps calling the same `db` helpers |
| TypeScript quality | ✅ | No `any` in the new test; the moved function is 114 lines (the loop is copied unchanged, see L-1); module 123 lines (< 800) |
| Security | ✅ | No secrets; `.env.local` was not copied for the mutation run |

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
  - A ghost close without a sell order (or with a sell order that has no filled price) is evaluated at the buy price: P&L 0.00%, logged as a SELL and given a `GHOST_CLOSE_PROFIT` cooldown until the end of the trading day.
  - With `cooldownDates` null (`getNextTradingDay` failed) the loop does the bookkeeping but writes no cooldown and logs nothing about it.
  - `getActiveCooldowns()` is read twice per cycle, at `claude-agent.ts:376` (the hoist) and at `:444`, and neither read is inside a `try/catch`.
  - The outer `catch` of the loop swallows every error of the per-context sequence: if `removeOpenPositionContext` throws after `evaluateClosedTrade`, the evaluation stays in `evaluations` but no audit log or cooldown is written for that symbol.
  - The `[COOLDOWN_PERSIST]`, `[COOLDOWN_SKIP]` and `[DETECT-CLOSED]` texts and the two failure texts of the loop are now pinned by `ghost-close.test.ts`, but not by any characterization golden.
  - `existingCooldowns` is `Map<string, string>` while the loop writes `GHOST_CLOSE_PROFIT`, which is not an `ExitReason` (a known QUIRK, scenario (q)).
  - The detection `try/catch` (`:360-372`) and the hoist stay inline in `runAgentCycle`; the `detectClosedPositions` catch (`:362-372`) is still not covered by any test.
- **L-2** Documents that mention the ghost-close (not fixed): `SDD.md:29` (step 7, the learning step, still accurate) and 23 old spec folders (for example `characterization-harness-0d-1` and `0d-2`, `fix-cooldown-stop-loss-ghost-close`, `fix-cooldown-ghost-close-overwrite`, `fix-sell-timestamp-precision-normalization`, `detect-closed-positions-guard`), several of which cite `claude-agent.ts` line numbers that were already stale. `CLAUDE.md` and `.claude/` do not mention the loop.
- **L-3** `specs/docs-5-selector-criteria/tasks.md` and `specs/extract-exit-rules/review.md` are still modified and uncommitted (both before this change).

---

## Decision

**APPROVED** — No CRITICAL or HIGH findings. Ready to commit.
