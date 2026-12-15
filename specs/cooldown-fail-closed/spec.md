# Spec — CHANGE A3: cooldown reads fail closed (F8 + F2)

Authorization: Amaury confirmed in the conversation ("autorizado") for editing `src/lib/claude-agent.ts` (the two cooldown reads and the entry gate that depends on them) and `src/lib/db-cooldowns.ts`. Nothing else in the Protected Zone is touched.

## Functional Requirements

FR-01: Where `getActiveCooldownsStrict` exists in `db-cooldowns.ts`, the system shall throw an error that carries the database message when the select returns an error.
FR-02: The system shall return the rows from `getActiveCooldownsStrict` when the select succeeds, and `[]` when it succeeds with no rows.
FR-03: The system shall keep `getActiveCooldowns` unchanged: it still logs `[COOLDOWN_READ_ERROR]` and resolves to `[]` on a database error.
FR-04: The system shall open no new position in a cycle in which the cooldown read at `claude-agent.ts:349` fails.
FR-05: The system shall open no new position in a cycle in which the cooldown read at `claude-agent.ts:417` fails.
FR-06: The system shall block the immediate BUY, the ranked BUY, the auto-entry from the near-miss watchlist and the rotation close in a cycle whose cooldown read failed.
FR-07: The system shall run the stop-loss enforcement, the exit rules, the exit cooldown persistence and the ghost-close exactly as before in a cycle whose cooldown read failed.
FR-08: The system shall allow entries when the cooldown read succeeds with an empty list.
FR-09: The system shall log one `[COOLDOWN_READ_FAILED] entries blocked this cycle: <message>` line for each failed read.
FR-10: The system shall let `runAgentCycle` resolve when a cooldown read fails.
FR-11: The system shall treat a rejected cooldown query like a returned error.
FR-12: The system shall keep the characterization goldens identical.

## Non-Functional Requirements

NFR-01: Only `db-cooldowns.ts`, `claude-agent.ts` and files under `src/lib/__tests__/` change in `src/`.
NFR-02: No behavior change on the happy path.
NFR-03: No network; no `.env.local`.

## Constraints

C-01: `claude-agent.ts` (CRLF) is edited EOL-aware, and only at the import, the two reads and the entry skip.
C-02: No change to prompt text, order or sizing logic, exits, `CLAUDE.md`, scripts or `src/app`.
C-03: No commit or push.

## Out of Scope

- A4 (the result of `upsertSymbolCooldown`).
- `src/app/api/cooldowns/route.ts`: it keeps the old fail-open function.
- Folding the two read functions into one query helper.
