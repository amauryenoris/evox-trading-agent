# Design — CHANGE split-9: extract enforceExitRules from claude-agent.ts (pure move, no behaviour change)

## Architecture Decision

Move 9 of the `claude-agent.ts` split and the largest one: `enforceExitRules` is the deterministic exit engine that runs before Claude's analysis. For each held position it applies, in order, the profit target, the setup exit, the time stop, the MEAN_REVERSION profit floor or the ATR trailing stop, reconciles orphaned positions, and, when an exit fires, closes the position and cleans up its context (`getLatestSellOrder`, `evaluateClosedTrade`, `removeOpenPositionContext`). It takes everything it needs as arguments (`positions`, `indicatorsCache`, `openContexts`, `account`), keeps no module state and has a single call site in `runAgentCycle` (`:686`), plus the exit-only runner `run-cycle.ts`. The STEP 0 report (`step0-report.md`) measured with the TypeScript checker that every free identifier of the function is an import of `claude-agent.ts`, none a module-level declaration. It moves to `src/lib/exit-rules.ts` with the same ten import specifiers, so the `vi.mock` calls of the existing tests (which resolve by file) keep intercepting. `claude-agent.ts` imports `enforceExitRules` back because `runAgentCycle` calls it, and re-exports it in the existing `export { ... }` statement so `run-cycle.ts` and four existing tests keep working unchanged.

## What moves (HEAD `a2db83c`)

| Item | Lines | Becomes |
|------|-------|---------|
| Banner "EXIT RULES — deterministic exits run before Claude analysis" | `:86-88` | moves with the code |
| Blank line between banner and function | `:89` | moves with the code |
| `export async function enforceExitRules(positions, indicatorsCache, openContexts, account)` | `:90-437` (348 lines) | unchanged, already `export` |
| Blank line after the function | `:438` | deleted, not copied |

Moved: `:86-437` (352 lines). Delete range in `claude-agent.ts`: `:86-438` (353 lines). The "EXECUTION GATES" banner (`:439-441`) stays and becomes the first thing after the export block. Constants `TREND_ZLE05_Z_EXIT`, `ATR_MULT` and `MIN_DISTANCE_PCT` are declared inside the function and move with it.

## Dependency audit (from the STEP 0 report, usage counts outside the block)

| Name | Source | Uses left in `claude-agent.ts` | Result |
|------|--------|-------------------------------|--------|
| `randomUUID` | `crypto` | 15 | stays |
| `closePosition` | `./alpaca` | 1 (`:994`) | stays |
| `getLatestSellOrder` | `./alpaca` | 1 (`:750`) | stays |
| `insertAgentLogEntry` | `./db` | 1 (`:770`) | stays |
| `saveOpenPositionContext` | `./learning` | 2 | stays |
| `evaluateClosedTrade`, `removeOpenPositionContext` | `./learning` | 1 each | stay |
| `getTradingDaysOpen` | `./exit-cooldown` | 1 (`:769`) | stays |
| `submitStopWithRetry` | `./protective-orders` | 3 (the re-export `:79`, `:1634`, `:1827`) | stays |
| `AgentLogEntry`, `OpenPositionContext`, `TechnicalIndicators`, `ExitReason` | `./types` | 5, 1, 8, 3 | stay |
| `getOrders` | `./alpaca` | 0 | removed (mixed block) |
| `updatePositionContext` | `./db` | 0 | removed (mixed line) |
| `getProfitFloorSettings`, `getProfitTargetPct`, `isHigherByTick`, `roundDownToTick`, `TRAILING_ACTIVATION_PCT` | `./protective-stop` | 0 | removed; the whole import goes |
| `getPeakHighSinceLastCheck` | `./peak-high` | 0 | removed; the whole import goes |
| `applyProfitFloor`, `replaceProtectiveOrder`, `resolveEntryPrice` | `./protective-orders` | 0 | removed (mixed line) |
| `isSma5ExitConditionMet` | `./sma5-exit` | 0 | removed (mixed line) |
| `toExitReason` | `./exit-cooldown` | 0 | removed (mixed line) |
| `AlpacaAccount`, `AlpacaPosition`, `EnforceExitResult` | `./types` | 0 | removed (mixed block) |

Globals used by the block (`Date`, `Math`, `Number`, `isFinite`, `parseFloat`, `parseInt`, `Map`, `console`, `process.env.STOP_LOSS_PCT` at `:130`) need no import. No import cycle: `protective-orders`, `peak-high`, `learning`, `db`, `exit-cooldown`, `sma5-exit`, `protective-stop`, `alpaca` and `order-execution` do not mention `claude-agent`; `types.ts` mentions it only in two comments. The only non-test importers of `claude-agent.ts` are `gate-importance.ts` (three constants, which stay) and `run-cycle.ts`.

## Edits to claude-agent.ts (and only these)

1. Delete `:86-438`.
2. Add `import { enforceExitRules } from './exit-rules'` after the `./stop-loss-enforcement` import (`:29`), so it lands at `:30`, before `./agent-log`.
3. Add `enforceExitRules` to the existing `export { submitStopWithRetry, resolveIocFinalState, IOC_NOT_FILLED, STOP_SUBMIT_FAILED, IOC_LATE_FILL }` statement (`:79`), appended at the end of the list.
4. Remove the 16 names of FR-20: delete the whole `./protective-stop` import (`:39-45`, 7 lines) and the whole `./peak-high` import (`:46`); remove the line `getOrders,` from the `./alpaca` block; trim the `./db` line, the `./protective-orders` line, the `./sma5-exit` line and the `./exit-cooldown` line in place; remove the three lines `AlpacaAccount,`, `AlpacaPosition,` and `EnforceExitResult,` from the `import type` block.

Expected size after the edit (to be confirmed at implementation): 1946 − 353 (block) − 7 (`./protective-stop`) − 1 (`./peak-high`) − 1 (`getOrders`) − 3 (three types) + 1 (new import) = 1582 lines, CR equal to lines. An EOL-aware script writes CRLF.

## Observation (to be filled at implementation, before any expected value)

Call the current `enforceExitRules` directly from a disposable test with hoisted mocks of `../alpaca`, `../db`, `../learning` and `../peak-high` (the pattern of `mr-profit-floor-exit-rules.test.ts`). Reading the code gives the expected shape; the values are recorded from the run, not from the reading. Console texts below are the ones read from the code and must be confirmed.

| Case | Code reference | To record | Read from the code (to be confirmed by the run) |
|------|----------------|-----------|---------------|
| a. Close path, all OK | `:386-433` | `invocationCallOrder` of `closePosition`, the SELL entry push, `getLatestSellOrder`, `evaluateClosedTrade`, `removeOpenPositionContext`; fields of `decisions[0]`; content of `exitReasons` | `closePosition` first, then cleanup; SELL entry; `Cleanup complete` log |
| b. Cleanup failure | `:424-429` | one close call, SELL entry still returned, context not removed, exact `console.error`, nothing rethrown | `[EXIT-RULES] Cleanup failed: <symbol>` with the error |
| c. Close failure | `:431-433` | no entry returned, exact `console.error`, no cleanup call | `[EXIT-RULES] Failed to close <symbol>:` with the error |
| d. ATR invalid or null, non-profit-floor setup | `:292-297` | `updatePositionContext` calls and arguments, no `replaceProtectiveOrder`, no exit, HOLD entry error | one call with only `{ highSinceEntry }`; HOLD with `exit_rules_check` |
| e. Corrupt stop guard | `:321-323` | `trailingStop >= highSinceEntry` with trailing activated: the stop passed to `updatePositionContext` | `trailingStop` replaced by `flooredStop` |
| f. `[EXIT_REASON_CONFLICT]` | `:403-410` | reachable by passing the same symbol twice in `positions`? exact text if yes | text `[EXIT_REASON_CONFLICT] symbol=<S> existing=<R> attemptedRaw="<raw>"`; unreachable otherwise |
| g. Log failures | `:113`, `:384`, `:185` | `console.error` texts when `insertAgentLogEntry` rejects on the skip, HOLD-check and orphan-alert paths | `[EXIT-RULES] Failed to log skip for <S>:`, `... Failed to log check for <S>:`, `... Failed to log orphaned-position alert for <S>:` |

Observed values (2026-11-24, HEAD `a2db83c`, the current `enforceExitRules` called directly with the mocks above; a disposable test with fake timers, system time fixed at `2026-11-24T15:00:00.000Z`, deleted afterwards). Position `SOFI`, entry 100, 10 shares, equity 50000, cash 1000, indicators with ATR 2, EMA50 90, z-score -0.1; context signal `TREND_PULLBACK`, bought `2026-11-20T15:00:00.000Z` (2 trading days open), `highSinceEntry` 100 unless noted. Call order is the `invocationCallOrder` number of each mock; the numbers are only comparable inside one case.

| Case | Observed |
|------|----------|
| a. Close path OK (price 112, +12%, profit target) | `updatePositionContext('SOFI', { highSinceEntry: 112, trailingStop: 109, trailingActivated: true })` first (order 1), then `closePosition` (3), `getLatestSellOrder('SOFI', '2026-11-20T15:00:00.000Z')` (4), `evaluateClosedTrade(ctx, 112, '2026-11-24T15:00:00.000Z')` (5; the sell lookup returned null, so the exit price is the current price and the exit timestamp the cycle timestamp), `removeOpenPositionContext('SOFI')` (6). `insertAgentLogEntry` not called. `decisions` has one entry: SELL, quantity 0, confidence 1, reasoning `Exit rule: profit target reached (12.0% >= 10%)`, `orderExecuted` true, `error` undefined, `portfolioSnapshot` `{ equity: '1120', cash: '0', positionCount: 1 }`, a 36-character id. `exitReasons` is `[['SOFI', 'PROFIT_TARGET']]`. Logs: `[EXIT-RULES] Closing SOFI [TREND_PULLBACK]: Exit rule: profit target reached (12.0% >= 10%)` then `[EXIT-RULES] Cleanup complete: SOFI`; no warn, no error |
| b. Cleanup failure (`evaluateClosedTrade` rejects `eval boom`) | One `closePosition`; `getLatestSellOrder` and `evaluateClosedTrade` called once; `removeOpenPositionContext` not called; the SELL entry is still returned (same fields as a) and `exitReasons` still `PROFIT_TARGET`; nothing rethrown. Logs: only the `Closing` line; no `Cleanup complete`; error `[EXIT-RULES] Cleanup failed: SOFI` with the `Error('eval boom')` as the second argument |
| c. Close failure (`closePosition` rejects `close boom`) | One `closePosition`; no entry returned (`decisions` empty), `exitReasons` empty; `getLatestSellOrder`, `evaluateClosedTrade` and `removeOpenPositionContext` not called; `updatePositionContext` was called once before the close (same arguments as a). Logs: the `Closing` line; error `[EXIT-RULES] Failed to close SOFI:` with the `Error('close boom')` as the second argument |
| d. ATR null (and ATR 0), non-profit-floor setup, price 101 | `updatePositionContext('SOFI', { highSinceEntry: 101 })` once, nothing else in the object; no `replaceProtectiveOrder` effect (no `cancelOrder`, `submitStopOrder` or `submitStopLimitOrder` call); no exit; `insertAgentLogEntry` once with HOLD, error `exit_rules_check`, reasoning `EXIT-RULES: no exit triggered — pnlPct=0.0100, zScore=-0.100, signalType=TREND_PULLBACK, daysOpen=2, highSinceEntry=$101.00`; log `[EXIT-RULES] No exit for SOFI: pnlPct=0.0100, zScore=-0.100, signalType=TREND_PULLBACK, daysOpen=2`. ATR 0 gives the same result as null |
| e. Corrupt stop guard (price 108, context `highSinceEntry` 110, `trailingStop` 115, `trailingActivated` true, `trailingStopOrderId` `tso-1`) | The stored stop (115 >= 110) is replaced by the recomputed floored stop: distance `max(1.5 * 2, 110 * 0.015)` = 3, stop 107. `updatePositionContext('SOFI', { highSinceEntry: 110, trailingStop: 107, trailingActivated: true })` once; no order moved; no exit (108 > 107); HOLD `exit_rules_check` with reasoning `... pnlPct=0.0800, zScore=-0.100, signalType=TREND_PULLBACK, daysOpen=2, highSinceEntry=$110.00` |
| f. `[EXIT_REASON_CONFLICT]` | **Reachable** by passing the same symbol twice in `positions` (`[pos(112), pos(112)]`): both entries are closed and cleaned up (two calls of each mock), `decisions` has two SELL entries (`positionCount` 2, equity `1120`), `exitReasons` has one entry `SOFI -> PROFIT_TARGET`, and the second pass logs error `[EXIT_REASON_CONFLICT] symbol=SOFI existing=PROFIT_TARGET attemptedRaw="Exit rule: profit target reached (12.0% >= 10%)"` (a single string argument) |
| g. Log rejections (`insertAgentLogEntry` rejects `log boom`) | Skip path (`SOFI` with no indicators in the cache): log `[EXIT-RULES] Skipping SOFI: no kalman indicators in cache`; entry HOLD with error `exit_rules_skip` and reasoning `EXIT-RULES: skipped — no kalman indicators in cache`; error `[EXIT-RULES] Failed to log skip for SOFI:` with the `Error('log boom')`. HOLD-check path (price 101, ATR 2): `updatePositionContext('SOFI', { highSinceEntry: 101, trailingStop: null, trailingActivated: false })`, then error `[EXIT-RULES] Failed to log check for SOFI:` with the error. Orphan path (`GOOGL`, no context, an existing open sell order, no filled orders): log `[RECONCILE] GOOGL orphaned position already has an existing sell order — skipping new stop submission`, warn `[RECONCILE] GOOGL no matching filled buy order found — using current cycle timestamp as buyTimestamp fallback`, `saveOpenPositionContext` (order 53) before `insertAgentLogEntry` (54, error `orphaned_position_reconciled`, reasoning `EXIT-RULES: orphaned position reconciled — existing protective order found, context backfilled with buyTimestamp=2026-11-24T15:00:00.000Z`), error `[EXIT-RULES] Failed to log orphaned-position alert for GOOGL:` with the error. In all three, nothing is thrown and the function returns normally |

Every case returned without throwing.

## Tests (new)

`src/lib/__tests__/exit-rules.test.ts` (LF), written before the module (RED): `vi.hoisted` + `vi.mock` for `../alpaca`, `../db`, `../learning` and `../peak-high`; fake timers or fixed ids where the observation needs them; console spies; everything restored in `afterEach`. Cases a to e and g, and f only if reachable. Existing coverage stays untouched: the four direct test files (`mr-profit-floor-exit-rules`, `orphaned-position-reconciliation`, `time-stop-invalid-timestamp`, `trend-3day-sma5-gate-exit-rules`) and the characterization goldens (sections `MEAN_REVERSION profit floor`, `ATR trailing stop for the other setups`, `exit rules by setup`, `time stop and stop loss`, `orphaned positions and missing indicators`, `leftovers`) pin the main paths. STEP 0 measured 130/141 statements and 146/163 branches of the block from the full suite; the 11 uncovered statements are `:113`, `:155`, `:185`, `:294-296`, `:322`, `:353`, `:384`, `:406-410`, `:426`, `:432`. The three replica tests do not import the real function and give no protection for the move.

## Registration and docs (authorized)

| File | EOL | Edit |
|------|-----|------|
| `.github/workflows/pr-review.yml` | LF | `"src/lib/exit-rules.ts"` after `"src/lib/stop-loss-enforcement.ts"` (`:89`), same indent, no comma |
| `vitest.config.ts` | LF | `'src/lib/exit-rules.ts'` appended to `coverage.include` (`:19`) after `'src/lib/stop-loss-enforcement.ts'` |
| `CLAUDE.md` | CRLF | File Structure row after the `stop-loss-enforcement.ts` row (`:93`) and "Confirm with Amaury" row after the `src/lib/stop-loss-enforcement.ts` row (`:236`); reason "Evaluates every exit rule (profit target, stop, time stop, setup exit, trailing), reconciles orphaned positions and closes positions — an error can hold a losing position, sell early or leave a position without a stop" |
| `CLAUDE.md` `:83` | CRLF | remove only ", exit rules" from the `claude-agent.ts` row description (the row reads "...signal detection, exit rules; calls ..."; it becomes "...signal detection; calls ...") |
| `.claude/skills/search-first.md` `:14` | LF | `src/lib/claude-agent.ts` becomes `src/lib/exit-rules.ts` in the "Changing exit logic" row; `(`enforceExitRules`)` stays |

## Order of calls

`enforceExitRules` is reached from `runAgentCycle` at `:686`, inside a try/catch that logs `[EXIT-RULES] enforceExitRules failed:` (`:688`), after the stop-loss check (Capa B) and the macro and pre-analysis steps, and before the ghost-close handler and the main loop; the exit-only runner (`run-cycle.ts:38`) calls it directly. The move changes none of that order.

## Alternatives Considered

| Option | Pros | Cons | Decision |
|--------|------|------|---------|
| `exit-rules.ts` with only `enforceExitRules` | Matches the content; the name states what it does; no new dependency | A 352-line module | Chosen |
| Split the function into smaller helpers while moving | Smaller functions | Not a pure move; changes structure and risks behaviour | Rejected |
| `export { enforceExitRules } from './exit-rules'` only | No import line | Does not bring the name into scope, but `runAgentCycle` calls it | Rejected |
| Separate `export { enforceExitRules }` statement | Smaller diff on the existing line | A second export statement; the convention is one | Rejected (FR-19) |
| Switch `run-cycle.ts` to the new module | Avoids loading the whole `claude-agent.ts` | A second edit with no functional need | Rejected |
| Edit the three replica tests | None | Existing tests must not be edited | Rejected |

## Impact on Existing Files

| File | Change Type | Description |
|------|------------|-------------|
| `src/lib/exit-rules.ts` | CREATE | Moved code; LF |
| `src/lib/claude-agent.ts` | MODIFY | Block deletion, one import, one export-list name and 16 import-name trims; CRLF; Protected Zone, authorized |
| `src/lib/__tests__/exit-rules.test.ts` | CREATE | Direct tests (LF) |
| `.github/workflows/pr-review.yml` | MODIFY | One line |
| `vitest.config.ts` | MODIFY | One entry |
| `CLAUDE.md` | MODIFY | Two table rows added, one description trimmed (CRLF) |
| `.claude/skills/search-first.md` | MODIFY | One path in one row |
| `specs/extract-exit-rules/` | CREATE | requirements, design, tasks; `review.md` at the end (`step0-report.md` already exists and is untouched) |

Not touched: goldens, `run-cycle.ts`, `gate-importance.ts`, every other production file, existing tests, `SDD.md`, `specs/docs-5-selector-criteria/tasks.md`.

## Risks

- A live-capital path: the exit rules close positions and move protective stops. A text, constant or order change alters what is sold, when and with what stop. Mitigation: byte comparison, the characterization goldens, the four direct test files and the new direct tests.
- The import edit is the largest of the series (16 names, 6 mixed lines or blocks, 2 whole statements) in a CRLF Protected Zone file. A wrong trim would be caught by `tsc` or ESLint, but a deletion of a shared name would too late. Mitigation: FR-23 lists what must stay; the diff against HEAD is shown.
- Mock paths: the new module must import with the same specifiers, or the harness and the four tests that mock `../alpaca`, `../db`, `../learning` and `../peak-high` would not intercept. Mitigation: FR-12 and the unchanged goldens.
- `Parameters<typeof enforceExitRules>` in `orphaned-position-reconciliation.test.ts` depends on the re-export keeping the type; `tsc` checks it.
- The pr-review `PROTECTED_ZONE` array is space-separated bash: a comma would change the element (it happened once in split-8). FR-29 forbids it.
- `claude-agent.ts` is CRLF; `search-first.md` and the new files are LF. Mitigation: EOL-aware scripts and CR counts per file.
- Documents citing the symbol: listed, not fixed.

## Pending observations (to be listed in `review.md`, not fixed)

- `enforceExitRules` has 348 lines, far above the 50-line guideline; the move does not reduce it.
- Three tests with "exit-rules" or "stop-loss" in the name replicate the logic and import no real code, so they do not protect the move.
- 11 statements and 17 branches of the block are uncovered today (STEP 0).
- `run-cycle.ts` loads the whole `claude-agent.ts` graph just to call this function.
- The `'0.05'` literal for `STOP_LOSS_PCT` is read at `:130` (moves) and at three other places in `claude-agent.ts`.
- `checkOvertradingLimit` and two unused variables remain the three known warnings.
- `SDD.md:28` and `:199` and old specs still describe the function as part of `claude-agent.ts`.

## Protected Zone Impact

⚠️ `src/lib/claude-agent.ts` is edited (FR-05, FR-18 to FR-26). The request records the explicit Amaury/Jorge authorization for this change only; it also authorizes the `pr-review.yml`, `vitest.config.ts`, `CLAUDE.md` and `.claude/skills/search-first.md` edits. No other Protected Zone file is touched.

## Database Changes

None.

## Open Questions

- **Q-1 (trailing blank line):** copy `:86-437` and delete `:86-438`, as in split-6 to split-8; the module ends with one newline. Default: yes. Confirm.
- **Q-2 (position of the name in the export list):** the request says to add `enforceExitRules` to the `export { ... }` line without saying where. Default: append it at the end of the list. Confirm.
- **Q-3 (import position):** the new import goes right after `./stop-loss-enforcement` (`:29`). Confirm.
- **Q-4 (case f):** if `[EXIT_REASON_CONFLICT]` is not reachable from the public function, it is recorded as unreachable and not tested. Default: yes.
- **Q-5 (YAML check):** if no YAML parser is available locally, use `js-yaml` (used in the previous splits) or report as not verified.
- **Q-6 (`search-first.md` is a Claude instructions file):** the request authorizes the one-path edit; no other line of it changes. Confirm.
