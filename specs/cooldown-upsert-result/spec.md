# Spec — CHANGE A4: the cooldown upsert reports its result (F3)

Authorization: the prompt carries "Amaury autoriza" for `db-cooldowns.ts` and `exit-cooldown-persistence.ts`. Neither `claude-agent.ts` nor `stop-loss-enforcement.ts` needs to change (see `design.md`).

## Functional Requirements

FR-01: The system shall make `upsertSymbolCooldown` resolve to `true` when the `upsert_symbol_cooldown` RPC returns no error.
FR-02: The system shall make `upsertSymbolCooldown` resolve to `false` when the RPC returns an error.
FR-03: The system shall keep `upsertSymbolCooldown` from throwing when the RPC returns an error.
FR-04: The system shall keep logging `[COOLDOWN_WRITE_ERROR] symbol=<symbol>` with the message when the RPC returns an error.
FR-05: The system shall log `[COOLDOWN_PERSIST]` in `persistExitReasonCooldowns` only for a symbol whose write resolved to `true`.
FR-06: The system shall log `[COOLDOWN_PERSIST_FAILED] <symbol> <reason>` in `persistExitReasonCooldowns` for a symbol whose write resolved to `false`.
FR-07: The system shall keep writing the remaining symbols of a batch when one write resolves to `false`.
FR-08: The system shall keep the `[COOLDOWN_PERSIST]` line identical to today for a successful write.
FR-09: The system shall report the failure line of the exit-only sweep (A1) through the same function.

## Non-Functional Requirements

NFR-01: Only `db-cooldowns.ts`, `exit-cooldown-persistence.ts` and files under `src/lib/__tests__/` change in `src/`.
NFR-02: No new throw: the exit flows that call the upsert keep going on an RPC error.
NFR-03: Goldens and characterization stay identical.
NFR-04: No network; no `.env.local`.

## Constraints

C-01: The SQL of `upsert_symbol_cooldown` is not in the repo; it is not guessed and no migration is created.
C-02: `ghost-close.ts`, `stop-loss-enforcement.ts` and `claude-agent.ts` are not edited; their callers are listed as findings.
C-03: `CLAUDE.md` is not edited; a row that becomes false is reported.
C-04: No commit or push.

## Out of Scope

- Retrying a failed write.
- The failure lines in `ghost-close.ts` and `stop-loss-enforcement.ts`.
- The fail-fast of `Promise.all` in the batch (F4).
