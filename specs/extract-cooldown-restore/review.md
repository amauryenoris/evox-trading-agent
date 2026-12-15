# Review Report — move 12: extract block B16 (cooldown sets) into `cooldown-restore.ts`

**Date**: 2026-12-15
**Reviewer**: Claude (automated)
**Status**: APPROVED WITH WARNINGS

Written by the same session that made the change, so it is not a fresh pair of eyes. Baseline: HEAD `1aa1158`, clean except the known items (`docs-5` tasks, `extract-exit-rules` review, `thin-run-agent-cycle/`) and this folder. Authorization: "Amaury autoriza" for `claude-agent.ts` and the new module. Decisions D1, D2 and D3 of the prompt were applied. The warnings are the untested `true` branch of the unknown-reason flag and the one log-order difference allowed by D1.

---

## What changed

All line counts below come from `git diff --numstat` and byte counts, not estimates.

| Before | After |
|--------|-------|
| `claude-agent.ts:81-83` constant `COOLDOWN_UNKNOWN_EXIT_REASON` and its two comments | removed; now `cooldown-restore.ts:3-5` |
| `claude-agent.ts:406-407` the two containers, `:409-423` in-memory loop and comments, `:425-426` counters, `:434-459` restore loop and READY log | removed; copied byte for byte (CRLF to LF) into `cooldown-restore.ts:12-60` inside `buildCooldownSets` |
| `claude-agent.ts:428-433` the strict read with `try/catch` and `failCooldownRead` | stays, now `:403-408`, and runs before the call (D1) |
| the sets used at `:487` | `claude-agent.ts:409` `const { cooldownSymbols, cooldownReasons } = buildCooldownSets({ exitReasons, persistentCooldowns })`; the skip-reason test reads them unchanged |
| no import | `claude-agent.ts:30` `import { buildCooldownSets } from './cooldown-restore'` |

`git diff --numstat` for `claude-agent.ts`: 2 added (the import and the call), 52 deleted (4 for the constant, its comments and one blank; 48 for the block); net 1478 -> 1428 lines. The function returns new `Set`/`Map` objects (D3); the only reader of the old containers was `:487`.

## Requirements Verification

| ID | Status | Notes |
|----|--------|-------|
| FR-01 | ✅ | `buildCooldownSets` exported, returns `{ cooldownSymbols, cooldownReasons }` |
| FR-02, FR-03 | ✅ | tests 2, 3 and 11 |
| FR-04 | ✅ | test 4 (warn once, symbol kept out) |
| FR-05 | ✅ | tests 5, 7, 8, 11 |
| FR-06 | ✅ | tests 6, 7, 11 |
| FR-07 | ✅ | READY line asserted in tests 1-11; test 10 pins the order |
| FR-08 | ✅ | test 12 (frozen rows, input map unchanged, new objects per call) |
| FR-09 | ✅ | the read, `try/catch` and `failCooldownRead` stay before the call; test 9 covers the `[]` case; `cooldown-fail-closed.test.ts` passes unchanged |
| FR-10 | ✅ | characterization `(t)` and `(am)` pass; mutants W1 and W2 on the wiring are killed |
| NFR-01 | ✅ | characterization 87/87 x3; no golden in `git status` |
| NFR-02 | ✅ | SHA-256 of `src/lib/*.ts`: only `claude-agent.ts` differs, `cooldown-restore.ts` is new |
| NFR-03 | ✅ | all 48 moved non-blank lines found verbatim and in the same order in the module; the four log texts are unchanged |
| NFR-04 | ✅ | `claude-agent.ts` CR 1428 = LF 1428; new files LF |
| NFR-05 | ✅ | 3 warnings, now at `:77`, `:667`, `:1081` |
| C-01 | ✅ | the only difference is the log order in the corner case below |
| C-02 | ✅ | the constant has no other user in `claude-agent.ts` (checked before editing) |
| C-03 | ✅ | no forbidden file touched; the three replica tests and the characterization test are unchanged |
| C-04 | ✅ | nothing committed |

## Verification

| Check | Before | After |
|-------|--------|-------|
| `tsc --noEmit` | 0 | 0 |
| New test | missing module | 17 passed |
| Characterization (x3) | 87/87 | 87/87 |
| Goldens | 81 | unchanged (none in `git status`) |
| Suite | 1357 in 91 files | 1374 in 92 files |
| ESLint `claude-agent.ts` | `:76`, `:717`, `:1131` | `:77`, `:667`, `:1081` (3 warnings, 0 errors) |
| ESLint `cooldown-restore.ts` and its test | n/a | 0 problems |
| YAML of `pr-review.yml` | n/a | parses |

RED before the module: `Cannot find module '../cooldown-restore'`. The 17 tests are the 12 planned cases, with case 2 expanded to 6 reasons.

Coverage of `cooldown-restore.ts` (new test only): statements 95.65%, branches 87.5%, functions 100%. The one uncovered line is `:19` (`cooldownSymbols.add(symbol)` inside `if (COOLDOWN_UNKNOWN_EXIT_REASON)`), the `true` branch of the constant (D2).

| File | CR / LF before | after | numstat |
|------|----------------|-------|---------|
| `src/lib/claude-agent.ts` | 1478 / 1478 | 1428 / 1428 | +2 -52 |
| `src/lib/cooldown-restore.ts` | n/a | 0 / 61 | new |
| `src/lib/__tests__/cooldown-restore.test.ts` | n/a | 0 / 200 | new |
| `vitest.config.ts` | 0 / 22 | 0 / 22 | +1 -1 |
| `.github/workflows/pr-review.yml` | 0 / 262 | 0 / 263 | +1 -0 |
| `CLAUDE.md` | 331 / 331 | 333 / 333 | +2 -0 |

## Mutation check

Disposable copy outside the repo (`node_modules` by junction, no `.git`), one mutant at a time. The unmutated copy passes 17/17 (new test) and 87/87 (characterization, used only for the two wiring mutants).

| Mutant | Result | Failing tests |
|--------|--------|---------------|
| M031 `reason === 'UNKNOWN'` -> `!==` | KILLED | 12 |
| M032 `if (COOLDOWN_UNKNOWN_EXIT_REASON)` -> `if (!...)` | KILLED (was EQUIVALENT through the cycle) | 2 |
| M033 `reason !== 'TIME_STOP'` -> `===` | KILLED (was EQUIVALENT through the cycle) | 12 |
| M034 `if (cooldownSymbols.has(row.symbol))` -> `if (!...)` | KILLED | 6 |
| X1 mutate the input map instead of a new one | KILLED | 1 |
| X2 drop the UNKNOWN filter | KILLED | 3 |
| X3 swap symbols and reasons on restore | KILLED | 4 |
| X4 ignore the persistent rows | KILLED | 7 |
| X5 ignore the in-memory exits | KILLED | 13 |
| X6 READY `persistent=` always 0 | KILLED | 5 |
| X7 `restoredCount` never incremented | KILLED | 4 |
| X8 in-memory count 0 | KILLED | 9 |
| X9 UNKNOWN warn to `console.log` | KILLED | 2 |
| W1 wiring: call passes `[]` instead of the rows | KILLED (characterization) | 1 |
| W2 wiring: call passes an empty exit map | KILLED (characterization) | 1 |

15 of 15 killed; none invalid, surviving or equivalent. M032 and M033 are now killed because the unit test asserts the returned sets directly, as the step 0 report predicted.

## Findings

### CRITICAL / HIGH
- None.

### MEDIUM
- None.

### LOW
- **L-1 (D1, allowed)** The strict read now runs before the in-memory loop. With a read failure and an `UNKNOWN` exit in the same cycle, `[COOLDOWN_READ_FAILED]` is printed before `[EXIT_COOLDOWN_UNKNOWN_REASON]` instead of after it. Recorded mock calls and goldens are unchanged. No test pins that corner order.
- **L-2** The two comment blocks "NOTE 1" and "NOTE 2" (`claude-agent.ts:395-405`) stay and now sit directly above the strict read, with no blank line between "NOTE 2" and `let persistentCooldowns`. Cosmetic.
- **L-3** The comment in `claude-agent.ts` NOTE 1 still says `getActiveCooldowns()` (stale since A3); not touched.

### Pending observations (not fixed)
- **The `true` branch of `COOLDOWN_UNKNOWN_EXIT_REASON` is untested** (D2): the constant is `false` and is not a parameter, so `cooldown-restore.ts:19` is uncovered and branch coverage is 87.5%. It is dead code today.
- The `cooldownReasons` entries for `TIME_STOP` and `UNKNOWN` symbols are never read (dead writes), now pinned by tests 3 and 4.
- The `?? 'UNKNOWN'` fallback at the skip-reason test is unreachable (mutation M037, still in `claude-agent.ts`).
- The three replica tests (`cooldown-gate-fase-1b`, `cooldown-merge-fase-2b-c`, `cooldown-stop-loss-ghost-close`) still replicate this logic instead of importing it; they were forbidden here.
- `CLAUDE.md`: the `claude-agent.ts` row stays true; two rows were added (File Structure and the matrix). No other row became false.
- Not verified: a real Supabase read inside the cycle; only the harness doubles ran.
- Nothing is committed.

---

## Decision

**APPROVED WITH WARNINGS** — No CRITICAL or HIGH findings. Not committed.
