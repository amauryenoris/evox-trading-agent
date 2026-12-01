# Requirements — CHANGE split-10: extract the ghost-close loop from runAgentCycle (pure move, no behaviour change)

Baseline (re-measured at spec time on 2026-12-01; the implementation re-measures it again and stops and reports if anything differs): HEAD `3defc7c`; `git status --short` shows `specs/docs-5-selector-criteria/tasks.md` and `specs/extract-exit-rules/review.md` modified (neither is part of this change; the SHA-256 of `docs-5` `tasks.md` starts `a94014bf`) plus this untracked spec folder. `claude-agent.ts` is CRLF, 1582 lines, 1582 CR. `CLAUDE.md` CRLF 325/325; `vitest.config.ts` LF 0/22; `pr-review.yml` LF 0/259. tsc clean; characterization 87/87; full suite 1273 tests in 83 files; 81 goldens; ESLint on `claude-agent.ts`: the same 3 warnings at `:79`, `:821` and `:1235`; 128 hashes (46 `src/lib/*.ts`, 81 goldens, `docs-5` `tasks.md`). `specs/extract-ghost-close/step0-report.md` already exists (untracked) and stays untouched. Line numbers are those of `claude-agent.ts` at that HEAD and are re-read at implementation.

## Functional Requirements

### A. What moves

FR-01: The system shall create the module `src/lib/ghost-close.ts`.
FR-02: The system shall move the loop `claude-agent.ts:382-477` (`for (const ctx of closedContexts) {` to its closing `}`, 96 lines) to the new module.
FR-03: The new module shall export exactly one symbol, the function `processClosedPositions`.
FR-04: The new module shall contain no other top-level declaration than its imports and that function; the parameter type shall be written inline and not exported.
FR-05: The system shall replace the moved loop in `runAgentCycle` with one call to `processClosedPositions`.
FR-06: The system shall leave in `runAgentCycle` unchanged the block `:360-374` (the step comment, `const evaluations`, `let closedContexts` and the `detectClosedPositions` try/catch), the `existingCooldowns` hoist (`:376-380`) and the blank line `:478` after the loop.
FR-07: The system shall keep the `await getActiveCooldowns()` of the hoist before the call, so that it still runs between the detection and the loop.

### B. Pure move

FR-08: The system shall copy the loop body without any textual change.
FR-09: The system shall convert only the line endings (CRLF to LF) when copying.
FR-10: The system shall keep every logic branch, log text, literal, comparison, call argument and order of operations of the loop unchanged.
FR-11: The system shall write the function as `export async function processClosedPositions({ closedContexts, existingCooldowns, cooldownDates, account, positions, timestamp, evaluations }: { ... }): Promise<void> {` followed by the loop and a closing `}`; the signature lines and that closing brace shall be the only lines of the function not copied from HEAD.
FR-12: The inline parameter type shall be: `closedContexts` as `OpenPositionContext[]`; `existingCooldowns` as `Map<string, string>`; `cooldownDates` as `{ endOfTradingDay: Date; nextTradingDay1: Date; nextTradingDay3: Date } | null`; `account` as `AlpacaAccount`; `positions` as `AlpacaPosition[]`; `timestamp` as `string`; `evaluations` as `TradeEvaluation[]`.
FR-13: The property names of the parameter shall equal the names of the variables the loop uses today, so that the loop body needs no renaming.
FR-14: The function shall push into the `evaluations` array it receives and shall not copy it, so that the array returned by `runAgentCycle` is the same object.
FR-15: The new module shall contain exactly these eight import statements, in this order, with the same specifiers `claude-agent.ts` uses today: `randomUUID` from `'crypto'`; `getLatestSellOrder`, `normalizeTimestampPrecision` from `'./alpaca'`; `insertAgentLogEntry`, `tradeEvaluationExists` from `'./db'`; `evaluateClosedTrade`, `removeOpenPositionContext` from `'./learning'`; `getTradingDaysOpen` from `'./exit-cooldown'`; `recordSelectionOutcome` from `'./stock-selector'`; `upsertSymbolCooldown` from `'./db-cooldowns'`; and `import type { AlpacaAccount, AlpacaPosition, OpenPositionContext, TechnicalIndicators, TradeEvaluation } from './types'`.
FR-16: The new module shall have one blank line between the import block and the function.
FR-17: The new module shall not import from `./claude-agent`.
FR-18: The system shall confirm that no local module imports `ghost-close.ts` except `claude-agent.ts` and the new test, and that none of the modules it imports mentions `claude-agent` (no import cycle).
FR-19: The new module shall be written with LF line endings and shall end with exactly one trailing newline.
FR-20: The system shall not fix or change anything it observes (see Out of Scope); observations are listed only.

### C. Edits to claude-agent.ts (and only these)

FR-21: The system shall replace lines `:382-477` with one statement at the same two-space indent: `await processClosedPositions({ closedContexts, existingCooldowns, cooldownDates, account, positions, timestamp, evaluations })`.
FR-22: The system shall add `import { processClosedPositions } from './ghost-close'` directly after the `./exit-rules` import (`:29`).
FR-23: The system shall remove from the imports of `claude-agent.ts` exactly these eight names and no other: `getLatestSellOrder`, `normalizeTimestampPrecision`, `evaluateClosedTrade`, `removeOpenPositionContext`, `insertAgentLogEntry`, `tradeEvaluationExists`, `getTradingDaysOpen`, `recordSelectionOutcome`.
FR-24: The system shall remove the four names `getLatestSellOrder`, `normalizeTimestampPrecision`, `evaluateClosedTrade` and `removeOpenPositionContext` by deleting their own lines from the `./alpaca` and `./learning` blocks.
FR-25: The system shall trim, not delete, the mixed import lines: `./db` (keep `getAllOpenPositionContexts`, `getTodayBuyExecutions`, `insertSelectionFailure`), `./exit-cooldown` (keep `computeCooldownUntil`) and `./stock-selector` (keep `selectStocksForAnalysis` and `SelectionStepError`).
FR-26: The system shall keep these imports in `claude-agent.ts`: `randomUUID`, `upsertSymbolCooldown`, `getActiveCooldowns`, `TradeEvaluation`, `OpenPositionContext`, `TechnicalIndicators`, `closePosition`, `detectClosedPositions`, `computeCooldownUntil`, `ExitReason`, `AgentLogEntry` and `saveOpenPositionContext`.
FR-27: If `tsc` or ESLint show another newly unused import, the system shall remove only that one and report it.
FR-28: The system shall not change any other line of `claude-agent.ts`.
FR-29: The system shall write every touched line of `claude-agent.ts` in CRLF and keep its CR count equal to its line count.
FR-30: The system shall not add a re-export of `processClosedPositions`.

### D. Registration

FR-31: The system shall add `'src/lib/ghost-close.ts'` to `coverage.include` in `vitest.config.ts`, after `'src/lib/exit-rules.ts'`.
FR-32: The system shall add `"src/lib/ghost-close.ts"` to the `PROTECTED_ZONE` array in `.github/workflows/pr-review.yml`, after `"src/lib/exit-rules.ts"`, with the same indent and without a comma (the array is space-separated bash).
FR-33: The system shall add one `ghost-close.ts` row to the `src/lib/` File Structure table of `CLAUDE.md`, after the `exit-rules.ts` row.
FR-34: The system shall add one `src/lib/ghost-close.ts` row to the "Confirm with Amaury before touching" table of `CLAUDE.md`, after the `src/lib/exit-rules.ts` row.
FR-35: The reason text of both `CLAUDE.md` rows shall be "Handles positions Alpaca closed on its own (GTC stop or external order): evaluates the trade, clears the context, logs the SELL and writes the re-entry cooldown — an error can leave a stale context or let a stopped-out symbol be bought again".
FR-36: The system shall record the CR count and line count of `pr-review.yml`, `vitest.config.ts` and `CLAUDE.md` before and after, and keep their line endings (LF, LF, CRLF).
FR-37: The system shall not change any other line of those three files and shall not edit any other document.
FR-38: The system shall confirm that `pr-review.yml` still parses as YAML.

### E. Safety net

FR-39: The system shall record a baseline before any edit: `git status`, `git rev-parse HEAD`, `tsc --noEmit`, the characterization file three times (87/87), the full suite (1273 in 83 files), ESLint on `claude-agent.ts` (the same 3 warnings), CR and line count of every file to touch, and the SHA-256 of all golden files, of `docs-5` `tasks.md` and of every `src/lib/*.ts`.
FR-40: The system shall stop and report if the re-measured baseline differs from the one above.
FR-41: The system shall save the exact text of `claude-agent.ts:382-477` from HEAD to a temporary file outside the repo.
FR-42: The system shall not change, regenerate, edit or delete any golden.
FR-43: The system shall stop and report if any golden changes or if any existing test changes result.
FR-44: The system shall not edit any existing test.
FR-45: The system shall not touch `specs/docs-5-selector-criteria/tasks.md`, `specs/extract-exit-rules/review.md` or `specs/extract-ghost-close/step0-report.md`.

### F. Observation before the tests

FR-46: The system shall run the current code before writing any expected value, through the characterization harness where a scenario reaches the case and through a disposable test wrapping a verbatim copy of the loop text in a local async function where it does not, and shall say in `design.md` which method produced each value.
FR-47: The observation shall cover a context with no sell order: the sell price equals the buy price, the P&L is 0, the cooldown is `GHOST_CLOSE_PROFIT` until the end of the trading day, and `confirmed=false`.
FR-48: The observation shall cover a sell order filled at exactly the buy price (P&L 0).
FR-49: The observation shall cover `cooldownDates` null with a loss: no cooldown write, no exception, and `evaluateClosedTrade` and `removeOpenPositionContext` still called.
FR-50: The observation shall record the exact texts of `[COOLDOWN_PERSIST]` (loss; profit with `confirmed=`), `[COOLDOWN_SKIP]` (loss; profit with `pnl=`) and `[DETECT-CLOSED]`.
FR-51: The observation shall cover `insertAgentLogEntry` rejecting: the exact `[GHOST-CLOSE] Failed to insert agent_log for <S>:` text, and that the cooldown is still written.
FR-52: The observation shall cover `evaluateClosedTrade` throwing and `removeOpenPositionContext` throwing: the exact `Failed to evaluate closed trade for <S>:` text, that no cooldown is written for that symbol, and that the next context is processed.
FR-53: The observation shall cover two contexts: the per-context call order (`tradeEvaluationExists`, `getLatestSellOrder`, `evaluateClosedTrade`, `recordSelectionOutcome`, `removeOpenPositionContext`, `insertAgentLogEntry`, then the cooldown write) through `invocationCallOrder`, and that `evaluations` is the same array object.
FR-54: The system shall record every observed value in `design.md` and shall use it as the expected value of the new tests.
FR-55: The system shall delete the disposable files afterwards.

### G. New unit tests (`src/lib/__tests__/ghost-close.test.ts`)

FR-56: The system shall confirm that the new test fails before the module exists, that the failure is the missing `../ghost-close` module, and shall show that output.
FR-57: The test shall import `processClosedPositions` from `../ghost-close` and mock `../alpaca`, `../db`, `../db-cooldowns`, `../exit-cooldown`, `../learning` and `../stock-selector` with `vi.hoisted` and `vi.mock`, using the same specifiers as the harness.
FR-58: The test shall use fake or fixed time, spy on the console and restore everything in `afterEach`.
FR-59: The test shall cover the cases of FR-47 to FR-53.
FR-60: The test shall also cover the four branches the step 0 mutations showed unpinned: a loss at P&L 0 versus a loss below 0 (`<` versus `<=`), the sell-price fallback, `cooldownDates` null, and the loss `[COOLDOWN_SKIP]` text.
FR-61: The test shall use no network and no key.

### H. Verification

FR-62: The system shall pass `tsc --noEmit` after the move.
FR-63: The system shall pass the characterization file three times with identical results (87/87).
FR-64: The system shall pass the full suite and report the exact count against 1273 plus the new tests.
FR-65: The system shall run ESLint on `claude-agent.ts` and on the new files and report any error and any warning that is not one of the 3 known ones (expected at `:76`, `:723` and `:1137`).
FR-66: The system shall show the SHA-256 of all 81 goldens identical to the baseline.
FR-67: The system shall byte-compare the loop inside `ghost-close.ts` with the saved HEAD text after CRLF to LF.
FR-68: The system shall show that `claude-agent.ts` equals HEAD with the loop replaced by the call, plus the import line and the eight name trims, by showing the diff against HEAD.
FR-69: The system shall report that `claude-agent.ts` has the expected 1484 lines (1582 − 96 + 1 call + 1 import − 4 own-line imports), with CR equal to lines.
FR-70: The system shall measure the coverage of `ghost-close.ts` from the full suite and from its own test, reporting statements, branches and uncovered lines.
FR-71: The system shall show the CR count per touched file.
FR-72: The system shall show in `git diff --name-only` and `git status` only the allowed files.
FR-73: The system shall show the SHA-256 of every `src/lib/*.ts` unchanged except `claude-agent.ts`, with `ghost-close.ts` new, and of `docs-5` `tasks.md` unchanged.
FR-74: The system shall repeat, one at a time, the four mutations that survived in step 0, in a copy of the repo outside it (`node_modules` by link, no `.git`, no `.env.local`), against the loop inside `ghost-close.ts`, running `ghost-close.test.ts` only: `pnlPct < 0` to `pnlPct <= 0` in the first branch; the fallback `: ctx.buyPrice` to `: 0`; dropping `cooldownDates !== null` in the first branch; and changing the loss `[COOLDOWN_SKIP]` text.
FR-75: Each of those four mutations shall be killed by the new test; the system shall report any that survives.
FR-76: The system shall delete the copy and every temporary file, removing the `node_modules` link before the folder.

### I. Report

FR-77: The system shall write `specs/extract-ghost-close/review.md` in the format of the previous reviews.
FR-78: The system shall report the old and new `file:line` of the loop and of each touched import, and the observed values.
FR-79: The system shall list, without fixing them, the documents that mention the loop and the pending observations.
FR-80: The system shall not commit or push.

## Non-Functional Requirements

NFR-01: The change shall not alter any behaviour, comparison, literal, log text or order of effects of the ghost-close loop.
NFR-02: Verification shall make no network call and use no key.
NFR-03: The change shall print no secret value and shall not copy `.env.local` anywhere.
NFR-04: The coverage of the moved loop from its own test shall be reported; the full-suite coverage shall not fall below the 28/30 statements and 30/33 branches measured in step 0 for the loop.

## Constraints

C-01: The system shall edit `src/lib/claude-agent.ts` only as stated in FR-21 to FR-30; the Amaury/Jorge authorization covers this change only.
C-02: The system shall edit `pr-review.yml` only as stated in FR-32, `vitest.config.ts` only as stated in FR-31 and `CLAUDE.md` only as stated in FR-33 to FR-35.
C-03: The system shall not modify any other production file.
C-04: The system shall not touch any golden, settings or hook file.
C-05: The system shall not touch the three spec files named in FR-45.
C-06: The system shall not commit, push, branch or open a PR.

## Out of Scope

- Moving the `detectClosedPositions` try/catch or the `existingCooldowns` hoist (designs B and C of the step 0 report).
- Fixing any observation: a fantasma without a sell order being treated as a profit, the silent `cooldownDates` null path, the two unguarded `getActiveCooldowns()` reads (`:379`, `:542`), the unpinned log texts, the swallow-all outer `catch`.
- Any change to `learning.ts`, `detectClosedPositions` or the cooldown helpers.
- Editing the replica tests (`cooldown-stop-loss-ghost-close`, `trailing-stop-exit-reason-guard`), which import no real code.
- The three known ESLint warnings and `checkOvertradingLimit`.
- Documents that mention the ghost-close (23 old spec folders): listed only.
