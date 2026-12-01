# Tasks — CHANGE split-10: extract the ghost-close loop from runAgentCycle (pure move, no behaviour change)

## Pre-Implementation

- [x] Amaury has reviewed and approved this spec
- [x] Protected Zone changes confirmed (`claude-agent.ts`: one loop replaced by a call, one import and eight import-name trims; Amaury/Jorge authorization in the request)
- [x] Database migrations drafted (N/A: none)
- [x] Q-1 to Q-6 answered or defaults accepted

## Implementation Checklist

### Phase 1 — Baseline
- [x] T-01: `git status --short`, `git rev-parse HEAD`; CR count and line count of `claude-agent.ts`, `CLAUDE.md`, `vitest.config.ts`, `pr-review.yml`; SHA-256 of all goldens, of `specs/docs-5-selector-criteria/tasks.md` and of every `src/lib/*.ts`
- [x] T-02: `npx tsc --noEmit`; characterization file x3 (87/87); full `npx vitest run` (1273 in 83 files); `npx eslint src/lib/claude-agent.ts` (the same 3 warnings at `:79`, `:821`, `:1235`); stop and report if any number differs
- [x] T-03: Re-read `claude-agent.ts:360-380`, `:382-477`, `:478-479` and the import block; save the exact HEAD text of `:382-477` outside the repo; confirm that no other module imports a ghost-close symbol and that none of the modules the new file imports mentions `claude-agent`

### Phase 2 — Observe current behaviour
- [x] T-04: Through the characterization harness, observe cases a, b and d (no sell order, sell at the buy price, log texts) with exact console texts and call order
- [x] T-05: Disposable test wrapping a verbatim copy of the loop text in a local async function, hoisted mocks, `invocationCallOrder`: cases c, e, f and g (null `cooldownDates`, rejecting insert, throwing evaluate and remove, two contexts, `evaluations` identity)
- [x] T-06: Write the observed values into `design.md`, saying which method produced each
- [x] T-07: Delete the disposable files; confirm `git status` shows no stray file

### Phase 3 — Tests first (RED)
- [x] T-08: Create `src/lib/__tests__/ghost-close.test.ts` (LF): partial hoisted mocks of `../alpaca`, `../db`, `../db-cooldowns`, `../exit-cooldown`, `../learning`, `../stock-selector`; fixed time; console spies; restored in `afterEach`; cases a to g and the four step 0 survivors, with the observed values
- [x] T-09: Run it; confirm it fails only because `../ghost-close` does not exist, and show the output

### Phase 4 — Move (GREEN)
- [x] T-10: Create `src/lib/ghost-close.ts` (LF): the eight imports of FR-15, one blank line, the signature and the loop `:382-477` copied byte for byte, the closing `}`; one trailing newline
- [x] T-11: Run the new test: all pass
- [x] T-12: Edit `claude-agent.ts` with an EOL-aware script: replace `:382-477` with the call, add the import after `./exit-rules`, delete the four own-line imports, trim the three mixed lines; show the final call and import lines
- [x] T-13: CR count equals line count (1484 expected); run `tsc` and ESLint and note any other newly unused import (none expected)

### Phase 5 — Registration
- [x] T-14: `pr-review.yml`: add `"src/lib/ghost-close.ts"` without a comma; confirm YAML parses
- [x] T-15: `vitest.config.ts`: add the `coverage.include` entry
- [x] T-16: `CLAUDE.md`: File Structure row and "Confirm with Amaury" row (CRLF kept)
- [x] T-17: CR counts before and after for the three files

### Phase 6 — Verification
- [x] T-18: `npx tsc --noEmit`
- [x] T-19: Characterization x3 identical (87/87); if any golden or existing test changes, STOP and report
- [x] T-20: Full `npx vitest run`: 1273 + the new tests; report the exact numbers
- [x] T-21: `npx eslint` on `ghost-close.ts`, `claude-agent.ts` and the new test: 0 errors, nothing new; warnings expected at `:76`, `:723`, `:1137`
- [x] T-22: SHA-256 of all goldens, of `docs-5` `tasks.md` and of every other `src/lib/*.ts` unchanged
- [x] T-23: Byte comparison of the loop inside `ghost-close.ts` with the saved HEAD `:382-477`; diff of `claude-agent.ts` against HEAD limited to the planned edits
- [x] T-24: Coverage of `ghost-close.ts` from the full suite and from its own test, output outside the repo; CR counts per touched file
- [x] T-25: `git diff --name-only` and `git status`: only the allowed files
- [x] T-26: Mutation re-check in a copy outside the repo (`node_modules` linked, no `.git`, no `.env.local`): the four step 0 survivors, one at a time, running `ghost-close.test.ts` only; each must be killed; report any survivor
- [x] T-27: Delete the copy (unlink `node_modules` first), the saved HEAD text, the hash baseline and coverage output

### Phase 7 — Report
- [x] T-28: Write `specs/extract-ghost-close/review.md` in the usual format
- [x] T-29: Final report: baseline vs final numbers, old and new `file:line`, observed values, verification and mutation results, documents citing the loop (list, do not fix), pending observations, anything not verified; do not commit or push

## Post-Implementation

- [x] Run /review extract-ghost-close to verify implementation matches spec
- [x] Confirm Protected Zone files unchanged apart from the authorized edits

## Estimated Complexity

Medium — the loop is small (96 lines), reads seven outer variables and reassigns none, and has a single call site. The care goes to keeping the `getActiveCooldowns` await before the call, to the `evaluations` identity, to the five spots of the import trim in a CRLF Protected Zone file, and to pinning four branches no test covers today on a path that decides whether a stopped-out symbol can be bought again.
