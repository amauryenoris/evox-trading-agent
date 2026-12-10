# Tasks — CHANGE A1: the exit-only sweep persists the exit-reason cooldowns

## Pre-Implementation

- [x] Step 0 report of thread A approved (stated in the CHANGE prompt)
- [x] Edits to `run-cycle.ts`, `vitest.config.ts`, `pr-review.yml`, `CLAUDE.md` authorized in the CHANGE prompt
- [x] Database migrations (N/A: none)

## Implementation Checklist

- [x] T-01: Baseline (git, tsc, characterization x3, suite, ESLint, CR/line counts, SHA-256)
- [x] T-02: Spec files
- [x] T-03: Observation in a disposable copy
- [x] T-04: RED tests
- [x] T-05: `cooldown-dates.ts`
- [x] T-06: `run-cycle.ts`
- [x] T-07: Registration
- [x] T-08: Verification
- [x] T-09: Mutation check
- [x] T-10: `review.md`; delete temporary files; no commit or push

## Estimated Complexity

Low — one copied block and one guarded call. The care goes to not changing anything else in a runner that sells live positions.
