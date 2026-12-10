# Tasks — CHANGE A2: pin the cooldown pipeline behavior with tests

## Pre-Implementation

- [x] HEAD is `91fc54e`; the A1 files are present and uncommitted
- [x] Baseline: tsc 0, characterization 87/87 x3, suite 1308 in 87 files
- [x] No production code, registration or migration is needed (tests only)

## Implementation Checklist

- [x] T-01: Baseline, SHA-256 of `src/lib/*.ts`, CR/line counts
- [x] T-02: FR-01 and FR-02 (`cooldown-pin-persist-await.test.ts`)
- [x] T-03: FR-03 (`cooldown-pin-read-failure.test.ts`)
- [x] T-04: FR-04 and FR-05 (`cooldown-pin-cycle-read.test.ts`)
- [x] T-05: Mutation check in a copy outside the repo
- [x] T-06: tsc, ESLint, characterization x3, suite, hashes
- [x] T-07: `review.md`; delete temporary files; no commit or push

## Estimated Complexity

Low. The care goes to making FR-04 use the real `getActiveCooldowns` inside the harness, which doubles that module.
