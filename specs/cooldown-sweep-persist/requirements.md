# Requirements — CHANGE A1: the exit-only sweep persists the exit-reason cooldowns

Source: finding F7 of `specs/cooldown-pipeline-findings/step0-report.md` (approved).

## Functional Requirements

FR-01: Where `src/lib/cooldown-dates.ts`, the system shall export one async function, `computeCooldownDates`.
FR-02: The system shall build the body of `computeCooldownDates` from `claude-agent.ts:221-234` without textual change, apart from the line endings, the function wrapper and one `return`.
FR-03: The system shall return the end of the trading day, the next trading day and the third trading day when the calendar answers.
FR-04: The system shall return `null` if the calendar call fails.
FR-05: The system shall log `[COOLDOWN_DATES_ERROR]` with the error if the calendar call fails.
FR-06: The system shall persist the exit-reason cooldowns when the exit-only sweep closes at least one position.
FR-07: The system shall persist them through `persistExitReasonCooldowns`.
FR-08: The system shall not call the calendar when the sweep closes no position.
FR-09: The system shall not write a cooldown for `TIME_STOP` or `UNKNOWN`.
FR-10: The system shall complete the sweep if the calendar fails.
FR-11: The system shall wait for the cooldown writes before logging `[EXIT-ONLY] Complete`.
FR-12: The system shall register `cooldown-dates.ts` in `coverage.include`, in the `PROTECTED_ZONE` list of `pr-review.yml` and in both tables of `CLAUDE.md`.
FR-13: The system shall describe in the `CLAUDE.md` row of `run-cycle.ts` that it persists the exit cooldowns.

## Non-Functional Requirements

NFR-01: The only behaviour change shall be the cooldown writes of the sweep (with their log lines and the calendar call they need).
NFR-02: The tests shall make no network call.

## Constraints

C-01: `src/lib/claude-agent.ts` must not be edited. Its inline date lines stay; a later pure move replaces them.
C-02: No other existing `src` file, test, golden or package file may change, apart from `run-cycle.ts`.
C-03: `.env.local` must not be read.
C-04: No commit or push.

## Out of Scope

- Findings F1 to F6 and F8.
- Replacing the inline date lines in `claude-agent.ts`.
- The exit code of `src/scripts/exit-only.ts`.
