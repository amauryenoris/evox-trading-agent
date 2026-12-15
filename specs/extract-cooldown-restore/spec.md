# Requirements — move 12: extract block B16 (cooldown sets) into `cooldown-restore.ts`

Written by the same session that implements it. Source of truth: `step0-report.md` (Ready for CHANGE: yes). Baseline HEAD `1aa1158`. Authorization: "Amaury autoriza" for `claude-agent.ts` and the new module. Decisions taken: D1 (the strict read, its `try/catch` and `failCooldownRead` stay in `claude-agent.ts` and run before the call), D2 (`COOLDOWN_UNKNOWN_EXIT_REASON` moves as a module constant, no parameter), D3 (the function returns new `Set`/`Map` objects).

## Functional Requirements

FR-01: The system shall provide `buildCooldownSets({ exitReasons, persistentCooldowns })` in `src/lib/cooldown-restore.ts` returning `{ cooldownSymbols, cooldownReasons }`.
FR-02: The system shall add to `cooldownSymbols` every symbol whose exit reason is neither `TIME_STOP` nor `UNKNOWN`.
FR-03: The system shall record the exit reason of every symbol in `exitReasons` in `cooldownReasons`.
FR-04: The system shall log `[EXIT_COOLDOWN_UNKNOWN_REASON] symbol=<s>` with `console.warn` for each `UNKNOWN` reason and keep that symbol out of `cooldownSymbols`.
FR-05: The system shall add a persistent row to both containers when its symbol is not yet in `cooldownSymbols`, and log `[COOLDOWN_RESTORE] symbol=<s> reason=<r> until=<u>`.
FR-06: The system shall skip a persistent row whose symbol is already in `cooldownSymbols` and log `[COOLDOWN_RESTORE_SKIP] symbol=<s> reason=<r> source=in_memory`.
FR-07: The system shall log `[EXIT_COOLDOWN_READY] inMemory=<n> persistent=<n> restored=<n> total=<n>` once, after the restore loop.
FR-08: The system shall return objects that are new on every call and shall not change its inputs.
FR-09: `runAgentCycle` shall read the persistent cooldowns (try/catch, `failCooldownRead`) before calling the function and shall pass `[]` when the read failed.
FR-10: `runAgentCycle` shall use the returned `cooldownSymbols` and `cooldownReasons` at the skip-reason test.

## Non-Functional Requirements

NFR-01: The 81 goldens and the 87 characterization tests stay identical.
NFR-02: Only `claude-agent.ts` changes among the existing `src/lib/*.ts`; `cooldown-restore.ts` is new.
NFR-03: The block is copied byte for byte (CRLF to LF); the four log texts do not change.
NFR-04: `claude-agent.ts` keeps CRLF (CR count equals line count); new files are LF.
NFR-05: `claude-agent.ts` keeps exactly the 3 ESLint warnings.

## Constraints

C-01: The only allowed behavior difference is the order of one console line when a read failure coincides with an `UNKNOWN` exit (D1).
C-02: No parameter for `COOLDOWN_UNKNOWN_EXIT_REASON` (D2); its `true` branch stays untested and is listed in the review.
C-03: Forbidden: other `src/lib/*.ts`, the three replica tests, the characterization test and its goldens, `db*.ts`, `.env*`, migrations.
C-04: Do not commit or push.

## Out of Scope

- Repointing the replica tests to the real function.
- The `?? 'UNKNOWN'` fallback at the skip-reason test (mutation M037).
- Any change to the two cooldown reads or to A3.
