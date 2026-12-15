# Design — CHANGE A3: cooldown reads fail closed (F8 + F2)

## Architecture Decision

A new `getActiveCooldownsStrict()` in `db-cooldowns.ts` throws on a database error. `runAgentCycle` uses it for both of its reads, each inside a `try/catch`; a failure sets one flag (`isCooldownReadFailed`) and logs one line. The per-symbol loop checks the flag at the point where it already checks the cooldown skip, so every entry path is blocked at once. The old `getActiveCooldowns` stays byte for byte as it is.

## Step 1 map (read only, before any edit)

### Callers of `getActiveCooldowns`

| Caller | Location | Relies on `[]`? |
|--------|----------|-----------------|
| `runAgentCycle`, hoisted read for ghost-close | `claude-agent.ts:348-350` | The bug |
| `runAgentCycle`, merge into `cooldownSymbols` | `claude-agent.ts:417` | The bug |
| Dashboard API route, through the `@/lib/db` re-export (`db.ts:824`) | `src/app/api/cooldowns/route.ts:8` | Yes. Today a database error answers 200 with `[]`; a throw would become 500 |
| Tests and the harness double | `cooldown-db.test.ts`, A2 pin tests, `world.ts:250` | Test code |

Decision: add `getActiveCooldownsStrict` and keep `getActiveCooldowns` unchanged, because the route is a second caller that relies on `[]` and `src/app` is outside this change. The strict function repeats the query (about 8 lines) instead of sharing it, so that the old function stays untouched; folding them is left for later.

### Paths that can place a BUY or rotate into a new position

| Path | Location | Depends on the two reads? |
|------|----------|---------------------------|
| Immediate BUY (`slotsAvailable > 1`) | `claude-agent.ts:1123` (`executeIocWithRemainderRetry`) | Yes: inside the per-symbol loop, after the skip at `:464-472` |
| Ranked BUY (`slotsAvailable <= 1`, queue then winner) | queue `:1268`, order `:1315` | Yes: the queue is filled only inside the same loop |
| Auto-entry from the near-miss watchlist | symbols injected into `watchlist` at `:281-297`, then handled by the same loop (`isAutoEntry`, `:493`) | Yes: same loop, same skip |
| Rotation (closes a position to make room) | `:500-524`, inside the loop after the skip | Yes: a symbol in cooldown never reaches it |
| Any other order placement | `order-execution.ts:98`, `:122` are the only BUY orders and are called only from `:1123` and `:1315`; `alpaca.ts` `submitOrder` has no caller | Not applicable |

No BUY path is outside the two reads. The reads feed `cooldownSymbols` (`:395-435`), which the loop consults at `:464-472`; every path above is downstream of that check. The single choke point is therefore that check.

## Data Flow

1. Stop-loss, exit rules, exit cooldown persistence: unchanged, before any cooldown read.
2. Read 1 (`:348`): success builds `existingCooldowns`; failure leaves it empty (what a failed read gave before, so ghost-close behaves as today), sets the flag and logs.
3. Ghost-close runs as before.
4. Read 2 (`:417`): success merges the rows; failure leaves `persistentCooldowns` empty, sets the flag and logs.
5. Per-symbol loop: after the blacklist and held-symbol skips, `if (isCooldownReadFailed)` logs `[AGENT] <symbol> skipped — cooldown read failed` and continues. Nothing is analysed, bought, queued or rotated.
6. The ranking phase has an empty queue; the agent log is written as usual.

## Alternatives Considered

| Option | Pros | Cons | Decision |
|--------|------|------|---------|
| Strict variant, old function unchanged | Dashboard route keeps today's answer | Query repeated | Chosen |
| Make `getActiveCooldowns` throw | One function | The dashboard route would turn a database error into a 500 | Rejected |
| Block at each BUY site and at rotation | Analysis still runs | Three places to keep in step; easy to miss one | Rejected |
| Block at the loop skip | One place, covers every path | No analysis or near-miss logging that cycle | Chosen |

## Impact on Existing Files

| File | Change Type | Description |
|------|------------|-------------|
| src/lib/db-cooldowns.ts | MODIFY (CRLF) | Add `getActiveCooldownsStrict` |
| src/lib/claude-agent.ts | MODIFY (CRLF) | Import, two guarded reads, the entry skip |
| src/lib/__tests__/support/claude-agent/world.ts | MODIFY | Harness double for the strict function, recording the same `cooldown.getActive` call so the goldens do not change |
| src/lib/__tests__/cooldown-pin-read-failure.test.ts | MODIFY | Old function stays fail-open; add the strict tests |
| src/lib/__tests__/cooldown-pin-cycle-read.test.ts | MODIFY | Flip the failure case to fail closed |
| src/lib/__tests__/cooldown-fail-closed.test.ts | CREATE | Entry paths, exits, one log per failure, resolve |

## Protected Zone Impact

⚠️ `claude-agent.ts` (confirmed by Amaury in this conversation). `db-cooldowns.ts` is not on the Protected Zone list. No other file of the list is touched.

## Database Changes

None.

## Open Questions

- None. Note for review: the two A2 tests that pinned fail-open are updated on purpose.
