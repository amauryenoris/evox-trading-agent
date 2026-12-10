# Spec — CHANGE A2: pin the cooldown pipeline behavior with tests

Tests only. No production code changes. The tests describe what the code does today; they do not say it is right. Each `describe` text starts with `PIN:` so that A3 (fail closed) and A4 (upsert result) can find the ones they change.

## Functional Requirements

FR-01: The system shall not read the active cooldowns inside `runAgentCycle` until `persistExitReasonCooldowns` has settled (`claude-agent.ts:328`, next observable step: the read at `:349`).
FR-02: The system shall let a rejection of `persistExitReasonCooldowns` end `runAgentCycle` with that rejection (the call at `:328` has no `try/catch`).
FR-03: The system shall resolve `getActiveCooldowns()` to `[]` without throwing when the select returns an error, and shall log `[COOLDOWN_READ_ERROR]`.
FR-04: The system shall not exclude a watchlist symbol from entry analysis when the cooldown read fails, even if the database holds an active cooldown for it.
FR-05: The system shall exclude a watchlist symbol from entry analysis when the cooldown read returns a row for it.

## Non-Functional Requirements

NFR-01: Tests only. No file under `src/lib/*.ts`, `src/app`, `scripts`, `.github`, `CLAUDE.md`, `.env*` or migrations changes.
NFR-02: SHA-256 of `src/lib/*.ts` is identical before and after.
NFR-03: No network; no `.env.local`.

## Constraints

C-01: `claude-agent.ts` is read-only.
C-02: If a pin cannot be written without changing production code, stop and report.
C-03: No commit or push.

## Out of Scope

- The fixes themselves (A3 fail closed, A4 write result).
- Changing the existing characterization test, goldens or support files.
