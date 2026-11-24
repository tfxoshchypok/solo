// Every panel calculated by Part 2 of the source document: the devices of each line, the incoming
// devices, the modules they take and the enclosure chosen for them (004/FR-001 … 004/FR-013). Each case
// is built from the shipped reference rows, as a user picks them in the add-consumer dialog.
import { describe, it, expect } from 'vitest'
import { calculateProject, compositionRows } from '@/modules/tree/engine/panelCalculation.js'
import { ReferenceTablesFileService } from '@/services/ReferenceTablesFileService.js'
import { tree, consumer } from '../../fixtures/tree.js'

const SHIPPED = ReferenceTablesFileService.loadBuiltin()

function shippedRow(table, name) {
  const row = SHIPPED[table].find((r) => r.name === name)
  expect(row, `no shipped ${table} row «${name}»`).toBeTruthy()
  return row
}

/** A consumer of a shipped load type and zone. */
const line = (id, loadType = 'Розетки кухні (робоча зона)', zone = 'Кухня') =>
  consumer(id, { loadType: shippedRow('loadTypes', loadType), zone: shippedRow('zones', zone) })
/** A consumer whose zone needs no RCD, so its only device is a breaker and no group RCD comes. */
const plain = (id) => line(id, 'Освітлення загальне', 'Критична безперервна лінія')
const plainLines = (count) => Array.from({ length: count }, (_, i) => plain(`c${i + 1}`))

const panel = (id, children, fields = {}) => ({ id, kind: 'panel', name: id, children, ...fields })
/** The panel's copy of the shipped incoming devices, the named ones marked «встановлювати». */
const incomingCopy = (...marked) =>
  SHIPPED.incomingDevices.map((row) => ({ ...row, install: marked.includes(row.name) }))

const project = (projectProperties, children) =>
  tree({ id: 'root', kind: 'entry', name: 'Ввід', projectProperties, children }).nodes
const calculate = (nodes, tables = SHIPPED) => calculateProject(nodes, 'root', tables)

/** A line's own devices in a panel, without the group RCD it is under, as «kind poles». */
const lineDevices = (result, panelId, lineId) =>
  result.panels[panelId].devices
    .filter((device) => device.kind !== 'groupRcd' && device.lineIds.includes(lineId))
    .map((device) => `${device.kind} ${device.poles}`)
const incomingBreaker = (result, panelId) =>
  result.panels[panelId].devices.find((device) => device.kind === 'incomingBreaker')?.poles

/** A panel's group RCDs in device order, each as its poles with its number, type and leakage. */
const groupRcds = (result, panelId) =>
  result.panels[panelId].devices
    .filter((device) => device.kind === 'groupRcd')
    .map(({ poles, groupRcd }) => ({ poles, ...groupRcd }))
/** The number of the group RCD each line is under, `null` for none. */
const rcdNumbers = (result, ...lineIds) =>
  lineIds.map((lineId) => result.lines[lineId].groupRcd?.number ?? null)

/** The shipped tables with one change to the device widths. */
function withWidth(name, widthModules) {
  return {
    ...SHIPPED,
    deviceWidths: SHIPPED.deviceWidths.map((row) =>
      row.name === name ? { ...row, widthModules } : row,
    ),
  }
}

describe('devices (004/FR-001, 004/FR-002, 004/FR-003, 004/FR-004, 004/FR-005, 004/FR-006, 004/FR-007, 004/FR-008, 004/FR-010)', () => {
  it('gives a line in «Критична безперервна лінія», which needs no RCD, a breaker alone', () => {
    const result = calculate(project({}, [panel('p1', [plain('c1')])]))

    expect(lineDevices(result, 'p1', 'c1')).toEqual(['breaker 1P'])
  })

  it('gives a line with its own RCD an RCBO under «диф», a breaker and an RCD under «автомат + ПЗВ»', () => {
    const tree = (mode) =>
      project({ separateRcdMode: mode }, [
        panel('p1', [line('c1', 'Розетки житлових кімнат', 'Волога (санвузли)')]),
      ])

    expect(lineDevices(calculate(tree('rcbo')), 'p1', 'c1')).toEqual(['rcbo 1P'])
    expect(lineDevices(calculate(tree('mcbRcd')), 'p1', 'c1')).toEqual(['breaker 1P', 'rcd 2P'])
  })

  it('gives a line that needs a group RCD a breaker of its own', () => {
    const result = calculate(project({ useGroupRcds: true }, [panel('p1', [line('c1')])]))

    expect(lineDevices(result, 'p1', 'c1')).toEqual(['breaker 1P'])
  })

  it('takes 1P+N with neutral break, from the project or from the panel’s own value', () => {
    expect(
      lineDevices(
        calculate(project({ neutralBreak: true }, [panel('p1', [plain('c1')])])),
        'p1',
        'c1',
      ),
    ).toEqual(['breaker 1P+N'])
    expect(
      lineDevices(
        calculate(
          project({ neutralBreak: false }, [
            panel('p1', [plain('c1')], { overrides: { neutralBreak: true } }),
          ]),
        ),
        'p1',
        'c1',
      ),
    ).toEqual(['breaker 1P+N'])
    expect(
      lineDevices(
        calculate(
          project({ neutralBreak: true }, [
            panel('p1', [plain('c1')], { overrides: { neutralBreak: false } }),
          ]),
        ),
        'p1',
        'c1',
      ),
    ).toEqual(['breaker 1P'])
  })

  it('makes «Проточний водонагрівач» three-phase with a three-phase supply: 3P or 4P, its RCD 4P', () => {
    const heater = (properties) =>
      calculate(
        project({ supplyPhases: 3, ...properties }, [
          panel('p1', [line('c1', 'Проточний водонагрівач', 'Волога (санвузли)')]),
        ]),
      )

    expect(lineDevices(heater({ separateRcdMode: 'rcbo' }), 'p1', 'c1')).toEqual(['rcbo 3P'])
    expect(
      lineDevices(heater({ separateRcdMode: 'mcbRcd', neutralBreak: true }), 'p1', 'c1'),
    ).toEqual(['breaker 4P', 'rcd 4P'])
  })

  it('keeps «1ф і 3ф» and «1ф або 2ф» single-phase with a three-phase supply', () => {
    const result = calculate(
      project({ supplyPhases: 3, useGroupRcds: true }, [
        panel('p1', [line('c1', 'Тепловий насос (компресор)'), line('c2', 'Варильна поверхня')], {
          feedPhases: 3,
        }),
      ]),
    )

    expect(lineDevices(result, 'p1', 'c1')).toEqual(['breaker 1P'])
    expect(lineDevices(result, 'p1', 'c2')).toEqual(['breaker 1P'])
  })

  it('keeps a «3ф» load single-phase with a single-phase supply, set or left empty', () => {
    for (const supplyPhases of [1, null]) {
      const result = calculate(
        project({ supplyPhases, useGroupRcds: true }, [
          panel('p1', [line('c1', 'Проточний водонагрівач')]),
        ]),
      )
      expect(lineDevices(result, 'p1', 'c1'), String(supplyPhases)).toEqual(['breaker 1P'])
    }
  })

  it('gives a sub-panel’s line a breaker, and a selective RCD when the parent asks for one', () => {
    const feeder = (properties, parentFields = {}) =>
      lineDevices(
        calculate(project(properties, [panel('p1', [panel('sub', [plain('c1')])], parentFields)])),
        'p1',
        'sub',
      )

    expect(feeder({ selectiveFeederRcd: false })).toEqual(['breaker 1P'])
    expect(feeder({ selectiveFeederRcd: true })).toEqual(['breaker 1P', 'selectiveRcd 2P'])
    expect(
      feeder({ selectiveFeederRcd: false }, { overrides: { selectiveFeederRcd: true } }),
    ).toEqual(['breaker 1P', 'selectiveRcd 2P'])
  })

  it('makes a sub-panel’s line three-phase when one of its lines is, through a sub-sub-panel', () => {
    const result = calculate(
      project({ supplyPhases: 3 }, [
        panel('p1', [
          panel('sub', [panel('subsub', [line('c1', 'Проточний водонагрівач'), line('c2')])]),
        ]),
      ]),
    )

    expect(lineDevices(result, 'p1', 'sub')).toEqual(['breaker 3P'])
    expect(lineDevices(result, 'sub', 'subsub')).toEqual(['breaker 3P'])
  })

  it('gives a single-phase sub-panel of a three-phase project a single-phase incoming breaker', () => {
    const breakers = (neutralBreak) => {
      const result = calculate(
        project({ supplyPhases: 3, neutralBreak }, [
          panel('p1', [panel('sub', [line('c1')])], { feedPhases: 3 }),
        ]),
      )
      return [incomingBreaker(result, 'p1'), incomingBreaker(result, 'sub')]
    }

    expect(breakers(false)).toEqual(['3P', '1P'])
    expect(breakers(true)).toEqual(['4P', '1P+N'])
  })

  it('adds the incoming devices marked «встановлювати», in copy order, by the panel’s own phases', () => {
    const marked = (supplyPhases) =>
      calculate(
        project({ supplyPhases }, [
          panel('p1', [plain('c1')], {
            incomingDevices: incomingCopy('Рубильник', 'Реле напруги'),
            feedPhases: 3,
          }),
        ]),
      )
        .panels.p1.devices.filter((device) => device.kind === 'incomingDevice')
        .map(({ name, modules }) => ({ name, modules }))

    expect(marked(1)).toEqual([
      { name: 'Реле напруги', modules: 2 },
      { name: 'Рубильник', modules: 2 },
    ])
    expect(marked(3)).toEqual([
      { name: 'Реле напруги', modules: 4 },
      { name: 'Рубильник', modules: 4 },
    ])
  })

  it('takes a single-phase sub-panel’s incoming device width for 1ф in a three-phase project', () => {
    const result = calculate(
      project({ supplyPhases: 3 }, [
        panel(
          'p1',
          [panel('sub', [line('c1')], { incomingDevices: incomingCopy('Реле напруги') })],
          { feedPhases: 3 },
        ),
      ]),
    )

    expect(
      result.panels.sub.devices
        .filter((device) => device.kind === 'incomingDevice')
        .map(({ name, modules }) => ({ name, modules })),
    ).toEqual([{ name: 'Реле напруги', modules: 2 }])
  })

  it('gives every panel of a new project, all properties empty, its devices and an enclosure (004/SC-003)', () => {
    const result = calculate(
      project({}, [
        panel('p1', [line('c1'), line('c2'), line('c3')]),
        panel('p2', [panel('p3', [line('c4'), line('c5')])]),
      ]),
    )

    for (const panelId of ['p1', 'p2', 'p3']) {
      expect(result.panels[panelId].devices.length, panelId).toBeGreaterThan(0)
      expect(result.panels[panelId].enclosure, panelId).not.toBeNull()
    }
  })
})

describe('modules and enclosure (004/FR-011, 004/FR-012, 004/FR-013, 004/SC-001)', () => {
  it('counts the occupied modules as the sum of the device widths', () => {
    const result = calculate(
      project({}, [panel('p1', plainLines(3), { incomingDevices: incomingCopy('Рубильник') })]),
    )

    // The incoming breaker 1P, three 1P breakers and «Рубильник» of 2 modules.
    expect(result.panels.p1.occupiedModules).toBe(1 + 3 + 2)
  })

  it('takes a width edited in «Ширина за полюсністю»', () => {
    const result = calculate(project({}, [panel('p1', plainLines(3))]), withWidth('1P', 2))

    expect(result.panels.p1.occupiedModules).toBe(2 + 3 * 2)
  })

  it('counts 2 modules for an incoming device whose 1ф width was cleared before the panel was added', () => {
    const copy = incomingCopy('Рубильник').map((row) =>
      row.name === 'Рубильник' ? { ...row, width1ph: null } : row,
    )
    const result = calculate(project({}, [panel('p1', [plain('c1')], { incomingDevices: copy })]))

    // The incoming breaker 1P, the line's 1P breaker and «Рубильник» counted as 2.
    expect(result.panels.p1.occupiedModules).toBe(1 + 1 + 2)
  })

  it('asks for 55 modules, not 56, for 50 occupied with a 10 % reserve', () => {
    // 50 × 1.1 is 55.00000000000001 in floating point (research R7).
    const result = calculate(
      project({ moduleReservePct: 10, neutralBreak: true }, [panel('p1', plainLines(24))]),
    )

    expect(result.panels.p1.occupiedModules).toBe(2 + 24 * 2)
    expect(result.panels.p1.requiredModules).toBe(55)
  })

  it('chooses 24 × 1, 13 × 2 and 18 × 2 for 20, 25 and 30 required modules, fewer rows of two equal capacities', () => {
    const expected = {
      20: { rowModularity: 24, rowCount: 1 },
      25: { rowModularity: 13, rowCount: 2 },
      30: { rowModularity: 18, rowCount: 2 },
    }
    for (const [required, enclosure] of Object.entries(expected)) {
      // The incoming breaker and one breaker per line, with no reserve.
      const result = calculate(
        project({ moduleReservePct: 0 }, [panel('p1', plainLines(Number(required) - 1))]),
      )
      expect(result.panels.p1.requiredModules, required).toBe(Number(required))
      expect(result.panels.p1.enclosure, required).toEqual(enclosure)
    }
  })

  it('skips an enclosure size row left with an empty cell after «Додати рядок»', () => {
    const tables = {
      ...SHIPPED,
      enclosureSizes: [
        { id: 'es-new', rowModularity: null, rowCount: null },
        { id: 'es-half', rowModularity: 20, rowCount: null },
        ...SHIPPED.enclosureSizes,
      ],
    }
    const result = calculate(
      project({ moduleReservePct: 0 }, [panel('p1', plainLines(19))]),
      tables,
    )

    expect(result.panels.p1.enclosure).toEqual({ rowModularity: 24, rowCount: 1 })
  })

  it('leaves the enclosure empty when nothing is large enough — a large house panel of 40 two-module lines', () => {
    const result = calculate(project({ neutralBreak: true }, [panel('p1', plainLines(40))]))

    expect(result.panels.p1.requiredModules).toBeGreaterThan(96)
    expect(result.panels.p1.enclosure).toBeNull()
  })
})

describe('group RCDs (004/FR-009)', () => {
  /** The washing machine of a laundry: type F, 30 mA, under a group RCD. */
  const washer = (id) => line(id, 'Пральна машина', 'Технічне приміщення')
  /** A project whose lines are grouped under RCDs: «Групування ліній під ПЗВ» = так. */
  const grouped = (projectProperties, children) =>
    project({ useGroupRcds: true, ...projectProperties }, children)

  it('never puts a type A line and a type F line of the same leakage under one RCD', () => {
    const result = calculate(grouped({}, [panel('p1', [line('c1'), washer('c2')])]))

    expect(result.lines.c1.groupRcd).toEqual({ number: 1, rcdType: 'A', leakageMa: 30 })
    expect(result.lines.c2.groupRcd).toEqual({ number: 2, rcdType: 'F', leakageMa: 30 })
  })

  it('never puts two type A lines of 30 mA and 10 mA under one RCD', () => {
    // The bathroom zone of 10 mA with «Окреме ПЗВ» cleared, so its line takes a group RCD.
    const bathroom = { ...shippedRow('zones', 'Волога (санвузли)'), separateRcd: false }
    const result = calculate(
      grouped({}, [
        panel('p1', [
          line('c1'),
          consumer('c2', {
            loadType: shippedRow('loadTypes', 'Розетки житлових кімнат'),
            zone: bathroom,
          }),
        ]),
      ]),
    )

    expect(result.lines.c1.groupRcd).toEqual({ number: 1, rcdType: 'A', leakageMa: 30 })
    expect(result.lines.c2.groupRcd).toEqual({ number: 2, rcdType: 'A', leakageMa: 10 })
  })

  it('spreads 9 lines of one group over 3 RCDs of 4, 4 and 1 in tree order, with a limit of 4', () => {
    const result = calculate(
      grouped({ maxLinesPerGroupRcd: 4 }, [
        panel('p1', [
          line('c1', 'Освітлення загальне', 'Суха житлова'),
          line('c2', 'Розетки житлових кімнат', 'Суха житлова'),
          line('c3', 'Розетки житлових кімнат', 'Суха житлова'),
          line('c4', 'Розетки житлових кімнат', 'Суха житлова'),
          line('c5', 'Розетки житлових кімнат', 'Суха житлова'),
          line('c6'),
          line('c7'),
          line('c8', 'Духова шафа'),
          line('c9', 'Посудомийна машина'),
        ]),
      ]),
    )

    expect(rcdNumbers(result, 'c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9')).toEqual([
      1, 1, 1, 1, 2, 2, 2, 2, 3,
    ])
    expect(groupRcds(result, 'p1')).toHaveLength(3)
  })

  it('lists the lines of each group RCD in tree order (004/FR-022)', () => {
    const result = calculate(
      grouped({ maxLinesPerGroupRcd: 2 }, [panel('p1', [line('c1'), line('c2'), line('c3')])]),
    )

    expect(
      result.panels.p1.devices
        .filter((device) => device.kind === 'groupRcd')
        .map((device) => device.lineIds),
    ).toEqual([['c1', 'c2'], ['c3']])
  })

  it('numbers the RCDs across groups in the order of each group’s first line', () => {
    // Type A starts at c1 and needs two RCDs of 3; type F starts at c2 and comes after both.
    const result = calculate(
      grouped({ maxLinesPerGroupRcd: 3 }, [
        panel('p1', [
          line('c1'),
          washer('c2'),
          line('c3'),
          line('c4', 'Розетки житлових кімнат', 'Суха житлова'),
          line('c5', 'Освітлення загальне', 'Суха житлова'),
          line('c6', 'Сушильна машина', 'Технічне приміщення'),
        ]),
      ]),
    )

    expect(rcdNumbers(result, 'c1', 'c2', 'c3', 'c4', 'c5', 'c6')).toEqual([1, 3, 1, 1, 2, 3])
    expect(groupRcds(result, 'p1')).toEqual([
      { poles: '2P', number: 1, rcdType: 'A', leakageMa: 30 },
      { poles: '2P', number: 2, rcdType: 'A', leakageMa: 30 },
      { poles: '2P', number: 3, rcdType: 'F', leakageMa: 30 },
    ])
  })

  it('makes an RCD holding a three-phase line 4P and any other 2P', () => {
    const result = calculate(
      grouped({ supplyPhases: 3 }, [
        panel('p1', [line('c1', 'Проточний водонагрівач'), line('c2'), washer('c3')]),
      ]),
    )

    expect(groupRcds(result, 'p1')).toEqual([
      { poles: '4P', number: 1, rcdType: 'A', leakageMa: 30 },
      { poles: '2P', number: 2, rcdType: 'F', leakageMa: 30 },
    ])
  })

  it('adds the group RCDs’ widths to the occupied modules', () => {
    const result = calculate(grouped({}, [panel('p1', [line('c1'), line('c2'), line('c3')])]))

    // The incoming breaker 1P, three 1P breakers and one group RCD 2P.
    expect(result.panels.p1.occupiedModules).toBe(1 + 3 + 2)
  })

  it('reads a zone leakage cleared in «Зони» as 30 mA', () => {
    const cleared = { ...shippedRow('zones', 'Кухня'), leakageMa: null }
    const result = calculate(
      grouped({}, [
        panel('p1', [
          consumer('c1', {
            loadType: shippedRow('loadTypes', 'Розетки кухні (робоча зона)'),
            zone: cleared,
          }),
          line('c2'),
        ]),
      ]),
    )

    expect(result.lines.c1.groupRcd).toEqual({ number: 1, rcdType: 'A', leakageMa: 30 })
    expect(result.lines.c2.groupRcd).toEqual({ number: 1, rcdType: 'A', leakageMa: 30 })
  })

  it('takes the panel’s own «Макс. ліній на групове ПЗВ» over the project’s', () => {
    const result = calculate(
      grouped({ maxLinesPerGroupRcd: 4 }, [
        panel('p1', [line('c1'), line('c2'), line('c3')], {
          overrides: { maxLinesPerGroupRcd: 2 },
        }),
      ]),
    )

    expect(rcdNumbers(result, 'c1', 'c2', 'c3')).toEqual([1, 1, 2])
  })

  it('puts a line with its own RCD or with none under no group RCD', () => {
    const result = calculate(
      grouped({}, [
        panel('p1', [line('c1', 'Розетки житлових кімнат', 'Волога (санвузли)'), plain('c2')]),
      ]),
    )

    expect(rcdNumbers(result, 'c1', 'c2')).toEqual([null, null])
    expect(groupRcds(result, 'p1')).toEqual([])
  })
})

describe('line grouping (004/FR-005, 004/FR-021, 004/FR-022)', () => {
  it('gives a line of a zone without its own RCD a device of its own when the lines are not grouped', () => {
    const result = (mode) =>
      calculate(
        project({ useGroupRcds: false, separateRcdMode: mode }, [panel('p1', [line('c1')])]),
      )

    expect(lineDevices(result('rcbo'), 'p1', 'c1')).toEqual(['rcbo 1P'])
    expect(lineDevices(result('mcbRcd'), 'p1', 'c1')).toEqual(['breaker 1P', 'rcd 2P'])
    expect(groupRcds(result('rcbo'), 'p1')).toEqual([])
    expect(result('rcbo').lines.c1.groupRcd).toBeNull()
  })

  it('takes the panel’s own «Групування ліній під ПЗВ» over the project’s', () => {
    const result = calculate(
      project({ useGroupRcds: false }, [
        panel('p1', [line('c1')], { overrides: { useGroupRcds: true } }),
      ]),
    )

    expect(lineDevices(result, 'p1', 'c1')).toEqual(['breaker 1P'])
    expect(result.lines.c1.groupRcd).toEqual({ number: 1, rcdType: 'A', leakageMa: 30 })
  })

  it('lists its line for a line’s own device and no line for the incoming breaker', () => {
    const result = calculate(project({}, [panel('p1', [plain('c1')])]))

    expect(result.panels.p1.devices.map(({ kind, lineIds }) => ({ kind, lineIds }))).toEqual([
      { kind: 'incomingBreaker', lineIds: [] },
      { kind: 'breaker', lineIds: ['c1'] },
    ])
  })
})

describe('panel input phases (004/FR-003, 004/FR-010, 004/FR-023, 004/FR-024)', () => {
  /** «Проточний водонагрівач», «3ф», in a zone that needs no RCD: its only device is a breaker. */
  const heater = (id) => line(id, 'Проточний водонагрівач', 'Критична безперервна лінія')
  const threePhase = (children) => project({ supplyPhases: 3 }, children)

  it('works an empty «Фазність вводу» from the consumers below: 1 with single-phase ones, 3 with a «3ф» one at any depth', () => {
    const result = calculate(
      threePhase([
        panel('p1', [plain('c1'), plain('c2')]),
        panel('p2', [panel('sub', [panel('subsub', [heater('c3'), plain('c4')])])]),
      ]),
    )

    expect(result.panels.p1.phases).toBe(1)
    expect(result.panels.p2.phases).toBe(3)
    expect(result.panels.sub.phases).toBe(3)
    expect(result.panels.subsub.phases).toBe(3)
  })

  it('makes a sub-panel of single-phase consumers three-phase with its own 3ф: 3P incoming breaker, 3P breaker in the parent', () => {
    const result = (feedPhases) =>
      calculate(
        threePhase([panel('p1', [panel('sub', [plain('c1')], { feedPhases })], { feedPhases: 3 })]),
      )

    expect(result(null).panels.sub.phases).toBe(1)
    expect(incomingBreaker(result(null), 'sub')).toBe('1P')
    expect(lineDevices(result(null), 'p1', 'sub')).toEqual(['breaker 1P'])

    expect(result(3).panels.sub.phases).toBe(3)
    expect(incomingBreaker(result(3), 'sub')).toBe('3P')
    expect(lineDevices(result(3), 'p1', 'sub')).toEqual(['breaker 3P'])
  })

  it('makes a sub-panel holding a «3ф» consumer single-phase with its own 1ф, and the consumer’s breaker 1P', () => {
    const result = calculate(
      threePhase([
        panel('p1', [panel('sub', [heater('c1')], { feedPhases: 1 })], { feedPhases: 3 }),
      ]),
    )

    expect(result.panels.sub.phases).toBe(1)
    expect(lineDevices(result, 'sub', 'c1')).toEqual(['breaker 1P'])
  })

  it('makes an empty sub-panel three-phase above a sub-sub-panel of its own 3ф, and keeps one under its own 1ф single-phase', () => {
    const result = (subFeed) =>
      calculate(
        threePhase([
          panel(
            'p1',
            [
              panel('sub', [panel('subsub', [plain('c1')], { feedPhases: 3 })], {
                feedPhases: subFeed,
              }),
            ],
            { feedPhases: 3 },
          ),
        ]),
      )

    expect(result(null).panels.sub.phases).toBe(3)
    expect(result(null).panels.subsub.phases).toBe(3)
    expect(result(1).panels.sub.phases).toBe(1)
    expect(result(1).panels.subsub.phases).toBe(1)
  })

  it('keeps a panel of its own 3ф single-phase with a single-phase supply', () => {
    const result = calculate(
      project({ supplyPhases: 1 }, [panel('p1', [plain('c1')], { feedPhases: 3 })]),
    )

    expect(result.panels.p1.phases).toBe(1)
    expect(incomingBreaker(result, 'p1')).toBe('1P')
  })

  it('gives a panel with no consumer below it no result, and its three-phase parent no line, breaker, selective RCD or phase for it', () => {
    const result = calculate(
      threePhase([
        panel(
          'p1',
          [panel('garage', [plain('c1')]), panel('arbour', []), panel('shed', [panel('box', [])])],
          { feedPhases: 3, overrides: { selectiveFeederRcd: true } },
        ),
      ]),
    )

    expect(result.lines.garage.phase).toHaveLength(1)
    for (const panelId of ['arbour', 'shed', 'box']) {
      expect(result.panels[panelId], panelId).toBeUndefined()
      expect(result.lines[panelId], panelId).toBeUndefined()
    }
    expect(result.panels.p1.devices.flatMap((device) => device.lineIds)).toEqual([
      'garage',
      'garage',
    ])
  })
})

describe('phases (004/FR-016, 004/FR-017)', () => {
  const heater = (id) => line(id, 'Проточний водонагрівач', 'Критична безперервна лінія')
  /** A consumer of a shipped load type with one cell of its copy changed. */
  const edited = (id, loadType, cells) =>
    consumer(id, {
      loadType: { ...shippedRow('loadTypes', loadType), ...cells },
      zone: shippedRow('zones', 'Кухня'),
    })

  /**
   * The three phase sums, largest first, from the loads in whole watts the test gives for each
   * single-phase line, P × Кп as the shipped load types hold them.
   */
  function phaseSums(result, loads) {
    const sums = { L1: 0, L2: 0, L3: 0 }
    for (const [lineId, watts] of Object.entries(loads)) {
      const phase = result.lines[lineId].phase
      expect(phase, lineId).toHaveLength(1)
      sums[phase[0]] += watts
    }
    return Object.values(sums).sort((a, b) => b - a)
  }

  it('puts a three-phase line on L1, L2 and L3', () => {
    const result = calculate(
      project({ supplyPhases: 3 }, [panel('p1', [heater('c1'), plain('c2')])]),
    )

    expect(result.lines.c1.phase).toEqual(['L1', 'L2', 'L3'])
  })

  it('splits a kitchen panel’s single-phase lines by the method: 4810 | 3950 | 3740', () => {
    const result = calculate(
      project({ supplyPhases: 3 }, [
        panel(
          'p1',
          [
            line('c1', 'Варильна поверхня'),
            line('c2', 'Духова шафа'),
            line('c3', 'Бойлер накопичувальний (ГВП)'),
            line('c4', 'Розетки кухні (робоча зона)'),
            line('c5', 'Посудомийна машина'),
            line('c6', 'Мікрохвильова піч'),
            line('c7', 'Освітлення загальне'),
          ],
          { feedPhases: 3 },
        ),
      ]),
    )

    expect(
      phaseSums(result, { c1: 4810, c2: 2100, c3: 2000, c4: 1400, c5: 1200, c6: 750, c7: 240 }),
    ).toEqual([4810, 3950, 3740])
  })

  it('places a sub-panel’s line by the sum of every consumer below it, 1700 W through a sub-sub-panel', () => {
    const result = calculate(
      project({ supplyPhases: 3 }, [
        panel(
          'p1',
          [
            line('c1', 'Духова шафа'),
            line('c2', 'Кондиціонер / Спліт-система'),
            line('c3', 'Автоматика воріт / ролетів'),
            line('c4', 'Вентиляція з рекуперацією'),
            panel('sub', [
              line('c5', 'Насос свердловини / поливу'),
              panel('subsub', [line('c6', 'Розетки житлових кімнат')]),
            ]),
          ],
          { feedPhases: 3 },
        ),
      ]),
    )

    // 2100 | 1200 + 700 | 1700 + 120.
    expect(phaseSums(result, { c1: 2100, c2: 700, c3: 120, c4: 1200, sub: 1700 })).toEqual([
      2100, 1900, 1820,
    ])
  })

  it('counts an empty Кп as 1 and an empty P as 0', () => {
    const result = calculate(
      project({ supplyPhases: 3 }, [
        panel(
          'p1',
          [
            edited('c1', 'Кондиціонер / Спліт-система', { demandFactor: null }),
            line('c2', 'Подрібнювач відходів (диспоузер)'),
            line('c3', 'Мікрохвильова піч'),
            line('c4', 'Вентиляція з рекуперацією'),
            edited('c5', 'Холодильник / Морозильник', { ratedPowerKw: null }),
          ],
          { feedPhases: 3 },
        ),
      ]),
    )

    // 1200 | 1000 | 750 + 160, the refrigerator's 0 on any phase.
    expect(phaseSums(result, { c1: 1000, c2: 160, c3: 750, c4: 1200, c5: 0 })).toEqual([
      1200, 1000, 910,
    ])
  })

  it('puts the lines under one 2P group RCD on one phase', () => {
    // Four kitchen socket lines under group RCD 1, the fifth under RCD 2, the washing machine under
    // RCD 3 of type F: three items of 5600, 1400 and 1320 W.
    const result = calculate(
      project({ supplyPhases: 3, useGroupRcds: true }, [
        panel(
          'p1',
          [
            line('c1'),
            line('c2'),
            line('c3'),
            line('c4'),
            line('c5'),
            line('c6', 'Пральна машина', 'Технічне приміщення'),
          ],
          { feedPhases: 3 },
        ),
      ]),
    )

    expect(result.lines.c1.groupRcd.number).toBe(1)
    const first = result.lines.c1.phase
    expect(first).toHaveLength(1)
    for (const lineId of ['c2', 'c3', 'c4']) {
      expect(result.lines[lineId].phase, lineId).toEqual(first)
    }
  })

  it('counts a three-phase sub-panel’s own phase sums in its parent: the parent’s boiler goes onto L3', () => {
    // «Лазня»: the stove, 3ф, loads every phase alike; its boiler goes onto L1 and its sockets onto L2,
    // so it brings 2000 | 600 | 0 W besides. The parent's own boiler then goes onto L3, not L1.
    const result = calculate(
      project({ supplyPhases: 3 }, [
        panel('p1', [
          panel('bathhouse', [
            line('c1', "Сауна (електрокам'янка)"),
            line('c2', 'Бойлер накопичувальний (ГВП)'),
            line('c3', 'Розетки житлових кімнат'),
          ]),
          line('c4', 'Бойлер накопичувальний (ГВП)'),
        ]),
      ]),
    )

    expect(result.lines.bathhouse.phase).toEqual(['L1', 'L2', 'L3'])
    expect([result.lines.c2.phase, result.lines.c3.phase]).toEqual([['L1'], ['L2']])
    expect(result.lines.c4.phase).toEqual(['L3'])
  })

  it('puts the lines of two single-phase sub-panels on their own feeding phases, through a sub-sub-panel (research R14)', () => {
    // Items of 2600 («Гараж» with «Майстерня»), 2100 («Літня кухня») and 2000 W: one on each phase.
    const result = calculate(
      project({ supplyPhases: 3 }, [
        panel(
          'p1',
          [
            panel('garage', [
              line('c1', 'Бойлер накопичувальний (ГВП)'),
              panel('workshop', [line('c2', 'Розетки житлових кімнат')]),
            ]),
            panel('summerKitchen', [line('c3', 'Духова шафа')]),
            line('c4', 'Бойлер накопичувальний (ГВП)'),
          ],
          { feedPhases: 3 },
        ),
      ]),
    )

    const garage = result.lines.garage.phase
    const summerKitchen = result.lines.summerKitchen.phase
    expect(garage).toHaveLength(1)
    expect(summerKitchen).toHaveLength(1)
    expect(garage).not.toEqual(summerKitchen)
    for (const lineId of ['c1', 'workshop', 'c2']) {
      expect(result.lines[lineId].phase, lineId).toEqual(garage)
    }
    expect(result.lines.c3.phase).toEqual(summerKitchen)
  })

  it('leaves every phase empty in a single-phase panel under a three-phase entry (research R15)', () => {
    const result = calculate(
      project({ supplyPhases: 3 }, [panel('p1', [line('c1'), line('c2', 'Духова шафа')])]),
    )

    expect([result.lines.c1.phase, result.lines.c2.phase]).toEqual([null, null])
  })

  it('leaves every phase empty with a single-phase supply', () => {
    const result = calculate(
      project({ supplyPhases: 1 }, [
        panel('p1', [heater('c1'), line('c2'), panel('sub', [line('c3')])]),
      ]),
    )

    for (const lineId of ['c1', 'c2', 'sub', 'c3']) {
      expect(result.lines[lineId].phase, lineId).toBeNull()
    }
  })
})

describe('accessories (004/FR-014)', () => {
  it('counts the bars and glands of two group RCDs holding 4 and 2 lines and 3 lines without: N-bars of 5 and 3, a common one of 6, PE 10, glands 10', () => {
    // Six kitchen socket lines under group RCDs 1 and 2, three lighting lines in a zone that needs no RCD.
    const result = calculate(
      project({ useGroupRcds: true }, [
        panel('p1', [
          line('c1'),
          line('c2'),
          line('c3'),
          line('c4'),
          line('c5'),
          line('c6'),
          plain('c7'),
          plain('c8'),
          plain('c9'),
        ]),
      ]),
    )

    expect(result.panels.p1.accessories).toMatchObject({
      enclosure: 1,
      groupNeutralBars: [5, 3],
      commonNeutralBar: 6,
      peBar: 10,
      cableGlands: 10,
    })
  })

  it('counts a sub-panel’s line as a line, and leaves out a sub-panel with no consumer below it (004/FR-024)', () => {
    // «Будинок»: the line to «Гараж» and a lighting line; the empty «Альтанка» is no line.
    const result = calculate(
      project({}, [
        panel('house', [panel('garage', [plain('c1')]), panel('arbour', []), plain('c2')]),
      ]),
    )

    expect(result.panels.house.accessories).toMatchObject({
      groupNeutralBars: [],
      commonNeutralBar: 3,
      peBar: 3,
      cableGlands: 3,
    })
  })

  it('gives 5 modules of blanking plates for 21 occupied in a 13 × 2 enclosure', () => {
    const result = calculate(project({}, [panel('p1', plainLines(20))]))

    expect(result.panels.p1.occupiedModules).toBe(21)
    expect(result.panels.p1.enclosure).toEqual({ rowModularity: 13, rowCount: 2 })
    expect(result.panels.p1.accessories.blankingPlates).toBe(5)
  })

  it('leaves the blanking plates empty when no enclosure fits — the large house panel of 40 two-module lines', () => {
    const result = calculate(project({ neutralBreak: true }, [panel('p1', plainLines(40))]))

    expect(result.panels.p1.enclosure).toBeNull()
    expect(result.panels.p1.accessories.blankingPlates).toBeNull()
  })
})

describe('incoming device terminals (004/FR-014)', () => {
  it('adds the relay’s and the SPD’s terminals in a single-phase flat panel: common N-bar 8, PE bar 11', () => {
    // Six kitchen socket lines under group RCDs 1 and 2, three lighting lines without.
    const result = calculate(
      project({ useGroupRcds: true }, [
        panel(
          'p1',
          [
            line('c1'),
            line('c2'),
            line('c3'),
            line('c4'),
            line('c5'),
            line('c6'),
            plain('c7'),
            plain('c8'),
            plain('c9'),
          ],
          { incomingDevices: incomingCopy('Реле напруги', 'ОПН') },
        ),
      ]),
    )

    expect(result.panels.p1.accessories).toMatchObject({ commonNeutralBar: 8, peBar: 11 })
  })

  it('counts three relay terminals in a three-phase house panel: common N-bar 25, PE bar 22', () => {
    const result = calculate(
      project({ supplyPhases: 3 }, [
        panel('p1', plainLines(20), {
          feedPhases: 3,
          incomingDevices: incomingCopy('Реле напруги', 'ОПН'),
        }),
      ]),
    )

    expect(result.panels.p1.accessories).toMatchObject({ commonNeutralBar: 25, peBar: 22 })
  })

  it('counts a relay renamed in «Довідники» before the panel was added, and nothing for a main switch, a device the user added or an unmarked relay', () => {
    const bars = (incomingDevices) => {
      const { commonNeutralBar, peBar } = calculate(
        project({}, [panel('p1', plainLines(3), { incomingDevices })]),
      ).panels.p1.accessories
      return { commonNeutralBar, peBar }
    }
    const renamed = incomingCopy('Реле напруги').map((row) =>
      row.name === 'Реле напруги' ? { ...row, name: 'Реле напруги ZUBR' } : row,
    )
    const changeover = {
      id: 'iw-7f3e2a10-5c4b-4d8e-9a61-0b2c3d4e5f60',
      name: 'Перемикач мережа-генератор',
      width1ph: 2,
      width3ph: 4,
      install: true,
    }

    // Three lines: 3 + 1 terminals on each bar.
    expect(bars(renamed)).toEqual({ commonNeutralBar: 5, peBar: 4 })
    expect(bars([...incomingCopy('Рубильник'), changeover])).toEqual({
      commonNeutralBar: 4,
      peBar: 4,
    })
    expect(bars(incomingCopy())).toEqual({ commonNeutralBar: 4, peBar: 4 })
  })
})

describe('fixed phases (004/FR-019)', () => {
  it('keeps a line on the phase the electrician fixed, and splits the other lines around it', () => {
    const fixedOn = (spec, phase) => ({
      ...spec,
      calculated: { groupRcd: null, phase: { value: [phase], fixed: true } },
    })
    const result = calculate(
      project({ supplyPhases: 3 }, [
        panel(
          'p1',
          [
            fixedOn(line('c1', 'Варильна поверхня'), 'L3'),
            line('c2', 'Духова шафа'),
            line('c3', 'Бойлер накопичувальний (ГВП)'),
            line('c4', 'Розетки кухні (робоча зона)'),
          ],
          { feedPhases: 3 },
        ),
      ]),
    )

    // The hob's 4810 W stay on L3; the oven and the boiler go onto the two lighter phases.
    expect(result.lines.c1.phase).toEqual(['L3'])
    expect([result.lines.c2.phase, result.lines.c3.phase]).toEqual([['L1'], ['L2']])
  })
})

describe('device composition rows (004/FR-018)', () => {
  it('counts the devices by kind and pole count, a group RCD by its type and leakage, an incoming device by name', () => {
    const result = calculate(
      project({ useGroupRcds: true }, [
        panel(
          'p1',
          [
            line('c1'),
            line('c2'),
            line('c3', 'Пральна машина', 'Технічне приміщення'),
            plain('c4'),
            plain('c5'),
          ],
          { incomingDevices: incomingCopy('Реле напруги') },
        ),
      ]),
    )

    expect(compositionRows(result.panels.p1.devices)).toEqual([
      { kind: 'incomingBreaker', poles: '1P', name: null, groupRcd: null, quantity: 1 },
      { kind: 'incomingDevice', poles: null, name: 'Реле напруги', groupRcd: null, quantity: 1 },
      { kind: 'breaker', poles: '1P', name: null, groupRcd: null, quantity: 5 },
      {
        kind: 'groupRcd',
        poles: '2P',
        name: null,
        groupRcd: { rcdType: 'A', leakageMa: 30 },
        quantity: 1,
      },
      {
        kind: 'groupRcd',
        poles: '2P',
        name: null,
        groupRcd: { rcdType: 'F', leakageMa: 30 },
        quantity: 1,
      },
    ])
  })
})
