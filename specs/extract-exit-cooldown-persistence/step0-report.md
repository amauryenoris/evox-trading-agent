# STEP 0 — move 11: extract B13 (exit-reason cooldown persistence, "Fase 2b") from runAgentCycle

Read-only diagnostic. Date: 2026-12-02. Line numbers are those of the current `src/lib/claude-agent.ts` (1484 lines). "(reading)" marks a statement taken from the code and not run.

Note on the process: the `/spec` template asks for `requirements.md`, `design.md` and `tasks.md`. The request's STRICT SCOPE allows exactly one file, so only this report was created.

## 1. Files created / modified

- Created: `specs/extract-exit-cooldown-persistence/step0-report.md` (this file; untracked).
- Nothing else in the repo. Temporary scripts and coverage output went to the session scratchpad.

## 2. Verification performed / skipped

Performed:
- Baseline (Step 1).
- Coverage of the block with the characterization file alone and with the full suite, written to the scratchpad.
- A scratchpad script ran the verbatim text of `:328-355` as an async function body, with the real `computeCooldownUntil` and stubbed `upsertSymbolCooldown` and `console`.
- A dry run of the proposed CHANGE in memory only: TypeScript compiler API with the repo `tsconfig.json`, and ESLint `lintText`. No repo file was written.
- The TypeScript checker was asked for the inferred types of `cooldownDates` and `exitReasons`.
- Repository searches for importers, other uses, module names and assertions.

Skipped, and why:
- Mutating code: forbidden. Mutant results are quoted from `specs/thin-run-agent-cycle/mutation-report.md`, not re-run. Statements about mutations not in that report are marked (reading).
- The SQL behind the `upsert_symbol_cooldown` RPC: a search of `supabase/` found no definition, and network calls are forbidden. Its conflict behaviour is not verified.
- Network, installs, `.env.local`, commit, push: not done.
- Engram memory: the MCP server failed to connect; not consulted.

## 3. STEP 1 — Baseline

| Check | Result |
|-------|--------|
| HEAD | `531bc115800c264c2bc97db408f3f4b7ae407039` |
| `git status` at start | ` M specs/docs-5-selector-criteria/tasks.md`, ` M specs/extract-exit-rules/review.md`, `?? specs/thin-run-agent-cycle/mutation-report.md`, `?? specs/thin-run-agent-cycle/step0-report.md` |
| `claude-agent.ts` | 1484 LF, 1484 CR, 66687 bytes |
| `tsc --noEmit` | exit 0 |
| Characterization | 87/87 |
| Full suite | 1289 passed in 84 files |
| ESLint on `claude-agent.ts` | 0 errors, 3 warnings at `:76`, `:723`, `:1137` |

The first test run failed (84 of 84 files, no test executed, `TypeError: Cannot read properties of undefined (reading 'config')`) because the shell's working directory had a lowercase drive letter (`c:\...`). The same commands from `C:\...` gave the numbers above. No repo change was involved. Every test run in this report was started from `C:\`.

## 4. STEP 2 — The block

B13 is `claude-agent.ts:326-355`: 30 lines, two comment lines and one `try` statement. The mutation report's proposal row (`:326-355`) is confirmed; its per-block table says `326-356` (`mutation-report.md:63`), which includes the blank line `:356`.

```ts
  // Write persistent cooldowns — Fase 2b                                                    :326
  // Dates hoisted earlier in the cycle (see cooldownDates) — reused here, not recomputed    :327
  try {                                                                                      :328
    if (cooldownDates !== null) {
      const { endOfTradingDay, nextTradingDay1, nextTradingDay3 } = cooldownDates
      await Promise.all(
        [...exitReasons.entries()].map(async ([symbol, reason]) => {
          const cooldownUntil = computeCooldownUntil(
            reason,
            endOfTradingDay,
            nextTradingDay1,
            nextTradingDay3
          )
          if (cooldownUntil !== null) {
            await upsertSymbolCooldown(symbol, reason, cooldownUntil)
            console.log(
              `[COOLDOWN_PERSIST] symbol=${symbol}` +
              ` reason=${reason}` +
              ` until=${cooldownUntil.toISOString()}` +
              ` source=enforceExitRules`
            )
          }
        })
      )
    } else {
      console.error('[COOLDOWN_PERSIST_ERROR] skipped — cooldown dates unavailable this cycle')
    }
  } catch (err) {
    console.error('[COOLDOWN_PERSIST_ERROR] cooldown-persistence block failed:', err)
  }                                                                                          :355
```

- Before: `:314-324`, step 4e. `:324` is `})()`, the end of the IIFE that calls `enforceExitRules` and yields `exitRuleEntries` and `exitReasons`. `:325` is blank.
- After: `:356` blank; `:357` `// 5. Evaluate closed positions (learning loop)`; `:358-359` declare `evaluations` and `closedContexts`; `:360` opens the detection `try`.
- It is one self-contained statement: `try` at `:328`, `catch` at `:353`, closing brace at `:355`. The `try` covers the whole executable body.
- Name: "exit-reason cooldown persistence" is accurate.

## 5. STEP 3 — Inputs, outputs, effects

### Variables read from outside the block

| Name | Type (TypeScript checker) | Declared | Mutable | Use in block | Other uses |
|------|---------------------------|----------|---------|--------------|------------|
| `cooldownDates` | `{ endOfTradingDay: Date; nextTradingDay1: Date; nextTradingDay3: Date } \| null` | `:221`, `let` | assigned once, `:231` | `:329`, `:330` | `:237`, `:379` |
| `exitReasons` | `ReadonlyMap<string, ExitReason>` | `:316`, `const` destructuring | no | `:332` | `:425` |

Block-local: `endOfTradingDay`, `nextTradingDay1`, `nextTradingDay3` (`:330`), `symbol`, `reason` (`:332`), `cooldownUntil` (`:333`), `err` (`:353`). Globals: `Promise`, `console`.

### Writes

- No outer variable is assigned or mutated. In the scratchpad run the Map size was unchanged.
- One external effect: rows written through `upsertSymbolCooldown`. Later code reads them back through `getActiveCooldowns()` at `:376` (the `existingCooldowns` map that makes the ghost-close handler skip a second write) and at `:444` (the persistent cooldown restore). So the block must stay awaited, and before `:376`.

### Calls, awaits, texts, exits

| Item | Where |
|------|-------|
| `computeCooldownUntil` (`./exit-cooldown`, `exit-cooldown.ts:15-37`) | `:333` |
| `upsertSymbolCooldown` (`./db-cooldowns`, `db-cooldowns.ts:10-24`) | `:340` |
| `Promise.all` | `:331` |
| `await` | `:331`, `:340` |
| `console.log` `[COOLDOWN_PERSIST] symbol=${symbol} reason=${reason} until=${cooldownUntil.toISOString()} source=enforceExitRules` (four concatenated parts) | `:341-346` |
| `console.error` `[COOLDOWN_PERSIST_ERROR] skipped — cooldown dates unavailable this cycle` | `:351` |
| `console.error` `[COOLDOWN_PERSIST_ERROR] cooldown-persistence block failed:` plus `err` | `:354` |
| `return` / `continue` / `break` | none |

### If it throws

Anything thrown or rejected inside is caught at `:353` and does not leave `runAgentCycle`. Observed on the verbatim text:

| Case | Observed |
|------|----------|
| First upsert (AAA) rejects `rpc boom`, second (BBB) resolves later | both upserts were started; then `[COOLDOWN_PERSIST_ERROR] cooldown-persistence block failed:` with the error; the block finished; BBB's `[COOLDOWN_PERSIST]` line was printed after the block had finished |
| First upsert throws synchronously, second resolves | both started; BBB's `[COOLDOWN_PERSIST]`, then the failure line; nothing thrown |

So `Promise.all` fails fast: after one rejection the cycle goes on while other writes may still be in flight.

### Order of operations

Previous await: `enforceExitRules` at `:319` (after `getAllOpenPositionContexts` at `:318`). Next await: `detectClosedPositions` at `:361`. An `await persistExitReasonCooldowns(...)` at the same place keeps that order. The only difference is the extra microtask tick of awaiting an async function (also on the null-dates path, which today awaits nothing). No other work of the cycle is in flight there, so no observable effect is expected (reading).

## 6. STEP 4 — Imports and importers

| Import of `claude-agent.ts` | Uses in the file | After the move |
|-----------------------------|------------------|----------------|
| `computeCooldownUntil` (`:39`, only name on the line) | `:333` only | unused: remove the whole line |
| `upsertSymbolCooldown` (`:54`) | `:340` only (`:417` is a comment) | unused: trim it |
| `getActiveCooldowns` (`:54`) | `:376`, `:444` | stays |
| `cleanExpiredCooldowns` (`:54`) | `:1317` | stays |
| `ExitReason` (`:63`) | `:322`, `:423`, `:454` | stays |
| `AgentLogEntry` (`:57`) | `:90`, `:322`, `:383`, `:398`, `:1278` | stays |

Confirmed by the in-memory dry run: with those two names removed, `tsc` has 0 diagnostics and ESLint shows only the 3 known warnings.

Other uses in the repository:
- `computeCooldownUntil`: definition `exit-cooldown.ts:15`; `__tests__/exit-cooldown.test.ts:3, 64, 72, 80`.
- `upsertSymbolCooldown`: definition `db-cooldowns.ts:10`; re-export `db.ts:823`; `ghost-close.ts:7, 81, 103`; `stop-loss-enforcement.ts:3, 32`; tests `cooldown-db`, `ghost-close`, `stop-loss-enforcement`, and the harness `support/claude-agent/world.ts:249`.

Importers of `claude-agent.ts`: `gate-importance.ts:1`, `run-cycle.ts:4`, `scripts/run-cycle.ts:9` (`runAgentCycle`), and the tests (`claude-agent.characterization`, `ioc-fill-verification`, `mr-profit-floor-exit-rules`, `orphaned-position-reconciliation`, `time-stop-invalid-timestamp`, `trend-3day-sma5-gate-exit-rules`, `support/claude-agent/record.ts`). The move changes no export.

Module:
- `src/lib/exit-cooldown-persistence.ts` does not exist. The names `persistExitReasonCooldowns` and `exit-cooldown-persistence` appear only in `mutation-report.md`.
- `exit-cooldown.ts` holds three pure helpers: `getTradingDaysOpen` (`:3`), `computeCooldownUntil` (`:15`), `toExitReason` (`:39`). The new module imports `computeCooldownUntil` from it.
- Imports of the new module: `./exit-cooldown`, `./db-cooldowns`, type `ExitReason` from `./types`. It does not need `claude-agent`, and neither of those imports it, so there is no cycle.
- The harness mocks `../../../db-cooldowns` (`mocks.ts:18`) and `../../../exit-cooldown` (`mocks.ts:38`) by module, so it intercepts the new module's imports too.

## 7. STEP 5 — Today's protection

### Coverage (identical for the characterization file alone and the full suite)

- Statements 8/10. Uncovered: `:351` and `:354`.
- Branches 3/4: `if` at `:329` hits `[86, 0]` (the null-dates arm never runs); `if` at `:339` hits `[9, 2]`.
- Function (the `map` callback, `:332`): covered, 11 calls.

Only the characterization file reaches the block.

### Scenarios

The `try` runs 86 times in 87 tests (74 of the 75 JSON goldens reach the first `cooldown.getActive`). The callback runs 11 times: 9 upserts in 5 scenarios, and 2 `null` results (consistent with `(am)`, forced `UNKNOWN`, and `(z2a)`, time stop).

| Scenario | Test | B13 upserts (golden `callLog`) | Explicit assertion |
|----------|------|--------------------------------|--------------------|
| (g) | `:197`, `g-exit-sell.json` | `HLD Z_SCORE_EXIT` | golden only |
| (v) | `:413`, `v-profit-floor-sell-now.json` | `HLD TRAILING_STOP` | golden only |
| (y) | `:497`, `y-exit-rules-by-setup.json` | `PB EMA_FAILURE`, `RC EMA_FAILURE`, `ZE Z_SCORE_EXIT`, `TD SMA5_RECLAIM` | `:521` symbol and reason |
| (z1) | `:525`, `z1-profit-target-boundaries.json` | `N2`, `Z2` `PROFIT_TARGET` | `:547` symbol and reason |
| (ai) | `:835`, `ai-atr-trailing-stop-exit.json` | `HLD TRAILING_STOP` | `:848` symbol, reason and `until` = next trading day 1 |
| (z2a) | `:555` | none | `upserts()` is `[]` |
| (am) | `:914` | none | `upserts()` is `[]`; the warn it asserts comes from B16, not from B13 |

The golden record keeps the call, symbol, reason and its position in `callLog`. It masks `until` as `<ts>` (`support/claude-agent/record.ts:4, 10-15, 56`) and records no console output.

### Mutants of the mutation report in B13

| Id | Line | Mutation | Status | Detail |
|----|-----:|----------|--------|--------|
| M024 | 329 | `cooldownDates !== null` to `===` | KILLED | 5 failing tests (`mutation-report.md:113`) |
| M025 | 339 | `cooldownUntil !== null` to `===` | KILLED | 5 failing tests (`mutation-report.md:114`) |

There is no survivor in B13. Only two mutants were planned for 30 lines, so "no survivor" does not mean the block is pinned.

### Not pinned by any golden or test

- The three texts: `:342-345` (runs 9 times, nothing asserts it), `:351` and `:354` (never run).
- The null-dates path and the `catch`.
- `until` for `Z_SCORE_EXIT`, `PROFIT_TARGET`, `SMA5_RECLAIM` (end of trading day) and `EMA_FAILURE`. Only `TRAILING_STOP` to next trading day 1 is asserted (`:848`). By reading, passing the wrong date as `endOfTradingDay` at `:335` would not fail a test.
- The `nextTradingDay3` argument (`:337`): `toExitReason` never returns `STOP_LOSS` (`exit-cooldown.ts:39-55`) and it is the only source of `exitReasons` entries (`exit-rules.ts:329-330`), so no real cycle uses that date here. Only a direct test can pin it.
- The replica test `cooldown-stop-loss-ghost-close.test.ts:256-301` repeats the `:354` text in its own copy of the logic. It imports no production code for it, and its comment cites lines `1306-1335`.

## 8. STEP 6 — Proposed CHANGE

### Module `src/lib/exit-cooldown-persistence.ts` (LF)

```ts
import { computeCooldownUntil } from './exit-cooldown'
import { upsertSymbolCooldown } from './db-cooldowns'
import type { ExitReason } from './types'

export async function persistExitReasonCooldowns({
  cooldownDates,
  exitReasons,
}: {
  cooldownDates: { endOfTradingDay: Date; nextTradingDay1: Date; nextTradingDay3: Date } | null
  exitReasons: ReadonlyMap<string, ExitReason>
}): Promise<void> {
  // body: claude-agent.ts:328-355, copied byte for byte (CRLF to LF only)
}
```

**Correction to the mutation report:** `exitReasons` must be `ReadonlyMap<string, ExitReason>`, not `Map<...>` (`mutation-report.md:266`). With `Map` the dry run fails: `Type 'ReadonlyMap<string, ExitReason>' is missing the following properties from type 'Map<string, ExitReason>': clear, delete, set, [Symbol.toStringTag]`. The source type is `types.ts:461-464`. `cooldownDates` is copied from `:221`.

### Edits to `claude-agent.ts` (CRLF)

1. Replace `:328-355` with this line (two-space indent):
   `  await persistExitReasonCooldowns({ cooldownDates, exitReasons })`
2. Add `import { persistExitReasonCooldowns } from './exit-cooldown-persistence'` after `import { processClosedPositions } from './ghost-close'` (`:28`).
3. Delete `import { computeCooldownUntil } from './exit-cooldown'` (`:39`).
4. `:54` becomes `import { getActiveCooldowns, cleanExpiredCooldowns } from './db-cooldowns'`.

### Size (measured in the dry run) — decision D-1

| Option | What moves | `claude-agent.ts` | Module | ESLint warnings at | tsc |
|--------|-----------|------------------:|-------:|--------------------|-----|
| **A (recommended)**: the two comments stay above the call | `:328-355` (28 lines) | **1457** | 40 | `:76`, `:696`, `:1110` | 0 |
| B: the comments move too | `:326-355` (30 lines) | 1455 | 42 | `:76`, `:694`, `:1108` | 0 |

Recommendation A: the comments describe the step and refer to `cooldownDates` "hoisted earlier in the cycle", which only makes sense in `runAgentCycle`; split-10 also left its step comment at the call site. The estimate of 1455 is right only for option B. Under B the module lines would include a comment that points outside the module.

### Direct tests — `src/lib/__tests__/exit-cooldown-persistence.test.ts`

Dates: end of day `2026-11-24T21:00:00.000Z`, day 1 `2026-11-25T00:00:00.000Z`, day 3 `2026-11-27T00:00:00.000Z`. Mock `../db-cooldowns`; keep `computeCooldownUntil` real. "Observed" means seen on the verbatim block text.

| # | Case | Expected value and console text | Source |
|---|------|---------------------------------|--------|
| 1 | `Z_SCORE_EXIT`, `PROFIT_TARGET`, `SMA5_RECLAIM` | upsert until end of day; log `[COOLDOWN_PERSIST] symbol=S0 reason=Z_SCORE_EXIT until=2026-11-24T21:00:00.000Z source=enforceExitRules` (same shape for the others) | observed |
| 2 | `TRAILING_STOP`, `EMA_FAILURE` | until day 1; `... until=2026-11-25T00:00:00.000Z source=enforceExitRules` | observed |
| 3 | `STOP_LOSS` | until day 3; `... until=2026-11-27T00:00:00.000Z source=enforceExitRules` | observed |
| 4 | `TIME_STOP`, `UNKNOWN` | no upsert, no log, no error | observed |
| 5 | Empty map with dates | no upsert, no log, no error | observed |
| 6 | `cooldownDates` null, one entry | no upsert; `console.error('[COOLDOWN_PERSIST_ERROR] skipped — cooldown dates unavailable this cycle')`; resolves | observed |
| 7 | `cooldownDates` null, empty map | the same error line | observed |
| 8 | Several entries | all upserts start in Map order before any `[COOLDOWN_PERSIST]` line | observed |
| 9 | First upsert rejects, second resolves later | resolves; `console.error('[COOLDOWN_PERSIST_ERROR] cooldown-persistence block failed:', Error)`; the second log arrives after the call has resolved | observed |
| 10 | First upsert throws synchronously | resolves; the same failure text | observed |
| 11 | The input map | same size and entries after the call | observed (size) |

Order of work for the CHANGE: write the tests first (they fail on the missing module), then move the block. Afterwards: byte comparison of the moved lines, characterization 87/87 with goldens unchanged, full suite (1289 plus the new tests, 85 files), coverage of the new module (10/10 statements and 4/4 branches are expected with cases 1-11, not measured).

### Registration points

| File | EOL now | Edit |
|------|---------|------|
| `vitest.config.ts:19` | LF (0 CR / 22) | append `'src/lib/exit-cooldown-persistence.ts'` to `coverage.include` after `'src/lib/ghost-close.ts'` |
| `.github/workflows/pr-review.yml` | LF (0 / 260) | add `"src/lib/exit-cooldown-persistence.ts"` after `"src/lib/ghost-close.ts"` (`:91`) |
| `CLAUDE.md` File Structure, after `:95` | CRLF (327 / 327) | row below |
| `CLAUDE.md` "Confirm with Amaury", after `:240` | CRLF | row below |

```
| `exit-cooldown-persistence.ts` | Writes the re-entry cooldown for every position the exit rules closed — an error can let a just-sold symbol be bought again |
| `src/lib/exit-cooldown-persistence.ts` | Writes the re-entry cooldown for every position the exit rules closed — an error can let a just-sold symbol be bought again |
```

**Decision D-2:** `CLAUDE.md:87` describes `exit-cooldown.ts` as "pure helpers used by `claude-agent.ts`". After the move `claude-agent.ts` no longer imports it. Recommendation: include in the CHANGE a one-line fix to "pure helpers used by the exit and cooldown modules".

### Protected Zone and risk

- Protected Zone: `src/lib/claude-agent.ts` (needs explicit authorization for this change). The edits to `pr-review.yml`, `vitest.config.ts`, `CLAUDE.md` should be named in the same authorization. No other Protected Zone file.
- Risk: **low**. One statement, two read-only inputs, no output, no outer assignment, its own `try/catch`. What is at stake is live: a lost or misdated write lets a just-sold symbol be bought again. The main gap in today's protection is that goldens mask the dates and ignore the console, so the byte comparison and the new direct tests carry that proof.
- Single exported function with an inline type: no reason against it. Putting it inside `exit-cooldown.ts` instead would add database I/O to a module of pure helpers and is not recommended.

## 9. Pending observations (not fixed)

1. `upsertSymbolCooldown` does not throw when the RPC returns an error; it logs `[COOLDOWN_WRITE_ERROR]` and resolves (`db-cooldowns.ts:21-23`). The block then prints `[COOLDOWN_PERSIST]` as if the row had been written (reading).
2. One rejected upsert ends the wait for all of them; the others keep running while the cycle continues to `getActiveCooldowns()` at `:376`, which may then miss them. The late log was observed on the block alone; the effect on `:376` is an inference.
3. With `cooldownDates` null, the error line is printed even when there is no exit to persist.
4. `exitReasons` cannot contain `STOP_LOSS` (see Step 5), so the `nextTradingDay3` branch of this call is never used by a real cycle.
5. The comment at `:218-220` mentions "`enforceExitRules()`'s own cooldown-write block below"; after the move that block is a call. Still understandable; a wording fix would be a separate edit.
6. `CLAUDE.md:87` becomes stale with the move (D-2).
7. The replica test cites stale line numbers (`cooldown-stop-loss-ghost-close.test.ts:256-259`) and imports no real code for the guard.
8. The definition of `upsert_symbol_cooldown` was not found under `supabase/`; whether it keeps the longer of two cooldowns is unknown.
9. Vitest fails on every file when started from a lowercase drive letter (see Step 1).
10. `mutation-report.md`: the proposed parameter type for this move uses `Map`, which does not type-check (Step 6).

## 10. Final git diff summary

- Only addition by this step: `specs/extract-exit-cooldown-persistence/step0-report.md` (untracked).
- Unchanged from the start: the two modified spec files and the two untracked `thin-run-agent-cycle` reports; SHA-256 of every `src/lib/*.ts` equal to the values taken before any run.
- Nothing committed or pushed.
