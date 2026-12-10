# Design — CHANGE A1: the exit-only sweep persists the exit-reason cooldowns

## Architecture Decision

The date computation goes to a new module, `src/lib/cooldown-dates.ts`, as a copy of the inline lines of `claude-agent.ts`. `run-cycle.ts` calls it after `enforceExitRules` and passes the result to the existing `persistExitReasonCooldowns`. Both calls sit behind `exitReasons.size > 0` (decision D-1), so a sweep without a sale calls no calendar and prints no error.

## Data Flow

1. `runExitOnly` evaluates the exits with `enforceExitRules`, which returns `exitReasons`.
2. If the map is empty, the sweep logs `[EXIT-ONLY] Complete`, as before.
3. Otherwise `computeCooldownDates()` returns the three dates or `null`.
4. `persistExitReasonCooldowns` writes one row per reason that has a cooldown.
5. The sweep logs `[EXIT-ONLY] Complete`.

## Alternatives Considered

| Option | Pros | Cons | Decision |
|--------|------|------|---------|
| New helper, inline lines left in `claude-agent.ts` | No Protected Zone edit | The date logic exists twice until the later move | Chosen |
| Replace the inline lines now | One copy | Edits `claude-agent.ts` | Rejected (out of scope) |
| Compute the dates before the sales, as the full cycle does | Same order in both runners | A sweep without a sale would call the calendar | Rejected (D-1) |

## Observation (before any edit, in a disposable copy outside the repo)

Inline lines run verbatim. The calendar stub returned `2026-11-25T00:00:00.000Z` for +1 and `2026-11-27T00:00:00.000Z` for +3.

| Clock | endOfTradingDay | nextTradingDay1 | nextTradingDay3 |
|-------|-----------------|-----------------|-----------------|
| 2026-11-24T19:55:00.000Z | 2026-11-24T21:00:00.000Z | 2026-11-25T00:00:00.000Z | 2026-11-27T00:00:00.000Z |
| 2026-11-24T21:00:00.000Z | 2026-11-25T00:00:00.000Z | 2026-11-25T00:00:00.000Z | 2026-11-27T00:00:00.000Z |

The calendar was called with `(now, 1)` and `(now, 3)`. With a throwing calendar the console received `[COOLDOWN_DATES_ERROR]` plus the error object (`Error: calendar down`) and the value stayed `null`.

`runExitOnly` before the change, with `enforceExitRules` returning `Z_SCORE_EXIT`, `TRAILING_STOP` and `TIME_STOP`: 0 upsert calls, 0 calendar calls, log lines `[EXIT-ONLY] Starting exit evaluation`, `[EXIT-ONLY] 1 positions to evaluate`, `[EXIT-ONLY] Complete`.

## Impact on Existing Files

| File | Change Type | Description |
|------|------------|-------------|
| src/lib/cooldown-dates.ts | CREATE | `computeCooldownDates` (LF) |
| src/lib/run-cycle.ts | MODIFY | Two imports, destructure `exitReasons`, guarded calls (CRLF kept) |
| src/lib/__tests__/cooldown-dates.test.ts | CREATE | Helper tests |
| src/lib/__tests__/run-cycle-cooldowns.test.ts | CREATE | Sweep tests |
| vitest.config.ts | MODIFY | One `coverage.include` entry |
| .github/workflows/pr-review.yml | MODIFY | One `PROTECTED_ZONE` entry |
| CLAUDE.md | MODIFY | Two new rows, one changed row |

## Protected Zone Impact

None of the seven Protected Zone files is touched. `run-cycle.ts` drives live sales; the CHANGE prompt authorizes editing it.

## Database Changes

None. The sweep calls the existing `upsert_symbol_cooldown` RPC.

## Open Questions

- None.
