# STEP 0 — findings thread A: cooldown pipeline (a just-sold symbol must not be bought again)

Read-only diagnostic. Date: 2026-12-07. HEAD `91fc54e`. Nothing was fixed.

## 0. Summary

Two things matter more than F1-F6 and were not in the list:

| New | What | Consequence |
|-----|------|-------------|
| **F7** | The exit-only sweep sells and writes **no cooldown at all** (`run-cycle.ts:38` discards `exitReasons`) | The next full cycle can buy the symbol back. Reproduced |
| **F8** | `getActiveCooldowns()` returns `[]` when the database errors (`db-cooldowns.ts:39-42`) | All persisted cooldowns are ignored for that cycle (fails open) |

And three of the listed findings are weaker than described:

| Finding | Correction |
|---------|-----------|
| F1 | A missing `await` could not cause a same-cycle re-buy: the symbol is also skipped as held (`claude-agent.ts:459`) and by the in-memory set (`:395-410`) |
| F2, F4 | The real database helpers do not reject on network or HTTP errors; they resolve. A rejection needs a missing env variable or a programming error |
| F5, F6 (null dates) | `getNextTradingDay` catches its own errors and falls back to calendar days (`alpaca.ts:381-411`), so `cooldownDates` cannot be null in production (reading) |

## 1. Files created / modified

- Created: `specs/cooldown-pipeline-findings/step0-report.md` (this file).
- Nothing else. Scratch files and a disposable copy of the repo lived outside it and were deleted.

## 2. Verification performed / skipped

Performed:
- Baseline (Step 1) with coverage written outside the repo.
- Cycle-level runs of the real `runAgentCycle` and `runExitOnly` with the characterization harness in a disposable copy (355 tracked files, no `.env*`, `node_modules` linked). Hooks were added to the copy's harness only, to make a mocked write or read reject, stay pending, or the calendar throw.
- The real `db-cooldowns.ts` over the real `supabase-js`, with `global.fetch` stubbed. Nothing left the process.
- The F1 mutation (remove the `await`) against the original suite and against a candidate pin test.

Not verified:
- The SQL of `upsert_symbol_cooldown`: still not under `supabase/` (the only mention of the table there is the RLS migration `20260713160532_enable_rls_five_tables.sql:3`). Whether a second write overwrites, keeps the longer date or fails is unknown.
- Production logs and rows: no network. How often any of this has happened is unknown.
- Which scheduler fires in production. `vercel.json` is `{}`; `api/cron/run` dispatches the workflows for an external caller whose timing is not in the repo.

Note on the run: two "unhandled error" notices in the scratch run came from my script (the harness `pump` attaches its handler late when the cycle rejects, F2). The outcomes are correct.

## 3. STEP 1 — Baseline (matches the expectation)

| Check | Result |
|-------|--------|
| HEAD | `91fc54e` |
| `git status` | ` M specs/docs-5-selector-criteria/tasks.md`, ` M specs/extract-exit-rules/review.md`, `?? specs/thin-run-agent-cycle/{mutation-report,step0-report}.md` |
| `claude-agent.ts` | 1457 LF, 1457 CR |
| `tsc --noEmit` | exit 0 |
| Characterization | 87/87 |
| Suite | 1300 in 85 files |
| ESLint `claude-agent.ts` | 0 errors; warnings `:76`, `:696`, `:1110` |

## 4. STEP 2 — Writers, readers and BUY paths

### Writers

| Writer | file:line | Reasons written |
|--------|-----------|-----------------|
| `persistExitReasonCooldowns` (full cycle only) | `exit-cooldown-persistence.ts:24` | `Z_SCORE_EXIT`, `PROFIT_TARGET`, `SMA5_RECLAIM`, `TRAILING_STOP`, `EMA_FAILURE` |
| Ghost-close, loss | `ghost-close.ts:81` | `STOP_LOSS` |
| Ghost-close, profit | `ghost-close.ts:103` | `TRAILING_STOP`, `GHOST_CLOSE_PROFIT` |
| `enforceStopLosses` | `stop-loss-enforcement.ts:32` | `STOP_LOSS` |
| `cleanExpiredCooldowns` (delete) | `claude-agent.ts:1290` | removes expired rows |

All go through `upsertSymbolCooldown` (`db-cooldowns.ts:10-24`, re-exported at `db.ts:823`).

Sales that write **no** cooldown: exit-only (F7); rotation (`claude-agent.ts:505`; its context row stays, so the next cycle's ghost-close handles it); `TIME_STOP` and `UNKNOWN` (by design).

### Readers (only `getActiveCooldowns`, `db-cooldowns.ts:26-44`, `.limit(100)`)

| Reader | file:line | Used for |
|--------|-----------|----------|
| Hoist | `claude-agent.ts:349` | `existingCooldowns`: only stops the ghost-close from overwriting. It blocks no BUY |
| Restore | `claude-agent.ts:417` | `cooldownSymbols`: the BUY block |
| Dashboard | `app/api/cooldowns/route.ts:8` | display |

### BUY paths

The only orders with side `buy` are `order-execution.ts:98` and `:122` (`submitOrder`, `alpaca.ts:100`, has no caller).

| Path | Consults cooldowns? | Where |
|------|--------------------|-------|
| Main loop, immediate buy (`claude-agent.ts:1123`) | Yes: `closedThisCycle` and `cooldownSymbols` | `:464-472`, after blacklist (`:454`) and held (`:459`), before indicators, rotation, setup, Claude and every execution gate |
| Ranking mode (`:1315`) | Indirectly: only symbols that passed `:464` are queued | not re-checked at execution |
| Auto-entry / watchlist | Indirectly: `checkAutoEntry` (`:272`) only injects symbols into the loop | `checkAutoEntry` itself does not look, and marks the entry `TRIGGERED` (`watchlist-monitor.ts:202`) even if the loop then skips the symbol |
| Rotation (`:500-524`) | It sells; the buy that follows is one of the two above | the rotated-out symbol is still in `openPositionSymbols` this cycle |
| IOC remainder retry (`order-execution.ts:122`) | Part of an already approved buy | — |

`existingCooldowns` is never consulted before a buy.

## 5. STEP 3 — Findings

### F1 — no test requires the cycle to wait for the writes

Statement: `claude-agent.ts:328` `await persistExitReasonCooldowns({ cooldownDates, exitReasons })`, then the read at `:349`.

| Run (one z-score exit, write left pending) | Read while pending | Cycle finished while pending |
|--------------------------------------------|--------------------|------------------------------|
| current code | false | false |
| `await` removed | **true** | **true** |

Mutation against the original suite: `await` removed, **1300/1300 pass**.

Consequence: none within the cycle (held and in-memory skips). The next run is protected once the write lands; it is lost only if the process ends first (`scripts/run-cycle.ts:17` calls `process.exit(0)`), which needs a write slower than the rest of the cycle. Low.
Coverage today: none.

### F2 — the two reads have no try/catch

`claude-agent.ts:348-350` and `:417`.

| Rejection at | Already ran | Never runs | Result |
|--------------|-------------|------------|--------|
| `:349` | stop losses, exit sales, context removal, exit cooldown writes, ghost detection | ghost-close processing, analysis, entries, ranking, `cleanExpiredCooldowns`, **`appendAgentLogEntries` (`:1454`)** | `runAgentCycle` rejects |
| `:417` | the above plus ghost-close processing and its cooldown write | analysis, entries, ranking, clean-up, **agent log** | `runAgentCycle` rejects |

The workflow reports a failure (`scripts/run-cycle.ts:20-23`, exit 1). The exit SELL decisions of that cycle are lost from `agent_log`. No symbol is bought: this path fails closed.

How reachable: the real `getActiveCooldowns` **resolved `[]`** on a network failure (4 fetch attempts, about 7 s), HTTP 503 (4, about 7 s) and HTTP 500 (1). It throws only if the Supabase env variables are missing (`db-cooldowns.ts:6`) or on a programming error. So the realistic failure is F8.
Coverage today: none rejects a read.

### F3 — a failed write is logged as success

`db-cooldowns.ts:21-23` logs `[COOLDOWN_WRITE_ERROR]` and returns normally.

Observed with the real function: network failure and HTTP 500 both **resolve**, after **one** attempt (writes are not retried), printing `[COOLDOWN_WRITE_ERROR] symbol=AAA ...`.

| Caller | What it does next |
|--------|-------------------|
| `exit-cooldown-persistence.ts:24` | prints `[COOLDOWN_PERSIST] ... source=enforceExitRules` (`:25-30`) |
| `ghost-close.ts:81` | prints `[COOLDOWN_PERSIST] ... source=ghost_close` (`:82-87`) |
| `ghost-close.ts:103` | prints `[COOLDOWN_PERSIST] ... source=ghost_close_profit` (`:104-110`) |
| `stop-loss-enforcement.ts:32` | prints `[COOLDOWN_PERSIST] ... source=enforceStopLosses` (`:33-38`) |

Consequence: the row does not exist, so the symbol can be bought in the next cycle through any path.
- Exit-rule sale and ghost-close: **no backstop**, the context row is already removed.
- Stop-loss: backstopped, because the context row stays and the next cycle's ghost-close writes again (see F6).

Coverage today: `cooldown-db.test.ts:42` pins "does not throw". No test shows a caller after a returned error.

### F4 — `Promise.all` fails fast

`exit-cooldown-persistence.ts:15-33`, catch `:37-38`.

Observed in the cycle (two exits, first write rejects, second pending): the cycle read the cooldowns, finished and persisted the log with the second write **still pending**; its `[COOLDOWN_PERSIST]` would print later, and here it was released only after the cycle ended.

Consequence: same as F1 (only lost if the process ends first). And it needs a rejection, which the real helper does not produce for database errors. Theoretical.
Coverage today: `exit-cooldown-persistence.test.ts` case 9 pins it.

### F5 — behaviour with `cooldownDates` null

`claude-agent.ts:221-234`; `exit-cooldown-persistence.ts:34-35`; `ghost-close.ts:80-118`.

Observed by making the mocked calendar throw (no exit, one ghost loss): `[COOLDOWN_DATES_ERROR] calendar down`, then `[COOLDOWN_PERSIST_ERROR] skipped — ...` with nothing to persist; the ghost context was removed with **no cooldown write and no log line**.

Reachability: the real `getNextTradingDay` has its own catch and fallback (`alpaca.ts:403-411`), so the catch at `claude-agent.ts:232-233` (uncovered by any test) should never run. Not reachable in production (reading).
Coverage today: persist cases 6 and 7; `ghost-close.test.ts` "loss without cooldown dates".

### F6 — stop-loss: mislabelled catch, silent null date

`stop-loss-enforcement.ts:29-42`: one `try` around both the close and the write.

Observed:
- write rejects after a successful close: `[enforceStopLosses] Failed to close HLD: cooldown boom` (the position **was** closed);
- dates null: the close happens, no write, no line about the cooldown;
- next cycle (position gone, context still there): ghost-close wrote `STOP_LOSS` until the third trading day, and the symbol was skipped (`[AGENT] HLD skipped — cooldown: GTC_STOP`).

Consequence: no re-entry hole; the next cycle repairs it. A misleading log only, and only on a rejection or null dates, neither of which the real helpers produce for ordinary failures.
Coverage today: `stop-loss-enforcement.test.ts:89` and `:104` pin both behaviours.

### F7 (new) — the exit-only sweep writes no cooldown

`run-cycle.ts:38`: `const { decisions: _exitDecisions } = await enforceExitRules(...)`. `exit-rules.ts` writes no cooldown itself; it removes the context (`:348`).

Observed:

| Step | Calls |
|------|-------|
| `runExitOnly` | `closePosition HLD` > `deleteOpenPositionContext HLD`. No `cooldown.upsert` |
| next `runAgentCycle` | `claude.create` > **`submitLimitOrder HLD buy`** |

The second run used a BUY setup for `HLD` and no cooldown rows, which is the state the first leaves. Whether a real symbol shows a setup again depends on the market.

Consequence: every exit reason that normally blocks re-entry is lost when the sale happens in the sweep, with no backstop (the context is gone, so ghost-close cannot see it). By the workflow schedules (`agent-exits.yml:5-6`, `agent-cron.yml:6`):
- during EST (now): the 19:55 UTC sweep is 14:55 ET and the 20:00 UTC cycle is 15:00 ET, inside the entry window (9:45-15:30, `execution-gates.ts:17-18`): re-buy possible about 5 minutes later;
- during EDT: the 13:30 UTC sweep is 9:30 ET and the 14:00 UTC cycle is 10:00 ET: possible 30 minutes later.

Coverage today: no test imports `run-cycle.ts`. Reading `specs/exit-reason-plumbing/requirements.md` (C-06, FR-11), the discard dates from the phase before cooldowns existed.

### F8 (new) — a failed read means "no cooldowns"

`db-cooldowns.ts:39-42` returns `[]`. Observed above for network failure, 500 and 503.

Consequence: at `:417` `cooldownSymbols` holds only this cycle's exits, so **every** symbol under cooldown from earlier cycles can be bought. At `:349` the ghost-close sees no existing cooldowns and may overwrite one.
Coverage today: `cooldown-db.test.ts:86` pins "returns []". No cycle-level test.

## 6. STEP 4 — Proposed fixes (one CHANGE each, in this order)

| # | CHANGE | Files (**PZ** = Protected Zone, *C* = on the CLAUDE.md "confirm" list) | RED test | Behaviour change | Risk |
|---|--------|------|----------|------------------|------|
| A1 | **F7**: exit-only persists its cooldowns | `run-cycle.ts` | new test of `runExitOnly` with a mocked `enforceExitRules` returning reasons: expects the write (today 0 calls) | Sales made by the sweep block re-entry like sales made by the cycle | Low |
| A2 | **Test-only pins**: F1 `await` order; current F8 cycle behaviour (a failed read lets a cooled symbol be bought) | new test file only | F1 pin verified: fails without the `await`, passes with it | none | None |
| A3 | **F8 + F2**: fail closed on an unreadable cooldown table | `db-cooldowns.ts`, `claude-agent.ts` (**PZ**) | cycle test: failed read, no BUY, exits and agent log still happen | If cooldowns cannot be read, the cycle makes no entries instead of ignoring them (or crashing) | Medium: a database fault stops entries |
| A4 | **F3 (+F6 label)**: report whether the write happened | `db-cooldowns.ts`, `exit-cooldown-persistence.ts` *C*, `ghost-close.ts` *C*, `stop-loss-enforcement.ts` *C* | each caller: write reports failure, no `[COOLDOWN_PERSIST]`, an error line instead | Success is logged only when the row was written | Low |

Details and options:

**A1 (F7).** Compute the three dates in `runExitOnly` and call `persistExitReasonCooldowns`. Option (a): repeat the date lines of `claude-agent.ts:223-231` in `run-cycle.ts` (no Protected Zone edit, duplicated logic). Option (b): first move those lines to a shared helper (a move in `claude-agent.ts`, **PZ**), then use it. Recommendation: (b) if you accept the **PZ** edit, otherwise (a). A calendar problem cannot make the sweep fail, since the helper falls back.

**A3 (F8, F2).** Option (a): `getActiveCooldowns` throws on error and `runAgentCycle` catches both reads, marks the cooldown state unknown and skips all entries. Option (b): return `{ rows, isReadable }`. Option (c): keep fail-open and only alert. Recommendation: (a). It changes the pinned test `cooldown-db.test.ts:86`; the dashboard route already catches and would answer 500 instead of an empty list. For the ghost-close map on failure, keep writing (the protective direction); whether that can shorten an existing cooldown depends on the unknown RPC.

**A4 (F3).** Option (a): `upsertSymbolCooldown` returns `false` on failure and callers test `=== false` (existing mocks return `undefined`, so no existing test changes). Option (b): throw: simpler, but changes flows (F4 fail-fast becomes reachable, F6 prints "Failed to close"). Option (c): only raise the log level: callers would still claim success. Recommendation: (a). A single retry of the write would be the only option that reduces lost rows; it needs the RPC definition first.

**Not recommended as their own CHANGE:**
- F4: no change; if A4 keeps writes non-throwing it stays theoretical. (`Promise.allSettled` if you ever choose A4 (b).)
- F5 and the null-date half of F6: unreachable. If wanted, a log-only tidy-up would change pinned tests (persist case 7, `stop-loss-enforcement.test.ts:89`).

**Authorization needed:** A1 (`run-cycle.ts` drives live sales; plus `claude-agent.ts` under option b), A3 (`claude-agent.ts`, **PZ**), A4 (three files on the confirm list). A2 adds a test file only.

## 7. Pending observations (not fixed)

1. **Calendar fallback uses calendar days** (`alpaca.ts:396-410`): on a Friday, a "next trading day" cooldown ends Saturday 00:00 and a three-day one Monday 00:00, so neither protects Monday if the calendar call fails (reading).
2. `src/scripts/exit-only.ts:3` ends with `.catch(console.error)`: a failed sweep exits 0 and the workflow shows success.
3. If `enforceExitRules` throws after selling some positions, the IIFE returns an empty `exitReasons` (`claude-agent.ts:320-322`) and those sales get no cooldown. `exit-rules.ts:193`, `:205` and `:259` await outside a `try`; whether those calls can throw was not checked.
4. After a stop-loss close, the same cycle still runs the exit rules over that position (`positions` is not filtered). A second reason written for it could replace `STOP_LOSS`, depending on the RPC (reading).
5. `checkAutoEntry` marks a watchlist entry `TRIGGERED` even when the cooldown then skips the symbol.
6. `getActiveCooldowns` is capped at 100 rows (`db-cooldowns.ts:38`).
7. The SQL of `upsert_symbol_cooldown` and of `symbol_cooldowns` is not in the repo.

## 8. Final git diff summary

- New: `specs/cooldown-pipeline-findings/step0-report.md` (untracked).
- Unchanged: the two modified spec files and the two untracked `thin-run-agent-cycle` reports; SHA-256 of all 48 `src/lib/*.ts` equal to the start.
- Nothing committed or pushed.
