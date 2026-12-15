# Tasks — CHANGE A5: callers use the write result

Written by the same session that will implement it.

## Pre-Implementation

- [x] Amaury has reviewed and approved this spec
- [x] Protected Zone changes confirmed ("Amaury autoriza" in the prompt: `ghost-close.ts`, `stop-loss-enforcement.ts`)
- [x] Database migrations: none

## Implementation Checklist

### Phase 0 — Baseline
- [x] T-00: HEAD `dbd0f94`, tsc 0, characterization x3 (87/87), suite 1345 in 91 files, SHA-256 of `src/lib/*.ts`, CR counts of the 6 touched files

### Phase 1 — RED
- [x] T-01: `ghost-close.test.ts`: STOP_LOSS true/false (FR-01, FR-02, FR-07, FR-08)
- [x] T-02: `ghost-close.test.ts`: profit true/false for TRAILING_STOP and GHOST_CLOSE_PROFIT (FR-03, FR-04)
- [x] T-03: `stop-loss-enforcement.test.ts`: true/false (FR-05, FR-06, FR-09)
- [x] T-04: change the two doubles that resolve `undefined` (`ghost-close.test.ts:101`, `stop-loss-enforcement.test.ts:34`) to `true`
- [x] T-05: show the new false-result tests failing

### Phase 2 — Code
- [x] T-06: `ghost-close.ts:81` and `:103`: keep the result, branch on `=== true`
- [x] T-07: `stop-loss-enforcement.ts:32`: same

### Phase 3 — Verification
- [x] T-08: tsc, ESLint on touched files, characterization x3, goldens, full suite, CR counts, SHA-256 (only the two files differ), HEAD unchanged
- [x] T-09: mutation check in a copy outside the repo (3 log-regardless mutants, skip failure line, failure to `console.log`, throw on false, return before close)
- [x] T-10: `review.md`; delete temporary files; no commit or push

## Post-Implementation

- [x] Confirm `claude-agent.ts`, `db-cooldowns.ts`, `exit-cooldown-persistence.ts` unchanged

## Estimated Complexity

Low. Three small branches with test doubles to adjust; the risk is only in the live exit paths, so the order of operations is checked by tests.
