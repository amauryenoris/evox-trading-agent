# Requirements — CHANGE move-11: extract the exit-reason cooldown persistence from runAgentCycle (pure move, no behaviour change)

Baseline (re-measured on 2026-12-07 before any edit): HEAD `531bc11`; `git status` shows `specs/docs-5-selector-criteria/tasks.md` and `specs/extract-exit-rules/review.md` modified (neither is part of this change; the SHA-256 of `docs-5` `tasks.md` starts `a94014bf`) and `specs/thin-run-agent-cycle/{step0-report,mutation-report}.md` and this folder's `step0-report.md` untracked. `claude-agent.ts` CRLF 1484/1484; `CLAUDE.md` CRLF 327/327; `vitest.config.ts` LF 22 lines, 0 CR; `pr-review.yml` LF 260 lines, 0 CR. tsc clean; characterization 87/87 three times; full suite 1289 tests in 84 files; ESLint on `claude-agent.ts`: 3 warnings at `:76`, `:723`, `:1137`; 81 goldens; 47 `src/lib/*.ts`.

The change is delivered in two parts. PART A: this spec, the baseline, the observation and the failing test. PART B: the module, the call-site edit, the registration and the verification. Sections C, D and F below are planned from the approved step 0 report; the text of PART B prevails where it differs.

## Functional Requirements

### A. What moves

FR-01: The system shall create the module `src/lib/exit-cooldown-persistence.ts`.
FR-02: The system shall move the statement `claude-agent.ts:328-355` (`try {` to the closing brace of its `catch`, 28 lines) to the new module.
FR-03: The system shall leave the two comment lines `claude-agent.ts:326-327` in `runAgentCycle`, directly above the call (decision D-1, option A).
FR-04: The new module shall export exactly one symbol, the function `persistExitReasonCooldowns`.
FR-05: The new module shall contain no top-level declaration other than its imports and that function.
FR-06: The parameter type shall be written inline.
FR-07: The parameter `cooldownDates` shall be typed `{ endOfTradingDay: Date; nextTradingDay1: Date; nextTradingDay3: Date } | null`.
FR-08: The parameter `exitReasons` shall be typed `ReadonlyMap<string, ExitReason>`.

### B. Pure move

FR-09: The system shall copy the moved statement without any textual change.
FR-10: The system shall convert only the line endings (CRLF to LF) when copying.
FR-11: The new module shall import `computeCooldownUntil` from `'./exit-cooldown'`.
FR-12: The new module shall import `upsertSymbolCooldown` from `'./db-cooldowns'`.
FR-13: The new module shall import the type `ExitReason` from `'./types'`.
FR-14: The new module shall not import from `./claude-agent`.
FR-15: The new module shall be written with LF line endings.
FR-16: The system shall not fix anything it observes; observations are listed only.

### C. Edits to claude-agent.ts (PART B)

FR-17: The system shall replace `:328-355` with `  await persistExitReasonCooldowns({ cooldownDates, exitReasons })`.
FR-18: The system shall keep that call before the `getActiveCooldowns()` read of the `existingCooldowns` hoist (`:376` today).
FR-19: The system shall add `import { persistExitReasonCooldowns } from './exit-cooldown-persistence'` after the `./ghost-close` import.
FR-20: The system shall remove the import line of `computeCooldownUntil`.
FR-21: The system shall remove only the name `upsertSymbolCooldown` from the `./db-cooldowns` import.
FR-22: The system shall not change any other line of `claude-agent.ts`.
FR-23: `claude-agent.ts` shall end with 1457 lines with a CR count equal to its line count.

### D. Registration (PART B)

FR-24: The system shall add `'src/lib/exit-cooldown-persistence.ts'` to `coverage.include` in `vitest.config.ts`.
FR-25: The system shall add `"src/lib/exit-cooldown-persistence.ts"` to the `PROTECTED_ZONE` array of `.github/workflows/pr-review.yml`.
FR-26: The system shall add one row for the module to the `src/lib/` File Structure table of `CLAUDE.md`.
FR-27: The system shall add one row for the module to the "Confirm with Amaury before touching" table of `CLAUDE.md`.
FR-28: The system shall correct the parenthetical of the `exit-cooldown.ts` row of `CLAUDE.md` so that it no longer names `claude-agent.ts` as its user (decision D-2).

### E. Observation and failing test (PART A)

FR-29: The system shall run a verbatim copy of `:328-355` before writing any expected value.
FR-30: The system shall record in `design.md` the observed values, console texts and call order of the 11 cases.
FR-31: The system shall delete every disposable file of the observation.
FR-32: The test `src/lib/__tests__/exit-cooldown-persistence.test.ts` shall import `persistExitReasonCooldowns` from `'../exit-cooldown-persistence'`.
FR-33: The test shall mock `../db-cooldowns` only, with a hoisted `vi.mock`.
FR-34: The test shall use deferred promises instead of timers.
FR-35: The test shall restore its spies in `afterEach`.
FR-36: When the reason is `Z_SCORE_EXIT`, `PROFIT_TARGET` or `SMA5_RECLAIM`, the function shall write the cooldown until the end of the trading day (case 1).
FR-37: When the reason is `TRAILING_STOP` or `EMA_FAILURE`, the function shall write the cooldown until the next trading day (case 2).
FR-38: When the reason is `STOP_LOSS`, the function shall write the cooldown until the third trading day (case 3).
FR-39: When the reason is `TIME_STOP` or `UNKNOWN`, the function shall write nothing and print nothing (case 4).
FR-40: If the map is empty and the dates exist, the function shall write nothing and print nothing (case 5).
FR-41: If `cooldownDates` is null, the function shall print the "skipped" error line without writing (cases 6 and 7).
FR-42: The function shall start every write, in map order, before it prints any `[COOLDOWN_PERSIST]` line (case 8).
FR-43: If a write rejects, the function shall resolve after printing the "block failed" error line (case 9).
FR-44: If a write throws synchronously, the function shall still start the following writes (case 10).
FR-45: The function shall leave the input map unchanged (case 11).
FR-46: The test shall fail before the module exists only because the module is missing.

### F. Verification and report (PART B)

FR-47: The system shall byte-compare the moved statement with the saved HEAD text after CRLF to LF.
FR-48: The system shall pass `tsc --noEmit`.
FR-49: The system shall pass the characterization file three times (87/87).
FR-50: The system shall pass the full suite with the 1289 previous tests plus the new ones in 85 files.
FR-51: The system shall show the SHA-256 of the 81 goldens identical to the baseline.
FR-52: The system shall run ESLint on the touched files with no new finding.
FR-53: The system shall measure the coverage of the new module.
FR-54: The system shall check mutations of the moved code in a copy outside the repo.
FR-55: The system shall write `specs/extract-exit-cooldown-persistence/review.md`.
FR-56: The system shall not commit or push.

## Non-Functional Requirements

NFR-01: The change shall not alter any behaviour, comparison, literal, log text or order of effects.
NFR-02: Verification shall make no network call.
NFR-03: The change shall not read or copy `.env.local`.

## Constraints

C-01: `src/lib/claude-agent.ts` (Protected Zone) shall be edited only as stated in FR-17 to FR-23, with an explicit Amaury/Jorge authorization for this change.
C-02: The system shall not modify any other existing production file, existing test, golden or package file.
C-03: PART A shall edit no existing file.
C-04: PART A shall not create the module.
C-05: Every command shall run from a working directory with an uppercase drive letter.

## Out of Scope

- Making `upsertSymbolCooldown` report a returned RPC error to its caller.
- Changing the fail-fast behaviour of `Promise.all`.
- Moving any other block of `runAgentCycle`.
- The three known ESLint warnings.
- The replica test `cooldown-stop-loss-ghost-close`.
