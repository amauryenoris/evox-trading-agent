# Tasks — CHANGE split-9: extract enforceExitRules from claude-agent.ts (pure move, no behaviour change)

## Pre-Implementation

- [x] Amaury has reviewed and approved this spec
- [x] Protected Zone changes confirmed (`claude-agent.ts`: one block deletion, one import, one export-list name and 16 import-name trims; Amaury/Jorge authorization in the request)
- [x] Database migrations drafted (N/A: none)
- [x] Q-1 to Q-6 answered or defaults accepted

## Implementation Checklist

### Phase 1 — Baseline
- [x] T-01: `git status --short`, `git rev-parse HEAD`; CR count and line count of `claude-agent.ts`, `CLAUDE.md`, `vitest.config.ts`, `pr-review.yml`, `search-first.md`; SHA-256 of all goldens, of `specs/docs-5-selector-criteria/tasks.md` and of every `src/lib/*.ts`
- [x] T-02: `npx tsc --noEmit`; characterization file x3 (87/87); full `npx vitest run` (1263 in 82 files); `npx eslint src/lib/claude-agent.ts` (the same 3 warnings); stop and report if any number differs
- [x] T-03: Re-read `claude-agent.ts:86-439`, `:79`, the import block and `:686`; save the exact HEAD text of `:86-438` outside the repo; confirm that only `run-cycle.ts` and the four direct tests import `enforceExitRules` and that no module the new file imports mentions `claude-agent`

### Phase 2 — Observe current behaviour
- [x] T-04: Disposable test calling the current `enforceExitRules` directly (hoisted mocks of `../alpaca`, `../db`, `../learning`, `../peak-high`): cases a, b, c with exact console texts and `invocationCallOrder`
- [x] T-05: Same disposable test: cases d, e, g, and the reachability check of case f (same symbol twice in `positions`)
- [x] T-06: Write the observed values into `design.md`; mark case f reachable or unreachable
- [x] T-07: Delete the disposable test; confirm `git status` shows no stray file

### Phase 3 — Tests first (RED)
- [x] T-08: Create `src/lib/__tests__/exit-rules.test.ts` (LF): hoisted mocks, fake timers or fixed ids as needed, console spies, restored in `afterEach`; cases a to e and g (and f only if reachable), with the observed values from T-04 to T-06
- [x] T-09: Run it; confirm it fails only because `../exit-rules` does not exist, and show the output

### Phase 4 — Move (GREEN)
- [x] T-10: Create `src/lib/exit-rules.ts` (LF): the ten imports of FR-12, one blank line, and `:86-437` copied byte for byte; one trailing newline
- [x] T-11: Run the new test: all pass
- [x] T-12: Edit `claude-agent.ts` with an EOL-aware script: delete `:86-438`; add the import after `./stop-loss-enforcement`; append `enforceExitRules` to the `export { ... }` line; remove the 16 names (whole `./protective-stop` and `./peak-high` imports; trims of `./alpaca`, `./db`, `./protective-orders`, `./sma5-exit`, `./exit-cooldown` and the type block); show the final import and export lines
- [x] T-13: CR count equals line count (about 1582 lines expected); run `tsc` and ESLint and note any other newly unused import (none expected)

### Phase 5 — Registration and docs
- [x] T-14: `pr-review.yml`: add `"src/lib/exit-rules.ts"` without a comma; confirm YAML parses
- [x] T-15: `vitest.config.ts`: add the `coverage.include` entry
- [x] T-16: `CLAUDE.md`: File Structure row, "Confirm with Amaury" row and the `, exit rules` trim of the `claude-agent.ts` description (CRLF kept)
- [x] T-17: `.claude/skills/search-first.md`: the one path in the "Changing exit logic" row
- [x] T-18: CR counts before and after for the four files

### Phase 6 — Verification
- [x] T-19: `npx tsc --noEmit`
- [x] T-20: Characterization x3 identical (87/87); if any golden or existing test changes, STOP and report
- [x] T-21: Full `npx vitest run`: 1263 + the new tests; report the exact numbers
- [x] T-22: `npx eslint` on `exit-rules.ts`, `claude-agent.ts` and the new test: 0 errors, nothing new
- [x] T-23: SHA-256 of all goldens, of `docs-5` `tasks.md` and of every other `src/lib/*.ts` unchanged
- [x] T-24: Byte comparison of the `exit-rules.ts` block with the saved HEAD `:86-437`; diff of `claude-agent.ts` against HEAD shown and limited to the planned edits
- [x] T-25: Coverage of `exit-rules.ts` from the full suite and from its own test, output outside the repo; CR counts per touched file
- [x] T-26: `git diff --name-only` and `git status`: only the allowed files
- [x] T-27: Delete temporary files, the saved HEAD text and coverage output

### Phase 7 — Report
- [x] T-28: Write `specs/extract-exit-rules/review.md` in the usual format
- [x] T-29: Final report: baseline vs final numbers, old and new `file:line` of the block, observed values, verification results, documents citing the symbol (list, do not fix), pending observations, anything not verified; do not commit or push

## Post-Implementation

- [x] Run /review extract-exit-rules to verify implementation matches spec
- [x] Confirm Protected Zone files unchanged apart from the authorized edits

## Estimated Complexity

Medium — the move is mechanical and the function has no module state and a single call site, but it is the largest block of the series (352 lines, the live exit engine) and the import edit touches 16 names across six mixed lines and two whole statements in a CRLF Protected Zone file. The care goes to that import trim, to the byte comparison and to pinning the paths no test covers today.
