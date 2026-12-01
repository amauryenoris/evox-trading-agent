# STEP 0 — move 10: bucle ghost-close de `runAgentCycle` (solo lectura)

Fecha: 2026-11-24. HEAD `3defc7c` (split-9). Todos los números de línea son de `src/lib/claude-agent.ts` en el árbol de trabajo (1582 líneas CRLF) salvo que se diga otra cosa. Lo marcado "(inferencia)" no se ejecutó ni se probó.

## Resumen

| Tema | Decisión / recomendación | Evidencia |
|---|---|---|
| Parte A | La referencia correcta es `claude-agent.ts:68`, no `:37`; corregidas las 2 referencias en `review.md` | `grep -n`: el `export { …, enforceExitRules }` está en `:68`; el diff de `review.md` son 2 líneas (sección 0) |
| Precondición | Cumplida | `exit-rules.ts` existe, `claude-agent.ts` tiene 1582 líneas CRLF, commit `3defc7c` |
| Región | El bucle `for (const ctx of closedContexts)` es `:382-477` (96 líneas); la región completa del paso 5 es `:360-478` | sección 1 |
| Diseño | **A** (mover solo el bucle, con parámetro objeto) | secciones 2 y 3: 7 variables externas, ninguna reasignada, `evaluations` se devuelve en `:1581` |
| Imports que dejan de usarse | 8 (los esperados), ninguna sentencia de import desaparece | sección 4 |
| Cobertura del bucle (suite completa) | 28/30 statements y 30/33 branches | sección 5 |
| Mutaciones | 12 probadas: 8 muertas, 4 sobreviven (`<=` con pnl 0, sin orden de venta, `cooldownDates` nulo, texto de `[COOLDOWN_SKIP]`) | sección 7 |
| Tests directos antes de mover | Sí: 4 casos nuevos para los supervivientes más 3 de errores no cubiertos | sección 8 |
| Módulo propuesto | `src/lib/ghost-close.ts`, sin colisión de nombres | sección 8 |
| Autorización | El CHANGE necesitará autorización explícita de Amaury/Jorge para editar `claude-agent.ts` (zona protegida) | CLAUDE.md, tabla de confirmación |

## Parte A — corrección en `review.md`

Antes de editar comprobé el fin de línea: `review.md` es LF (0 CR, 135 LF) y se mantuvo LF. En el árbol de trabajo, `grep -n "^export { submitStopWithRetry"` da `claude-agent.ts:68`. El archivo tenía exactamente 2 apariciones de `:37` y se cambiaron las 2:

```
-| FR-19 | Name added to the existing `export { ... }` | ✅ | `claude-agent.ts:37`, appended at the end; no second export statement |
+| FR-19 | Name added to the existing `export { ... }` | ✅ | `claude-agent.ts:68`, appended at the end; no second export statement |
-An independent second pass (/review, 2026-11-24) … the name appended to the export line at `:37` and the 16 name trims …
+An independent second pass (/review, 2026-11-24) … the name appended to the export line at `:68` and the 16 name trims …
```

`git diff --numstat`: `2 2` (2 líneas añadidas, 2 quitadas). Sin commit.

## 0. Precondición y baseline

- HEAD `3defc7c refactor: extract enforceExitRules from claude-agent.ts` (anterior: `a2db83c`).
- `git status --short`: solo `specs/docs-5-selector-criteria/tasks.md` (ya estaba) y `specs/extract-exit-rules/review.md` (Parte A). Esta carpeta `specs/extract-ghost-close/` aparece después como sin seguimiento.
- `claude-agent.ts`: 1582 líneas, 1582 CRLF, 1582 CR, 0 LF sueltos.
- `npx tsc --noEmit`: limpio.
- Characterization: 87/87 las 3 veces.
- Suite completa (con cobertura): 1273 tests en 83 archivos.
- Goldens: 81 (81 rastreados).
- ESLint sobre `claude-agent.ts`: los mismos 3 warnings, en `:79` (`checkOvertradingLimit`), `:821` (`wouldPassWithoutZ`) y `:1235` (`wouldExecute`).
- 128 hashes: 46 `src/lib/*.ts`, 81 goldens y `docs-5/tasks.md` (SHA-256 `a94014bff91ee75f…`). Iguales antes y después de este trabajo.
- Diferencias con lo esperado: ninguna.

## 1. Límites

Paso "5. Evaluate closed positions (learning loop)" dentro de `runAgentCycle`:

| Parte | Líneas | Tamaño |
|---|---|---|
| (i) comentario `// 5. Evaluate closed positions` | `:360` | 1 |
| (i) `const evaluations: TradeEvaluation[] = []` | `:361` | 1 |
| (i) `let closedContexts: OpenPositionContext[] = []` | `:362` | 1 |
| (i) `try { closedContexts = await detectClosedPositions(positions) } catch …` | `:363-374` | 12 |
| línea en blanco | `:375` | — |
| (ii) comentario del hoist | `:376-377` | 2 |
| (ii) `const existingCooldowns = new Map((await getActiveCooldowns()).map(...))` | `:378-380` | 3 |
| línea en blanco | `:381` | — |
| (iii) `for (const ctx of closedContexts) {` … `}` | `:382-477` | 96 |
| línea en blanco | `:478` | — |
| siguiente: `// 6. Analysis cycle for each symbol` | `:479` | — |

Región completa (i)+(ii)+(iii): `:360-478` (119 líneas con las 3 en blanco).

**Qué se usa después de la región:**
- `closedContexts`: en `:507` (`const closedThisCycle = new Set(closedContexts.map(...))`); `closedThisCycle` se usa luego (por ejemplo `:590`, la razón `GTC_STOP`).
- `evaluations`: solo se rellena con `evaluations.push(evaluation)` en `:397`; se devuelve en `:1581` (`return { decisions, evaluations, marketOpen, timestamp }`) y hay un `evaluations: []` en el retorno anticipado de `:212`. Su identidad importa: el array declarado en `:361` es el que se devuelve.
- `existingCooldowns`: solo se lee dentro del bucle (`:435`, `:449`). No se usa después.

**Vecinos fuera de alcance:**
- Persistencia de cooldowns de `exitReasons` ("Fase 2b"): `:329-358`; termina en `:358`, una línea en blanco (`:359`) y empieza (i) en `:360`. Es contiguo, separado solo por la línea en blanco.
- Construcción de `cooldownSymbols`: comentarios desde `:506` y `const cooldownSymbols = new Set<string>()` en `:520`. No es contiguo con el bucle: entre `}` de `:477` y `:506` hay el bloque "6. Analysis cycle" (`:479-505`, 27 líneas: `decisions`, `earningsCycle`, `maxPositions`, `buyQueue`, `slotsAvailable`).

## 2. Identificadores libres del bucle y del hoist

Método: compilador de TypeScript con checker; un identificador es libre si su declaración queda fuera del rango. Para `:382-477`:

| Identificador | Origen | Tipo | Usos en el bucle |
|---|---|---|---|
| `closedContexts` | variable externa, `let` en `:362` | `OpenPositionContext[]` | 1 (`:382`) |
| `existingCooldowns` | variable externa, `const` en `:378` | `Map<string, string>` | 2 (`:435`, `:449`) |
| `cooldownDates` | variable externa, `let` en `:224`, asignada una sola vez en `:234` | `{ endOfTradingDay: Date; nextTradingDay1: Date; nextTradingDay3: Date } \| null` | 8 |
| `account` | binding de desestructuración en `:108` | `AlpacaAccount` | 2 (`:427-428`) |
| `positions` | mismo binding `:108` | `AlpacaPosition[]` | 1: solo `.length` (`:429`) |
| `timestamp` | `const` en `:104` | `string` | 1 (`:390`) |
| `evaluations` | `const` en `:361` | `TradeEvaluation[]` | 1: `.push` (`:397`) |
| `evaluateClosedTrade` | import `:33` (`./learning`) | | 1 |
| `getLatestSellOrder` | import `:9` (`./alpaca`) | | 1 |
| `normalizeTimestampPrecision` | import `:10` (`./alpaca`) | | 1 |
| `getTradingDaysOpen` | import `:42` (`./exit-cooldown`) | | 1 |
| `insertAgentLogEntry`, `tradeEvaluationExists` | import `:38` (`./db`) | | 1 cada uno |
| `recordSelectionOutcome` | import `:46` (`./stock-selector`) | | 1 |
| `removeOpenPositionContext` | import `:34` (`./learning`) | | 1 |
| `upsertSymbolCooldown` | import `:57` (`./db-cooldowns`) | | 2 (`:436`, `:458`) |
| `randomUUID` | import `:2` (`crypto`) | | 1 (`:407`) |
| tipo `TechnicalIndicators` | import de tipos | | 1 (el `as unknown as TechnicalIndicators` de `:425`) |
| globales | `console` (7), `parseFloat` (1), `Map` (hoist) | | |

Para el hoist `:376-380`: `getActiveCooldowns` (import `:57`, `./db-cooldowns`) y `Map`.

Tu lista esperada de variables externas es correcta (`closedContexts`, `existingCooldowns`, `cooldownDates`, `account`, `positions`, `timestamp`, `evaluations`).

- **Reasignaciones dentro del bucle:** ninguna (el checker no encontró asignaciones). `evaluations` se muta con `push`.
- **`process.env`, `Date`, `Math`:** ninguno dentro del bucle. Solo se llama `.toISOString()` sobre fechas de `cooldownDates`. `randomUUID()` aparece una vez (`:407`).
- **`cooldownDates` como parámetro:** el tipo declarado es el de la tabla. El bucle repite `cooldownDates !== null` en cada condición (`:435`, `:443`, `:449`, `:466`) y los accesos a propiedades (`.nextTradingDay3`, `.nextTradingDay1`, `.endOfTradingDay`) están dentro del mismo `if`/`else if`. Si llega como binding de un parámetro desestructurado, TypeScript lo estrecha igual (inferencia; la comprobación real la hace `tsc` al implementar). Como la comprobación vive en cada condición, no depende de que sea `let`.

## 3. Diseños

| | A: solo el bucle (iii) | B: A + hoist (ii) | C: B + detección (i) |
|---|---|---|---|
| Líneas del call site que cambian en `runAgentCycle` | Las 96 de `:382-477` se sustituyen por 1 llamada (`await …({ closedContexts, existingCooldowns, cooldownDates, account, positions, timestamp, evaluations })`); queda además el import | Las 96 + 3 del hoist (y sus 2 de comentario) se sustituyen por 1 llamada con 6 propiedades | Las 96 + 5 + 14 se sustituyen por 1-3 líneas, y hay que recuperar `closedContexts` para `:507` |
| Riesgo de orden de efectos | Ninguno nuevo: el `await getActiveCooldowns()` queda donde está (`:378-380`), entre la detección y la llamada | El `getActiveCooldowns` pasa al interior; debe ejecutarse siempre antes del bucle, también con `closedContexts` vacío (hoy se ejecuta siempre). Un rechazo seguiría propagándose igual (no hay `try` en `:378`) | El mismo riesgo que B más el `catch` de detección (`:366-373`): hay que conservar `closedContexts = []` ante fallo y devolver el valor |
| Riesgo de tipos | Bajo: 7 propiedades con tipos ya existentes; el módulo necesita `AlpacaAccount`, `AlpacaPosition`, `OpenPositionContext`, `TradeEvaluation` y `TechnicalIndicators` como tipos; `claude-agent.ts` no necesita añadir ninguno | Igual, con `existingCooldowns` ya no en el contrato | Más: hay que devolver `closedContexts` y reconstruir `evaluations` |
| Testabilidad | Buena: los tests directos pasan `existingCooldowns` como `Map` | Mejor para el caso "cooldown existente": se maneja con el mock de `getActiveCooldowns` | La misma que B, más el `catch` de detección sin cubrir hoy |
| Fidelidad byte a byte del cuerpo | El cuerpo `:382-477` se puede copiar sin cambios: está a 2 espacios de sangría dentro de la función, igual que dentro del módulo (inferencia) | El hoist también queda byte a byte | Igual |

**Recomendación: A.** Es la que menos cambia el flujo de `runAgentCycle`, deja a la vista la posición del `await getActiveCooldowns()` y reutiliza la identidad de `evaluations`. B ahorra una propiedad pero mueve una E/S; C mezcla un `try/catch` con estado de salida y es mejor dejarlo para un movimiento posterior.

## 4. Imports de `claude-agent.ts` bajo el diseño A

Conteo de usos fuera de `:382-477` (con el compilador sintáctico):

**Dejan de usarse (8), como esperabas:**

| Nombre | Línea del import | Tipo de línea |
|---|---|---|
| `getLatestSellOrder` | `:9` | línea propia dentro del bloque `./alpaca`; se quita 1 línea |
| `normalizeTimestampPrecision` | `:10` | línea propia dentro del bloque `./alpaca`; se quita 1 línea |
| `evaluateClosedTrade` | `:33` | línea propia dentro del bloque `./learning`; se quita 1 línea |
| `removeOpenPositionContext` | `:34` | línea propia dentro del bloque `./learning`; se quita 1 línea |
| `insertAgentLogEntry`, `tradeEvaluationExists` | `:38` | línea mixta de `./db` (quedan `getAllOpenPositionContexts`, `getTodayBuyExecutions`, `insertSelectionFailure`): se recorta en la línea |
| `getTradingDaysOpen` | `:42` | línea mixta de `./exit-cooldown` (queda `computeCooldownUntil`, usado en `:336`): se recorta |
| `recordSelectionOutcome` | `:46` | línea mixta de `./stock-selector` (quedan `selectStocksForAnalysis`, `SelectionStepError`): se recorta |

Son los 8 nombres que esperabas (la fila de `./db` agrupa dos). **Ninguna sentencia de import desaparece entera**; se borran 4 líneas propias (dos bloques) y se recortan 3 líneas mixtas.

**Se quedan:** `randomUUID` (14 usos fuera, `:605`, `:632`, `:922`…), `upsertSymbolCooldown` (1 uso fuera, `:343`), `getActiveCooldowns` (`:379` y `:542`), `TradeEvaluation` (`:94`, `:361`), `OpenPositionContext` (`:362`), `TechnicalIndicators` (7 usos fuera), `closePosition` (`:630`), `detectClosedPositions` (`:364`), `computeCooldownUntil` (`:336`), `ExitReason`, `AgentLogEntry`, `saveOpenPositionContext`.

Tamaño esperado de `claude-agent.ts` tras el CHANGE (inferencia): 1582 − 96 (bucle) + 1 (llamada) + 1 (import del módulo nuevo) − 4 (líneas propias de import) = 1484 líneas, con los 3 warnings de ESLint en `:76`, `:723` y `:1137`.

## 5. Tests

**Qué tests llegan al bucle:**
- Solo por `runAgentCycle`: `claude-agent.characterization.test.ts`, sección `ghost-close` (`:280` en adelante): (n), (o), (p), (q), (r); `re-entry protection` (s); y (aj) en la sección `leftovers` (`:852`).
- `cooldown-stop-loss-ghost-close.test.ts` (28 tests) y `trailing-stop-exit-reason-guard.test.ts` mencionan el ghost-close, pero **no importan `claude-agent`** (grep: 0): son réplicas de la lógica y no protegen el movimiento.
- No hay ningún test directo del bucle (hoy es una región interna de `runAgentCycle`).

**`vi.mock` aplicables** (`support/claude-agent/mocks.ts`, por especificador de archivo, interceptan a cualquier importador): `alpaca` (`:10`), `db` (`:17`), `db-cooldowns` (`:18`), `exit-cooldown` (`:38`), `learning` (`:43`), `stock-selector` (`:56`) y `crypto` (`:102`). El módulo nuevo importaría exactamente esos especificadores.

**Cobertura** (suite completa con V8):

| Región | Statements | Branches | Sin cubrir |
|---|---|---|---|
| (i) `:360-374` | 4/5 | 0/0 | statements `:366-373` (el `catch` de `detectClosedPositions`) |
| (ii) `:376-380` | 2/2 | 0/0 | — |
| (iii) `:382-477` | 28/30 | 30/33 | statements `:433` (callback `.catch` de `insertAgentLogEntry`) y `:475` (el `catch` externo); branches `:389` (alternativa `: ctx.buyPrice` del precio de venta), `:390` (alternativa `?? timestamp`) y `:466` (el implícito `else` de la última rama, es decir `cooldownDates === null`) |

**Mapa rama a escenario:**

| Rama | Escenario que la fija |
|---|---|
| `pnlPct < 0`, sin cooldown previo (`:435`) | (n): un `STOP_LOSS` hasta `nextTradingDay3` (`2026-11-09`) |
| `pnlPct < 0`, con cooldown previo (`:443`) | (o): sin segundo `upsert` |
| `pnlPct >= 0`, confirmado como trailing (`:449`, `:454`) | (p): `TRAILING_STOP` hasta `nextTradingDay1` |
| `pnlPct >= 0`, no confirmado | (q): `GHOST_CLOSE_PROFIT` hasta `endOfTradingDay` (queda anotado como QUIRK) |
| `pnlPct >= 0`, con cooldown previo (`:466`) | (aj): sin `upsert` |
| `alreadyEvaluated` verdadero (`:393`) | (r): sin `evaluateClosedTrade` ni `recordOutcome`, pero sí borra el contexto y registra el log |
| `cooldownDates === null` | **ninguno** |
| `insertAgentLogEntry` rechazando (`:433`) | **ninguno** |
| `catch` externo (`:475`) | **ninguno** |
| `catch` de detección (`:366-373`) | **ninguno** |
| Sin orden de venta con precio (`:389`) o sin `filled_at` (`:390`) | **ninguno** |
| `pnlPct == 0` exacto | **ninguno** |

## 6. Efectos observables por camino (en orden)

Orden dentro de cada iteración (lectura del código `:383-476`):

1. `tradeEvaluationExists(symbol, buyTimestamp)`.
2. `getLatestSellOrder(symbol, buyTimestamp)`.
3. Si ya evaluado: `console.log('[DETECT-CLOSED] <S>: already evaluated by enforceExitRules() — logging audit trail only')`. Si no: `evaluateClosedTrade(ctx, sellPrice, sellTimestamp)`, `evaluations.push`, `recordSelectionOutcome(symbol, evaluation)`.
4. `removeOpenPositionContext(symbol)`.
5. `insertAgentLogEntry({ id, timestamp: sellTimestamp, symbol, decision: { action 'SELL', quantity: ctx.quantity, confidence 1.0, reasoning … }, indicators: { …ctx.indicators, entryPrice, exitPrice, pnlPct, signalType, daysOpen, closedBy: 'alpaca_gtc' }, portfolioSnapshot: { equity, cash, positionCount }, orderExecuted: true, error: 'ghost_close' })` con `.catch` que escribe `[GHOST-CLOSE] Failed to insert agent_log for <S>:`.
6. Rama de cooldown (una sola):
   - `pnlPct < 0` sin cooldown previo: `upsertSymbolCooldown(S, 'STOP_LOSS', nextTradingDay3)` y `[COOLDOWN_PERSIST] symbol=<S> reason=STOP_LOSS until=<ISO> source=ghost_close`.
   - `pnlPct < 0` con cooldown previo: `[COOLDOWN_SKIP] symbol=<S> reason=already_has_active_cooldown source=ghost_close`.
   - `pnlPct >= 0` sin cooldown previo: `upsertSymbolCooldown(S, 'TRAILING_STOP' o 'GHOST_CLOSE_PROFIT', nextTradingDay1 o endOfTradingDay)` y `[COOLDOWN_PERSIST] … source=ghost_close_profit confirmed=<bool>`.
   - `pnlPct >= 0` con cooldown previo: `[COOLDOWN_SKIP] … source=ghost_close_profit pnl=<x.xx>%`.
   - `cooldownDates === null`: nada.
7. Cualquier excepción en 1-6 (salvo la del `.catch` del paso 5): `console.error('Failed to evaluate closed trade for <S>:', err)`; el bucle continúa con el siguiente contexto.

**Qué está fijado hoy.** El record de los goldens guarda `decisions`, `evaluations`, `orders`, el `agentLog` completo (con sus campos) y el `callLog` (llamadas a mocks con argumentos, en orden); **no guarda texto de consola**.

| Fila | Fijada por |
|---|---|
| Orden de llamadas y argumentos de los pasos 1-5 | (n), (o), (p), (q), (r), (aj): `callLog` y `agentLog` de los goldens |
| `error: 'ghost_close'` del paso 5 | todos esos goldens (la mutación M8 mató 7 tests) |
| `upsert` con razón y fecha por rama | (n), (p), (q) por `expect(upserts())` y golden; (o) y (aj) fijan la ausencia |
| Texto `[COOLDOWN_PERSIST]` / `[COOLDOWN_SKIP]` / `[DETECT-CLOSED]` | **nadie** (ver M12) |
| Texto `[GHOST-CLOSE] Failed to insert…` y `Failed to evaluate closed trade…` | **nadie** (rutas sin cubrir) |

## 7. Mutaciones (solo `claude-agent.characterization.test.ts`, 87 tests)

Copia fuera del repo (sin `.git` ni `.env.local`; `node_modules` por junction), una mutación por vez en el bucle, restaurada después; la copia se borró (primero la junction, luego la carpeta; `node_modules` del repo intacto).

| # | Mutación | Resultado | Tests que fallan |
|---|---|---|---|
| M1 | `pnlPct < 0` a `pnlPct <= 0` (primera rama, `:435`) | **SOBREVIVE** | 0 |
| M2 | quitar `removeOpenPositionContext` (`:401`) | muerta | 7 ((n), (o), (p), (q), (r), (aj) y uno más) |
| M3 | `'STOP_LOSS'` a `'GHOST_CLOSE_PROFIT'` (`:436`) | muerta | 3 ((n), (r), (s)) |
| M4 | `nextTradingDay3` a `nextTradingDay1` en el write de `STOP_LOSS` | muerta | 1 ((n)) |
| M5 | quitar `!existingCooldowns.has(...)` de la primera rama | muerta | 1 ((o)) |
| M6 | intercambiar `endOfTradingDay` y `nextTradingDay1` en la rama de profit | muerta | 2 ((p), (q)) |
| M7 | invertir el test de trailing confirmado (`===` a `!==`) | muerta | 2 ((p), (q)) |
| M8 | quitar `error: 'ghost_close'` | muerta | 7 |
| M9 | quitar la condición `alreadyEvaluated` | muerta | 1 ((r)) |
| M10 | fallback de `sellPrice` `: ctx.buyPrice` a `: 0` (`:389`) | **SOBREVIVE** | 0 |
| M11 | quitar `cooldownDates !== null` de la primera rama | **SOBREVIVE** | 0 |
| M12 | cambiar el texto de `[COOLDOWN_SKIP]` de pérdida | **SOBREVIVE** | 0 |

8 muertas, 4 supervivientes. **Qué escenario mata a cada superviviente:**
- M1: un fantasma con `pnlPct` exactamente 0 (orden de venta al precio de compra). El código actual lo trata como profit (`GHOST_CLOSE_PROFIT` hasta fin del día); la mutación escribiría `STOP_LOSS`.
- M10: un fantasma sin orden de venta (sin `sellOrders` para el símbolo): hoy `sellPrice = buyPrice`, `pnlPct = 0`, profit no confirmado; con la mutación el `pnlPct` sería -100% y escribiría `STOP_LOSS`. (Mata también M1.)
- M11: un fantasma con pérdida y `getNextTradingDay` fallando (`cooldownDates === null`). Hoy no escribe cooldown y no lanza; con la mutación `cooldownDates.nextTradingDay3` lanza `TypeError`, que cae en el `catch` externo.
- M12: un test que asserte el texto de `[COOLDOWN_SKIP]`/`[COOLDOWN_PERSIST]` por el espía de consola (ningún test lo hace).

## 8. Propuesta (CHANGE split-10)

**Un solo movimiento**, diseño A, módulo **`src/lib/ghost-close.ts`** (sin colisión: en `src/lib/` no hay `ghost*` ni `closed*`; el único nombre parecido es `__tests__/cooldown-stop-loss-ghost-close.test.ts`). Función sugerida: una `async` con un parámetro objeto (`closedContexts`, `existingCooldowns`, `cooldownDates`, `account`, `positions`, `timestamp`, `evaluations`), `Promise<void>`. El nombre de la función y de la interfaz del parámetro se deciden en la spec.

**Tests directos antes de mover (RED primero, valores observados en el código actual):**
1. Sin orden de venta (kill M1 y M10): `pnlPct 0`, `GHOST_CLOSE_PROFIT` hasta `endOfTradingDay`, `confirmed=false`.
2. Orden al precio de compra (kill M1).
3. `cooldownDates` nulo (kill M11): sin `upsert`, sin lanzar, `evaluateClosedTrade` y `removeOpenPositionContext` sí llamados.
4. Textos exactos de `[COOLDOWN_PERSIST]` (pérdida y profit con `confirmed=`), `[COOLDOWN_SKIP]` (ambos) y `[DETECT-CLOSED]` (kill M12).
5. `insertAgentLogEntry` rechazando: texto `[GHOST-CLOSE] Failed to insert agent_log for <S>:` y el cooldown se escribe igual.
6. Excepción en `removeOpenPositionContext` o `evaluateClosedTrade`: texto `Failed to evaluate closed trade for <S>:`, no se escribe cooldown para ese símbolo y se procesa el siguiente contexto.
7. Dos contextos en orden: el orden de llamadas por contexto (`tradeEvaluationExists`, `getLatestSellOrder`, `evaluateClosedTrade`, `recordSelectionOutcome`, `removeOpenPositionContext`, `insertAgentLogEntry`, `upsert`) y que `evaluations` es el mismo array.

**Registro:**
- `vitest.config.ts` (`coverage.include`, `:19`): `'src/lib/ghost-close.ts'` después de `'src/lib/exit-rules.ts'`.
- `.github/workflows/pr-review.yml`: `"src/lib/ghost-close.ts"` después de `"src/lib/exit-rules.ts"` (`:90`), misma sangría y **sin coma**.
- `CLAUDE.md`: una fila en la tabla File Structure después de la fila `exit-rules.ts` (`:94`) y otra en "Confirm with Amaury" después de la de `src/lib/exit-rules.ts` (`:238`), con el mismo texto de razón.
- Líneas que quedarían desactualizadas: ninguna encontrada. `CLAUDE.md` y `.claude/skills/search-first.md` no mencionan "ghost"; la fila de `claude-agent.ts` de `CLAUDE.md` ("signal detection; calls …") y `SDD.md:29` (paso 7, "detect closed positions (learning.ts)") siguen siendo ciertas. Algunos specs viejos (23 carpetas que mencionan "ghost") se listan, no se corrigen.

**Plan CRLF/LF:** `claude-agent.ts` (CRLF) con script que respete CRLF; el módulo nuevo y su test, `vitest.config.ts`, `pr-review.yml` y `search-first.md` en LF; `CLAUDE.md` en CRLF.

**Baseline exacto para el CHANGE:** HEAD `3defc7c` (más `review.md` de la Parte A si no se commitea antes); `claude-agent.ts` 1582 líneas CRLF; `tsc` limpio; characterization 87/87; suite 1273 en 83 archivos; ESLint con 3 warnings en `:79`, `:821`, `:1235`; 81 goldens; 128 hashes (46 `src/lib/*.ts`, 81 goldens, `docs-5/tasks.md` con SHA `a94014bf…`); cobertura del bucle 28/30 y 30/33.

**Riesgos y cómo se verifica cada uno:**

| Riesgo | Verificación |
|---|---|
| Orden de efectos: el `await getActiveCooldowns()` debe seguir entre la detección y la llamada | El diff de `claude-agent.ts` contra HEAD; los goldens (callLog con orden) |
| `evaluations` debe ser el mismo array (se devuelve en `:1581`) | (n) fija `evaluations: 1` en el record; test directo que pasa el array y comprueba la identidad |
| `cooldownDates` pasa por valor; hoy se asigna una vez (`:234`) y no se reasigna después | `grep` de asignaciones (ya hecho: solo `:234`) y `tsc` |
| Estrechamiento de `cooldownDates` y tipos del parámetro | `tsc` |
| Recorte de 8 imports (3 líneas mixtas, 2 bloques) en un archivo CRLF protegido | `tsc` y ESLint; diff contra HEAD |
| Ramas sin test (4 mutaciones sobrevivientes) | tests directos nuevos, RED primero |
| Los mocks del harness deben seguir interceptando (incluido `crypto`) | los 81 goldens idénticos y la characterization 87/87 |
| Cuerpo copiado sin cambios | comparación byte a byte con HEAD (CRLF a LF) |

## 9. Observaciones nuevas (sin tocar)

- Un fantasma sin orden de venta se evalúa con `sellPrice = buyPrice`, es decir `pnlPct = 0`, se registra como SELL con P&L +0.00% y recibe un cooldown `GHOST_CLOSE_PROFIT` hasta fin del día (`:387-389`, `:449-465`). Nadie fija ese comportamiento (M1 y M10 sobreviven).
- Con `cooldownDates === null` (fallo de `getNextTradingDay`, `[COOLDOWN_DATES_ERROR]` en `:236-237`), el bucle cierra la contabilidad pero no escribe cooldown ni deja ninguna línea de log sobre ello. Sin cobertura (M11).
- `getActiveCooldowns()` en `:379` y en `:542` no están dentro de `try/catch`: un rechazo propagaría una excepción fuera de `runAgentCycle`, después de que Capa B y las reglas de salida ya actuaron y antes de la evaluación de cerrados y de las entradas (inferencia: no hay ningún test de ese fallo).
- Los textos `[COOLDOWN_PERSIST]`, `[COOLDOWN_SKIP]` y `[DETECT-CLOSED]` del bucle no están fijados por ningún test (los goldens no guardan consola).
- El `catch` externo (`:474-476`) traga cualquier error de `tradeEvaluationExists`, `getLatestSellOrder`, `evaluateClosedTrade`, `recordSelectionOutcome` o `removeOpenPositionContext`; si falla `evaluateClosedTrade`, el contexto no se borra y no se registra el log de auditoría; el siguiente ciclo reintenta (por diseño de `detectClosedPositions`, según el comentario de `:367-371`).
- `existingCooldowns` es `Map<string, string>` (el `exit_reason` de la tabla es `string`, no `ExitReason`), coherente con que este bucle escribe `GHOST_CLOSE_PROFIT`, que no es un `ExitReason` (ya anotado como QUIRK en (q)).
- Los 3 warnings de ESLint son los conocidos; el CHANGE los moverá de línea (inferencia: `:76`, `:723`, `:1137`).

## Archivos

Creado: este informe. Modificado: `specs/extract-exit-rules/review.md` (2 líneas, Parte A). No se tocó nada bajo `src/`, `scripts/`, `.github/`, `vitest.config.ts`, `CLAUDE.md`, tests ni `.claude/`. Scripts desechables y la copia de la sección 7 viven y murieron fuera del repo.

STEP 0 READ-ONLY — nothing changed except this report and the two references in review.md
