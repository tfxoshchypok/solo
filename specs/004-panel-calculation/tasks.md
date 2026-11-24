# Tasks: Panel Calculation

**Date**: 2026-10-28 | **Input**: Design documents from `/specs/004-panel-calculation/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: included and written first. Each phase with tests has three stops:

1. **Outline stop.** Give a short description of the phase's tests — the file and what each checks, with
   no code. Wait for the user.
2. **Red checkpoint.** Write the tests, run the suite and show the failures. Wait for the user's review
   and an explicit go.
3. **Implementation**, ending at the **green checkpoint**.

Every test case is a real one (constitution, Principle II). It is reachable through the app's screens
or a file the app wrote, and it serves the calculation. No test restates a value of
`config/calculation.js`.

**Requirement citations**: tests cite requirements in their `describe` or `it` titles as `004/FR-009`
or `004/SC-001`. A bare `FR-009` still means feature 001.

Format: `- [ ] [TaskID] [P?] [Story?] Description with file path`
`[P]` means the task can run in parallel: it touches a different file and depends on no unfinished
task.

---

## Phase 1: Setup

- [X] T001 Create `src/modules/tree/config/calculation.js` with `TYPICAL`, `INCOMING_WIDTH`,
  `DEVICE_LABELS` and `ACCESSORY_TEXT`, as `contracts/services.md` lists them. The values are those of
  the spec's *Typical Values* and research R6 and R10. The file has no test of its own.

**Checkpoint**: `npx vitest run` is green and `npx eslint .` is clean.

---

## Phase 2: User Story 1 — See a panel's devices and enclosure (Priority: P1) 🎯 MVP

**Goal**: Each panel's «Склад апаратів» and «Корпус» show its devices and enclosure, worked from the
inputs or their typical values. They change at once with any input.

**Independent test**: quickstart Q1; spec User Story 1, scenarios 1–7.

**Depends on**: Phase 1.

### Tests first

- [X] T002 [P] [US1] In the new `tests/unit/engine/panelCalculation.test.js`, write
  `describe('devices (004/FR-001, 004/FR-002, 004/FR-003, 004/FR-004, 004/FR-005, 004/FR-006, 004/FR-007, 004/FR-008, 004/FR-010)')`, built with `tests/fixtures/tree.js` and
  `ReferenceTablesFileService.loadBuiltin()`. All results come from `calculateProject`:
  - **Line device.** A zone with «ПЗВ обов'язкове» = ні gives a breaker. Own RCD with «диф» gives an
    RCBO. Own RCD with «автомат + ПЗВ» gives a breaker and an RCD. RCD required without its own gives a
    breaker alone; its group RCD comes in Phase 3.
  - **Poles.** A single-phase breaker is 1P, or 1P+N with neutral break. A three-phase one is 3P or 4P.
    An RCD is 2P or 4P.
  - **Phase count.**
    - With a three-phase supply, «3ф» is three-phase, while «1ф і 3ф», «1ф або 2ф» and «1ф» are
      single-phase.
    - With a single-phase supply, «3ф» is single-phase.
  - **Sub-panel line.**
    - It gets a breaker, and a selective RCD when the parent's effective «Селективне ПЗВ…» is так.
    - It is three-phase when one of the sub-panel's lines is, also through a sub-sub-panel.
  - **Incoming devices.**
    - The incoming breaker follows the panel's own phases: a single-phase sub-panel in a three-phase
      project gets 1P, or 1P+N with neutral break.
    - Marked incoming devices come in copy order, with their width for the panel's own phases. An
      unmarked one adds nothing.
  - **Own values.** A panel's own neutral break wins over the project's.
  - **New project.** With every property empty, each panel with consumers gets its devices and an
    enclosure. The test does not restate the typical values themselves.
- [X] T003 [P] [US1] In the same file, write `describe('modules and enclosure (004/FR-011, 004/FR-012, 004/FR-013, 004/SC-001)')`:
  - **Occupied modules.** They are the sum of the device widths.
  - **Width lookup.**
    - A device widths row whose «1P» is edited to 2 is used.
    - An incoming device whose copy has an empty width counts 2 modules for 1ф. The user cleared that
      cell in «Ввідні апарати» before adding the panel.
  - **Required modules.** 50 occupied with a 10 % reserve gives 55, not 56 (research R7).
  - **Enclosure.**
    - Required 20, 25 and 30 give 24 × 1, 13 × 2 and 18 × 2 with the shipped sizes.
    - Of equal capacities, the one with fewer rows wins.
    - A size row with an empty cell is skipped.
    - Nothing large enough gives `null`. This is a large house panel of about 40 two-module lines.
- [X] T004 [P] [US1] In `tests/unit/stores/tree.test.js` and `tests/unit/stores/project.test.js`, write
  `describe('results follow the inputs (004/FR-019)')`:
  - **Edits.** `tree.results` follows a `setProjectProperty` of neutral break.
  - **Undo.** `history.undo()` brings the previous results back.
  - **Table edits.**
    - A device widths edit through `useReferenceTablesStore().updateCell` changes the enclosure.
    - It adds no history step and leaves `tree.nodes` the same object.
    - In `project.test.js`, it leaves `isDirty` false.
- [X] T005 [P] [US1] In the new `tests/component/panelCalculation.test.js`, write
  `describe('devices and enclosure in the inspector (004/FR-018)')`:
  - **Texts.** A panel shows the enclosure as «12 × 1» and the device composition as rows such as
    «Ввідний автомат 1P», «Автомат 1P × 3» and «Диф 1P+N × 1» (research R10).
  - **Field type.** «Склад апаратів» is a disabled textarea.
  - **Live update.** With the panel selected, the following change its rows at once:
    - marking «Рубильник» «встановлювати»;
    - setting its own «Розрив нейтралі» to так.

    Ctrl+Z brings the rows back. A change on the entry is not tested this way, because it needs the
    entry selected.
  - **New project (004/SC-003).** With every property empty, «Корпус» and «Склад апаратів» of a panel
    with consumers both show a value.

**Red checkpoint**: run `npx vitest run`. T002–T005 fail. Stop for the user's review.

### Implementation

- [X] T006 [US1] Create `src/modules/tree/engine/panelCalculation.js` with `calculateProject(nodes,
  rootId, tables)`. It covers:
  - effective inputs with typical values (R4);
  - the lines of each panel (FR-004);
  - the phase count (R5);
  - the line, sub-panel and incoming devices with poles (FR-005, FR-006, FR-007, FR-008, FR-010, R13);
  - widths (R6), required modules (R7) and enclosure (FR-013).

  Line results keep `groupRcd` and `phase` `null` until Phases 3 and 4.
- [X] T007 [P] [US1] Create `src/modules/tree/engine/calculationText.js` with `enclosureText` and
  `devicesText` (research R10).
- [X] T008 [US1] In `src/modules/tree/stores/tree.js`, add and export
  `results = computed(() => calculateProject(nodes.value, rootId.value, useReferenceTablesStore().tables))`.
- [X] T009 [US1] In `src/modules/tree/components/NodeInspector.vue`:
  - «Корпус» and «Склад апаратів» read `tree.results.panels[id]` through `calculationText.js`;
  - «Склад апаратів» and «Кількість комплектуючих» become disabled textareas with `autosize`;
  - every calculated field carries `data-calculated-field="<key>"`.

**Green checkpoint**: `npx vitest run` is green, `npx eslint .` is clean and `npm run build` succeeds.
The user runs quickstart Q1.

---

## Phase 3: User Story 2 — Lines distributed over group RCDs (Priority: P2)

**Goal**: «Групування ліній під ПЗВ» decides whether the lines that need an RCD are grouped (FR-021).
Grouped, they are grouped by RCD type and leakage and spread over numbered group RCDs; not grouped,
each gets a device of its own. Each device lists its lines (FR-022), and each consumer shows its group
RCD.

**Independent test**: quickstart Q2; spec User Story 2, scenarios 1–4, and User Story 1, scenario 3.

**Depends on**: Phase 2.

### Tests first

- [X] T010 [P] [US2] In `tests/unit/engine/panelCalculation.test.js`, write `describe('group RCDs (004/FR-009)')`.
  Every case sets «Групування ліній під ПЗВ» = так:
  - **Grouping.** Lines of type A 30 mA and type F 30 mA never share an RCD, nor do lines of type A
    30 mA and type A 10 mA (criterion 4).
  - **Lines of a group RCD.** A group RCD lists its lines in tree order (FR-022).
  - **Count and order.** Nine lines of one group with a limit of 4 give 3 RCDs holding 4, 4 and 1 in
    tree order (criterion 5).
  - **Numbering.** RCDs are numbered across groups in the order of each group's first line.
  - **Poles.** An RCD holding a three-phase line is 4P, any other 2P.
  - **Modules.** The group RCDs add their widths to the occupied modules.
  - **Leakage.** An empty zone leakage is read as 30 mA.
  - **Limit.** A panel's own «Макс. ліній на групове ПЗВ» wins over the project's.
  - **No group RCD.** A line with its own RCD or with none has `groupRcd` `null`.
- [X] T011 [P] [US2] In `tests/component/panelCalculation.test.js`, write `describe('group RCDs in the inspector (004/FR-009, 004/FR-018)')`,
  in a project with «Групування ліній під ПЗВ» = так:
  - a consumer under a group RCD shows «ПЗВ 2 · A 30 мА»;
  - one with its own RCD shows an empty field;
  - the panel's «Склад апаратів» has the row «Групове ПЗВ 2P · A 30 мА × 2».
- [X] T034 [US2] In `tests/unit/engine/panelCalculation.test.js`, write
  `describe('line grouping (004/FR-005, 004/FR-021, 004/FR-022)')` and revise the Phase 2 cases:
  - **Not grouped.** With «Групування ліній під ПЗВ» = ні, a line of FR-005's third row gets an RCBO
    under «диф», and a breaker and an RCD under «автомат + ПЗВ». The panel has no group RCD.
  - **Own value.** A panel's own так wins over the project's ні.
  - **Lines of a device.** A line's own device lists that line; the incoming breaker lists none.
  - **Phase 2 cases.** The `lineDevices` helper (`:34`) reads `lineIds`. The case «gives a line that
    needs a group RCD a breaker of its own» (`:77`) sets «Групування ліній під ПЗВ» = так. Any other
    Phase 2 case that fails only because of the new typical value gets the same.

**Red checkpoint**: run `npx vitest run`. T010, T011 and T034 fail. Stop for the user's review.

### Implementation

- [X] T035 [US2] Add the property «Групування ліній під ПЗВ» and the lines of each device:
  - `useGroupRcds` in `src/modules/tree/config/properties.js`, `kind: 'yesno'`, `overridable: true`,
    after «Виконання окремого ПЗВ»;
  - a nullable boolean beside `neutralBreak` in `src/schemas/index.js` (`:86-87`); `schemaVersion`
    stays 1;
  - `TYPICAL.useGroupRcds = false` in `src/modules/tree/config/calculation.js`;
  - in `src/modules/tree/engine/panelCalculation.js`, a line of FR-005's third row gets the device of
    the second row while `useGroupRcds` is false, and every device carries `lineIds` in place of
    `lineId`, read so in `src/modules/tree/engine/calculationText.js` (`:18-26`).
- [X] T012 [US2] In `src/modules/tree/engine/panelCalculation.js`, add the group RCDs when the panel's
  effective `useGroupRcds` is true: grouping, numbering and poles (research R9), their devices with
  `lineIds` and the lines' `groupRcd`.
- [X] T013 [US2] Add `groupRcdText` and the group RCD rows of `devicesText` to
  `src/modules/tree/engine/calculationText.js`. «Групове ПЗВ» in
  `src/modules/tree/components/NodeInspector.vue` reads `tree.results.lines[id]`.

**Green checkpoint**: `npx vitest run` is green, `npx eslint .` is clean and `npm run build` succeeds.
The user runs quickstart Q2.

---

## Phase 4: User Story 3 — Lines distributed over phases (Priority: P3)

**Goal**: With a three-phase supply, single-phase lines are spread over L1, L2 and L3 by the
electrician's method of FR-016. Three-phase lines are on all three, and each line shows its phase. A
panel's phases are its own «Фазність вводу», worked from the consumers below it while empty, and a
panel with no consumer below it gets nothing (FR-023, FR-024, research R15, R16).

**Independent test**: quickstart Q3; spec User Story 3, scenarios 1–4, and User Story 1, scenarios 8
and 9.

**Depends on**: Phase 2. It does not depend on Phase 3.

### Tests first

- [X] T036 [P] [US3] In `tests/unit/engine/panelCalculation.test.js`, write
  `describe('panel input phases (004/FR-003, 004/FR-010, 004/FR-023, 004/FR-024)')`, with a three-phase
  supply unless a case says otherwise:
  - **Default.** A panel under the entry whose consumers are all single-phase has `phases` 1 while its
    `feedPhases` is empty; one with a «3ф» consumer below it, at any depth, has 3.
  - **Own 3ф.** A sub-panel of single-phase consumers with `feedPhases` 3 has `phases` 3, its incoming
    breaker 3P and the parent's breaker for it 3P.
  - **Own 1ф.** A sub-panel holding a «3ф» consumer, with `feedPhases` 1, has `phases` 1, and that
    consumer's breaker is 1P.
  - **Depth.** A sub-sub-panel with `feedPhases` 3 makes its sub-panel with an empty value three-phase.
    Under a sub-panel with `feedPhases` 1, a sub-sub-panel with 3 is single-phase.
  - **Single-phase supply.** A panel with `feedPhases` 3 is single-phase.
  - **No consumer below.** In a three-phase parent, a panel with no consumer below it has no panel
    result, and the parent has no line, breaker, selective RCD or phase for it; nor for a sub-panel
    holding only such a panel.
  - **Phase 2 and 3 cases.** Any case that fails only because its panel has no consumer, or because a
    panel under a three-phase entry is now single-phase while empty, gets a consumer or
    `feedPhases` 3.
- [X] T037 [P] [US3] In `tests/unit/engine/treeOps.test.js`, `tests/unit/engine/panelProperties.test.js`
  and `tests/unit/stores/tree.test.js`:
  - a new panel has `feedPhases` `null`;
  - `setPanelFeedPhases` sets 3 and resets to `null`;
  - in the store it is one undo step.
- [X] T038 [P] [US3] In `tests/component/panelCalculation.test.js`, write
  `describe('a panel\'s «Фазність вводу» (004/FR-023, 004/FR-024)')`, with a three-phase supply:
  - **Default.** A panel of single-phase consumers shows the field empty, with «1ф» in grey and the tag
    «за споживачами». One holding a «3ф» consumer shows «3ф». One with no consumer shows nothing, and
    its «Розрахунок» fields are empty.
  - **Own value.** Choosing 3ф makes its «Склад апаратів» read «Ввідний автомат 3P». «Скинути» brings
    «Ввідний автомат 1P» back, and so does Ctrl+Z.
  - **Not shown.** With a single-phase supply no panel has the field, nor a sub-panel of a single-phase
    panel.
- [X] T014 [P] [US3] In the new `tests/unit/engine/phaseBalance.test.js`, write `describe('balancePhases (004/FR-016)')`:
  - **First pass.** `[3000, 2000, 2000, 1000, 1000]` gives 3000 | 3000 | 3000. `[600, 600, 600, 600]`
    gives 1200 | 600 | 600. Zero loads are placed.
  - **Improvement.** The kitchen loads `[4810, 2100, 2000, 1400, 1200, 750, 240]` leave a difference of
    1170 after the first pass, and 1070 after the improvement.
  - **Local optimum.** For seeded random sets of the shipped load types' P × Кп (`fast-check`), no
    single move or swap lowers the difference, and it is never above that of the first pass.
  - **Starting sums.** With the sums `[2000, 600, 0]` of a three-phase sub-panel fixed, a 2000 W load
    goes onto L3.
  - **Determinism.** The same loads give the same phases each time.
- [X] T015 [P] [US3] In `tests/unit/engine/panelCalculation.test.js`, write `describe('phases (004/FR-016, 004/FR-017)')`:
  - **Three-phase supply.**
    - A three-phase line gets `['L1', 'L2', 'L3']`.
    - The single-phase lines' phase sums of P × Кп are those of the method, worked by hand.
  - **Group RCD.** With «Групування ліній під ПЗВ» = так, the lines under one 2P group RCD share one
    phase.
  - **Three-phase sub-panel.** Its own sums count on each phase of its parent: a bathhouse board with
    a 6 kW stove (3ф), a boiler and sockets puts the parent's own boiler on L3, not L1.
  - **Loads.**
    - A sub-panel's line is placed by the sum of P × Кп of every consumer below it.
    - An empty P counts 0, and an empty Кп counts 1.
  - **Single-phase sub-panels.** With a three-phase supply, two single-phase sub-panels come out on
    different phases, and every line of each, also through a sub-sub-panel, has its own sub-panel's
    phase (research R14).
  - **Single-phase panel under the entry.** Every phase of its lines is `null` (research R15).
  - **Single-phase supply.** Every phase is `null`.
- [X] T016 [P] [US3] In `tests/component/panelCalculation.test.js`, write `describe('phases in the inspector (004/FR-016, 004/FR-017, 004/FR-018)')`:
  - with a three-phase supply, a consumer shows one of «L1», «L2», «L3», and a three-phase one shows
    «L1 L2 L3»;
  - a sub-panel shows its phase;
  - after switching the supply to 1ф, every «Фаза» is empty.

**Red checkpoint**: run `npx vitest run`. T014–T016 and T036–T038 fail. Stop for the user's review.

### Implementation

- [X] T039 [US3] Add the panel's own «Фазність вводу» (research R15):
  - `feedPhases: v.nullable(v.picklist([1, 3]))` in the panel schema of `src/schemas/index.js`;
    `schemaVersion` stays 1;
  - `feedPhases: null` on every new panel in `src/modules/tree/engine/treeOps.js`, and
    `setPanelFeedPhases` in `src/modules/tree/engine/panelProperties.js`, with its action in
    `src/modules/tree/stores/tree.js`;
  - `feedPhases` in `tests/fixtures/tree.js` and `tests/fixtures/tree-500.eltree.json`, then
    `npm run schema:emit`.
- [X] T040 [US3] In `src/modules/tree/engine/panelCalculation.js`:
  - work each panel's own phases by FR-010 and research R15 in place of the rule of `phaseCounter`
    (`:33-47`), and add them to the panel result as `phases`;
  - give a panel with no consumer below it no result, and leave it out of its parent's lines
    (FR-004, FR-024, research R16).
- [X] T041 [US3] In `src/modules/tree/components/NodeInspector.vue`, add the panel's «Фазність вводу»
  of `contracts/services.md`; a panel with no result shows its «Розрахунок» fields empty.
- [X] T017 [US3] Create `src/modules/tree/engine/phaseBalance.js` with `balancePhases(loads, start)`:
  the electrician's method of research R8.
- [X] T018 [US3] In `src/modules/tree/engine/panelCalculation.js`, add the phases (FR-016, FR-017):
  - the items in whole watts: single-phase lines, and the lines under one 2P group RCD as one;
  - three-phase sub-panels split first, their sums the starting sums of the parent's split;
  - `balancePhases` in a panel fed three-phase, and the feeding line's phase in a panel fed
    single-phase (research R14).
- [X] T019 [US3] Add `phaseText` to `src/modules/tree/engine/calculationText.js`. «Фаза» in
  `src/modules/tree/components/NodeInspector.vue` reads `tree.results.lines[id]`.

**Green checkpoint**: `npx vitest run` is green, `npx eslint .` is clean and `npm run build` succeeds.
The user runs quickstart Q3.

---

## Phase 5: User Story 4 — Accessory quantities (Priority: P4)

**Goal**: Each panel shows the quantity of each accessory, together with its «купувати окремо» mark.

**Independent test**: quickstart Q4; spec User Story 4, scenarios 1–3.

**Depends on**: Phases 2 and 3. The N-bars count the group RCDs.

### Tests first

- [X] T020 [P] [US4] In `tests/unit/engine/panelCalculation.test.js`, write `describe('accessories (004/FR-014)')`:
  - **Bars and glands.** Two group RCDs holding 4 and 2 lines, plus 3 lines without, give:
    - N-bars of 5 and 3 terminals;
    - a common N-bar of 6;
    - a PE bar of 10;
    - 10 cable glands.
  - **Sub-panel.** A sub-panel's line counts as a line; a sub-panel with no consumer below it does not
    (FR-024).
  - **Blanking plates.** They are the capacity minus the occupied modules, or `null` when no enclosure
    fits.
- [X] T021 [P] [US4] In `tests/component/panelCalculation.test.js`, write `describe('accessories in the inspector (004/FR-014, 004/FR-015)')`:
  - «Кількість комплектуючих» lists every row;
  - after marking «PE-шина» «купувати окремо», its row ends with «· купувати окремо»;
  - an unmarked row shows its quantity with no suffix.

**Red checkpoint**: run `npx vitest run`. T020–T021 fail. Stop for the user's review.

### Implementation

- [X] T022 [US4] In `src/modules/tree/engine/panelCalculation.js`, add the panel's `accessories`
  (FR-014).
- [X] T023 [US4] Add `accessoriesText` to `src/modules/tree/engine/calculationText.js`. «Кількість
  комплектуючих» in `src/modules/tree/components/NodeInspector.vue` reads it with the panel's
  `buySeparately`.

**Green checkpoint**: `npx vitest run` is green, `npx eslint .` is clean and `npm run build` succeeds.
The user runs quickstart Q4.

### Amendment 2026-11-19: terminals of the incoming devices

**Goal**: A marked «Реле напруги» or «ОПН» adds its terminals to the bars (FR-014, research R17).

- [X] T042 [US4] In `tests/unit/engine/panelCalculation.test.js`, write
  `describe('incoming device terminals (004/FR-014)')`:
  - **Flat panel (US4 scenario 4).** Single-phase, 6 kitchen socket lines under two group RCDs and 3
    lighting lines, «Реле напруги» and «ОПН» marked: common N-bar 8, PE bar 11.
  - **House panel (US4 scenario 5).** Three-phase by its own «Фазність вводу», 20 lighting lines,
    «Реле напруги» and «ОПН» marked: common N-bar 25, PE bar 22.
  - **Which copy.** A relay copy renamed «Реле напруги ZUBR» before the panel was added still counts.
    A marked «Рубильник» or a marked «Перемикач мережа-генератор» the user added counts nothing, and so
    does an unmarked relay.

**Red checkpoint**: run `npx vitest run`. T042 fails. Stop for the user's review.

- [X] T043 [US4] Add `INCOMING_TERMINALS` to `src/modules/tree/config/calculation.js`, as
  `contracts/services.md` lists it.
- [X] T044 [US4] In `src/modules/tree/engine/panelCalculation.js`, add the terminals of the marked
  incoming devices to `commonNeutralBar` and `peBar`, by the panel's own phases.

**Green checkpoint**: `npx vitest run` is green, `npx eslint .` is clean and `npm run build` succeeds.
The user runs quickstart Q4, step 3.

---

## Phase 6: The results in the project file

**Goal**: A saved file holds the results current at save time, and opens again (FR-020).

**Superseded 2026-11-20**: the calculated fields became the electrician's data, kept in each node's
`calculated` (FR-019). The file holds them with no step of its own; the schema widened to text or
`null`. The tasks below were not done as written.

**Independent test**: quickstart Q5 step 2.

**Depends on**: Phases 2–5, since the file holds every result.

### Tests first

- [X] T024 [P] In `tests/unit/engine/panelCalculation.test.js`, write `describe('withResults (004/FR-020)')`:
  - **Filling.** It fills each panel's, sub-panel's and consumer's `calculated` from the results.
  - **Leftovers.** A consumer under the entry keeps `null`.
  - **Argument.** Its argument is left as it was.
- [X] T025 [P] In `tests/unit/schemas.test.js:500-509` (research R12), the panel's and the consumer's
  `calculated` accept `null` and a result of `data-model.md`.
- [X] T026 [P] In `tests/unit/stores/project.test.js` and `tests/unit/services/projectFile.test.js:383-434`:
  - a save writes the current results into every `calculated`;
  - reopening that file succeeds, and `tree.results` equals the saved results.

**Red checkpoint**: run `npx vitest run`. T024–T026 fail. Stop for the user's review.

### Implementation

- [X] T027 Widen `PanelCalculatedSchema` and `ConsumerCalculatedSchema` in `src/schemas/index.js` to
  `null` or the shapes of `data-model.md`.
- [X] T028 Add `withResults(nodes, results)` to `src/modules/tree/engine/panelCalculation.js`.
- [X] T029 In `src/stores/project.js`, make `snapshot()` (`:74`) pass `withResults(tree.nodes,
  tree.results)` to `denormalize`.
- [X] T030 Point `scripts/emit-project-schema.mjs` and `tests/unit/contracts/projectSchema.test.js` at
  `specs/004-panel-calculation/contracts/project-file.schema.json`, then run `npm run schema:emit`.

**Green checkpoint**: `npx vitest run` is green, `npx eslint .` is clean and `npm run build` succeeds.
The user runs quickstart Q5.

---

## Phase 7: Polish and cross-cutting

- [ ] T031 [P] In `tests/unit/performance/tree500.test.js`, set the fixture's supply to three-phase and
  check that `calculateProject` over it ends under 500 ms (004/SC-002).
- [ ] T032 [P] Update `README.md`:
  - **«Структура».** Add the four new files.
  - **Spec links.** Add `specs/004-panel-calculation/`.
  - **«Що редактор не робить».** Propose new wording to the user, and apply it after their approval.
- [ ] T033 Run the final checks: `npx vitest run`, `npx eslint .` and `npm run build`. The user walks
  quickstart Q1–Q5 in `npm run neu:dev`. 004/SC-004 is met when the tests that check the source
  document's criteria are green:
  - criteria 2, 3 and 13 — T002;
  - criteria 6 and 7 — T003;
  - criterion 8 — T004;
  - criteria 4 and 5 — T010;
  - criterion 11 — T015.

---

## Dependencies

```text
Phase 1 Setup
   └─→ Phase 2 US1 (MVP) ─┬─→ Phase 3 US2 ─┐
                          ├─→ Phase 4 US3  ├─→ Phase 5 US4 ─→ Phase 6 File ─→ Phase 7 Polish
                          └────────────────┘
```

- **US2 and US3** both build on US1 and touch different parts of `panelCalculation.js`. They can come
  in either order, but not at once, since they share that file.
- **US4** needs US2's group RCDs.
- **Phase 6** comes after every result exists.

## Parallel examples

- **Phase 2.** T002/T003 (engine tests), T004 (stores) and T005 (component) are four parallel test
  tasks. T007 (texts) can run beside T006.
- **Phase 4.** T014 (`phaseBalance.test.js`) runs beside T015, T016 and T036–T038.
- **Phase 6.** T024, T025 and T026 touch different files.

## Implementation strategy

1. **MVP.** Phases 1–2 show every panel's devices and enclosure, live.
2. **Lines.** Phases 3 and 4 add group RCDs and phases to each line.
3. **Accessories.** Phase 5 completes the panel's composition.
4. **File.** Phase 6 writes everything to the file.
5. **Polish.** Phase 7 adds the 500-node guard and the README.
