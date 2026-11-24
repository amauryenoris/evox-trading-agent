# STEP 0 — move 9: extraer `enforceExitRules` de `claude-agent.ts` (solo lectura)

Fecha: 2026-11-24. No edité, creé ni borré nada en `src/`, `scripts/`, `.github/`, `vitest.config.ts`, `CLAUDE.md` ni tests. Este archivo es lo único creado (sin stage, sin commit). Los scripts desechables (TypeScript compiler API para identificadores libres y conteo de usos, lectura del JSON de cobertura) vivieron fuera del repo y están borrados; la cobertura salió a la carpeta temporal de la sesión y también está borrada. Los SHA-256 de los 45 `src/lib/*.ts`, de los 81 goldens y de `docs-5/tasks.md` son iguales antes y después.

Aviso: el texto pegado del STEP 0 llegó cortado en la sección 5 ("...the filled-order lookup fallback and its"). Las secciones 6 en adelante no las vi. Las secciones 6 y 7 de este informe siguen el formato del STEP 0 del move 8; si el brief original pedía otra cosa en esas secciones, hay que ajustarlo.

## 0. Precondición y baseline

- Precondición cumplida: `a2db83c refactor: extract enforceStopLosses from claude-agent.ts` está en `main` y existe `src/lib/stop-loss-enforcement.ts`.
- HEAD `a2db83c`. `git status --short`: solo `specs/docs-5-selector-criteria/tasks.md` modificado (SHA-256 `a94014bff91ee75f…`).
- `claude-agent.ts`: 1946 líneas, 1946 CRLF, 1946 CR, 0 LF sueltos.
- `npx tsc --noEmit`: limpio.
- Characterization 87/87, las 3 veces.
- Suite completa: 1263 tests en 82 archivos (coincide con lo esperado).
- 81 goldens (127 hashes en total: 45 `src/lib/*.ts`, 81 goldens, `docs-5`).
- ESLint sobre `claude-agent.ts`: los mismos 3 warnings, ahora en `:443` (`checkOvertradingLimit`), `:1185` (`wouldPassWithoutZ`) y `:1599` (`wouldExecute`).
- Diferencias con lo esperado: ninguna.

## 1. Límites exactos

Todo medido con HEAD `a2db83c`. Cada línea citada es de `src/lib/claude-agent.ts`.

| Elemento | Líneas | Detalle |
|---|---|---|
| Banner `// EXIT RULES — deterministic exits run before Claude analysis` | `:86-88` | 3 líneas (`// ===`, título, `// ===`) |
| Línea en blanco | `:89` | entre banner y función |
| `export async function enforceExitRules(` … `}` | `:90-437` | 348 líneas; la `}` de cierre está en `:437` |
| Línea en blanco final | `:438` | |
| Siguiente banner `// EXECUTION GATES` | `:439-441` | no se mueve |

- Bloque a mover: `:86-437` (352 líneas). Rango a borrar: `:86-438` (353 líneas).
- Es contiguo. Entre la `}` de `:437` y el banner de `:439` solo está la línea en blanco `:438`.
- Respecto del STEP 0 original (`:85-87`, `:89-436`, `:437`): todo se corrió +1, como esperabas, por el import de `./stop-loss-enforcement` en `:29`.
- Único call site: `claude-agent.ts:686` (`return await enforceExitRules(positions, indicatorsCache, openCtxs, account)`), dentro de `runAgentCycle`. Por eso `claude-agent.ts` necesita importarlo sí o sí (ver sección 4).

**1b. Declaraciones entre los imports y la función** (`:79-84`):

| Declaración | Línea | ¿La usa la función? |
|---|---|---|
| `export { submitStopWithRetry, resolveIocFinalState, IOC_NOT_FILLED, STOP_SUBMIT_FAILED, IOC_LATE_FILL }` | `:79` | No son identificadores libres de la función, salvo `submitStopWithRetry`, que llega por el import de `./protective-orders` (`:26`), no por la re-exportación |
| `mrRangingAdxFloor`, `trendPullbackMacdFloor`, `lowAdxMacdBoost` | `:82-84` | **No.** Las usa `runAgentCycle` (por ejemplo `:1051`, `:1082`, `:1129`) y `gate-importance.ts` |

Todas se quedan en `claude-agent.ts`.

## 2. Identificadores libres de la función

Método: compilador de TypeScript con checker sobre `claude-agent.ts`, que resuelve cada identificador de `:90-437` a su declaración. Un identificador es libre si su declaración está fuera del rango. Resultado: tu lista esperada es correcta y completa. No hay ningún identificador extra ni ninguna declaración de módulo (constante, variable o helper) de `claude-agent.ts` que la función lea. Los únicos libres que se resuelven a `claude-agent.ts` son especificadores de import.

| Identificador | Import actual en `claude-agent.ts` | Usos dentro de la función |
|---|---|---|
| `randomUUID` | `:2` desde `'crypto'` | 4 (`:105`, `:171`, `:376`, `:392`) |
| `getOrders` | `:8` desde `'./alpaca'` | 2 |
| `closePosition` | `:9` desde `'./alpaca'` | 1 |
| `getLatestSellOrder` | `:10` desde `'./alpaca'` | 1 |
| `applyProfitFloor`, `replaceProtectiveOrder`, `resolveEntryPrice`, `submitStopWithRetry` | `:26` desde `'./protective-orders'` | 1 cada uno |
| `evaluateClosedTrade` | `:33` desde `'./learning'` | 1 |
| `removeOpenPositionContext` | `:34` desde `'./learning'` | 1 |
| `saveOpenPositionContext` | `:35` desde `'./learning'` | 1 |
| `insertAgentLogEntry`, `updatePositionContext` | `:38` desde `'./db'` | 3 y 2 |
| `getProfitFloorSettings` | `:40` desde `'./protective-stop'` | 1 |
| `getProfitTargetPct` | `:41` desde `'./protective-stop'` | 1 |
| `isHigherByTick` | `:42` desde `'./protective-stop'` | 1 |
| `roundDownToTick` | `:43` desde `'./protective-stop'` | 2 |
| `TRAILING_ACTIVATION_PCT` | `:44` desde `'./protective-stop'` | 2 |
| `getPeakHighSinceLastCheck` | `:46` desde `'./peak-high'` | 1 |
| `isSma5ExitConditionMet` | `:49` desde `'./sma5-exit'` | 1 |
| `getTradingDaysOpen`, `toExitReason` | `:50` desde `'./exit-cooldown'` | 1 cada uno |
| Tipos `AgentLogEntry`, `AlpacaAccount`, `AlpacaPosition`, `OpenPositionContext`, `TechnicalIndicators`, `ExitReason`, `EnforceExitResult` | `:61-78` (`import type … from './types'`) | 1 cada uno |

**Estado de módulo:** ninguno. Las constantes `TREND_ZLE05_Z_EXIT`, `ATR_MULT` y `MIN_DISTANCE_PCT` están declaradas dentro de la función (el checker no las marca libres). Esa conclusión es del checker; no leí las 348 líneas una a una.

**Lecturas en tiempo de llamada:**
- `process.env.STOP_LOSS_PCT ?? '0.05'` en `:130` (bloque de huérfanos).
- `new Date().toISOString()` en `:98` (`timestamp`).
- `new Date(b.filled_at ?? 0)` en `:148` (orden por fecha).
- `new Date()` pasado a `getPeakHighSinceLastCheck` en `:267`.
- `Math.max` en `:314`, `:318`, `:324`.
- `randomUUID()` en `:105`, `:171`, `:376`, `:392`.
- Sin `Math.random`, `setTimeout` ni `Date.now`.
- Otros globales: `console`, `Number`, `isFinite`, `parseFloat`, `parseInt`, `Map`.

**Especificadores del módulo nuevo** (idénticos a los de hoy, así los mocks siguen interceptando):
`'crypto'`, `'./alpaca'`, `'./db'`, `'./learning'`, `'./protective-stop'`, `'./peak-high'`, `'./protective-orders'`, `'./sma5-exit'`, `'./exit-cooldown'` y `'./types'` (solo tipos).

Los 4 tests directos mockean `'../alpaca'`, `'../db'`, `'../learning'` y (dos de ellos) `'../peak-high'` con `vi.mock`. Esos mocks se resuelven por archivo, así que interceptan a cualquier importador, incluido el módulo nuevo (inferencia por cómo vitest resuelve ids; se confirmaría con la implementación). El harness de la characterization mockea por especificador en `support/claude-agent/mocks.ts` con el mismo criterio.

## 3. Qué queda sin uso en `claude-agent.ts`

Usos fuera del bloque `:86-438`, medidos con el checker (cuenta las posiciones de tipo y la re-exportación):

**Quedarían sin uso: 16** (tu lista de 15 más `AlpacaPosition`, que antes de split-8 tenía otro uso):

| Nombre | Línea del import | ¿Línea mixta? |
|---|---|---|
| `getOrders` | `:8`, bloque `:3-18` de `./alpaca` | Sí: quitar solo el nombre |
| `updatePositionContext` | `:38` de `./db` | Sí: recortar la línea (quedan 5 nombres) |
| `getProfitFloorSettings`, `getProfitTargetPct`, `isHigherByTick`, `roundDownToTick`, `TRAILING_ACTIVATION_PCT` | `:39-45` de `./protective-stop` | No: los 5 nombres sobran, se borra la sentencia entera |
| `getPeakHighSinceLastCheck` | `:46` de `./peak-high` | No: se borra la línea |
| `applyProfitFloor`, `replaceProtectiveOrder`, `resolveEntryPrice` | `:26` de `./protective-orders` | Sí: se queda `submitStopWithRetry` |
| `isSma5ExitConditionMet` | `:49` de `./sma5-exit` | Sí: quedan `evaluateSma5EntryGate` y `buildTrend3DayAboveSma5Reason` |
| `toExitReason` | `:50` de `./exit-cooldown` | Sí: quedan `getTradingDaysOpen` y `computeCooldownUntil` |
| `AlpacaAccount`, `AlpacaPosition`, `EnforceExitResult` | `:61-78` (bloque `import type`) | Sí: recortar 3 nombres de la lista |

**Deben quedarse** (uso fuera del bloque entre paréntesis):
`randomUUID` (15: `:771`, `:969`, `:996`, …), `closePosition` (1: `:994`), `getLatestSellOrder` (1: `:750`), `insertAgentLogEntry` (1: `:770`), `saveOpenPositionContext` (2: `:1689`, `:1901`), `evaluateClosedTrade` (1: `:760`), `removeOpenPositionContext` (1: `:765`), `getTradingDaysOpen` (1: `:769`), `submitStopWithRetry` (3: la re-exportación de `:79` y los usos `:1634` y `:1827`), `AgentLogEntry` (5), `OpenPositionContext` (1: `:726`), `TechnicalIndicators` (8), `ExitReason` (3: `:689`, `:885`, `:916`).

**`submitStopWithRetry`:** confirmado, debe seguir importado desde `./protective-orders` en `claude-agent.ts` aunque la función ya no lo use. La re-exportación de `:79` lo necesita (la re-exportación usa el nombre importado) y hay dos usos más en `:1634` y `:1827`. `ioc-fill-verification.test.ts` lo importa vía `'../claude-agent'`.

En total la edición de imports quita 16 nombres: 2 sentencias de import se borran enteras (`./protective-stop` y `./peak-high`) y 6 líneas o bloques mixtos se recortan (`./alpaca`, `./protective-orders`, `./db`, `./sma5-exit`, `./exit-cooldown` y el bloque `import type`), y se añade 1 import (`enforceExitRules`, sección 4). Es la edición de imports más grande de la serie.

## 4. Importadores y la pregunta de la re-exportación

Búsqueda sobre todo el repo (`src/`, `scripts/`, `.claude/`, docs, rutas de API y dashboard; excluye `node_modules`, `.git`, `.next`, `specs`, `coverage`, `.tmp`).

**Tu lista de importadores no es exacta.** Importan `enforceExitRules` de `'./claude-agent'` o `'../claude-agent'`:

| Archivo | Cómo |
|---|---|
| `src/lib/run-cycle.ts:4` | `import { enforceExitRules } from './claude-agent'`; lo llama en `:38` |
| `mr-profit-floor-exit-rules.test.ts:2` | import directo, lo llama en `:123` |
| `orphaned-position-reconciliation.test.ts:2` | import directo; además usa `Parameters<typeof enforceExitRules>` en `:127` |
| `time-stop-invalid-timestamp.test.ts:2` | import directo, lo llama en `:123` |
| `trend-3day-sma5-gate-exit-rules.test.ts:2` | import directo, lo llama en `:116` |

**No lo importan**, aunque estaban en tu lista:
- `claude-agent.characterization.test.ts` importa solo `runAgentCycle` (`:6`) y menciona la función en el texto de un `expect` (`:828`).
- `cooldown-stop-loss-ghost-close.test.ts`, `trailing-stop-exit-reason-guard.test.ts` y `trend-zle05-exit-rules-trial.test.ts` replican la lógica en línea: no importan `claude-agent` (cada uno lo declara en su comentario de cabecera).

Otros importadores de `claude-agent` que no tocan esta función: `gate-importance.ts:1` (`mrRangingAdxFloor`, `trendPullbackMacdFloor`, `lowAdxMacdBoost`), `ioc-fill-verification.test.ts:2-8` (las 5 re-exportaciones de `:79`), `support/claude-agent/record.ts:1` (tipo `AgentCycleResult`), y las rutas de API que llaman a `runAgentCycle`. Nada en `src/app/`, `src/components/` ni `scripts/` importa `enforceExitRules`.

Documentos que nombran la función (no se tocan aquí): `CLAUDE.md:90` y `:94`, `SDD.md:28` y `:199`, `.claude/skills/search-first.md:14` (que manda a `claude-agent.ts (enforceExitRules)` y quedaría desactualizado tras el movimiento), y varios specs.

**4a. Forma de la re-exportación.** `claude-agent.ts` llama a la función en `:686`, así que necesita un import local; `export { x } from './m'` no trae el nombre al ámbito. Forma recomendada: `import { enforceExitRules } from './exit-rules'` junto a los demás imports locales (después de `./stop-loss-enforcement`, `:29`) y sumar `enforceExitRules` a la lista del `export { … }` existente de `:79`. Sigue la convención de esa línea, que ya reexporta nombres importados, y evita una segunda sentencia `export`. Alternativa equivalente: una línea `export { enforceExitRules }` aparte. Sugiero el nombre `src/lib/exit-rules.ts` (coincide con la carpeta de spec; no hay colisión con `exit-cooldown.ts` ni `sma5-exit.ts`).

**4b. Mocks y espías.** Ningún test hace `vi.mock` sobre `'../claude-agent'`, `vi.spyOn` sobre la función ni importa `claude-agent` como namespace (grep sin resultados). Con la re-exportación, los 4 tests directos y `Parameters<typeof enforceExitRules>` siguen funcionando sin cambios, porque el tipo y el valor se conservan. Sus `vi.mock('../alpaca' | '../db' | '../learning' | '../peak-high')` siguen aplicando por el motivo de la sección 2.

**4c. `run-cycle.ts`.** Recomiendo que siga importando de `'./claude-agent'`. Razones: es un movimiento puro con una sola edición en la zona protegida; cambiar `run-cycle.ts` sería una segunda edición sin necesidad funcional; la re-exportación ya cubre el import. Costo conocido, sin cambio: `run-cycle.ts` carga todo el grafo de `claude-agent.ts` solo para llamar a una función (es así hoy; apuntar `run-cycle.ts` al módulo nuevo sería un cambio posterior y separado).

**4d. Ciclos.** El módulo nuevo no debe importar `claude-agent.ts`. Conteo de menciones de `claude-agent` en cada módulo del que dependería: `protective-orders.ts` 0, `peak-high.ts` 0, `learning.ts` 0, `db.ts` 0, `exit-cooldown.ts` 0, `sma5-exit.ts` 0, `protective-stop.ts` 0, `alpaca.ts` 0, `order-execution.ts` 0. `types.ts` tiene 2 menciones, ambas en comentarios (`:219`, `:237`). Los únicos módulos de `src` (no tests) que importan `claude-agent.ts` son `gate-importance.ts` y `run-cycle.ts`. Los tres umbrales que importa `gate-importance.ts` se quedan en `claude-agent.ts`. No hay ciclo.

## 5. Cómo ejercitan la función los tests actuales

**Qué fija cada archivo:**
- `claude-agent.characterization.test.ts` (87 tests): por `runAgentCycle`, con goldens. Las secciones que tocan esta función son `MEAN_REVERSION profit floor` (`:393`), `ATR trailing stop for the other setups` (`:461`), `exit rules by setup` (`:492`), `time stop and stop loss` (`:552`), `orphaned positions and missing indicators` (`:600`), `leftovers: trailing exit, peak high, orphan lookup, unknown reason, Capa B failures` (`:834`), más `exits and rotation` (`:196`) y `ghost-close` (`:280`).
- `mr-profit-floor-exit-rules.test.ts` (23 tests): llamada directa; activación, ratchet, reemplazo y auto-reparación del profit floor de MEAN_REVERSION, venta al tocar el piso, y trailing con tick para el resto de setups.
- `orphaned-position-reconciliation.test.ts` (5 tests): sin orden de venta abierta crea el stop y rellena el contexto; con orden existente no duplica; falla el stop pero igual rellena; sin compra coincidente usa la hora del ciclo; `getOrders` lanza y no rompe el bucle.
- `time-stop-invalid-timestamp.test.ts` (3 tests): `buyTimestamp` inválido avisa y no vende; válido no avisa; time stop se dispara a 28 días.
- `trend-3day-sma5-gate-exit-rules.test.ts` (4 tests): salida de `TREND_PULLBACK_3DAY` con la misma comparación SMA5; no sale con SMA5 nulo o NaN; no aplica a otros setups.
- `cooldown-stop-loss-ghost-close.test.ts` (28 tests), `trailing-stop-exit-reason-guard.test.ts` (8) y `trend-zle05-exit-rules-trial.test.ts` (11): réplicas en línea de la lógica; no importan código real, así que **no protegen el movimiento** (seguirían pasando aunque la función se rompiera).

**Cobertura** (suite completa con V8, `src/lib/claude-agent.ts`, bloque `:90-437`):

| Métrica | Cubierto |
|---|---|
| Statements | 130/141 (11 sin cubrir) |
| Branches | 146/163 (17 sin cubrir) |
| Funciones (callbacks anónimos) | 5/10 |

Statements sin cubrir (líneas): `:113`, `:155`, `:185`, `:294-296` (con `:295`), `:322`, `:353`, `:384`, `:406-410`, `:426`, `:432`.
- `:113`: callback `.catch` al registrar el skip por falta de indicadores Kalman.
- `:155`: `catch` al derivar el `buyTimestamp` de las órdenes ("failed to derive buyTimestamp").
- `:185`: `catch` externo de la reconciliación de huérfanas.
- `:294-296`: rama de ATR inválido que persiste solo `highSinceEntry`.
- `:322`: guarda de stop corrupto (`trailingStop >= highSinceEntry`).
- `:353`: callback `.catch` al persistir el contexto del trailing.
- `:384`: callback `.catch` al registrar el HOLD de chequeo.
- `:406-410`: `console.error` de `[EXIT_REASON_CONFLICT]`.
- `:426`: `console.error` de fallo en la limpieza tras el cierre.
- `:432`: `console.error` de fallo al cerrar.

Branches sin cubrir (17): `:109`, `:148` (2), `:192`, `:193`, `:292`, `:299` (2), `:300`, `:313` (2), `:318`, `:321`, `:388`, `:405`, `:413`, `:417`. Son sobre todo alternativas `??` y condiciones de las mismas zonas.

**Comparación con 0d-2** (`characterization-harness-0d-2/review.md:90`, 13 sin cubrir en `:93-440`, que listaba `:116`, `:188`, `:190`, `:297-298`, `:356`, `:387`, `:409`, `:429`, `:435`, `:140`, `:158`, `:325`): hoy 11. Por correspondencia de contenido (inferencia), `:116→:113`, `:158→:155`, `:188→:185`, `:297-298→:294-296`, `:325→:322`, `:356→:353`, `:387→:384`, `:409→:406-410`, `:429→:426`, `:435→:432`. Ya cubiertas hoy: el fallo del stop del huérfano (`:140` en 0d-2; lo pinta el test directo "stop submission fails", y la characterization de `leftovers`) y probablemente `:190`. El 0d-2 midió la characterization; esta cobertura incluye los 4 tests directos, así que la diferencia mezcla ambas cosas.

**¿Hace falta test directo antes de mover?** Los 11 statements sin cubrir son sobre todo `console.error` de `.catch`/`catch` y 3 ramas de decisión (`:294-296` ATR inválido, `:322` stop corrupto, `:406-410` conflicto de exit reason). Para un movimiento puro basta la comparación byte a byte más los goldens y los tests existentes; pero recomiendo (decisión tuya) fijar con un test directo desechable-a-permanente las tres ramas de decisión, igual que en splits 5 a 8.

## 6. Plan propuesto (CHANGE split-9)

Mismo molde que split-8, ajustado al tamaño:
1. Spec en `specs/extract-exit-rules/` y baseline: `git status`, `tsc`, characterization x3 (87/87), suite (1263 en 82 archivos), ESLint (3 warnings), CR y líneas, SHA-256 de goldens, `docs-5` y `src/lib/*.ts`, y guardar `:86-438` de HEAD fuera del repo.
2. Observar con un test desechable las tres ramas de decisión sin cubrir y borrarlo.
3. RED: tests directos contra el módulo nuevo (`vi.hoisted` + `vi.mock` de `../alpaca`, `../db`, `../learning`, `../peak-high`), fallando solo por módulo inexistente.
4. Crear `src/lib/exit-rules.ts` (LF) con `:86-437` byte a byte, los imports de la sección 2 y `export` ya presente (la función hoy ya está exportada).
5. Editar `claude-agent.ts` con script que respete CRLF: borrar `:86-438`, añadir `import { enforceExitRules } from './exit-rules'` tras `./stop-loss-enforcement`, sumar el nombre al `export {}` de `:79` y recortar los 16 nombres de la sección 3 (6 líneas o bloques mixtos y 2 sentencias borradas enteras).
6. Registro: `vitest.config.ts`, `pr-review.yml` (array bash sin comas) y dos filas de `CLAUDE.md`. Razón propuesta: "Evaluates every exit rule (profit target, stop, time stop, setup exit, trailing), reconciles orphaned positions and closes positions — an error can hold a losing position, sell early or leave a position without a stop".
7. Verificación: `tsc`, characterization x3, suite, ESLint, goldens idénticos, comparación byte a byte, cobertura del módulo nuevo y CR por archivo.
8. `review.md` e informe; sin commit ni push.

**Autorización:** `claude-agent.ts` es zona protegida; el CHANGE necesitará autorización explícita de Amaury/Jorge. No hay migraciones ni cambios de BD.

**Riesgos:**
- Es el movimiento más grande de la serie: 352 líneas, y la edición de imports es la más compleja (16 nombres, 6 líneas o bloques mixtos, 2 sentencias borradas enteras).
- Si el recorte deja un import sin usar o borra uno compartido, `tsc` o ESLint lo muestran; hay que corregirlo sin tocar nada más.
- Los 3 tests réplica no protegen el movimiento; la protección real son los 4 tests directos, la characterization y la comparación byte a byte.
- `STOP_LOSS_PCT` con `'0.05'` duplicado: el bloque de huérfanos (`:130`) pasa al módulo nuevo; quedan 3 lecturas en `claude-agent.ts` (`:1588`, `:1632`, `:1825`).
- Orden exacto de efectos de cierre y cancelación dentro de la función: **no lo analicé** (fuera de las secciones 1 a 5 que vi); la spec debe fijarlo antes de implementar.

## 7. Lo que no pude verificar y observaciones

**No verificado:**
- Las secciones 6 en adelante del brief original (cortado).
- Que los mocks por `vi.mock` sigan interceptando desde el módulo nuevo: se infiere del modo de resolución de vitest y se comprueba al implementar.
- Que las constantes `TREND_ZLE05_Z_EXIT`, `ATR_MULT` y `MIN_DISTANCE_PCT` estén dentro de la función: lo dedujo el checker; no leí el cuerpo completo.
- La semántica de los efectos de cierre (cierre, cancelación, limpieza) dentro de la función.
- Los documentos que nombran la función se buscaron con grep, sin leerlos enteros.

**Observaciones (sin proponer cambios):**
- `enforceExitRules` tiene 348 líneas, muy por encima de la guía de 50; el movimiento no la reduce.
- Tres tests con "exit-rules" en el nombre (`trailing-stop-exit-reason-guard`, `trend-zle05-exit-rules-trial`, `cooldown-stop-loss-ghost-close`) prueban réplicas, no el código real.
- Tu lista de importadores incluía 4 archivos que no importan la función (sección 4).
- `AlpacaPosition` también quedaría sin uso (no estaba en tu lista de 15).
- `checkOvertradingLimit` sigue siendo código muerto (`:443`), además de dos variables sin uso (`:1185`, `:1599`); son los 3 warnings conocidos.
- `run-cycle.ts` carga todo `claude-agent.ts` solo para llamar a esta función.
- Tras el movimiento, `CLAUDE.md:90` y `:94`, `SDD.md:28` y `:199` y `.claude/skills/search-first.md:14` seguirán apuntando a `claude-agent.ts` para esta función; la fila de `claude-agent.ts` en `CLAUDE.md` ("signal detection, exit rules") también quedaría desactualizada.
