# Design — CHANGE split-10: extract the ghost-close loop from runAgentCycle (pure move, no behaviour change)

## Architecture Decision

Move 10 of the `claude-agent.ts` split, and the first one taken from the inside of `runAgentCycle` instead of from a standalone function. After the exit rules run, step 5 of the cycle looks for positions that Alpaca closed on its own (a GTC stop or an external order) while their context row is still open. For each one it evaluates the trade for the learning loop, clears the context, writes an audit SELL to the agent log and, when the cooldown dates are available, writes the re-entry cooldown (`STOP_LOSS`, `TRAILING_STOP` or `GHOST_CLOSE_PROFIT`). The loop is a `for` over `closedContexts` that reads seven outer variables of `runAgentCycle` and reassigns none of them; the step 0 report measured that with the TypeScript checker. It becomes the body of one exported function, `processClosedPositions`, in `src/lib/ghost-close.ts`, which receives those seven variables as an object whose property names equal the variable names, so the loop text is copied byte for byte and only the signature and the closing brace are new. This is design A of the step 0 report (the cheapest and least risky): the detection `try/catch` (`:363-374`) and the `existingCooldowns` hoist (`:376-380`) stay in `runAgentCycle`, so the `await getActiveCooldowns()` keeps its position between the detection and the call. `claude-agent.ts` imports the function back; nothing else imports it, so there is no re-export. The module imports eight names with the same specifiers `claude-agent.ts` uses today, so the harness mocks (including the `crypto` mock) keep intercepting.

## What moves (HEAD `3defc7c`)

| Item | Lines | Becomes |
|------|-------|---------|
| `for (const ctx of closedContexts) {` … closing `}` | `:382-477` (96 lines) | the body of `processClosedPositions`, copied unchanged |
| Blank line after the loop | `:478` | stays in `runAgentCycle` |
| `// 6. Analysis cycle for each symbol` | `:479` | stays |

Stays in `runAgentCycle`: the step comment, `const evaluations` and `let closedContexts` (`:360-362`), the detection `try/catch` (`:363-374`), the hoist (`:376-380`), and every line after `:478`. The call replaces the 96 lines at `:382` and is the only new line there.

## Data Flow

1. `runAgentCycle` builds `evaluations` and `closedContexts`, runs `detectClosedPositions`, builds `existingCooldowns` from `getActiveCooldowns()`.
2. It calls `await processClosedPositions({ closedContexts, existingCooldowns, cooldownDates, account, positions, timestamp, evaluations })`.
3. For each context the function runs the sequence of the loop (see "Observable effects") and pushes into the received `evaluations` array.
4. `runAgentCycle` continues at `// 6. Analysis cycle`, uses `closedContexts` at `:507` and returns the same `evaluations` array at `:1581`.

## Dependency audit

Free identifiers of the loop (step 0, TypeScript checker), all resolved:

| Name | Source today | In the new module |
|------|--------------|-------------------|
| `closedContexts`, `existingCooldowns`, `cooldownDates`, `account`, `positions`, `timestamp`, `evaluations` | outer variables of `runAgentCycle` (`:362`, `:378`, `:224`, `:108`, `:108`, `:104`, `:361`) | properties of the parameter object |
| `randomUUID` | `crypto` (`:2`) | import |
| `getLatestSellOrder`, `normalizeTimestampPrecision` | `./alpaca` (`:9`, `:10`) | import |
| `insertAgentLogEntry`, `tradeEvaluationExists` | `./db` (`:38`) | import |
| `evaluateClosedTrade`, `removeOpenPositionContext` | `./learning` (`:33`, `:34`) | import |
| `getTradingDaysOpen` | `./exit-cooldown` (`:42`) | import |
| `recordSelectionOutcome` | `./stock-selector` (`:46`) | import |
| `upsertSymbolCooldown` | `./db-cooldowns` (`:57`) | import |
| `TechnicalIndicators` (the `as unknown as` cast) | `./types` | `import type` |
| `console`, `parseFloat` | globals | none |

The signature also needs the types `OpenPositionContext`, `TradeEvaluation`, `AlpacaAccount` and `AlpacaPosition` (imported as types in the module). No `process.env`, `Date`, `Math` or timers inside the loop; `randomUUID()` is called once per context. No import cycle: `alpaca`, `db`, `db-cooldowns`, `exit-cooldown`, `learning`, `stock-selector` and `types` do not import `claude-agent.ts`.

Imports of `claude-agent.ts` that stop being used after the move (usage outside `:382-477`, measured in step 0): `getLatestSellOrder`, `normalizeTimestampPrecision`, `evaluateClosedTrade`, `removeOpenPositionContext`, `insertAgentLogEntry`, `tradeEvaluationExists`, `getTradingDaysOpen`, `recordSelectionOutcome` (0 each). They stay: `randomUUID` (14 uses), `upsertSymbolCooldown` (`:343`), `getActiveCooldowns` (`:379`, `:542`), `TradeEvaluation` (`:94`, `:361`), `OpenPositionContext` (`:362`), `TechnicalIndicators` (7), `closePosition` (`:630`), `detectClosedPositions` (`:364`), `computeCooldownUntil` (`:336`).

## Edits to claude-agent.ts (and only these)

1. Replace `:382-477` with `  await processClosedPositions({ closedContexts, existingCooldowns, cooldownDates, account, positions, timestamp, evaluations })` (two-space indent).
2. Add `import { processClosedPositions } from './ghost-close'` after the `./exit-rules` import (`:29`), so it lands at `:30`.
3. Delete the own lines `getLatestSellOrder,` and `normalizeTimestampPrecision,` from the `./alpaca` block, and `evaluateClosedTrade,` and `removeOpenPositionContext,` from the `./learning` block (4 lines).
4. Trim `insertAgentLogEntry` and `tradeEvaluationExists` from the `./db` line, `getTradingDaysOpen` from the `./exit-cooldown` line and `recordSelectionOutcome` from the `./stock-selector` line.

An EOL-aware script writes CRLF. Expected size after the edit: 1582 − 96 + 1 (call) + 1 (import) − 4 (own-line imports) = 1484 lines, CR equal to lines. ESLint warnings expected at `:76` (`checkOvertradingLimit`: 4 lines removed above it and 1 added), `:723` and `:1137` (the same shift plus the 95 net lines removed at `:382`); these three numbers are an inference to be confirmed.

## Observable effects of the loop (the contract to preserve)

Per context, in order (read from `:383-476`; pinned rows are marked with the scenario that pins them today):

| Step | Effect | Pinned today |
|------|--------|--------------|
| 1 | `tradeEvaluationExists(symbol, buyTimestamp)` | (n), (r) |
| 2 | `getLatestSellOrder(symbol, buyTimestamp)` | (n), (p), (q) |
| 3 | already evaluated: `[DETECT-CLOSED]` log; otherwise `evaluateClosedTrade`, `evaluations.push`, `recordSelectionOutcome` | (r) and (n); the log text is not pinned |
| 4 | `removeOpenPositionContext(symbol)` | (n), (o), (p), (q), (r), (aj) |
| 5 | `insertAgentLogEntry({... error: 'ghost_close'})`; a rejection logs `[GHOST-CLOSE] Failed to insert agent_log for <S>:` | fields: all goldens; the rejection: not pinned |
| 6 | cooldown branch: loss without a previous cooldown writes `STOP_LOSS` until `nextTradingDay3`; loss with one logs `[COOLDOWN_SKIP]`; profit without one writes `TRAILING_STOP` (until `nextTradingDay1`) or `GHOST_CLOSE_PROFIT` (until `endOfTradingDay`); profit with one logs `[COOLDOWN_SKIP]`; `cooldownDates` null does nothing | (n), (o), (p), (q), (aj); null dates: not pinned |
| 7 | any exception in 1-6 logs `Failed to evaluate closed trade for <S>:` and continues with the next context | not pinned |

## Observation (to be filled at implementation, before any expected value)

The harness (`support/claude-agent`) can drive cases (a), (b) and (d) through `runAgentCycle`: a context without a sell script returns no sell order, and the console is spied in `installHarness`. The other cases (null `cooldownDates`, rejecting or throwing mocks, two contexts with `invocationCallOrder`) need a disposable test that wraps a verbatim copy of the loop text in a local async function with hoisted mocks. Values below are recorded from the run, not from the reading.

| Case | Code reference | To record | Read from the code (to be confirmed) |
|------|----------------|-----------|---------------|
| a. No sell order | `:386-391`, `:449-465` | `sellPrice`, `pnlPct`, cooldown reason and date, `confirmed=` | sell price equals buy price; P&L 0; `GHOST_CLOSE_PROFIT` until `endOfTradingDay`; `confirmed=false` |
| b. Sell filled at the buy price | `:391`, `:449` | the same | same branch as (a) |
| c. `cooldownDates` null, loss | `:435-473` | upserts, exceptions, calls of `evaluateClosedTrade` and `removeOpenPositionContext` | no upsert, no throw, both called |
| d. Log texts | `:394`, `:437-448`, `:459-472` | the exact strings | `[COOLDOWN_PERSIST] symbol=… reason=STOP_LOSS until=… source=ghost_close`; `[COOLDOWN_PERSIST] … source=ghost_close_profit confirmed=…`; `[COOLDOWN_SKIP] symbol=… reason=already_has_active_cooldown source=ghost_close`; `… source=ghost_close_profit pnl=…%`; `[DETECT-CLOSED] <S>: already evaluated by enforceExitRules() — logging audit trail only` |
| e. Agent log insert rejects | `:433` | text, and whether the cooldown is still written | `[GHOST-CLOSE] Failed to insert agent_log for <S>:`; cooldown still written |
| f. `evaluateClosedTrade` or `removeOpenPositionContext` throws | `:474-476` | text, no cooldown, next context processed | `Failed to evaluate closed trade for <S>:` |
| g. Two contexts | `:382-477` | `invocationCallOrder` per mock; identity of `evaluations` | sequence of the table above, per context; same array |

Observed values (2026-12-01, HEAD `3defc7c`). Cases a, b and d through the characterization harness with `runAgentCycle` (a held ghost `GHO`, buy price 100; the harness clock `2026-11-04`, end of the trading day `21:00:00Z`, next trading day 1 `2026-11-05T00:00Z`, next trading day 3 `2026-11-09T00:00Z`). Cases a, b, c, e, f and g also through a disposable test that wraps a verbatim copy of `:382-477` in a local async function with local mocks (fixed time `2026-11-24T15:00:00.000Z`, cooldown dates end of day `2026-11-24T21:00:00.000Z`, day 1 `2026-11-25T00:00:00.000Z`, day 3 `2026-11-27T00:00:00.000Z`, `getTradingDaysOpen` mocked to 2, context buy price 100, quantity 10, `TREND_PULLBACK`, account equity `50000`, cash `1000`, an empty `positions` array). Both disposable files were deleted. `invocationCallOrder` numbers are comparable only inside one case.

| Case | Observed |
|------|----------|
| a. No sell order (`getLatestSellOrder` returns null) | Order inside the context: `tradeEvaluationExists`, `getLatestSellOrder`, `evaluateClosedTrade` (called with price 100 and timestamp = the cycle timestamp), `recordSelectionOutcome`, `removeOpenPositionContext`, `getTradingDaysOpen`, `insertAgentLogEntry`, `upsertSymbolCooldown` (order numbers 1 to 8). Cooldown `GHOST_CLOSE_PROFIT` until the end of the trading day. Log `[COOLDOWN_PERSIST] symbol=AAA reason=GHOST_CLOSE_PROFIT until=2026-11-24T21:00:00.000Z source=ghost_close_profit confirmed=false`. Agent log entry: SELL, quantity 10, reasoning `Position closed by Alpaca automatically (stop loss or external order). Entry: $100.00 Exit: $100.00 P&L: 0.00% Signal type: TREND_PULLBACK Days open: 2`, timestamp = the sell timestamp (the cycle timestamp when there is no sell order), snapshot `{ equity: '50000', cash: '1000', positionCount: 0 }`, `error: 'ghost_close'`, indicators with `entryPrice` 100, `exitPrice` 100, `pnlPct` 0, `daysOpen` 2, `closedBy: 'alpaca_gtc'`, `signalType: 'TREND_PULLBACK'`. No warn, no error. Through the harness the same: 1 evaluation, `GHOST_CLOSE_PROFIT` until `2026-11-04T21:00:00.000Z` |
| b. Sell order filled at exactly 100 | Identical to a, including `Exit: $100.00 P&L: 0.00%` and `GHOST_CLOSE_PROFIT`. A sell order with `filled_avg_price` null and `filled_at` null behaves the same (price falls back to 100; timestamp to the cycle timestamp) |
| b'. Loss just below zero (sell at 99.99) | `pnlPct` is about -0.0001; `STOP_LOSS` until day 3; reasoning `... Exit: $99.99 P&L: -0.01% ...` |
| c. `cooldownDates` null, loss (sell 90) | No `upsertSymbolCooldown` call, no exception, no log line, no warn, no error; `tradeEvaluationExists`, `getLatestSellOrder`, `evaluateClosedTrade` (price 90), `recordSelectionOutcome`, `removeOpenPositionContext`, `getTradingDaysOpen` and `insertAgentLogEntry` all called, in that order. Profit (sell 110) with null dates behaves the same |
| d. Texts | Loss, no previous cooldown: `[COOLDOWN_PERSIST] symbol=<S> reason=STOP_LOSS until=<ISO of day 3> source=ghost_close`. Loss with a previous cooldown (harness: `Z_SCORE_EXIT`): `[COOLDOWN_SKIP] symbol=<S> reason=already_has_active_cooldown source=ghost_close`, no upsert. Profit confirmed as the trailing stop order (sell id equals `trailingStopOrderId`): `[COOLDOWN_PERSIST] symbol=<S> reason=TRAILING_STOP until=<ISO of day 1> source=ghost_close_profit confirmed=true`. Profit not confirmed: `[COOLDOWN_PERSIST] symbol=<S> reason=GHOST_CLOSE_PROFIT until=<ISO of end of day> source=ghost_close_profit confirmed=false`. Profit with a previous cooldown: `[COOLDOWN_SKIP] symbol=<S> reason=already_has_active_cooldown source=ghost_close_profit pnl=10.00%`, no upsert. Already evaluated (loss): `[DETECT-CLOSED] <S>: already evaluated by enforceExitRules() — logging audit trail only`; no `evaluateClosedTrade`, no `recordSelectionOutcome`; `removeOpenPositionContext`, `insertAgentLogEntry` and the cooldown write still happen (`STOP_LOSS` until day 3) |
| e. `insertAgentLogEntry` rejects (`log boom`) | `console.error('[GHOST-CLOSE] Failed to insert agent_log for AAA:', Error('log boom'))`; the cooldown is still written (`STOP_LOSS` until day 3, order number 50 after the insert at 48) and its `[COOLDOWN_PERSIST]` log is printed; nothing thrown |
| f1. `evaluateClosedTrade` throws for AAA (`eval boom`), contexts AAA then BBB | `console.error('Failed to evaluate closed trade for AAA:', Error('eval boom'))`; AAA gets no `recordSelectionOutcome`, no `removeOpenPositionContext`, no agent log, no cooldown and is not in `evaluations`; BBB is processed completely (`evaluations` is `['BBB']`, `STOP_LOSS` for BBB) |
| f2. `removeOpenPositionContext` throws for AAA (`remove boom`) | `console.error('Failed to evaluate closed trade for AAA:', Error('remove boom'))`; AAA was already evaluated and pushed to `evaluations` and had `recordSelectionOutcome` called, but gets no agent log and no cooldown; BBB is processed completely (`evaluations` is `['AAA', 'BBB']`) |
| g. Two contexts (AAA, BBB), both losses | Per-context order `tradeEvaluationExists`, `getLatestSellOrder`, `evaluateClosedTrade`, `recordSelectionOutcome`, `removeOpenPositionContext`, `getTradingDaysOpen`, `insertAgentLogEntry`, `upsertSymbolCooldown` (numbers 80 to 87 for AAA, 89 to 96 for BBB: AAA is fully finished before BBB starts); upserts `[AAA, STOP_LOSS, day 3]` then `[BBB, STOP_LOSS, day 3]`; `evaluations` ends as `['AAA', 'BBB']` in the array that was passed in |

The harness `world.calls` summarizes the agent log entry (symbol, action, quantity, reasoning prefix, `orderExecuted`, `error`); the full fields come from the copy. A case that cannot be reached is said so here and not tested; none of the cases above was unreachable.

## Tests (new)

`src/lib/__tests__/ghost-close.test.ts` (LF), written before the module (RED): `vi.hoisted` + `vi.mock` for `../alpaca`, `../db`, `../db-cooldowns`, `../exit-cooldown`, `../learning` and `../stock-selector` (partial mocks that keep the real exports, as in `exit-rules.test.ts`, so `normalizeTimestampPrecision` stays real); fixed or fake time; console spies; restored in `afterEach`. Cases a to g plus the four step 0 survivors: P&L 0 with a filled sell order and a loss just below 0 (`<` versus `<=`), the missing sell order (fallback `: ctx.buyPrice`), `cooldownDates` null, and the loss `[COOLDOWN_SKIP]` text. Existing coverage stays untouched: characterization scenarios (n), (o), (p), (q), (r), (s) and (aj) and their goldens pin the main paths through `runAgentCycle`; the two replica tests import no real code.

## Registration (authorized)

| File | EOL | Edit |
|------|-----|------|
| `.github/workflows/pr-review.yml` | LF | `"src/lib/ghost-close.ts"` after `"src/lib/exit-rules.ts"` (`:90`), same indent, no comma |
| `vitest.config.ts` | LF | `'src/lib/ghost-close.ts'` appended to `coverage.include` (`:19`) after `'src/lib/exit-rules.ts'` |
| `CLAUDE.md` | CRLF | File Structure row after the `exit-rules.ts` row (`:94`) and "Confirm with Amaury" row after the `src/lib/exit-rules.ts` row (`:238`); the reason text of FR-35 |

No line of `CLAUDE.md`, `SDD.md` or `.claude/` becomes stale: none mentions the ghost-close loop (`SDD.md:29` describes the learning step and stays true).

## Verification of the surviving mutations

After the move, the four mutations that survived in step 0 are applied one at a time to the loop inside `ghost-close.ts`, in a copy outside the repo, and only `ghost-close.test.ts` is run; each must fail at least one test. The cases that kill them: (a) and (b) for `<` versus `<=` and for the sell-price fallback, (c) for dropping `cooldownDates !== null`, and (d) for the `[COOLDOWN_SKIP]` text.

## Alternatives Considered

| Option | Pros | Cons | Decision |
|--------|------|------|---------|
| A: move only the loop, parameter object with the current variable names | Loop copied byte for byte; one call line; the `getActiveCooldowns` await keeps its place | The call site passes seven properties | Chosen |
| B: A plus the `existingCooldowns` hoist | One property fewer | Moves an I/O call into the module; it must still run for an empty `closedContexts` | Rejected for this change |
| C: B plus the detection `try/catch` | Larger extraction | Needs a return value (`closedContexts`) used at `:507`; mixes error handling with state | Rejected for this change |
| Positional parameters | Shorter call | Needs a rename or a destructuring line inside the body | Rejected |
| Export the parameter type | Reusable by callers | An extra export; nobody else needs it | Rejected (FR-04) |

## Impact on Existing Files

| File | Change Type | Description |
|------|------------|-------------|
| `src/lib/ghost-close.ts` | CREATE | Moved loop inside one exported function; LF |
| `src/lib/claude-agent.ts` | MODIFY | Loop replaced by one call, one import, eight import-name trims; CRLF; Protected Zone, authorized |
| `src/lib/__tests__/ghost-close.test.ts` | CREATE | Direct tests (LF) |
| `.github/workflows/pr-review.yml` | MODIFY | One line |
| `vitest.config.ts` | MODIFY | One entry |
| `CLAUDE.md` | MODIFY | Two table rows (CRLF) |
| `specs/extract-ghost-close/` | CREATE | requirements, design, tasks; `review.md` at the end (`step0-report.md` already exists and is untouched) |

Not touched: goldens, every other production file, existing tests, `SDD.md`, `.claude/`, `specs/docs-5-selector-criteria/tasks.md`, `specs/extract-exit-rules/review.md`.

## Risks

- A live-capital path: the loop clears contexts and writes the re-entry cooldown after a stop-out. A changed comparison, branch or order lets a stopped-out symbol be bought again or leaves a stale context. Mitigation: byte comparison, the seven characterization scenarios with goldens, the new direct tests and the four mutation re-checks.
- Effect order: the `await getActiveCooldowns()` must stay before the call. Mitigation: it is not touched; the diff against HEAD is shown.
- `evaluations` identity: it must be the same array object that `runAgentCycle` returns. Mitigation: FR-14 and the case-(g) assertion; scenario (n) already pins `evaluations: 1` in the record.
- `cooldownDates` is passed by value at call time; it is assigned once (`:234`) and never again. Mitigation: `grep` of assignments (done in step 0) and `tsc`.
- Type narrowing of `cooldownDates` as a destructured parameter. Mitigation: `tsc` (the check is repeated inside every condition of the loop).
- Mocks: the new module must use the same specifiers, including `crypto`, or the harness would not intercept. Mitigation: the 81 goldens identical and the characterization 87/87.
- The import trim touches five mixed spots in a CRLF Protected Zone file. Mitigation: FR-26 lists what must stay; `tsc` and ESLint; the diff against HEAD.
- Four branches are unpinned today. Mitigation: the new tests are written first (RED) from values observed on the current code.

## Pending observations (to be listed in `review.md`, not fixed)

- A ghost close without a sell order is evaluated at the buy price (P&L 0) and gets a `GHOST_CLOSE_PROFIT` cooldown until the end of the day.
- With `cooldownDates` null the loop closes the bookkeeping but writes no cooldown and logs nothing about it.
- `getActiveCooldowns()` at `:379` and `:542` is not inside a `try/catch`.
- The `[COOLDOWN_PERSIST]`, `[COOLDOWN_SKIP]` and `[DETECT-CLOSED]` texts of the loop were not pinned by any test before this change.
- The outer `catch` swallows every error of the per-context sequence; a failure of `evaluateClosedTrade` leaves the context in place and writes no audit log.
- `existingCooldowns` is typed `Map<string, string>` while the loop writes `GHOST_CLOSE_PROFIT`, which is not an `ExitReason` (already marked as a QUIRK in scenario (q)).
- `claude-agent.ts` still has the detection `try/catch` and the hoist inline; moving them is a later decision.

## Protected Zone Impact

⚠️ `src/lib/claude-agent.ts` is edited (FR-21 to FR-30). The request records the explicit Amaury/Jorge authorization for this change only; it also authorizes the `pr-review.yml`, `vitest.config.ts` and `CLAUDE.md` edits. No other Protected Zone file is touched.

## Database Changes

None.

## Open Questions

- **Q-1 (signature layout):** the request gives the signature on one line with an "inline type". Written literally that is one very long line. Default: the destructuring and the inline type are laid out over a few lines (the signature lines are the only added lines either way). Confirm.
- **Q-2 (trailing blank line):** only `:382-477` is copied; the blank `:478` stays in `runAgentCycle`; the module ends with the function's `}` and one newline. Default: yes. Confirm.
- **Q-3 (import position):** the new import goes right after `./exit-rules` (`:29`), landing at `:30`. Confirm.
- **Q-4 (observation method):** where the harness cannot reach a case, a disposable test wraps a verbatim copy of the loop text and is deleted afterwards. Default: yes.
- **Q-5 (mutation re-check target):** the four mutations are applied to the loop inside `ghost-close.ts` (not to `claude-agent.ts`), since after the move that is where the loop lives. Default: yes. Confirm.
- **Q-6 (YAML check):** if no YAML parser is available locally, use `js-yaml` (used in the previous splits) or report it as not verified.
