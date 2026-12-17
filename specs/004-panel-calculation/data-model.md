# Data Model: Panel Calculation

The calculation adds two inputs: the project property «Групування ліній під ПЗВ» (FR-021) and a
panel's own «Фазність вводу» (FR-023). Everything else it reads exists after feature 003. This file describes the results, the typical values and the
`calculated` entries a node keeps and the file stores.

## Inputs, as read

| Input | Where | Empty → typical (research R4) |
|---|---|---|
| Supply phases | root `projectProperties.supplyPhases` (1 or 3) | 1 |
| Panel's own phases, `feedPhases` | panel field, `1`, `3` or `null`; new in this feature (FR-023) | worked from the consumers below; none without any (research R15, R16) |
| Module reserve, % | effective for the panel (003/FR-005) | 20 |
| Separate RCD mode | effective, `'rcbo'` or `'mcbRcd'` | `'rcbo'` |
| Line grouping, `useGroupRcds` | effective, boolean; new in this feature (FR-021) | `false` |
| Max lines per group RCD | effective, whole ≥ 1 | 4 |
| Neutral break | effective, boolean | `false` |
| Selective feeder RCD | effective for the parent panel, boolean | `false` |
| Consumer load type `phases` | copy, text | `'1ф'` |
| Consumer load type `rcdType` | copy, text | `'A'` |
| Consumer load type `ratedPowerKw`, `demandFactor` | copy, numbers | 0, 1 |
| Consumer zone `rcdRequired`, `separateRcd` | copy, booleans | `true`, `false` |
| Consumer zone `leakageMa` | copy, number | 30 |
| Panel `incomingDevices[]` with `install` | the panel's copy (003/FR-009), width by the panel's own phases; the copies of the shipped «Реле напруги» and «ОПН» rows, by id, add bar terminals (research R17) | width `null` → 2 (1ф) / 4 (3ф) |
| Device widths | reference table, by pole name | shipped width of that pole count |
| Enclosure sizes | reference table | rows with an empty cell are skipped |

## Line

A consumer directly under a panel, or a sub-panel with a consumer below it (FR-004). A sub-panel with
no consumer below it is no line (FR-024).

| Field | Meaning |
|---|---|
| `nodeId` | the consumer or sub-panel |
| `threePhase` | FR-003, research R5 |
| `loadW` | whole watts of P × Кп; for a sub-panel the sum over every consumer below it |
| `needsGroupRcd` | consumer only: RCD required, no separate RCD and the panel's `useGroupRcds` true |

## Device

One entry per physical device, in this order:
1. the incoming breaker;
2. the marked incoming devices, in copy order;
3. each line's devices, in line order;
4. the group RCDs, by number.

```js
{
  kind: 'incomingBreaker' | 'incomingDevice' | 'breaker' | 'rcbo' | 'rcd' | 'selectiveRcd' | 'groupRcd',
  poles: '1P' | '1P+N' | '2P' | '3P' | '4P' | null,   // null for an incoming device
  modules: number,                                      // its width, research R6
  lineIds: string[],                                    // the lines connected through it (FR-022): a line's own
                                                        //   device [its line]; a group RCD its lines in tree
                                                        //   order; an incoming device []
  name: string | null,                                  // incoming device: its copied name
  groupRcd: { number: number, rcdType: string, leakageMa: number } | null   // kind 'groupRcd' only
}
```

Pole rules:
- **Breaker and RCBO.** 1ф: `1P`, or `1P+N` with neutral break; 3ф: `3P`, or `4P` with neutral break
  (FR-006).
- **RCD and selective RCD.** 1ф: `2P`; 3ф: `4P` (FR-007).
- **Group RCD.** `4P` if one of its lines is three-phase, else `2P` (FR-009).
- **Incoming breaker.** As a breaker, by the panel's own phases: the supply phases under the service
  entry, the feeding line's phases for a sub-panel (FR-010).

## Panel result

```js
{
  devices: Device[],
  phases: 1 | 3,                    // the panel's own phases (FR-010); shown by its «Фазність вводу»
  occupiedModules: number,          // FR-011
  requiredModules: number,          // FR-012, research R7
  enclosure: { rowModularity: number, rowCount: number } | null,   // FR-013
  accessories: {
    enclosure: 1,
    groupNeutralBars: number[],     // terminals of each, by group RCD number
    commonNeutralBar: number,       // terminals
    peBar: number,                  // terminals
    cableGlands: number,
    blankingPlates: number | null   // null when the enclosure is null
  }
}
```

## Line result

```js
{
  groupRcd: { number: number, rcdType: string, leakageMa: number } | null,
  phase: ['L1'] | ['L2'] | ['L3'] | ['L1', 'L2', 'L3'] | null    // null with a single-phase supply
}
```

## Project results

What the tree store's `results` holds:

```js
{
  panels: { [panelId]: PanelResult },   // every panel with a consumer below it (FR-024)
  lines:  { [nodeId]: LineResult }     // every consumer and sub-panel that is a line of a panel
}
```

A consumer directly under the entry is no line of a panel. It has no line result, and its fields stay
empty.

Next to it, the store's `calculation` holds the value each calculated field gets now,
`{ [nodeId]: { [field]: value | null } }` (`autoValues`), in the shapes of the table below.

## The `calculated` entries of a node

Each panel and consumer keeps its calculated fields in `calculated`, and the file stores them as they
are (research R1, R2):

```js
// enclosure, groupRcd, phase
{ value, fixed: boolean } | null
// deviceComposition, accessoryQuantities: fixed row by row
{ value, fixed: boolean, own?: { [row: string]: number | null } } | null
```

- `fixed: false` — the calculation's value; each change that moves it writes the new one (FR-019).
- `fixed: true` — fixed by hand or with «Зафіксувати»; nothing changes it by itself.
- `own` — the rows of a list fixed by hand, by row name; the other rows follow the calculation, and
  `value` stays the calculation's. A composition row is named by its device: kind, pole count, incoming
  device name and group RCD setting. `own` at 0 removes a row the calculation gives; `own` of a device
  it does not give adds a row. An accessory row is named by its path in the quantities, such as `peBar`
  or `groupNeutralBars.0`. An entry with `fixed: true` and no `own` fixes every row it holds.

| Node | Key | `value` |
|---|---|---|
| panel | `enclosure` | `{ rowModularity, rowCount }` or `null` |
| panel | `deviceComposition` | rows `{ kind, poles, name, groupRcd: { rcdType, leakageMa } \| null, quantity }`, one per device as named above, or `null` |
| panel | `accessoryQuantities` | the `accessories` object above, or `null` |
| panel | `groupRcd`, `phase` | its line result when it is a sub-panel, else `null` |
| consumer | `groupRcd`, `phase` | its line result, or `null` |

`null` stays valid for every key, as a new node and every file written before this feature have it;
it is filled from the calculation on load and on save (research R2). `schemaVersion` stays 1.
