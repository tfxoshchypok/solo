# Feature Specification: Panel Calculation

**Feature Branch**: `004-panel-calculation`

**Created**: 2026-10-27

**Status**: Draft

**Input**: User description: "тоді спочатку зробимо фічу розрахунку. в папці має бути док з вимогами
щодо розрахунку" — "пиши spec. основа - документ"

**Source document**: [`docs/Властивості щитка — специфікація.md`](<../../docs/Властивості щитка — специфікація.md>),
Part 2 "Розрахунки" (lines 83–132) and its acceptance criteria (lines 142–156). It is referred to below
as "the source document".

## Overview

Every panel of the project is calculated from what the project already holds: the project properties
and the panel's own values (feature 003), the copied load type and zone of each consumer (feature 002),
the panel's «встановлювати» marks with its copy of the incoming devices (feature 003), and the enclosure
sizes and device widths tables. The calculation gives:

- the panel's devices — the device of each line, the group RCDs when the lines are grouped, and the
  incoming devices — each with the lines connected through it;
- the occupied and required modules, and the enclosure chosen for them;
- the accessory quantities;
- for each line, the group RCD it is connected to and, with a three-phase supply, its phase.

The results fill the calculated fields that feature 003 added and left empty. They follow every change
of what they are calculated from, without any action of the user. An input left empty is replaced by a
typical value, so a new project is calculated from the start.

## Clarifications

### Session 2026-10-27

- Q: Is the manual dragging of a line to another group RCD or another phase (source document lines
  128–132 and criteria 10, 12) part of this feature? → A: No. It comes with the visual panel editor,
  the next feature. This feature distributes lines automatically only.
- Q: The comb busbars are counted per row of the enclosure (source document line 120), which needs to
  know which devices sit in which row. How is that done here? → A: Not here. The comb busbars come with
  the layout of the panel editor.
- Q: A new project has all its properties empty, and some zones have no leakage setting. What does the
  calculation do while an input is empty? → A: It uses a typical value in its place, from the table in
  *Typical Values*, which the user approved.
- Q: A load type's phases is free text: «1ф», «3ф», «1ф або 2ф», «1ф і 3ф». How does the calculation
  read the last two? → A: A line is three-phase only when its phases read exactly «3ф»; every other
  value, the two ambiguous ones included, is single-phase. A user whose appliance is in fact
  three-phase changes the phases in that consumer's copy of the load type to «3ф». With a single-phase
  supply every line is single-phase.
- Q: How many phases has the line that feeds a sub-panel? → A: It follows the sub-panel's lines: it is
  three-phase when at least one line of the sub-panel is three-phase, and single-phase otherwise. A
  single-phase one is put on a phase with a load of the sum of P × Кп of every consumer below it.
- Q: What group RCD do lines of both kinds get, single-phase and three-phase, of one RCD type and
  leakage setting? → A: One with 4P whenever at least one of its lines is three-phase.
- Q: A sub-panel fed by a single-phase line in a three-phase project — by what phases are its incoming
  breaker and incoming device widths chosen? → A: By the phases of the line that feeds it. An incoming
  device is chosen by the actual circuit that supplies its board: a single-phase board has a
  single-phase input and cannot feed three-phase circuits. Settled by professional practice, not asked
  of the user (2026-10-28).

### Session 2026-11-04

- Q: Must the lines that need an RCD always be grouped under group RCDs? → A: No, the user chooses. A
  new project property «Групування ліній під ПЗВ», так / ні, which a panel may override, decides it;
  its typical value is ні. With ні every line that needs an RCD gets a device of its own by
  «Виконання окремого ПЗВ», and the panel has no group RCD. The source document was changed to match.
- Q: How does the result show which lines a device serves? → A: Every device lists the lines connected
  through it: a line's own device that line, a group RCD the lines under it, an incoming device none.

### Session 2026-11-07

- Q: A sub-panel fed by a single-phase line in a three-phase project — over what phases are its own
  lines spread? → A: Over none: every line of it is on the phase of the line that feeds it, through
  any depth of sub-panels. A single-phase board has one phase conductor and the neutral at its input,
  so every circuit it feeds is on that phase (research R14). Settled by professional practice, not
  asked of the user.
- Q: A sub-panel fed by a five-core cable whose consumers are all single-phase is three-phase, yet the
  rule of 2026-10-27 makes it single-phase. Where do a panel's phases come from? → A: From what reaches
  it, which the electrician decides and the tree cannot tell. Every panel fed from a three-phase supply
  or panel, a panel under the service entry among them, gets its own «Фазність вводу» (FR-023). While
  it is empty, the panel's phases come from the consumers below it: three-phase when one of them needs
  three phases, single-phase otherwise, and none while it has no consumer. Calculating nothing until
  the value is set was rejected: the parent's feeding breaker, selective RCD and phase split depend on
  it, so every panel above would stay empty, and at the start of every three-phase project (research
  R15).
- Q: What does a panel with no consumer below it get? → A: Nothing from the calculation: it gets
  devices only by hand, in the panel editor that comes next, and its parent leaves it out of its own
  calculation (FR-024, research R16).
- Q: How are the single-phase lines spread over the phases? → A: As an electrician does it on paper:
  the largest load first, each onto the phase that is lightest at that moment, then single moves of a
  line or swaps of two while they lower the spread (FR-016). A split exact to the watt is not needed:
  no Ukrainian norm sets one for a dwelling, P × Кп is an estimate, and proving the smallest
  difference takes too long on some real panels of 20–60 lines (research R8).
- Q: Can the lines under one group RCD be on different phases, and does a three-phase sub-panel load
  its parent's phases evenly? → A: A 2P group RCD is single-phase, so its lines share one phase and
  are placed as one; a three-phase sub-panel brings its own sums on L1, L2 and L3 into its parent's
  split. Settled by professional practice, not asked of the user (research R8).

### Session 2026-11-20

- Q: Who decides the calculated values? → A: The electrician. A value stays automatic and follows the
  calculation until they fix it, by hand or with «Зафіксувати»; a fixed value is never changed by
  itself: a change that would move it opens a window with the fixed value beside the proposal, in one
  row, and the electrician accepts it, chooses another, or keeps theirs. Values are chosen from what
  they may be, never typed as free text (FR-019). Asked of the user.

### Session 2026-11-19

- Q: Is a meter ever a device of a panel? → A: No. The supplier installs the meter in every case, on
  the pole, the fence or the facade, and it takes no part in the calculation. The tree starts at the
  service entry, the output of the supplier's breaker in the meter box. «Лічильник» is removed from
  the shipped incoming devices of feature 003 and from the source document.
- Q: Where is PEN split into N and PE? → A: In the meter box, outside the tree, as the user's
  electrician does it. Every panel receives N and PE apart, so no panel needs a mark for the split,
  and the PE bar's «plus 1» stays the incoming PE conductor.
- Q: Do the incoming devices take terminals on the bars? → A: A voltage relay takes the neutral for
  its measuring input: one terminal on the common N-bar in a panel whose own phases are one, and three
  in one whose are three, where three single-phase relays are fitted. A surge protective device, 1+1
  or 3+1, takes one on the common N-bar and one on the PE bar. A main switch takes none. The numbers
  follow from each device's wiring, so they are not table columns (FR-014, research R17). Settled by
  professional practice, not asked of the user.
- Q: Cable glands of a flush enclosure, bars or blanking strips that come with the enclosure: are they
  counted? → A: The quantity is shown all the same; the panel's «купувати окремо» mark says whether
  they are bought (003/FR-010, FR-015). Electrician review, 2026-11-15.
- Q: How do the accessory quantities read when there is nothing to count? → A: A panel without group
  RCDs has no row for their N-bars; with no enclosure the blanking plates row reads «— (корпус не
  підібрано)», so the plates are not forgotten (research R10). Electrician review, 2026-11-15.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See a panel's devices and enclosure (Priority: P1)

The user has a kitchen panel with six consumers. Without doing anything more, the panel's properties
show the devices it needs — the incoming breaker, a breaker or an RCBO for each line, the group RCDs
when the lines are grouped —
and the enclosure, chosen from the enclosure sizes table for the modules those devices take plus the
reserve.

**Why this priority**: The device composition and the enclosure are what the source document's
calculation is for; every other result is built on them.

**Independent Test**: In a project with one panel and a few consumers of different zones, read the
device composition and the enclosure, and compare them with the rules of the source document worked by
hand.

**Acceptance Scenarios**:

1. **Given** a consumer whose zone has «ПЗВ обов'язкове» = ні, **When** the panel is calculated,
   **Then** its line gets a breaker.
2. **Given** a consumer whose zone has «ПЗВ обов'язкове» = так and «Окреме ПЗВ» = так, **When** the
   panel's «Виконання окремого ПЗВ» is «диф», **Then** its line gets an RCBO; **When** it is
   «автомат + ПЗВ», **Then** its line gets a breaker and an RCD (criterion 2).
3. **Given** a consumer whose zone has «ПЗВ обов'язкове» = так and «Окреме ПЗВ» = ні, **When** the
   panel's «Групування ліній під ПЗВ» is так, **Then** its line gets a breaker under a group RCD;
   **When** it is ні, **Then** its line gets a device of its own, as in scenario 2.
4. **Given** a single-phase line, **When** «Розрив нейтралі» is ні, **Then** its breaker is 1P;
   **When** it is так, **Then** 1P+N. A three-phase line gets 3P or 4P in the same way.
5. **Given** a panel whose devices need 20, 25 or 30 modules with the reserve, **When** the enclosure is
   chosen from the shipped sizes, **Then** it is 24 × 1, 13 × 2 or 18 × 2 (source document line 110).
6. **Given** a panel with Реле напруги and Рубильник marked «встановлювати» and a single-phase supply,
   **When** it is calculated, **Then** its occupied modules include 2 and 2 for them, from its copy of
   the incoming devices (criterion 13); an unmarked device adds nothing.
7. **Given** a new project, all its properties empty, **When** a panel is calculated, **Then** every
   result is shown, worked from the typical values.
8. **Given** a three-phase supply and a sub-panel whose consumers are all single-phase, **When** its
   «Фазність вводу» is empty, **Then** it is single-phase; **When** it is 3ф, **Then** its incoming
   breaker and its feeding breaker are 3P or 4P (FR-023).
9. **Given** a panel with no consumer below it, **When** it is calculated, **Then** it has no device,
   enclosure or accessory, and its parent has no line, breaker or selective RCD for it (FR-024).

---

### User Story 2 - Lines distributed over group RCDs (Priority: P2)

The project groups its lines under RCDs: «Групування ліній під ПЗВ» is так. Five consumers of the
panel need a group RCD of type A, 30 mA, and the project allows 4 lines per group RCD. The panel gets two such group RCDs; the first four of those lines, in tree order, are under the
first, the fifth under the second. Each consumer shows the group RCD it is under.

**Why this priority**: The group RCDs are devices of the panel and take modules, and the source document
gives the rule for both their number and their lines.

**Independent Test**: In a panel whose lines are grouped, with lines of two RCD types and two leakage
settings, count the group RCDs and read each consumer's group RCD.

**Acceptance Scenarios**:

1. **Given** lines with different RCD types or leakage settings, **When** the panel is calculated,
   **Then** no group RCD holds lines of both (criterion 4).
2. **Given** 9 lines of one type and setting and a limit of 4 lines per group RCD, **When** the panel is
   calculated, **Then** it has ⌈9 ÷ 4⌉ = 3 such group RCDs, holding 4, 4 and 1 lines in tree order
   (criterion 5).
3. **Given** a line with its own RCD or with no RCD required, **When** the panel is calculated, **Then**
   its group RCD field is empty.
4. **Given** «Групування ліній під ПЗВ» = ні, **When** the panel is calculated, **Then** it has no group
   RCD, and every line that needs an RCD gets a device of its own.

---

### User Story 3 - Lines distributed over phases (Priority: P3)

The project has a three-phase supply. The single-phase lines of a panel are spread over L1, L2 and L3
as an electrician spreads them, so that the loads of the three phases, each the sum of P × Кп of its
lines, come out close. A three-phase line is on all three. Each consumer shows its phase.

**Why this priority**: The phase of each line is a result the source document asks for, and it decides
how evenly a three-phase supply is loaded.

**Independent Test**: In a panel of a three-phase project with single-phase lines of known P and Кп,
read each line's phase and compare it with the split worked by hand by the method of FR-016.

**Acceptance Scenarios**:

1. **Given** a three-phase supply, **When** the panel is calculated, **Then** its single-phase lines are
   on L1, L2 and L3 as the method of FR-016 puts them (criterion 11, as FR-016 reads it).
2. **Given** a three-phase line, **When** the panel is calculated, **Then** its phase field shows all
   three phases.
3. **Given** a single-phase supply, **When** the panel is calculated, **Then** no line has a phase.
4. **Given** a three-phase supply and a sub-panel fed by a single-phase line, **When** it is
   calculated, **Then** each of its lines has the phase of that feeding line.
5. **Given** a three-phase panel whose lines are grouped, **When** it is calculated, **Then** the lines
   under one 2P group RCD share one phase.
6. **Given** a three-phase sub-panel whose own split loads L1 more than L3, **When** its parent is
   calculated, **Then** the parent's split counts the sub-panel's sum on each phase, not a third of its
   load on each.

---

### User Story 4 - Accessory quantities (Priority: P4)

The panel's properties show how many of each accessory it needs: the enclosure, the N-bars with their
terminals, the PE bar with its terminals, the cable glands and the blanking plates. Each quantity is
shown whether or not the accessory is marked «купувати окремо», and shows that mark.

**Why this priority**: The quantities complete the panel's composition; they depend on the devices and
the enclosure, so they come last.

**Independent Test**: In a panel with lines under group RCDs and lines without, read every quantity and
compare it with the source document's table worked by hand.

**Acceptance Scenarios**:

1. **Given** a panel with two group RCDs holding 4 and 2 lines and 3 lines without a group RCD,
   **When** it is calculated, **Then** it shows an N-bar for each group RCD with 5 and 3 terminals, a
   common N-bar with 3 + 2 + 1 = 6 terminals, a PE bar with 9 + 1 = 10 terminals and 10 cable glands.
2. **Given** a panel whose enclosure holds 26 modules and whose devices occupy 21, **When** it is
   calculated, **Then** it shows 5 modules of blanking plates.
3. **Given** an accessory not marked «купувати окремо», **When** the quantities are shown, **Then** its
   quantity is shown and its mark is shown cleared (source document line 124).
4. **Given** a single-phase flat panel of 9 lines, 6 of them under two group RCDs, with «Реле напруги»
   and «ОПН» marked «встановлювати», **When** it is calculated, **Then** its common N-bar has
   3 + 2 + 1 + 1 + 1 = 8 terminals and its PE bar 9 + 1 + 1 = 11.
5. **Given** a three-phase house panel of 20 lines without group RCDs, with «Реле напруги» and «ОПН»
   marked, **When** it is calculated, **Then** its common N-bar has 20 + 1 + 3 + 1 = 25 terminals and
   its PE bar 20 + 1 + 1 = 22.

---

### Edge Cases

- **A panel with no consumer below it**: it has no result, and its parent leaves it out (FR-024).
- **No enclosure large enough**: the source document leaves this case out (line 140); the enclosure
  field stays empty, and so does the blanking plates quantity, which needs the enclosure: its row reads
  «— (корпус не підібрано)».
- **An incoming device renamed or added in «Довідники»**: a panel copied from the shipped «Реле
  напруги» or «ОПН» row counts its terminals under any name; a device the user added counts none
  (research R17).
- **A change of reserve, neutral break, separate RCD mode or line grouping on the project**: every
  panel that inherits it is calculated again (criterion 8); a panel with its own value is not affected
  by the project's.
- **A reference table edited in «Довідники»**: a change of the enclosure sizes or device widths reaches
  the results of every panel at once. A change of the incoming devices table does not, because each
  panel calculates from its own copy (003/FR-009).
- **Undo**: undoing an edit brings back the results that belong to the restored inputs.
- **A panel under a single-phase supply or panel**: it is single-phase whatever its own «Фазність
  вводу», which is not shown while its parent is single-phase and is kept for when the parent becomes
  three-phase again.

## Requirements *(mandatory)*

### Functional Requirements

#### Inputs

- **FR-001**: A panel MUST be calculated from: the effective values of the project properties for that
  panel (003/FR-005), «Групування ліній під ПЗВ» of FR-021 among them; the own «Фазність вводу» of
  each sub-panel (FR-023); the copied load type and zone of each of its consumers; its «встановлювати»
  marks and its copy of the incoming devices; and the enclosure sizes and device widths tables.
- **FR-002**: An input that is empty MUST be replaced in the calculation by the typical value of
  *Typical Values*. The stored input stays empty.
- **FR-003**: In a panel whose own phases (FR-010) are one, every line MUST be single-phase. In a panel
  whose own phases are three, a consumer's line MUST be three-phase when its phases read exactly «3ф»,
  and a sub-panel's line when the sub-panel's own phases are three; every other line is single-phase.
- **FR-004**: The lines of a panel MUST be its direct children: each consumer is one line, and each
  sub-panel with at least one consumer below it is one line (source document line 51). A sub-panel
  with no consumer below it is no line (FR-024).
- **FR-021**: The project MUST have the property «Групування ліній під ПЗВ», так / ні, which a panel may
  override with its own value in the same way as the properties of 003/FR-005. Empty, it takes its
  typical value (FR-002).
- **FR-023**: Every panel MUST have its own «Фазність вводу», 1ф / 3ф, empty in a new panel. It is
  shown while the panel's parent is fed three-phase: a three-phase supply for a panel under the service
  entry, a panel whose own phases are three for a sub-panel. The empty field shows, in grey, the phases
  the panel is calculated with (FR-010), and nothing while the panel has no consumer below it.

#### Devices

- **FR-005**: The device of a consumer's line MUST follow the source document's table (lines 89–93):
  - «ПЗВ обов'язкове» = ні: a breaker;
  - «ПЗВ обов'язкове» = так and «Окреме ПЗВ» = так: an RCBO when «Виконання окремого ПЗВ» is «диф», a
    breaker and an RCD when it is «автомат + ПЗВ»;
  - «ПЗВ обов'язкове» = так and «Окреме ПЗВ» = ні: a breaker under a group RCD when the panel's
    «Групування ліній під ПЗВ» is так; otherwise the device of the row above, by «Виконання окремого
    ПЗВ».
- **FR-006**: A breaker or an RCBO MUST have 1P or 1P+N on a single-phase line, and 3P or 4P on a
  three-phase line — the second of each pair when «Розрив нейтралі» is так (source document line 23).
- **FR-007**: An RCD of a line MUST have 2P on a single-phase line and 4P on a three-phase line.
- **FR-008**: The line of a sub-panel MUST get a breaker, and also a selective RCD of type S when the
  parent panel's «Селективне ПЗВ на лінії живлення підщитка» is так (criterion 3). It is under no group
  RCD (source document line 97). Its poles MUST follow its phases (FR-003) as in FR-006 and FR-007.
- **FR-009**: When the panel's «Групування ліній під ПЗВ» is так, the lines that need a group RCD MUST
  be grouped by equal RCD type and leakage setting; when it is ні, the panel MUST have no group RCD.
  A group MUST get ⌈lines ÷ max lines per group RCD⌉ group RCDs, filled in the tree order of the lines,
  each up to the limit before the next. A group RCD MUST have 4P when at least one of its lines is
  three-phase, and 2P otherwise.
- **FR-010**: A panel MUST get an incoming breaker, with its poles by the panel's own phases and «Розрив
  нейтралі» as in FR-006, and every incoming device of its copy that is marked «встановлювати»
  (criterion 13). A panel's own phases MUST be:
  - one, when its parent is fed single-phase: a single-phase supply for a panel under the service
    entry, a panel whose own phases are one for a sub-panel;
  - otherwise its own «Фазність вводу» (FR-023); while that is empty, three when one of its lines needs
    three phases and one otherwise. A consumer needs three phases when its phases read exactly «3ф»; a
    sub-panel with a consumer below it when its own «Фазність вводу» is 3ф, or is empty and one of its
    lines needs three phases.
- **FR-024**: A panel with no consumer below it, at any depth, MUST get no device, enclosure or
  accessory from the calculation, and its own phases stay unset. It gets devices only by hand, with the
  panel editor of the next feature. Its parent MUST leave it out: no line, breaker, selective RCD,
  terminal, cable gland or phase for it (FR-004).
- **FR-022**: Each device of a panel MUST list the lines connected through it: a line's breaker, RCBO,
  RCD or selective RCD that line; a group RCD the lines under it, in tree order; an incoming breaker or
  an incoming device none.

#### Modules and enclosure

- **FR-011**: The occupied modules MUST be the sum of the widths of all the panel's devices: a breaker,
  RCBO or RCD by its pole count from the device widths table; an incoming device by its width in the
  panel's copy for the panel's own phases (FR-010).
- **FR-012**: The required modules MUST be ⌈occupied × (1 + reserve ÷ 100)⌉ (criterion 6).
- **FR-013**: The enclosure MUST be the row of the enclosure sizes table with the smallest capacity —
  row modularity × row count — not below the required modules; of two with equal capacity, the one with
  fewer rows (criterion 7). When no row is large enough, the enclosure MUST stay empty.

#### Accessories

- **FR-014**: A panel MUST show these quantities (source document lines 114–122, the comb busbars
  excepted):
  - enclosure: 1;
  - an N-bar for each group RCD, with as many terminals as lines under it, plus 1;
  - one common N-bar, with as many terminals as lines without a group RCD plus group RCDs, plus 1,
    plus those of the incoming devices marked «встановлювати»: 1 for «Реле напруги» in a panel whose
    own phases (FR-010) are one and 3 in one whose are three, 1 for «ОПН»;
  - one PE bar, with as many terminals as lines, plus 1, plus 1 for a marked «ОПН»;
  - cable glands: lines + 1;
  - blanking plates: the enclosure's capacity − the occupied modules.
- **FR-015**: Each accessory quantity MUST be shown together with the state of the panel's matching
  «купувати окремо» mark, set or cleared (source document line 124).

#### Phases

- **FR-016**: With a three-phase supply, every three-phase line MUST be on all three phases. In a panel
  whose own phases (FR-010) are three, the single-phase lines MUST be put on L1, L2 and L3 by the
  electrician's method (criterion 11):
  - **Items.** Each single-phase line is one item, except that the lines under one 2P group RCD
    (FR-009) are one item together. A three-phase sub-panel's line is no item; its sums on L1, L2 and
    L3 from its own split are on those phases from the start.
  - **First pass.** The items, largest first, each go onto the phase whose sum is the smallest at
    that moment.
  - **Improvement.** Then, while one exists, the single move of an item to another phase or the swap
    of two items on different phases that lowers the difference between the largest and the smallest
    phase sum the most is made.

  The load of a line is P × Кп; a sub-panel's single-phase line has the sum of P × Кп of every
  consumer below it, and a three-phase consumer adds a third of its load to each phase. In a sub-panel
  whose own phases are one, every line MUST be on the phase of the line that feeds that sub-panel. A
  panel under the service entry is no line of any panel, so in one whose own phases are one the phase
  of every line stays empty, as with a single-phase supply (FR-017).
- **FR-017**: With a single-phase supply, the phase of every line MUST stay empty (source document
  line 130: «По фазах (трифазний ввід)»).

#### Results

- **FR-018**: The results MUST be shown in the calculated fields of feature 003: the enclosure, the
  device composition and the accessory quantities of a panel; the group RCD and the phase of a consumer
  and of a sub-panel.
- **FR-019**: A calculated value is automatic until the electrician fixes it. An automatic value
  follows every change of an input of FR-001 at once, with no question. A value is fixed by choosing it
  by hand — an enclosure size of «Типорозміри корпусів», a phase, a group RCD of the line's panel, a
  quantity, a row of the device composition — or with the panel's «Зафіксувати», which fixes its
  enclosure, device composition and accessory quantities and the group RCD and phase of each of its
  lines; «Скинути» makes it automatic again. The device composition and the accessory quantities are
  fixed row by row: a row changed by hand keeps its quantity, the other rows follow the calculation,
  and each fixed row has its own «Скинути». A fixed value MUST
  never change by itself: when a change would give it another value, a window MUST show, per panel and
  one row a point, the fixed value beside the calculation's, the latter chosen with the same fields,
  and fix the choice only on «Прийняти»; «Залишити» keeps the value, marked «≠ розрахунок». A fixed
  phase stays where it is in the split of FR-016. «Перевірити розрахунок» shows the window, on request,
  for every fixed value that differs. The device composition is a table — device, pole count,
  quantity — with rows added and removed; the enclosure and the accessory quantities are worked from the
  calculated devices, not from a fixed composition, so one change opens one window (clarification
  2026-11-20; source document criterion 12).
- **FR-020**: The project keeps every calculated value, and the file holds it: a fixed one marked
  fixed, an automatic one marked not fixed. Opening the file MUST show every value as it was saved,
  with nothing calculated again; only a field the file leaves empty is filled. A change made afterwards
  moves the automatic values it affects (clarification 2026-11-22).

### Key Entities

- **Line**: a consumer or a sub-panel, as a child of a panel. Has a phase count (FR-003), a load of
  P × Кп (for a sub-panel, of every consumer below it), a device (FR-005, FR-008), and, as results, a group RCD and a phase.
- **Device**: a breaker, an RCBO, an RCD, a selective RCD, an incoming breaker or an incoming device.
  Has a pole count or a copied width, and so a width in modules, and the lines connected through it
  (FR-022).
- **Group RCD**: a device of a panel with an RCD type, a leakage setting, a pole count and the lines
  under it.
- **Panel result**: the devices, the occupied and required modules, the enclosure and the accessory
  quantities of a panel.

## Typical Values

Approved by the user on 2026-10-27; «Групування ліній під ПЗВ» on 2026-11-04. An empty input is
calculated with:

| Input | Typical value |
|---|---|
| Фазність вводу | 1ф |
| Резерв модулів, % | 20 |
| Виконання окремого ПЗВ | диф |
| Групування ліній під ПЗВ | ні |
| Макс. ліній на групове ПЗВ | 4 |
| Розрив нейтралі | ні |
| Селективне ПЗВ на лінії живлення підщитка | ні |
| Zone: ПЗВ обов'язкове | так |
| Zone: Окреме ПЗВ | ні |
| Zone: Уставка витоку, мА (when an RCD is needed) | 30 |
| Load type: Тип ПЗВ | A |
| Load type: P, кВт | 0 |
| Load type: Кп | 1 |
| Load type: Фазність | 1ф |

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For required modules of 20, 25 and 30 and the shipped enclosure sizes, the enclosure is
  24 × 1, 13 × 2 and 18 × 2.
- **SC-002**: In a project of 500 nodes, the results of every affected panel are shown updated within
  0.5 s of any change of an input.
- **SC-003**: A new project, with every property empty, shows a result in every calculated field that
  can be calculated, with no field left empty for want of an input.
- **SC-004**: Acceptance criteria 2–8 and 13 of the source document hold for every panel of a project,
  and criterion 11 as FR-016 reads it.

## Assumptions

- **Results shown in fields to choose in**: forced by FR-018 and FR-019 — a value is fixed by choosing
  it in its field, so each field shows the value in the form it is chosen in. The enclosure reads as
  «13 × 2»; the device composition is a table of device, pole count and quantity, such as «Автомат
  1P+N» and 5; the accessory quantities list each accessory with its number, its unit and its mark;
  the group RCD reads as its number in the panel with its type and setting, such as «ПЗВ 2 · A 30 мА»;
  the phase reads as «L1», «L2», «L3» or «L1 L2 L3».
- **RCD of a line 2P or 4P**: forced by FR-005, whose «автомат + ПЗВ» needs a pole count for the RCD.
  The source document gives one only for group RCDs (line 99); the same is taken, an RCD always
  switching the neutral.
- **Results not an edit of their own**: forced by FR-019 and FR-020 — an automatic value changes with
  every input change. It is part of the change that caused it: an edit of the tree and the values it
  moves are one undo step. An edit of «Довідники» is no undo step of the tree, but the automatic values
  it moves are the project's, so the project is marked as changed.
- **A missing device width uses the shipped one**: forced by FR-011 together with the typical values
  the user chose for empty inputs. When the device widths table has no row for a pole count, the
  shipped width of that pole count is used; an incoming device with an empty width counts the shipped
  width of a relay, 2 modules for 1ф and 4 for 3ф.
