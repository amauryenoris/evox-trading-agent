# Design — CHANGE A4: the cooldown upsert reports its result (F3)

## Architecture Decision

`upsertSymbolCooldown` keeps its behavior (it never throws, it logs `[COOLDOWN_WRITE_ERROR]`) and gains a `boolean` result. The only caller inside the allowed files, `persistExitReasonCooldowns`, logs success only for `true` and a one-line failure for `false`. Callers outside the allowed files keep ignoring the result and are listed as findings.

## Step 1 map (read only, before any edit)

### Callers of `upsertSymbolCooldown`

| Caller | Location | Inside the allowed files? | Depends on the result today? |
|--------|----------|---------------------------|------------------------------|
| Exit-reason persistence (used by `runAgentCycle` and, since A1, by the exit-only sweep) | `exit-cooldown-persistence.ts:24` | Yes | No: logs `[COOLDOWN_PERSIST]` afterwards (`:25-30`) |
| Ghost-close, STOP_LOSS write | `ghost-close.ts:81` | No | No: logs `[COOLDOWN_PERSIST]` at `:82-87` |
| Ghost-close, profit write | `ghost-close.ts:103` | No | No: logs `[COOLDOWN_PERSIST]` at `:104-109` |
| Stop-loss enforcement | `stop-loss-enforcement.ts:32` | No | No: logs `[COOLDOWN_PERSIST]` at `:33-38` |
| Re-export | `db.ts:823` | No | Not a call |
| Tests and the harness double | `cooldown-db.test.ts`, `exit-cooldown-persistence.test.ts`, `ghost-close.test.ts`, `stop-loss-enforcement.test.ts`, `run-cycle-cooldowns.test.ts`, `support/claude-agent/world.ts:249` | Test code | n/a |

### Places that log `[COOLDOWN_PERSIST]`

`exit-cooldown-persistence.ts:26` (in scope), `ghost-close.ts:83` and `:105`, `stop-loss-enforcement.ts:34` (outside the allowed files). `claude-agent.ts` only mentions the function in a comment (`:401`).

Changing the return type from `void` to `boolean` does not break the three callers outside the allowed files: they `await` the call and ignore the value, and `tsc` confirms it.

## Data Flow

1. `upsertSymbolCooldown` calls the RPC. No error: `true`. Error: it logs `[COOLDOWN_WRITE_ERROR]` as before and returns `false`.
2. `persistExitReasonCooldowns` awaits the result for each symbol (all writes still start together).
3. `true`: the `[COOLDOWN_PERSIST]` line is logged exactly as today. `false`: `console.error('[COOLDOWN_PERSIST_FAILED] <symbol> <reason>')`.
4. A symbol whose write returned `false` does not affect the others.

## Alternatives Considered

| Option | Pros | Cons | Decision |
|--------|------|------|---------|
| Return a boolean | Smallest change; no new throw | Callers must check it | Chosen |
| Throw on RPC error | Hard to miss | Breaks exit flows that must go on (NFR-02) | Rejected |
| Return an error object or result type | More detail | Bigger change for one flag | Rejected |
| Treat only `false` as failure | Existing mocks returning `undefined` keep working | A mock or future change returning nothing would look like a success again | Rejected |

Decision on the check: success requires `true`. Existing doubles that resolved `undefined` therefore become `true` (see below).

## Impact on Existing Files

| File | Change Type | Description |
|------|------------|-------------|
| src/lib/db-cooldowns.ts | MODIFY (CRLF) | `upsertSymbolCooldown` returns `Promise<boolean>` |
| src/lib/exit-cooldown-persistence.ts | MODIFY (LF) | Log success only for `true`; failure line otherwise |
| src/lib/__tests__/cooldown-db.test.ts | MODIFY | `false` on RPC error, `true` on success |
| src/lib/__tests__/exit-cooldown-persistence.test.ts | MODIFY | Mocks resolve `true`; new tests for the mixed batch |
| src/lib/__tests__/run-cycle-cooldowns.test.ts | MODIFY | Mocks resolve `true`; new test for a failed write in the sweep |
| src/lib/__tests__/support/claude-agent/world.ts | MODIFY | The harness double returns `true` like the real function on success |

## Protected Zone Impact

None of the seven Protected Zone files is touched. `exit-cooldown-persistence.ts` is on the "Confirm with Amaury" table of `CLAUDE.md`; the prompt authorizes it.

## Database Changes

None. The SQL of `upsert_symbol_cooldown` is not in the repo and is not touched.

## Open Questions

- None.
