# Requirements — CHANGE split-9: extract enforceExitRules from claude-agent.ts (pure move, no behaviour change)

Baseline (from the prompt, re-measured at spec time; the implementation re-measures it again and stops and reports if anything differs): HEAD `a2db83c`; `git status --short` shows only `specs/docs-5-selector-criteria/tasks.md` modified (not part of this change; SHA-256 starts `a94014bf`) plus this untracked spec folder; `claude-agent.ts` is CRLF, 1946 lines, 1946 CR; `CLAUDE.md` CRLF 323/323; `.claude/skills/search-first.md` LF 0/44; `vitest.config.ts` LF 0/22; `pr-review.yml` LF 0/258. tsc clean; characterization 87/87; full suite 1263 tests in 82 files; 81 goldens; ESLint on `claude-agent.ts`: the same 3 warnings (`:443`, `:1185`, `:1599`); 127 hashes (45 `src/lib/*.ts`, 81 goldens, `docs-5` `tasks.md`). Line numbers are those of `claude-agent.ts` at that HEAD and are re-read at implementation. `specs/extract-exit-rules/step0-report.md` already exists (untracked) and stays untouched.

## Functional Requirements

### A. What moves

FR-01: The system shall create the module `src/lib/exit-rules.ts`.
FR-02: The system shall move the block `claude-agent.ts:86-437` to the new module: the banner "EXIT RULES — deterministic exits run before Claude analysis" (`:86-88`), the blank line `:89` and `export async function enforceExitRules(` (`:90`) to its closing `}` (`:437`), 352 lines.
FR-03: The new module shall export `enforceExitRules` (the function is already declared with `export`).
FR-04: The new module shall contain no other top-level symbol: no other export, no helper, no constant.
FR-05: The system shall delete from `claude-agent.ts` lines `:86-438`, which includes the blank line after the function (353 lines).
FR-06: The system shall leave the "EXECUTION GATES" banner (`:439`), `checkOvertradingLimit`, `COOLDOWN_UNKNOWN_EXIT_REASON`, `mrRangingAdxFloor`, `trendPullbackMacdFloor` and `lowAdxMacdBoost` in `claude-agent.ts` unchanged.
FR-07: The system shall leave the call site in `runAgentCycle` (`return await enforceExitRules(positions, indicatorsCache, openCtxs, account)`, `:686`) unchanged.

### B. Pure move

FR-08: The system shall copy the moved block without any textual change, apart from the import block at the top of the module.
FR-09: The system shall convert only the line endings (CRLF to LF) when copying.
FR-10: The system shall keep every logic branch, text, log message, literal, constant value, import order inside the moved function and order of operations unchanged.
FR-11: The system shall keep the signature and the name of `enforceExitRules` unchanged.
FR-12: The new module shall contain exactly these ten imports, in this order, with the same specifiers `claude-agent.ts` uses today: `randomUUID` from `'crypto'`; `getOrders`, `closePosition`, `getLatestSellOrder` from `'./alpaca'`; `insertAgentLogEntry`, `updatePositionContext` from `'./db'`; `evaluateClosedTrade`, `removeOpenPositionContext`, `saveOpenPositionContext` from `'./learning'`; `getProfitFloorSettings`, `getProfitTargetPct`, `isHigherByTick`, `roundDownToTick`, `TRAILING_ACTIVATION_PCT` from `'./protective-stop'`; `getPeakHighSinceLastCheck` from `'./peak-high'`; `applyProfitFloor`, `replaceProtectiveOrder`, `resolveEntryPrice`, `submitStopWithRetry` from `'./protective-orders'`; `isSma5ExitConditionMet` from `'./sma5-exit'`; `getTradingDaysOpen`, `toExitReason` from `'./exit-cooldown'`; and the types `AgentLogEntry`, `AlpacaAccount`, `AlpacaPosition`, `OpenPositionContext`, `TechnicalIndicators`, `ExitReason`, `EnforceExitResult` through `import type ... from './types'`.
FR-13: The new module shall have one blank line between the import block and the banner.
FR-14: The new module shall not import from `./claude-agent`.
FR-15: The system shall confirm that no local module imports `exit-rules.ts` except `claude-agent.ts` and the new test (no import cycle), and that none of the modules it imports imports `claude-agent.ts`.
FR-16: The new module shall be written with LF line endings and shall end with exactly one trailing newline.
FR-17: The system shall not fix or change anything it observes (see Out of Scope); observations are listed only.

### C. Edits to claude-agent.ts (and only these)

FR-18: The system shall add `import { enforceExitRules } from './exit-rules'` to `claude-agent.ts`, directly after the `./stop-loss-enforcement` import (`:29`).
FR-19: The system shall add `enforceExitRules` to the existing `export { submitStopWithRetry, ... }` statement (`:79`) and shall not add another export statement.
FR-20: The system shall remove from the imports of `claude-agent.ts` exactly these 16 names and no other: `getOrders`; `updatePositionContext`; `getProfitFloorSettings`, `getProfitTargetPct`, `isHigherByTick`, `roundDownToTick`, `TRAILING_ACTIVATION_PCT`; `getPeakHighSinceLastCheck`; `applyProfitFloor`, `replaceProtectiveOrder`, `resolveEntryPrice`; `isSma5ExitConditionMet`; `toExitReason`; `AlpacaAccount`, `AlpacaPosition`, `EnforceExitResult`.
FR-21: The system shall delete the whole `./protective-stop` import statement and the whole `./peak-high` import line, because every name they import is removed.
FR-22: The system shall trim, not delete, the mixed import lines: `./alpaca` (keep the other names), `./db` (keep the other five names), `./protective-orders` (keep `submitStopWithRetry`), `./sma5-exit` (keep `evaluateSma5EntryGate` and `buildTrend3DayAboveSma5Reason`), `./exit-cooldown` (keep `getTradingDaysOpen` and `computeCooldownUntil`) and the `import type ... './types'` block (keep the other types).
FR-23: The system shall keep these imports in `claude-agent.ts`: `randomUUID`, `closePosition`, `getLatestSellOrder`, `insertAgentLogEntry`, `saveOpenPositionContext`, `evaluateClosedTrade`, `removeOpenPositionContext`, `getTradingDaysOpen`, `submitStopWithRetry`, `AgentLogEntry`, `OpenPositionContext`, `TechnicalIndicators` and `ExitReason`.
FR-24: If `tsc` or ESLint show another newly unused import, the system shall remove only that one and report it.
FR-25: The system shall not change any other line of `claude-agent.ts`.
FR-26: The system shall write every touched line of `claude-agent.ts` in CRLF and keep its CR count equal to its line count.
FR-27: The system shall not edit `run-cycle.ts` or any existing test; they keep importing `enforceExitRules` from `./claude-agent` and `../claude-agent`.

### D. Registration and docs

FR-28: The system shall add `'src/lib/exit-rules.ts'` to `coverage.include` in `vitest.config.ts`, after `'src/lib/stop-loss-enforcement.ts'`.
FR-29: The system shall add `"src/lib/exit-rules.ts"` to the `PROTECTED_ZONE` array in `.github/workflows/pr-review.yml`, after `"src/lib/stop-loss-enforcement.ts"`, with the same indent and without a comma (the array is space-separated bash).
FR-30: The system shall add one `exit-rules.ts` row to the `src/lib/` File Structure table of `CLAUDE.md`, after the `stop-loss-enforcement.ts` row.
FR-31: The system shall add one `src/lib/exit-rules.ts` row to the "Confirm with Amaury before touching" table of `CLAUDE.md`, after the `src/lib/stop-loss-enforcement.ts` row.
FR-32: The reason text of both `CLAUDE.md` rows shall be "Evaluates every exit rule (profit target, stop, time stop, setup exit, trailing), reconciles orphaned positions and closes positions — an error can hold a losing position, sell early or leave a position without a stop".
FR-33: The system shall remove only the text ", exit rules" from the description of the `claude-agent.ts` row in the File Structure table of `CLAUDE.md` (line `:83`), and nothing else in that row.
FR-34: The system shall change `src/lib/claude-agent.ts` to `src/lib/exit-rules.ts` in the "Changing exit logic" row of `.claude/skills/search-first.md` (line `:14`), and nothing else in that file.
FR-35: The system shall record the CR count and line count of `pr-review.yml`, `vitest.config.ts`, `CLAUDE.md` and `search-first.md` before and after, and keep their line endings (LF, LF, CRLF, LF).
FR-36: The system shall not change any other line of those four files.
FR-37: The system shall confirm that `pr-review.yml` still parses as YAML.
FR-38: The system shall not edit any other document; `SDD.md` and the old specs that mention the function are listed, not fixed.

### E. Safety net

FR-39: The system shall record a baseline before any edit: `git status`, `git rev-parse HEAD`, `tsc --noEmit`, the characterization file three times (87/87), the full suite (1263 in 82 files), ESLint on `claude-agent.ts` (the same 3 warnings), CR and line count of every file to touch, the SHA-256 of the 81 goldens, of `docs-5` `tasks.md` and of every `src/lib/*.ts`.
FR-40: The system shall stop and report if the re-measured baseline differs from the one above.
FR-41: The system shall save the exact text of `claude-agent.ts:86-438` from HEAD to a temporary file outside the repo.
FR-42: The system shall not change, regenerate, edit or delete any golden.
FR-43: The system shall stop and report if any golden changes or if any existing test changes result.
FR-44: The system shall not edit any existing test.
FR-45: The system shall not touch `specs/docs-5-selector-criteria/tasks.md` and shall show its SHA-256 unchanged.

### F. Observation before the tests

FR-46: The system shall call the current `enforceExitRules` directly, with hoisted mocks of `../alpaca`, `../db`, `../learning` and `../peak-high` (the pattern of `mr-profit-floor-exit-rules.test.ts`), before writing any expected value, and shall record exact console texts and call order (through `invocationCallOrder`).
FR-47: The observation shall cover the close path with everything OK: the order of `closePosition`, the SELL entry push, `getLatestSellOrder`, `evaluateClosedTrade` and `removeOpenPositionContext`, the fields of the returned `decisions[0]` and the content of `exitReasons`.
FR-48: The observation shall cover a cleanup failure (`evaluateClosedTrade` throwing after a successful close): the number of `closePosition` calls, whether the SELL entry is still returned, whether the context is removed, the `console.error` text and that nothing is rethrown.
FR-49: The observation shall cover a close failure (`closePosition` throwing): whether an entry is returned, the `console.error` text and whether any cleanup call happens.
FR-50: The observation shall cover an invalid or null ATR on a non-profit-floor setup (`:294-296`): the number and arguments of `updatePositionContext` calls, whether `replaceProtectiveOrder` is called, whether the position exits and the HOLD entry's error value.
FR-51: The observation shall cover the corrupt stop guard (`:322`): `ctx.trailingStop` at or above `highSinceEntry` with the trailing activated, and the stop value passed afterwards to `updatePositionContext`.
FR-52: The observation shall determine whether `[EXIT_REASON_CONFLICT]` (`:406-410`) is reachable, for example by passing the same symbol twice in `positions`; if it is, it shall record the exact text; if it is not, it shall say so and no test shall be written for it.
FR-53: The observation shall cover `insertAgentLogEntry` rejecting on the skip path (`:113`), on the HOLD check path (`:384`) and on the orphan alert path (`:185`): the exact `console.error` texts.
FR-54: The system shall record every observed value in `design.md` and shall use it as the expected value of the new tests.
FR-55: The system shall delete the disposable test afterwards.

### G. New unit tests (`src/lib/__tests__/exit-rules.test.ts`)

FR-56: The system shall confirm that the new test fails before the module exists, that the failure is the missing `../exit-rules` module, and shall show that output.
FR-57: The test shall import `enforceExitRules` from `../exit-rules` and mock `../alpaca`, `../db`, `../learning` and `../peak-high` with `vi.hoisted` and `vi.mock`.
FR-58: The test shall use fake timers or fixed ids where the observation needs them, spy on the console and restore everything in `afterEach`.
FR-59: The test shall cover the cases of FR-47 to FR-51 and FR-53, and the case of FR-52 only if it is reachable.
FR-60: The test shall use no network and no key.

### H. Verification and report

FR-61: The system shall pass `tsc --noEmit` after the move.
FR-62: The system shall pass the characterization file three times with identical results (87/87).
FR-63: The system shall pass the full suite and report the exact count against 1263 plus the new tests.
FR-64: The system shall run ESLint on `claude-agent.ts` and on the new files and report any error or any warning that is not one of the 3 known ones (which may change line).
FR-65: The system shall show the SHA-256 of all 81 goldens identical to the baseline.
FR-66: The system shall byte-compare the block of the new module with the saved HEAD `:86-437` after CRLF to LF.
FR-67: The system shall show that `claude-agent.ts` equals HEAD with `:86-438` deleted plus the import line, the export-line edit and the 16 name trims, by showing the diff against HEAD.
FR-68: The system shall measure the coverage of `exit-rules.ts` from the full suite (statements, branches, uncovered lines) and, for reference, from its own test.
FR-69: The system shall show the CR count per touched file (equal to the line count for `claude-agent.ts` and `CLAUDE.md`, zero for the LF files and the new files).
FR-70: The system shall show in `git diff --name-only` and `git status` only the allowed files.
FR-71: The system shall show the SHA-256 of every `src/lib/*.ts` unchanged except `claude-agent.ts`, with `exit-rules.ts` new, and of `docs-5` `tasks.md` unchanged.
FR-72: The system shall write `specs/extract-exit-rules/review.md` in the format of the previous reviews.
FR-73: The system shall report the old and new `file:line` of the block and the observed values.
FR-74: The system shall list, without fixing them, the documents that mention the symbol (`SDD.md` and the old specs) and the pending observations.
FR-75: The system shall delete every temporary file (the disposable test, the saved HEAD text, the coverage output).
FR-76: The system shall not commit or push.

## Non-Functional Requirements

NFR-01: The change shall not alter any behaviour, threshold, literal, log text or order of effects of the exit rules.
NFR-02: Verification shall make no network call and use no key.
NFR-03: The change shall print no secret value.
NFR-04: Coverage of `exit-rules.ts` shall be reported from the full suite and from its own test; no minimum is imposed on the full-suite figure because the block already has 11 uncovered statements that this change does not fix.

## Constraints

C-01: The system shall edit `src/lib/claude-agent.ts` only as stated in FR-05 and FR-18 to FR-26; the Amaury/Jorge authorization covers this change only.
C-02: The system shall edit `pr-review.yml` only as stated in FR-29, `vitest.config.ts` only as stated in FR-28, `CLAUDE.md` only as stated in FR-30 to FR-33 and `search-first.md` only as stated in FR-34.
C-03: The system shall not modify `run-cycle.ts`, `gate-importance.ts` or any other production file.
C-04: The system shall not touch any golden, settings or hook file.
C-05: The system shall not touch `specs/docs-5-selector-criteria/tasks.md` or `specs/extract-exit-rules/step0-report.md`.
C-06: The system shall not commit, push, branch or open a PR.

## Out of Scope

- Reducing the size of `enforceExitRules` (348 lines) or splitting it.
- Fixing the 11 uncovered statements, the `AlpacaPosition`-style import leftovers or any other finding.
- Switching `run-cycle.ts` to import from the new module.
- The three replica tests (`cooldown-stop-loss-ghost-close`, `trailing-stop-exit-reason-guard`, `trend-zle05-exit-rules-trial`), which do not import the real function.
- The `'0.05'` literal read in the orphan block (`:130`) and the three other `STOP_LOSS_PCT` reads in `claude-agent.ts`.
- The three known ESLint warnings and `checkOvertradingLimit`.
- Any other mention of the function in `SDD.md` or in old specs: listed only.
