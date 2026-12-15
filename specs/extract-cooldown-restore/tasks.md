# Tasks — move 12: extract B16 into `cooldown-restore.ts`

Written by the same session that implements it.

## Pre-Implementation

- [x] Amaury has reviewed and approved this spec
- [x] Protected Zone changes confirmed ("Amaury autoriza": `claude-agent.ts`, new `cooldown-restore.ts`)
- [x] Database migrations: none

## Implementation Checklist

- [x] T-00: baseline (HEAD `1aa1158`, tsc, characterization x3, suite 1357/91, ESLint 3 warnings, SHA-256, CR/LF)
- [x] T-01: RED: `cooldown-restore.test.ts` (12-case plan) failing with "Cannot find module"
- [x] T-02: create `src/lib/cooldown-restore.ts` (byte copy, constant, inline type, returned sets)
- [x] T-03: edit `claude-agent.ts` EOL-aware (remove block and constant, import, call after the strict read, use the returned sets)
- [x] T-04: registration: `vitest.config.ts`, `pr-review.yml`, two `CLAUDE.md` rows
- [x] T-05: verification (tsc, new test, characterization x3, goldens, suite, ESLint, SHA-256, CR/LF, coverage)
- [x] T-06: mutation re-check in a copy outside the repo
- [x] T-07: `review.md`; delete temporary files; no commit or push

## Post-Implementation

- [x] Confirm only `claude-agent.ts` changed among existing `src/lib/*.ts`

## Estimated Complexity

Low-medium: a pure move with one extra array parameter; the risk is the order of the two reads and the shared containers, both covered by the characterization run.
