# Tasks — CHANGE A4: the cooldown upsert reports its result (F3)

## Pre-Implementation

- [x] Authorization for `db-cooldowns.ts` and `exit-cooldown-persistence.ts` is in the prompt
- [x] HEAD `a46a72c`; both files unchanged since `a46a72c`; tree clean for them
- [x] Baseline: tsc 0, characterization 87/87 x3, suite 1340 in 91 files
- [x] Step 1 map written in `design.md` (no edit to `claude-agent.ts` or `stop-loss-enforcement.ts` needed)
- [x] Database migrations (N/A: none)

## Implementation Checklist

- [x] T-01: Baseline, SHA-256 of `src/lib/*.ts` and the goldens, CR/line counts
- [x] T-02: Tests first (RED): `cooldown-db.test.ts`, `exit-cooldown-persistence.test.ts`, `run-cycle-cooldowns.test.ts`, harness double
- [x] T-03: `upsertSymbolCooldown` returns a boolean (CRLF kept)
- [x] T-04: `persistExitReasonCooldowns` logs by result
- [x] T-05: Mutation check in a copy outside the repo
- [x] T-06: tsc, ESLint, characterization x3, goldens, suite, hashes
- [x] T-07: `review.md`; delete temporary files; no commit or push

## Estimated Complexity

Low. Two small code edits; most of the work is the tests and keeping the doubles honest.
