# Implementation Plan: Panel Calculation

**Branch**: `004-panel-calculation` | **Date**: 2026-10-27 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/004-panel-calculation/spec.md`

## Summary

This feature calculates every panel by Part 2 of `docs/Властивості щитка — специфікація.md`. A panel
gets:
- its devices — the incoming breaker, the marked incoming devices, each line's devices, the group RCDs
  when «Групування ліній під ПЗВ» is так — each with the lines connected through it;
- its occupied and required modules, and its enclosure;
- its accessory quantities.

Each line gets its group RCD and, with a three-phase supply, its phase.

**Derived results.** The results are a `computed` of the tree store over the tree and the reference
tables. Nothing is written into the tree, so a recalculation is no undo step and marks nothing as
changed (research R1).

**The file.** It receives the results at save time, in the `calculated` objects feature 003 added.
Their schemas widen from `null` to `null` or a result (R2).

**Empty inputs.** An empty input is read as its typical value. The stored input stays empty (R4).

**The phase split.** It follows the electrician's method: largest first onto the lightest phase, then
moves and swaps while the spread drops (R8).

## Technical Context

**Language/Version**: JavaScript (ES modules), Vue 3.5 single-file components; Node.js ≥ 22.13.0 for
tooling

**Primary Dependencies**: Unchanged from feature 003: `@neutralinojs/lib` 6.9.0, `vue` 3.5.42,
`pinia` 4.0.3, `vue-router` 5.3.1, `naive-ui` 2.45.3, `valibot` 1.4.2, `immer` 11.1.18, `@vueuse/core`
14.4.0. Nothing is added or removed.

**Storage**:
- **Project files.** `*.eltree.json` at schema version 1. The `calculated` objects now hold results.
- **Reference tables.** Unchanged. The shipped widths come from `src/data/referenceTables.builtin.json`
  when a device width row is missing.

**Testing**: `vitest` 5.0.0 with the `unit` (node) and `component` (happy-dom) projects; `@vue/test-utils`
2.5.0 with real Naive UI providers; `MemoryFs` for file I/O.

**Target Platform**: NeutralinoJS desktop window on Linux, Windows and macOS

**Project Type**: desktop application

**Performance Goals**:
- The 500-node fixture is calculated in under 500 ms with a three-phase supply (SC-002, R11).

**Constraints**:
- **Offline.** Fully offline, as feature 001 requires.
- **No tree writes.** No result is written into `tree.nodes` (R1).
- **Pure engine.** The engine files import no Vue, Pinia or service.
- **Format version.** `schemaVersion` stays 1.

**Scale/Scope**:
- **New source files, 4:** `engine/panelCalculation.js`, `engine/phaseBalance.js`,
  `engine/calculationText.js`, `config/calculation.js`.
- **Changed source files, 7:** `schemas/index.js`, `config/properties.js`, `engine/treeOps.js`,
  `stores/tree.js`, `stores/project.js`, `components/NodeInspector.vue`,
  `scripts/emit-project-schema.mjs`.
- **Tests:** about 9 test files, 3 of them new.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Result |
|---|---|---|
| I. Specify Only What Was Asked | The spec passed its compliance check (`checklists/requirements.md`). Principle I governs `spec.md` until this first plan generation and lapses here. | PASS |
| II. Real Cases Only | **No guards for impossible inputs.** The engine has no refusal codes and no checks for inputs no screen can produce: an unknown node kind, a non-numeric P, a negative reserve. Every value it reads comes through the schemas and setters of features 002 and 003. **Reachable defaults only.** Each fallback it does have — typical values (R4), a missing width row (R6), an enclosure that does not fit (FR-013) — answers a state a user can reach through «Довідники» or an empty property. | PASS |
| III. Silent by Default | **No interruptions.** No dialog, confirmation or message is added. Results update on their own (R1), an empty input takes its typical value silently (R4), and an enclosure that does not fit leaves the field empty with no warning (FR-013). **No false changes.** Recalculation does not mark the project as changed, so it never triggers the unsaved-changes prompt. | PASS |

**Post-design re-check** (after Phase 1):
- **Entities and screen.** The data model and contracts add two input fields and no screen: the
  project property «Групування ліній під ПЗВ» (FR-021) and a panel's own «Фазність вводу» (FR-023,
  research R15). Every result shape maps to a field of feature 003 (FR-018). `occupiedModules` and `requiredModules` are kept in
  memory for the enclosure and blanking plates only, and are not shown.
- **Guards.** The engine contract has no guard clause beyond research R4 and R6.
- **Sub-panel phases.** Research R13 settled them by professional practice, with sources: a panel's
  own phases drive its incoming breaker and incoming device widths. FR-010 and FR-011 were amended to
  match. Research R14 and R15 followed on 2026-11-07: a single-phase sub-panel's lines are on its
  feeding phase, and a panel's phases are its own «Фазність вводу», worked from the consumers below
  it while empty. R16: a panel with no consumer below it gets no result and its parent leaves it out.

PASS.

## Project Structure

### Documentation (this feature)

```text
specs/004-panel-calculation/
├── spec.md                         # /speckit-specify
├── plan.md                         # this file
├── research.md                     # R1–R16
├── data-model.md                   # inputs as read, line, device, panel and line results, file values
├── quickstart.md                   # manual scenarios Q1–Q5, automated coverage map
├── contracts/
│   ├── project-file.md             # the calculated values against feature 003
│   ├── project-file.schema.json    # generated by `npm run schema:emit` during implementation
│   └── services.md                 # config, engine, schema, store and component surfaces
├── checklists/requirements.md
└── tasks.md                        # /speckit-tasks — not created here
```

### Source Code (repository root)

```text
src/
├── schemas/index.js                           # CHANGED  calculated: null or a result, per key
├── stores/project.js                          # CHANGED  snapshot() writes the results (withResults)
└── modules/tree/
    ├── config/calculation.js                  # NEW      typical values, labels, incoming width fallback
    ├── engine/panelCalculation.js             # NEW      calculateProject, withResults
    ├── engine/phaseBalance.js                 # NEW      balancePhases — the electrician's method
    ├── engine/calculationText.js              # NEW      the texts of the «Розрахунок» fields
    ├── stores/tree.js                         # CHANGED  results computed
    └── components/NodeInspector.vue           # CHANGED  «Розрахунок» reads results; two textareas

scripts/emit-project-schema.mjs                # CHANGED  output → specs/004-panel-calculation/contracts/

tests/
├── unit/
│   ├── engine/panelCalculation.test.js        # NEW
│   ├── engine/phaseBalance.test.js            # NEW
│   ├── schemas.test.js, services/projectFile.test.js, contracts/projectSchema.test.js   # CHANGED (R12)
│   ├── stores/tree.test.js                    # CHANGED  results follow edits, undo, table edits
│   └── performance/tree500.test.js            # CHANGED  the fixture calculated in under 500 ms
└── component/
    └── panelCalculation.test.js               # NEW      the inspector's texts
```

`README.md` gains `specs/004-panel-calculation/` and the four new files in «Структура». Its paragraph
«Що редактор не робить» says the editor does not calculate and does not choose breakers. With this
feature it calculates the panel's devices, so the paragraph needs new wording, which is the user's to
give. Breaker ratings stay out of scope (source document line 139).

**Structure Decision**: No new module.
- **Where.** The calculation reads tree data, so it lives in `modules/tree/`, next to
  `panelProperties.js` (R3).
- **Dependencies.** They run one way, as in 003. The tree store reads the reference store, and the
  project store reads the tree store. Nothing in `modules/reference/` imports from the tree.

## Complexity Tracking

No constitution violations to justify.
