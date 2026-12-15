# Design — CHANGE A5: callers use the write result

Written by the same session that will implement it.

## Architecture Decision

The three call sites live in the exit paths (`ghost-close.ts` and `stop-loss-enforcement.ts`). Each already awaits `upsertSymbolCooldown` and prints a success line. The change keeps the awaited value and prints the success line only when it is `true`, otherwise the failure line, exactly as `exit-cooldown-persistence.ts:24-30` does after A4.

## Step 1 findings (read only, HEAD `dbd0f94`)

Callers of `upsertSymbolCooldown` outside tests:

| File:line | Use | Depends on the result today |
|-----------|-----|-----------------------------|
| `ghost-close.ts:81` | STOP_LOSS, `nextTradingDay3` | No: logs success on the next line |
| `ghost-close.ts:103` | `TRAILING_STOP` or `GHOST_CLOSE_PROFIT` | No |
| `stop-loss-enforcement.ts:32` | STOP_LOSS, inside `try`, after `closePosition` | No |
| `exit-cooldown-persistence.ts:24` | batch, already uses the result (A4) | Yes |
| `db.ts:823` | re-export only | n/a |
| `claude-agent.ts:401` | a comment only | n/a |

No other caller in `src` or `scripts`. `claude-agent.ts` does not need to change.

Exact current log lines (the success lines keep this text):

- `ghost-close.ts:82-87`: `[COOLDOWN_PERSIST] symbol=<s> reason=STOP_LOSS until=<iso> source=ghost_close`
- `ghost-close.ts:104-110`: `[COOLDOWN_PERSIST] symbol=<s> reason=<reason> until=<iso> source=ghost_close_profit confirmed=<bool>`
- `stop-loss-enforcement.ts:33-38`: `[COOLDOWN_PERSIST] symbol=<s> reason=STOP_LOSS until=<iso> source=enforceStopLosses`

New failure line at each site, `console.error`: `[COOLDOWN_PERSIST_FAILED] <symbol> <reason>`.

Pre-existing, not changed: in `stop-loss-enforcement.ts` the upsert sits inside the `try` that logs `Failed to close <symbol>`, so a rejected upsert would be reported with that label (the real function never rejects).

## Data Flow

1. The exit path closes or detects the closed position (unchanged).
2. It awaits `upsertSymbolCooldown`, storing the boolean.
3. `true`: success line as today. Not `true`: `console.error` failure line.
4. The path continues exactly as before.

## Alternatives Considered

| Option | Pros | Cons | Decision |
|--------|------|------|----------|
| Inline branch at each site | Smallest change, no new file | Same three lines repeated | Chosen |
| Shared helper | No repetition | Needs a new file or an edit to a forbidden file, and the prompt says no refactor | Rejected |

## Impact on Existing Files

| File | Change |
|------|--------|
| `src/lib/ghost-close.ts` (LF, 123 lines) | MODIFY: two sites |
| `src/lib/stop-loss-enforcement.ts` (LF, 45 lines) | MODIFY: one site |
| `src/lib/__tests__/ghost-close.test.ts` (LF) | `:101` resolves `undefined` today: change to `true`; add true/false cases for both sites |
| `src/lib/__tests__/stop-loss-enforcement.test.ts` (LF) | `:34` resolves `undefined` today: change to `true`; add true/false cases |

Other tests that mention the function (`cooldown-db`, `exit-cooldown-persistence`, `run-cycle-cooldowns`, `cooldown-fail-closed`, `cooldown-pin-cycle-read`, `world.ts`) already return `true` or do not use these two paths. `cooldown-stop-loss-ghost-close.test.ts` and `trailing-stop-exit-reason-guard.test.ts` import the real functions: they must be run to see if a double returns `undefined`.

## Protected Zone Impact

`ghost-close.ts` and `stop-loss-enforcement.ts` are in the Confirm-with-Amaury table. Authorization: "Amaury autoriza" in the prompt. `claude-agent.ts` untouched.

## Database Changes

None.

## Open Questions

- None. The prompt says A4 is uncommitted; it is committed as `dbd0f94`. The "byte-identical" rule for `db-cooldowns.ts` and `exit-cooldown-persistence.ts` still holds and is checked against the SHA-256 and `git diff`.
