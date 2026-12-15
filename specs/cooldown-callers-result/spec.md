# Requirements — CHANGE A5: the three remaining cooldown callers use the write result (F-1)

Written by the same session that will implement it. Baseline: HEAD `dbd0f94` (A4 is committed there, not uncommitted as the prompt says). Authorization: "Amaury autoriza" for `ghost-close.ts` and `stop-loss-enforcement.ts`.

## Functional Requirements

FR-01: The system shall log `[COOLDOWN_PERSIST] ... source=ghost_close` only when `upsertSymbolCooldown` returns `true` for the STOP_LOSS write in ghost-close.
FR-02: The system shall log `[COOLDOWN_PERSIST_FAILED] <symbol> STOP_LOSS` with `console.error` when that write returns anything other than `true`.
FR-03: The system shall log `[COOLDOWN_PERSIST] ... source=ghost_close_profit` only when `upsertSymbolCooldown` returns `true` for the profit write in ghost-close.
FR-04: The system shall log `[COOLDOWN_PERSIST_FAILED] <symbol> <reason>` with `console.error` when that write returns anything other than `true`, where `<reason>` is `TRAILING_STOP` or `GHOST_CLOSE_PROFIT`.
FR-05: The system shall log `[COOLDOWN_PERSIST] ... source=enforceStopLosses` only when `upsertSymbolCooldown` returns `true` in stop-loss-enforcement.
FR-06: The system shall log `[COOLDOWN_PERSIST_FAILED] <symbol> STOP_LOSS` with `console.error` when that write returns anything other than `true`.
FR-07: The system shall complete the ghost-close of a symbol (evaluation, context removal, SELL log) when its cooldown write returns `false`.
FR-08: The system shall continue with the remaining symbols after a `false` write in ghost-close.
FR-09: The system shall close the position and finish the stop-loss loop without throwing when the cooldown write returns `false` in stop-loss-enforcement.
FR-10: The system shall keep the current success line, wording and fields unchanged when the write returns `true`.
FR-11: The system shall keep the order of operations at the three sites unchanged.

## Non-Functional Requirements

NFR-01: Only `ghost-close.ts` and `stop-loss-enforcement.ts` change in `src/lib`; every other `src/lib/*.ts` hash is identical before and after.
NFR-02: The 81 goldens and the 87 characterization tests stay identical.
NFR-03: The failure wording and console method match `persistExitReasonCooldowns` exactly.
NFR-04: Each file keeps its line endings (all four touched files are LF).

## Constraints

C-01: `claude-agent.ts` is not edited; if step 1 shows it must change, stop and report.
C-02: `db-cooldowns.ts` and `exit-cooldown-persistence.ts` stay byte-identical.
C-03: No migration, no SQL, no `CLAUDE.md` edit (a false row is reported as a finding).
C-04: Do not commit or push.

## Out of Scope

- Retrying a failed write.
- The `Promise.all` fail-fast in the batch (F4) and the dashboard `api/cooldowns` fail-open route.
- Changing what a thrown (rejected) upsert does inside the close path.
