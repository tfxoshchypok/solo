# Contract: Services, Stores and Components

The surfaces this feature adds or changes. Shapes are those of `data-model.md`.

## Config

### `modules/tree/config/calculation.js` — new

```js
TYPICAL               // { supplyPhases: 1, moduleReservePct: 20, separateRcdMode: 'rcbo', maxLinesPerGroupRcd: 4,
                      //   neutralBreak: false, selectiveFeederRcd: false, phases: '1ф', rcdType: 'A',
                      //   ratedPowerKw: 0, demandFactor: 1, rcdRequired: true, separateRcd: false, leakageMa: 30 }
INCOMING_WIDTH        // { 1: 2, 3: 4 } — an incoming device with an empty width (research R6)
INCOMING_TERMINALS    // by shipped row id: «Реле напруги» { neutral: { 1: 1, 3: 3 }, pe: 0 },
                      //   «ОПН» { neutral: { 1: 1, 3: 1 }, pe: 1 } (research R17)
DEVICE_LABELS         // incomingBreaker «Ввідний автомат», breaker «Автомат», rcbo «Диф», rcd «ПЗВ»,
                      //   selectiveRcd «Селективне ПЗВ», groupRcd «Групове ПЗВ»
ACCESSORY_TEXT        // the row labels of research R10
```

The shipped widths fallback reads `src/data/referenceTables.builtin.json` directly; the engine imports
no service.

## Engine

### `modules/tree/engine/panelCalculation.js` — new

```js
calculateProject(nodes, rootId, tables)   // → { panels, lines }                       FR-001 … FR-017
withResults(nodes, results)               // → a copy of nodes with each node's calculated filled
                                          //   from results; for the file only (research R2)   FR-020
```

Both are pure. `tables` is the reference store's `tables` object; only `enclosureSizes` and
`deviceWidths` are read.

### `modules/tree/engine/panelProperties.js`, `treeOps.js` — changed

```js
setPanelFeedPhases(nodes, panelId, value)   // panelProperties.js: value 1 | 3 | null → new nodes      FR-023
                                            // treeOps.js: a new panel gets feedPhases: null
```

### `modules/tree/engine/phaseBalance.js` — new

```js
balancePhases(loads, start = [0, 0, 0])   // loads: whole watts of the items in tree order;
                                          // start: fixed sums on L1, L2, L3 (three-phase sub-panels)
                                          // → phase index 0|1|2 per item                  FR-016
                                          // the electrician's method, deterministic, research R8
```

### `modules/tree/engine/calculationText.js` — new

```js
enclosureText(enclosure)                    // '13 × 2' | ''
devicesText(devices)                        // multi-line, research R10
accessoriesText(accessories, buySeparately) // multi-line, with «· купувати окремо»
groupRcdText(groupRcd)                      // 'ПЗВ 2 · A 30 мА' | ''
phaseText(phase)                            // 'L1' | 'L1 L2 L3' | ''
```

## Schemas

### `schemas/index.js` — changed

`PanelCalculatedSchema` and `ConsumerCalculatedSchema` accept, per key, `null` or the shape of
`data-model.md` — *The `calculated` objects in the project file*. Both stay private and required.

The panel schema gains the required `feedPhases: v.nullable(v.picklist([1, 3]))` (FR-023, research R15).

## Stores

### `modules/tree/stores/tree.js` — changed

```js
results   // computed(() => calculateProject(nodes.value, rootId.value, useReferenceTablesStore().tables))
```

It is exported. No history step or `nodes` write comes from it (research R1).

```js
setPanelFeedPhases(panelId, value)   // through apply(): one undo step, like setPanelOverride   FR-023
```

### `stores/project.js` — changed

`snapshot()` passes `withResults(tree.nodes, tree.results)` to `denormalize` in place of `tree.nodes`.
The dirty watch and autosave trigger are unchanged.

## Components

### `modules/tree/components/NodeInspector.vue` — changed

- **Value source.** Each field of the «Розрахунок» group reads `tree.results`, formatted by
  `calculationText.js`, instead of `node.calculated[key]`:
  - a panel's three from `results.panels[id]`;
  - a line's pair from `results.lines[id]`.
- **Multi-line fields.** «Склад апаратів» and «Кількість комплектуючих» become `type="textarea"` with
  `autosize`, still disabled.
- **Hooks.** Each field carries `data-calculated-field="<key>"` for the tests.
- **A panel's «Фазність вводу».** On a panel whose parent is fed three-phase, a choice 1ф / 3ф at the
  top of «Властивості щитка», `data-property="feedPhases"`. Empty, its placeholder is
  `results.panels[id].phases` as «1ф» or «3ф» with the tag «за споживачами», or nothing while the panel
  has no result; set, it shows «Скинути». The tag carries `data-default`, «Скинути» `data-reset`
  (research R15, R16).

## Scripts

### `scripts/emit-project-schema.mjs` — changed

Output → `specs/004-panel-calculation/contracts/project-file.schema.json`.
