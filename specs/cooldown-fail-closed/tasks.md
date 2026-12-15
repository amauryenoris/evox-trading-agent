# Tasks — CHANGE A3: cooldown reads fail closed (F8 + F2)

## Pre-Implementation

- [x] Amaury authorized editing `claude-agent.ts` and `db-cooldowns.ts` in the conversation
- [x] Baseline: HEAD `b7de7e2`, tsc 0, characterization 87/87 x3, suite 1315 in 90 files
- [x] Step 1 map written in `design.md` (no BUY path outside the two reads)
- [x] Database migrations (N/A: none)

## Implementation Checklist

- [x] T-01: Baseline, SHA-256 of `src/lib/*.ts` and the goldens, CR/line counts
- [x] T-02: Update the two A2 tests and write `cooldown-fail-closed.test.ts` (RED)
- [x] T-03: `getActiveCooldownsStrict` in `db-cooldowns.ts` and the harness double in `world.ts`
- [x] T-04: `claude-agent.ts`: import, two guarded reads, entry skip (CRLF kept)
- [x] T-05: Mutation check in a copy outside the repo
- [x] T-06: tsc, ESLint, characterization x3, goldens, suite, hashes
- [x] T-07: `review.md`; delete temporary files; no commit or push

## Estimated Complexity

Medium. The code is small; the care goes to the harness double (goldens must not change) and to proving every entry path is blocked.
