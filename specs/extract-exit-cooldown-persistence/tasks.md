# Tasks — CHANGE move-11: extract the exit-reason cooldown persistence from runAgentCycle (pure move, no behaviour change)

## Pre-Implementation

- [x] Step 0 report reviewed and approved (D-1 option A; `exitReasons` as `ReadonlyMap`)
- [x] Amaury has reviewed and approved this spec
- [x] Protected Zone changes confirmed for PART B (Q-1)
- [x] D-2 confirmed for PART B (Q-2)
- [x] Database migrations drafted (N/A: none)

## Implementation Checklist

### PART A — Phase 1: Baseline
- [x] T-01: `git status`, HEAD; CR and line counts of `claude-agent.ts`, `vitest.config.ts`, `pr-review.yml`, `CLAUDE.md`; SHA-256 of the 81 goldens, of `docs-5` `tasks.md` and of every `src/lib/*.ts`
- [x] T-02: `tsc --noEmit`; characterization x3; full suite; ESLint on `claude-agent.ts`
- [x] T-03: Save `claude-agent.ts:328-355` from HEAD and the baseline numbers outside the repo

### PART A — Phase 2: Spec and observation
- [x] T-04: Write `requirements.md`, `design.md`, `tasks.md`
- [x] T-05: Observe the 11 cases on a verbatim copy of the block; record them in `design.md`
- [x] T-06: Delete the disposable files

### PART A — Phase 3: Test first (RED)
- [x] T-07: Create `src/lib/__tests__/exit-cooldown-persistence.test.ts`
- [x] T-08: Confirm it fails only because `../exit-cooldown-persistence` does not exist

### PART B — Phase 4: Move (GREEN)
- [x] T-09: Create `src/lib/exit-cooldown-persistence.ts` (LF): three imports, the signature, `:328-355` byte for byte, the closing brace
- [x] T-10: Run the new test: all pass
- [x] T-11: Edit `claude-agent.ts` with an EOL-aware script: the call, the new import, the two import removals
- [x] T-12: 1457 lines, CR = lines

### PART B — Phase 5: Registration
- [x] T-13: `vitest.config.ts` `coverage.include`
- [x] T-14: `pr-review.yml` `PROTECTED_ZONE`; confirm the YAML parses
- [x] T-15: `CLAUDE.md`: two rows and the `:87` parenthetical (CRLF kept)

### PART B — Phase 6: Verification
- [x] T-16: Byte comparison with the saved HEAD block
- [x] T-17: `tsc`; characterization x3; full suite (1289 + new tests, 85 files); ESLint
- [x] T-18: SHA-256 of goldens, `docs-5` and every other `src/lib/*.ts` unchanged
- [x] T-19: Coverage of the new module
- [x] T-20: Mutation check in a copy outside the repo
- [x] T-21: Delete temporary files

### PART B — Phase 7: Report
- [x] T-22: Write `review.md`; do not commit or push

## Post-Implementation

- [x] Run /review extract-exit-cooldown-persistence to verify implementation matches spec
- [x] Confirm Protected Zone files unchanged apart from the authorized edits

## Estimated Complexity

Low — one statement with two read-only inputs, no outer assignment and its own `try/catch`. The care goes to keeping the call awaited before the cooldown read and to the CRLF edit of a Protected Zone file.
