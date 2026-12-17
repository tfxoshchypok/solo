# Quickstart: Panel Calculation

Manual checks in the running application, then the automated coverage.

## Prerequisites

- `npm install`, then `npm run neu:dev` from the repository root.
- A new project («Новий»), with the shipped reference tables.

Build this tree for the scenarios:

| Node | Kind | Load type | Zone |
|---|---|---|---|
| Ввід | entry | | |
| Будинок | panel under Ввід, holding panels only | | |
| Квартира | panel under Будинок | | |
| Розетки кухні | consumer | Розетки кухні (робоча зона) | Кухня |
| Розетки кімнат | consumer | Розетки житлових кімнат | Суха житлова |
| Освітлення | consumer | Освітлення загальне | Суха житлова |
| Ванна | consumer | Розетки житлових кімнат | Волога (санвузли) |
| Бойлер | consumer | Проточний водонагрівач | Кухня |
| Гараж | panel under Будинок | | |
| Розетки гаража | consumer under Гараж | Розетки житлових кімнат | Вулиця під навісом / гараж |

## Q1 — Devices and enclosure with every property empty (User Story 1)

1. Select «Квартира». Expected:
   - «Корпус» shows an enclosure;
   - «Склад апаратів» lists «Ввідний автомат 1P» and the devices of each line, with no group RCD;
   - every result is worked from the typical values: a single-phase supply, so the water heater's line
     is single-phase too, 20 % reserve, «диф», lines not grouped, no neutral break.
2. On «Ввід» set «Розрив нейтралі» to так. Expected: «Квартира» lists 1P+N breakers, and its enclosure
   follows the extra modules. Ctrl+Z brings the 1P ones back.
3. On «Квартира» mark «Рубильник» «встановлювати». Expected: «Склад апаратів» gains «Рубильник», and the
   enclosure grows if the 2 modules need it.

## Q2 — Group RCDs (User Story 2)

1. On «Ввід» set «Групування ліній під ПЗВ» to так and «Макс. ліній на групове ПЗВ» to 1. Expected:
   «Квартира» shows one group RCD per line that needs one. Each such consumer shows its own
   «ПЗВ n · A 30 мА».
2. Select «Ванна», whose zone «Волога (санвузли)» has its own RCD. Expected: its «Групове ПЗВ» is
   empty, and «Склад апаратів» of «Квартира» lists a «Диф» for it.
3. On «Квартира» set its own «Групування ліній під ПЗВ» to ні. Expected: «Склад апаратів» lists no
   group RCD, every consumer's «Групове ПЗВ» is empty, and each line that had a group RCD gets a «Диф»
   of its own. Ctrl+Z brings the group RCDs back.

## Q3 — Phases (User Story 3)

1. On «Ввід» set «Фазність вводу» to 3ф. Expected:
   - «Бойлер» shows «L1 L2 L3»;
   - every other consumer of «Квартира» shows one of L1, L2, L3;
   - «Гараж», a line of «Будинок», shows a phase as well;
   - «Розетки гаража», under «Гараж», shows the same phase as «Гараж»;
   - «Фазність вводу» of «Гараж» is empty and shows «1ф» with «за споживачами»; those of «Будинок» and
     «Квартира» show «3ф», for «Бойлер» is three-phase.
2. On «Гараж» set «Фазність вводу» to 3ф. Expected:
   - «Гараж» shows «L1 L2 L3», and its «Склад апаратів» lists «Ввідний автомат 3P»;
   - «Склад апаратів» of «Будинок» lists a 3P breaker for it;
   - «Розетки гаража» shows one of L1, L2, L3.

   Ctrl+Z brings the single phase back.
3. Add an empty panel «Альтанка» under «Будинок». Expected: its «Фазність вводу» and «Розрахунок»
   fields are empty, and «Склад апаратів» of «Будинок» does not change. Ctrl+Z removes it.
4. On «Ввід» set «Фазність вводу» back to 1ф. Expected: every «Фаза» is empty, and no panel shows
   «Фазність вводу».

## Q4 — Accessories (User Story 4)

1. Select «Квартира». Expected:
   - «Кількість комплектуючих» lists the enclosure, the N-bars with their terminals, the PE bar, the
     cable glands and the blanking plates;
   - none says «купувати окремо».
2. Mark «PE-шина» «купувати окремо». Expected: its row ends with «· купувати окремо».
3. On «Квартира» mark «Реле напруги» and «ОПН» «встановлювати». Expected, with «Фазність вводу» of
   «Ввід» at 1ф as Q3 step 4 left it: «N-шина загальна» gains 2 terminals and «PE-шина» 1. With 3ф
   «Квартира» is three-phase for «Бойлер», its relay is three single-phase relays, and «N-шина
   загальна» gains 4 (FR-014).

## Q5 — Recalculation and the file

1. In «Довідники» → «Ширина за полюсністю» set «1P» to 2 modules. Back in «Дерево», expected:
   - the enclosure of «Квартира» follows at once;
   - the project is marked as changed: the new enclosure is written into «Квартира» and goes into the file on save.
2. Save, close and reopen the project. Expected: the same results.

## Automated coverage

| Scenario | Tests |
|---|---|
| Q1 | `tests/unit/engine/panelCalculation.test.js` — devices, poles, modules, enclosure, typical values; `tests/component/panelCalculation.test.js` — the inspector's texts |
| Q2 | `panelCalculation.test.js` — grouping, ⌈n ÷ max⌉, numbering, 4P with a three-phase line |
| Q3 | `tests/unit/engine/phaseBalance.test.js` — first pass, improvement, local optimum, starting sums, determinism; `panelCalculation.test.js` — three-phase lines, sub-panel load, group RCD on one phase, three-phase sub-panel sums, a panel's own phases |
| Q4 | `panelCalculation.test.js` — every accessory formula; component — the mark suffix |
| Q5 | `tests/unit/stores/tree.test.js` — results follow edits, undo and table edits, a table edit with no history step; `tests/unit/stores/project.test.js` — a table edit marks the project changed; `tests/unit/services/projectFile.test.js` — the results round trip; `tests/unit/performance/tree500.test.js` — the 500-node fixture in under 500 ms |
