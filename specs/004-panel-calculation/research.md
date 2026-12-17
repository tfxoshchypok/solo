# Research: Panel Calculation

Decisions for `specs/004-panel-calculation/spec.md`. Each entry gives the decision, why, and what else
was weighed. Code references are `file:line` at commit `065b6f8`.

## R1 — The calculation is derived; the values not fixed are written into the tree

Revised after the clarifications of 2026-11-20 and 2026-11-22 (FR-019, FR-020). References in this
entry are at commit `b6cb65b`.

**Decision**: The calculation stays a `computed` of the tree store: `results` from `nodes`, `rootId` and
the reference store's `tables`, and `calculation`, the value each calculated field gets
(`src/modules/tree/stores/tree.js:91-96`). Each panel and consumer keeps its calculated fields in
`node.calculated`, one entry `{ value, fixed }` a field (`data-model.md`). After every change, `check()`
(`src/modules/tree/stores/tree.js:139`) writes the calculation's value into each entry not fixed and
flags each fixed entry the change moved away from; the flagged ones wait in `proposals` for «Прийняти»
or «Залишити».

**Rationale**:
- FR-019 keeps a value the electrician fixed, so the tree has to hold it. FR-020 opens a file with
  every value as saved, nothing calculated again, so the tree holds the automatic values too.
- An edit of the tree writes the automatic values inside `apply()`
  (`src/modules/tree/stores/tree.js:328-340`), in the same undo step as the edit. Undo brings back a
  `nodes` that already holds that state's values.
- An edit of «Довідники» writes them through `writeUpdates()`
  (`src/modules/tree/stores/tree.js:174-182`), with no undo step: the table edit is not in the tree's
  history. The new `nodes` marks the project as changed (`src/stores/project.js:89-97`), since its file
  now holds other values.
- A fixed value is proposed only when a change moves the calculation's value (`checkedValues`,
  `src/modules/tree/stores/tree.js:116`), so a value kept with «Залишити» is not asked about again on
  the next edit.

**Alternatives considered**: Results only in memory, never written into `nodes` — the first decision
of this entry, at `065b6f8`. It cannot keep a fixed value, and a file would open with the values
calculated again, against FR-020.

## R2 — The file holds every calculated value as the project holds it

Revised with R1; references at commit `b6cb65b`.

**Decision**: `snapshot()` (`src/stores/project.js:78-86`) writes `nodes` through `withAutoValues`
(`src/modules/tree/engine/panelCalculation.js:429`), which only fills a calculated field still `null`
with the calculation's value, marked not fixed. On load, `setTree()`
(`src/modules/tree/stores/tree.js:284`) shows every value as saved and calculates only the fields the
file leaves empty; the next change moves the values not fixed (FR-020).

**Rationale**:
- Save, autosave and recovery all write through `snapshot()`, so one change covers all three.
- The services import only `src/schemas/index.js`, so the fill cannot live in `ProjectFileService`.
  The project store already holds both stores.
- A file written before this feature, its `calculated` all `null`, opens with the calculation's values.
- A file whose tables changed since it was saved opens as saved. «Перевірити розрахунок» shows, on
  request, the fixed values the calculation now gives otherwise.

**Schema**:
- Each `calculated` key is `null` or an entry `{ value, fixed }`; the two lists add `own`, the rows
  fixed by hand (`src/schemas/index.js:117-175`, shapes in `data-model.md`).
- `schemaVersion` stays 1, as before any test release.
- `scripts/emit-project-schema.mjs` writes to `specs/004-panel-calculation/contracts/project-file.schema.json`.
  The drift test `tests/unit/contracts/projectSchema.test.js` follows that path.

**Alternatives considered**:
- Writing only display strings — rejected: a fixed value is compared with the calculation's, so the
  file holds the values themselves.
- Writing the device list with each device's lines — rejected: the composition is fixed row by row,
  device, pole count and quantity (FR-019). Each device's lines stay in `results`, in memory.

## R3 — Where the code lives

**Decision**: There are three new files in the tree module, all pure, with no Vue and no Pinia:
- `engine/panelCalculation.js` — `calculateProject` and the overlay of R2;
- `engine/phaseBalance.js` — the phase split of R8;
- `config/calculation.js` — the typical values, the device and accessory labels, and the shipped
  widths fallback.

The texts the inspector shows come from `engine/calculationText.js`.

**Rationale**:
- The calculation reads tree data, so it belongs to `modules/tree/`, as `panelProperties.js` did in 003.
- The phase split is a method of its own with its own rules and tests, so it gets its own file.
- `treeOps.js` already holds about 450 lines.

**Alternatives considered**: A new `modules/calculation/` module — rejected. It would import the tree
data shapes and the reference store and add a route for nothing.

## R4 — Effective inputs and typical values

**Decision**:
- **Project values for a panel.** Each is `effectiveProperty(nodes, rootId, panelId, key)`
  (`src/modules/tree/engine/panelProperties.js:89-92`), then the typical value of
  `config/calculation.js` when that is `null`. `supplyPhases` is read from the root, since a panel has
  no own value for it.
- **Consumer values.** A copied load type or zone value that is `null` takes its typical value.
- **Storage.** Nothing is stored.

**Rationale**: FR-002 replaces an empty input in the calculation while the stored input stays empty.
The values are those of the spec's *Typical Values* table.

**Note**: «Уставка витоку» takes 30 mA only where an RCD is needed. Where none is needed, the leakage is
never read.

## R5 — The phase count of a line

**Decision**:
- **Panel fed single-phase.** Every line of a panel whose own phases are one is single-phase (R13).
- **Panel fed three-phase, consumer.** A consumer is three-phase when its copied `phases`, trimmed,
  equals `'3ф'`.
- **Panel fed three-phase, sub-panel.** A sub-panel's line is three-phase when the sub-panel's own
  phases are three (R15).

**Rationale**: This is FR-003 and the 2026-10-27 and 2026-11-07 clarifications. Text cells are stored
trimmed (`parseTextCell`), so trimming changes nothing for edited values. It only keeps a hand-typed
space from turning a line single-phase.

## R6 — Device widths

**Decision**: A device with a pole count takes the `widthModules` of the device widths row whose name
reads as that pole count. The names are compared with `nameKey`, the uniqueness rule of the tables:
trimmed and lower-cased.
- **No such row.** The width of the pole count in the shipped tables applies. They are imported from
  `src/data/referenceTables.builtin.json`.
- **Incoming devices.** An incoming device takes `width1ph` or `width3ph` of the panel's copy by the
  panel's own phases (R13). When that is `null`, it counts 2 modules for 1ф and 4 for 3ф.

**Rationale**: This is FR-011 and the spec's assumption *A missing device width uses the shipped one*.
A user can rename or delete «1P+N» in «Довідники», so the lookup must survive it.

## R7 — Required modules without floating-point error

**Decision**: The required modules are `Math.ceil(occupied × (100 + reserve) / 100 − 1e-9)`.

**Rationale**:
- `50 × 1.1` is `55.00000000000001` in floating point, so a plain `Math.ceil` would ask for 56 modules
  and may choose a larger enclosure. (`20 × 1.2` happens to be exact.)
- The reserve may be a decimal such as 12.5 (`ProjectPropertySchemas`).
- The epsilon is far below any real fraction of a module.

**Alternatives considered**: Integer arithmetic on the reserve × 10 — rejected, because the reserve has
no fixed number of decimals.

## R8 — The phase split

**Decision**: The single-phase lines of a panel whose own phases are three (R13) are spread as an
electrician spreads them on paper (FR-016). A panel fed single-phase has no split to make (R14).
- **Loads.** Each load is `round(P × Кп × 1000)` in whole watts. A three-phase consumer adds the same
  to every phase, so it cannot change a difference and is left out of the numbers.
- **Items.** Each single-phase line is one item. The lines under one 2P group RCD are one item, with
  the sum of their loads, and all of them take its phase. Lines under a 4P group RCD stay items of
  their own.
- **Three-phase sub-panels.** Their own split is worked first. Their sums on L1, L2 and L3 are the
  starting sums of the parent's split, and are fixed there.
- **First pass.** Items largest first, ties in tree order, each onto the phase with the smallest sum at
  that moment; of equal sums, the lowest phase.
- **Improvement.** While one exists, the move of one item to another phase or the swap of two items on
  different phases that lowers the spread — the largest minus the smallest phase sum — the most is
  made. Moves are looked at before swaps, each in item order, and of equal results the first wins.
  Each step lowers the spread by at least 1 W, so it ends.
- **Order of panels.** A three-phase sub-panel is split before its parent, since its sums go up; a
  single-phase sub-panel's lines take its phase after the parent's split, since its phase comes down
  (R14).
- **Determinism.** Every choice has a fixed order, so the same inputs give the same phases.

**Rationale**:
- This is the method the electrician agent describes (2026-11-07): from the largest line to the
  smallest, each onto the lightest phase, then one or two moves if the spread shows; sums of kW, not
  breaker ratings. Practice: [cs-cs.net — distributing a three-phase panel](https://cs-cs.net/sh380-dif)
  («добиваясь, чтобы суммы киловатт по каждой фазе были равны»).
- No Ukrainian norm sets a phase imbalance for a dwelling. The one figure, ДБН В.2.5-23:2025 p. 7.30
  (30 % in currents within one panel), covers the lighting of public and administrative buildings.
- P × Кп is an estimate: one 2.2 kW kettle on a 600 W socket line is already 1.6 kW off. A split
  exact to the watt buys the electrician nothing.
- **2P group RCD.** It is a single-phase device, so its lines must share one phase: «они должны быть и
  на одной фазе, потому что УЗО — прибор однофазный» ([cs-cs.net](https://cs-cs.net/sh380-dif)).
  Split one by one, they could land on three phases, and that panel cannot be built.
- **Three-phase sub-panel.** Its phases are not loaded evenly: a bathhouse board with a 6 kW stove
  (3ф), a 2 kW boiler and 0.6 kW of sockets carries L1 4.0, L2 2.6, L3 2.0 kW. Taken as equal thirds,
  the parent would put its own boiler on L1 too. The supply carries each phase's sum. Physics, per the
  electrician agent.

**Alternatives considered**:
- **The exact smallest difference by branch-and-bound**, with a budget of 2 000 000 branches, as this
  entry first had it. Measured on 3540 random panels of 2–60 lines built from the shipped load types,
  163 did not finish within the budget even with a stop at the smallest difference arithmetic allows;
  1142 did not when P and Кп were edited. Past the budget the result is not the smallest either, and
  without it the window would freeze.
- **The exact search with a tolerance of 100 W.** All shipped-type panels finished, 31 of 3540 with
  edited values still did not.
- **Complete Karmarkar–Karp, a dynamic programme over phase sums.** No better at proving the smallest
  difference on those panels; the programme needs about 10⁸ states at watt resolution.

## R9 — Group RCDs: grouping and numbering

**Decision**: Only when the panel's effective `useGroupRcds` is true (FR-009, FR-021). The lines that
need a group RCD (FR-005, third row) are then taken in tree order.
- **Groups.** They are grouped by `(rcdType, leakageMa)` after typical values. Groups come in the order
  of their first line.
- **RCDs within a group.** Each group is cut into RCDs of at most `maxLinesPerGroupRcd` lines, in order.
- **Numbering.** The RCDs are numbered 1, 2, … across the panel in that order.
- **Poles.** An RCD is 4P when one of its lines is three-phase, and 2P otherwise.
- **Lines of an RCD.** Each group RCD device lists its lines in tree order in `lineIds` (FR-022).
- **Shown result.** A line shows its RCD as «ПЗВ <number> · <type> <leakage> мА».

**Rationale**: This is FR-009 and criteria 4 and 5. Group order by first line keeps the numbers stable
when a line is added at the end.

## R10 — How the results read

Revised with R1; references at commit `b6cb65b`, under `src/modules/tree/`.

**Decision**: The calculated fields sit in the inspector's «Розрахунок» tab, and each one is edited
in place. A field's label carries the tag «розрахунок» while nothing in it is fixed, and
«≠ розрахунок» when a fixed value or a fixed row differs from the calculation's
(`components/NodeInspector.vue:641-650`).

| Field | Control | Reads |
|---|---|---|
| Корпус | `NSelect` of the rows of «Типорозміри корпусів» (`components/CalculatedValueEditor.vue:100-108`) | `13 × 2`; «не підібрано» when no enclosure fits |
| Склад апаратів | a grid «Апарат \| Полюсність \| Кількість», rows added and removed by hand (`components/DeviceCompositionTable.vue:91-163`) | one row per device and pole count — `Автомат 1P`, `Групове ПЗВ 2P · A 30 мА`, `Реле напруги` with a quantity; a row that follows the calculation is greyed |
| Кількість комплектуючих | one `NInputNumber` a row between its label and unit (`components/NodeInspector.vue:661-693`) | a row per accessory, as `accessoryItems` gives it (`engine/calculationText.js:105`); no group RCD N-bar row in a panel without group RCDs; the blanking plates empty, with the unit «(корпус не підібрано)», when no enclosure fits; `· купувати окремо` after the unit when its mark is set |
| Групове ПЗВ | `NSelect` of the panel's group RCDs and «без» | `ПЗВ 2 · A 30 мА` |
| Фаза | `NSelect` | `L1`, `L2`, `L3` or `L1 L2 L3`; empty with a single-phase supply |

A fixed value has a «Скинути до розрахунку» button beside it; each fixed row of a list has its own.

**Rationale**:
- FR-019 fixes a value by choosing it by hand, with the same fields the proposals window uses for the
  calculation's value, so each field is a control.
- The composition is fixed row by row (FR-019), so a breaker and the RCD of the same line are two rows,
  each with its own quantity.
- The «Корпус» accessory is the enclosure itself, counted once, «завжди» (source document line 116).
  It has no mark.
- **Empty quantities** (electrician agent, 2026-11-15). A row of zero group RCD N-bars is left out:
  nobody writes a zero on a purchase list. The blanking plates row stays when no enclosure fits, with a
  dash and the reason: the electrician still needs plates for the enclosure chosen by hand, and a
  hidden row is forgotten, leaving open gaps in the cover.

**Alternatives considered**: Disabled text fields, `NInput` of `type="textarea"` for the two lists —
the first decision of this entry, at `065b6f8`. A value could not be fixed in them.

## R11 — Performance

**Decision**: The whole project is calculated again on every change. A unit test calculates the
500-node fixture, after setting its supply to three-phase, in under 500 ms.

**Rationale**:
- SC-002 allows 0.5 s.
- The fixture has 30 panels and 469 consumers, about 16 lines a panel.
- Each panel costs a few array passes and one phase split. A cache per panel would add identity rules
  for children, the root's properties and the tables, and saves nothing measurable at this size.

**Alternatives considered**: A cache per panel keyed by node identity — kept in reserve should the
test show a need.

## R12 — Tests that change

These existing tests pin `calculated` to `null` and move to the widened shapes:
- **`tests/unit/schemas.test.js:500-509`.** The panel and consumer `calculated` now accept `null` or a
  result.
- **`tests/unit/services/projectFile.test.js:383-434`.** A round trip keeps a result as written.
- **`tests/unit/contracts/projectSchema.test.js`.** It reads the 004 JSON schema.

Fixtures and `treeOps` tests keep `null` for a new node, since a new node is created before anything
is calculated.

## R13 — The phases a sub-panel's own devices use

**Decision**: A panel's own phases are the supply phases for a panel under the service entry, and the
phases of its feeding line for a sub-panel (R15). The incoming breaker's poles and the width of each
marked incoming device follow them (FR-010, FR-011).

**Rationale**: An incoming device is chosen by the actual circuit that supplies its board. A
single-phase board has a single-phase input (phase and neutral), and a single-phase board cannot feed
three-phase circuits. That matches R5: a sub-panel with a three-phase line is fed three-phase.

**Sources**:
- [VIOX Electric — main switch of a distribution board](https://viox.com/ru/main-switch-distribution-board/)
  — pole configuration chosen by the actual line and neutral scheme.
- [Wiring guide for 1-phase and 3-phase distribution boards](https://www.mfgrobots.com/Article/mfg/it/23690.html)
  — a three-phase board can supply single phase; a single-phase unit cannot feed three-phase circuits.
- [Single-phase distribution board wiring](https://www.mfgrobots.com/Article/mfg/it/23480.html) — the
  line and neutral of a single-phase board go to its double-pole incomer.

**Alternatives considered**: The project's supply phases for every panel, as the first spec draft had
it. That gives a single-phase sub-panel a 3P or 4P incoming breaker, which no such board has.

## R14 — The phases of a single-phase sub-panel's lines

**Decision**: With a three-phase supply, every line of a sub-panel fed by a single-phase line takes the
phase of that feeding line. This holds through any depth: a sub-panel under it is single-phase too
(R5), and its lines take the same phase. Only panels whose own phases are three run the split of R8.

**Rationale**:
- A single-phase board has one phase conductor and the neutral at its input (R13), so every circuit it
  feeds is on that phase. Spreading its lines over L1, L2 and L3 would describe wiring that cannot
  exist.
- The sub-panel's whole load is already placed in its parent's split as one line, the sum of P × Кп of
  every consumer below it (FR-016). Its lines add nothing more to the parent's balance.
- The phases are worked top-down: a single-phase sub-panel's lines need the phase its parent gave its
  feeding line.

**Sources**: those of R13 — a single-phase board's line and neutral go to its double-pole incomer, and
a single-phase board cannot feed three-phase circuits.

**Alternatives considered**: The split of R8 inside every panel, as FR-016 first read. It shows a
garage board fed from L2 with sockets on L1 and L3.

## R15 — A panel's own phases

**Decision**: A panel's phases are what reaches it, set by the user as its own «Фазність вводу»
(FR-023), with a default worked from the consumers below it while it is empty.
- **Rule.** For a panel whose parent is fed three-phase — a three-phase supply for a panel under the
  entry, a panel of three phases for a sub-panel:
  - own value 3ф → three phases; own value 1ф → one;
  - empty → three when one of its lines needs three phases, one otherwise. A consumer needs three
    phases when its `phases` reads `'3ф'`. A sub-panel needs them when its own value is 3ф, or is
    empty and one of its lines needs them. Below a sub-panel this is the rule of 2026-10-27, now the
    default only.
  - no consumer below it → no phases at all (R16).
- **Parent fed single-phase.** The panel has one phase whatever its own value (R13), and the field is
  not shown. The stored value is kept and counts again once the parent is fed three-phase.
- **Own 1ф over a «3ф» consumer.** The own value wins and the consumer's line is single-phase, as it is
  under a single-phase supply (FR-003). The field then shows what the calculation uses.
- **Single-phase panel under the entry.** No panel feeds it, so no split names its phase. Its lines'
  phases stay empty, as under a single-phase supply (FR-016, FR-017).
- **Storage.** A panel field `feedPhases`, `1 | 3 | null`, beside `overrides`. A new panel has `null`.
  It is not an override of the project's «Фазність вводу»: its default comes from the consumers below,
  not from the project. `schemaVersion` stays 1.
- **Edit.** `setPanelFeedPhases(nodes, panelId, value)` in `panelProperties.js`, beside
  `setPanelOverride`, through the tree store's `apply()`, so it is an undo step like any property edit.
- **Field.** On a panel whose parent is fed three-phase, «Фазність вводу» is a choice 1ф / 3ф in
  «Властивості щитка», above the overridable properties. Empty, it shows the calculated phases in grey
  with the tag «за споживачами», the way 003 shows an inherited value with «з проекту», and nothing
  while the panel has no consumer below it; set, it shows «Скинути».

**Rationale**:
- The tree cannot tell a three-core feed from a five-core one: a garage of single-phase sockets may be
  fed either way, and five-core feeds to a garage, a workshop or a floor board are common in cottages.
  The electrician decides it from the cable and the feeding breaker.
- A consumer reading «3ф» below a sub-panel already settles its phases: a three-phase appliance, such
  as a 12 kW boiler made for 400 V only, cannot run from one phase. So the default needs no input
  where the tree is clear.
- The electrician enters a sub-panel and its consumers first and decides its feed once the load is
  known. An empty value is the normal state at the start of a three-phase project, and the default
  keeps every panel calculated meanwhile.

**Sources**:
- [qna.habr.com — a garage fed three-phase with only single-phase loads](https://qna.habr.com/q/617367)
  (practice).
- [vencon.ua — Tenko Економ 12 kW electric boiler, 400 V only](https://vencon.ua/products/elektricheskij-kotel-tenko-ekonom-12-kvt-380v)
  (manufacturer data).
- ДБН В.2.5-23:2025 sets no rule for how a dwelling's sub-panel is fed; p. 6.1.11 asks for a
  three-phase input only above 10 kW at the dwelling's own entry.

**Alternatives considered**:
- **1ф until set.** A sub-panel with a 400 V boiler would show it single-phase with a 1P breaker, and
  put its 12 kW on one phase of the parent.
- **Nothing calculated until set.** The parent's feeding breaker (1 or 3 modules), selective RCD (2P or
  4P) and phase split depend on the sub-panel's phases, so every panel above would stay empty, silently,
  at the start of every three-phase project.
- **`supplyPhases` made overridable in `overrides`.** Its inherited value would read the project's
  phases, while the default comes from the consumers below.
- **The supply's phases as the default under the entry.** A panel under a three-phase entry may be fed
  one phase, as a garden house's board is; the user chose one rule for every panel (2026-11-07).

## R16 — A panel with no consumer below it

**Decision**: A panel with no consumer below it, at any depth, gets no panel result and is no line of
its parent (FR-004, FR-024).
- **Its own result.** No entry in `results.panels`: no device, no enclosure, no accessory, and no
  phases. Its «Розрахунок» fields stay empty, and its file `calculated` values stay `null`.
- **Its parent.** No breaker, selective RCD, N-bar or PE terminal, cable gland or phase for it, and no
  entry in `results.lines`. A sub-panel that holds only such panels is itself such a panel.
- **Own «Фазність вводу».** Kept as set; it counts once a consumer comes below the panel.

**Rationale**: The user's decision of 2026-11-07: such a panel gets devices only by hand, in the panel
editor of the next feature, and its parent ignores it. It also settles its phases, which nothing below
it could give (R15).

**Alternatives considered**: An incoming breaker of one phase for an empty panel, as the earlier edge
case had it, and a breaker of one phase for it in its parent — rejected by the user.

## R17 — The terminals of the incoming devices

**Decision**: A marked incoming device adds terminals to the bars of its panel (FR-014):

| Device | Common N-bar | PE bar |
|---|---|---|
| Реле напруги | 1 in a panel whose own phases are one, 3 in one whose are three | 0 |
| ОПН | 1 | 1 |
| Рубильник, and any device the user added | 0 | 0 |

- **Which copy.** A copy counts by the id of the shipped row it was copied from, kept in every panel's
  copy (003/FR-009), so a row renamed in «Довідники», such as «Реле напруги ZUBR», keeps its
  terminals. The two ids live in `config/calculation.js`.
- **Where PEN is split.** In the meter box, outside the tree (clarification 2026-11-19). Every panel
  receives N and PE apart, so the PE bar's «plus 1» is the incoming PE conductor and no panel adds the
  terminals of a split.

**Rationale**:
- **Relay.** The neutral feeds its measuring input and goes to it from the N-bar: «N подається на клему
  1 з нульового клемника» ([ZUBR D25–63t manual](https://s4.electro-market.com.ua/content/instructions/zubr_d25-63t_ua_vt43_1901032.pdf));
  the neutral does not pass through the relay to the load.
- **Three single-phase relays in a three-phase panel.** A house fed three-phase usually gets one relay
  a phase, so a dip on one phase does not switch the whole house off; the mode is sold as a feature
  ([DigiTOP Vp-3F40A](https://vencon.ua/ua/products/digitop-vp-3f40a): «можно использовать как
  трехфазное реле или как три отдельных однофазных»). A spare terminal costs nothing; a missing one puts
  two conductors into one terminal. Electrician agent, as a practitioner.
- **SPD.** A 1+1 or 3+1 device for TN-S protects «L-N/N-PE/L-PE» and is wired to N and PE
  ([ABB OVR T2 1N 40-275 P QS](https://library.e.abb.com/public/9bfc7a4d349a471785257e15003f6a4e/2CTC432219D0201_OVR%20T2%201N%2040-275%20P%20QS.pdf),
  [ABB OVR T2 3N 40-275 P QS](https://dpstar.com.my/wp-content/uploads/2023/10/ABB-OVR-T2-3N-40-275-P-QS-40KA-3PN-SURGE-PROTECTIVE-DEVICE_DpstarGroup.pdf)),
  with short conductors («D1 + D2 ≤ 50 cm»), so both come from the bars.
- **Main switch.** A 2P or 4P one switches the neutral through its own pole; a 1P or 3P one carries no
  neutral. Either way it takes no bar terminal.
- **Not table columns.** The numbers follow from each device's wiring, not from the installation, so
  the incoming devices table keeps the source document's columns.

**Alternatives considered**:
- **Terminal columns in «Ввідні апарати».** Rejected: nothing per installation to edit, and the
  reference tables and every panel's copy would change for it.
- **By name.** Rejected: a renamed row, such as «Реле напруги ZUBR», would lose its terminals.
- **One three-phase relay, 1 N terminal.** Rejected for the reason above; it is the rarer fit.
- **A panel mark «Поділ PEN у цьому щитку»**, adding the PEN, the jumper to the N-bar and the earth
  electrode conductor to the PE bar. Rejected: the user's electrician splits PEN in the meter box,
  which is outside the tree.
