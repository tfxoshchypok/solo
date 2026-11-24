import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useTreeStore } from '@/modules/tree/stores/tree.js'
import { useReferenceTablesStore } from '@/modules/reference/stores/referenceTables.js'
import { ReferenceTablesFileService } from '@/services/ReferenceTablesFileService.js'
import { setFs, MemoryFs } from '@/services/fs/index.js'
import { renameNode, RuleError, setNote } from '@/modules/tree/engine/treeOps.js'
import { tree, consumer } from '../../fixtures/tree.js'

beforeEach(() => {
  setActivePinia(createPinia())
})

const loadedProject = () =>
  tree({
    id: 'root',
    kind: 'entry',
    name: 'Ввід',
    children: [{ id: 'p1', kind: 'panel', name: 'Щиток', children: [consumer('c1')] }],
  })

describe('tree store undo history after a project load (FR-011)', () => {
  it('replaces the tree and starts with an empty history', () => {
    const store = useTreeStore()
    store.setTree(loadedProject())
    expect(store.nodeCount).toBe(3)
    expect(store.history.canUndo).toBe(false)
    expect(store.history.canRedo).toBe(false)
  })

  it('undo after the first edit returns the loaded tree, not the one the store was born with', () => {
    const store = useTreeStore()
    store.setTree(loadedProject())
    const loadedIds = Object.keys(store.nodes).sort()

    // What a structural action does: apply through the engine, then commit the snapshot.
    store.nodes = renameNode(store.nodes, 'p1', 'Кухня')
    store.history.commit()
    expect(store.nodes.p1.name).toBe('Кухня')

    store.history.undo()
    expect(Object.keys(store.nodes).sort()).toEqual(loadedIds)
    expect(store.nodes.p1.name).toBe('Щиток')
    expect(store.nodeCount).toBe(3)
  })

  it('redo puts the edit back', () => {
    const store = useTreeStore()
    store.setTree(loadedProject())
    store.nodes = renameNode(store.nodes, 'p1', 'Кухня')
    store.history.commit()
    store.history.undo()
    store.history.redo()
    expect(store.nodes.p1.name).toBe('Кухня')
  })

  it('reset does the same for a new project', () => {
    const store = useTreeStore()
    store.setTree(loadedProject())
    store.reset()
    expect(store.nodeCount).toBe(1)
    const entry = store.nodes[store.rootId]
    store.nodes = setNote(store.nodes, store.rootId, 'Ввід 380 В')
    store.history.commit()
    store.history.undo()
    expect(store.nodeCount).toBe(1)
    expect(store.nodes[store.rootId]).toEqual(entry)
  })
})

describe('tree store actions commit exactly one history step (FR-006, FR-011)', () => {
  const steps = (store) => store.history.undoStack.length

  it('add creates the node and commits one step', () => {
    const store = useTreeStore()
    store.setTree(loadedProject())
    const before = steps(store)
    const nodeId = store.add({ parentId: 'root', kind: 'panel', name: 'Другий щиток' })
    expect(store.nodes[nodeId].name).toBe('Другий щиток')
    expect(store.nodes.root.childIds).toContain(nodeId)
    expect(steps(store)).toBe(before + 1)
  })

  it('a refused add commits nothing and leaves the tree untouched', () => {
    const store = useTreeStore()
    store.setTree(loadedProject())
    const before = steps(store)
    const snapshot = store.nodes
    // p1 already holds a consumer, so a panel child is refused (FR-013).
    expect(() => store.add({ parentId: 'p1', kind: 'panel', name: 'Підщиток' })).toThrow(RuleError)
    expect(store.nodes).toBe(snapshot)
    expect(steps(store)).toBe(before)
  })

  it('rename changes one node and commits one step', () => {
    const store = useTreeStore()
    store.setTree(loadedProject())
    const before = steps(store)
    store.rename('p1', 'Кухня')
    expect(store.nodes.p1.name).toBe('Кухня')
    expect(steps(store)).toBe(before + 1)
  })

  it('remove drops the subtree, answers what went, and commits one step', () => {
    const store = useTreeStore()
    store.setTree(loadedProject())
    const before = steps(store)
    const removed = store.remove('p1')
    expect(removed.sort()).toEqual(['c1', 'p1'])
    expect(store.nodeCount).toBe(1)
    expect(steps(store)).toBe(before + 1)
  })

  it('remove moves the selection off a node that no longer exists', () => {
    const store = useTreeStore()
    store.setTree(loadedProject())
    store.select('c1')
    store.remove('p1')
    expect(store.selectedId).toBe('root')
    expect(store.selected).toBeTruthy()
  })

  it('move re-parents the subtree and commits one step', () => {
    const store = useTreeStore()
    store.setTree(loadedProject())
    const second = store.add({ parentId: 'root', kind: 'panel', name: 'Другий щиток' })
    const before = steps(store)
    store.move('p1', second, 0)
    expect(store.nodes.p1.parentId).toBe(second)
    expect(store.nodes.c1.parentId).toBe('p1')
    expect(steps(store)).toBe(before + 1)
  })

  it('reorder changes sibling order and commits one step', () => {
    const store = useTreeStore()
    store.setTree(loadedProject())
    const second = store.add({ parentId: 'root', kind: 'panel', name: 'Другий щиток' })
    const before = steps(store)
    store.reorder(second, 0)
    expect(store.nodes.root.childIds).toEqual([second, 'p1'])
    expect(steps(store)).toBe(before + 1)
  })

  it('undo walks back one action at a time, in order', () => {
    const store = useTreeStore()
    store.setTree(loadedProject())
    store.rename('p1', 'Кухня')
    store.rename('p1', 'Кухня-2')
    store.history.undo()
    expect(store.nodes.p1.name).toBe('Кухня')
    store.history.undo()
    expect(store.nodes.p1.name).toBe('Щиток')
  })
})

describe('tree store carries the note through (FR-012)', () => {
  it('setNote commits one step and undo takes the note back off', () => {
    const store = useTreeStore()
    store.setTree(loadedProject())
    const before = store.history.undoStack.length
    store.setNote('p1', 'другий поверх')
    expect(store.nodes.p1.note).toBe('другий поверх')
    expect(store.history.undoStack.length).toBe(before + 1)
    store.history.undo()
    expect(store.nodes.p1.note).toBeUndefined()
  })
})

describe('tree store applies the structural fix as one undo step (FR-016)', () => {
  const kitchenWithConsumers = () =>
    tree({
      id: 'root',
      kind: 'entry',
      name: 'Ввід',
      children: [
        {
          id: 'p1',
          kind: 'panel',
          name: 'Кухня',
          children: [consumer('c1'), consumer('c2')],
        },
      ],
    })

  it('wraps the existing consumers in a new panel and adds the requested panel beside it', () => {
    const store = useTreeStore()
    store.setTree(kitchenWithConsumers())
    const before = store.history.undoStack.length

    const nodeId = store.wrapConsumersAndAdd({
      parentId: 'p1',
      panelName: 'Освітлення',
      pending: { kind: 'panel', name: 'Розетки' },
    })

    // p1 now holds two panels, and both consumers moved into the first of them.
    const wrapped = store.nodes.p1.childIds
    expect(wrapped).toHaveLength(2)
    const [wrapId] = wrapped
    expect(store.nodes[wrapId].name).toBe('Освітлення')
    expect([...store.nodes[wrapId].childIds].sort()).toEqual(['c1', 'c2'])
    expect(store.nodes.c1.parentId).toBe(wrapId)
    expect(store.nodes[nodeId].name).toBe('Розетки')
    expect(store.nodes.p1.childrenKind).toBe('panels')

    // Three engine operations, one confirmation, one undo step.
    expect(store.history.undoStack.length).toBe(before + 1)
  })

  it('one undo puts the kitchen back exactly as it was', () => {
    const store = useTreeStore()
    store.setTree(kitchenWithConsumers())
    const before = store.nodes

    store.wrapConsumersAndAdd({
      parentId: 'p1',
      panelName: 'Освітлення',
      pending: { kind: 'panel', name: 'Розетки' },
    })
    store.history.undo()

    expect(store.nodes.p1.childIds).toEqual(before.p1.childIds)
    expect(store.nodes.c1.parentId).toBe('p1')
    expect(store.nodeCount).toBe(4)
  })
})

describe('tree store edits the consumer fields, one undo step each (002/FR-014, 002/FR-021)', () => {
  // The reference store holds the shipped tables from the moment it exists, so no load() is needed.
  const loadTypeNamed = (name) =>
    useReferenceTablesStore().tables.loadTypes.find((r) => r.name === name)
  const zoneNamed = (name) => useReferenceTablesStore().tables.zones.find((r) => r.name === name)

  const kitchenWith = (fields) =>
    tree({
      id: 'root',
      kind: 'entry',
      name: 'Ввід',
      children: [{ id: 'p1', kind: 'panel', name: 'Кухня', children: [consumer('c1', fields)] }],
    })

  it('setLoadType copies the row it finds and renames a consumer still named after its load type; one undo restores both', () => {
    const oven = loadTypeNamed('Духова шафа')
    const microwave = loadTypeNamed('Мікрохвильова піч')
    const store = useTreeStore()
    store.setTree(kitchenWith({ name: 'Духова шафа', loadType: oven }))
    const before = store.history.undoStack.length

    store.setLoadType('c1', microwave.id)
    expect(store.nodes.c1.loadType).toEqual(microwave)
    expect(store.nodes.c1.name).toBe('Мікрохвильова піч')
    expect(store.history.undoStack.length).toBe(before + 1)

    store.history.undo()
    expect(store.nodes.c1.loadType).toEqual(oven)
    expect(store.nodes.c1.name).toBe('Духова шафа')
  })

  it('setZone, setCopyValue and setCableSection each commit one step that undo takes back', () => {
    const kitchen = zoneNamed('Кухня')
    const store = useTreeStore()
    store.setTree(kitchenWith({}))
    const before = store.history.undoStack.length

    store.setZone('c1', kitchen.id)
    expect(store.nodes.c1.zone).toEqual(kitchen)
    store.setCopyValue('c1', 'zone', 'leakageMa', 10)
    expect(store.nodes.c1.zone.leakageMa).toBe(10)
    store.setCableSection('c1', 2.5)
    expect(store.nodes.c1.cableSectionMm2).toBe(2.5)
    expect(store.history.undoStack.length).toBe(before + 3)

    store.history.undo()
    expect(store.nodes.c1.cableSectionMm2).toBeNull()
    store.history.undo()
    expect(store.nodes.c1.zone).toEqual(kitchen)
    store.history.undo()
    expect(store.nodes.c1.zone.id).toBe('zn-test')
  })

  it('setCopyValue changes this consumer only, never the table row it was copied from', () => {
    const sockets = loadTypeNamed('Розетки кухні (робоча зона)')
    const store = useTreeStore()
    store.setTree(
      tree({
        id: 'root',
        kind: 'entry',
        name: 'Ввід',
        children: [
          {
            id: 'p1',
            kind: 'panel',
            name: 'Кухня',
            children: [
              consumer('c1', { loadType: sockets }),
              consumer('c2', { loadType: sockets }),
            ],
          },
        ],
      }),
    )

    store.setCopyValue('c1', 'loadType', 'demandFactor', 0.6)
    expect(store.nodes.c1.loadType.demandFactor).toBe(0.6)
    expect(store.nodes.c2.loadType.demandFactor).toBe(sockets.demandFactor)
    expect(loadTypeNamed('Розетки кухні (робоча зона)').demandFactor).toBe(sockets.demandFactor)
  })

  it('an edit in the reference tables changes no consumer (SC-007)', async () => {
    setFs(new MemoryFs({ dataDir: '/memfs/data' }))
    try {
      const reference = useReferenceTablesStore()
      const sockets = loadTypeNamed('Розетки кухні (робоча зона)')
      const store = useTreeStore()
      store.setTree(kitchenWith({ name: sockets.name, loadType: sockets }))
      const copied = store.nodes.c1

      await reference.updateCell('loadTypes', sockets.id, 'demandFactor', '0,5')
      await reference.updateCell('loadTypes', sockets.id, 'name', 'Розетки кухні')
      expect(loadTypeNamed('Розетки кухні').demandFactor).toBe(0.5)

      expect(store.nodes.c1).toBe(copied)
      expect(store.nodes.c1.loadType).toEqual(sockets)
    } finally {
      await ReferenceTablesFileService.flush().catch(() => {})
      setFs(null)
    }
  })
})

describe('the tree store gives new nodes the 003 keys (003/FR-003, 003/FR-009)', () => {
  const steps = (store) => store.history.undoStack.length
  /** The shipped incoming device rows as a new panel copies them: each marked not to install. */
  const shippedCopies = () => {
    const rows = useReferenceTablesStore().tables.incomingDevices
    expect(rows).toHaveLength(3)
    return rows.map((row) => ({ ...row, install: false }))
  }

  it('reset gives the entry all seven project properties, empty', () => {
    const store = useTreeStore()
    store.setTree(loadedProject())
    store.reset()
    expect(store.nodes[store.rootId].projectProperties).toEqual({
      supplyPhases: null,
      moduleReservePct: null,
      separateRcdMode: null,
      useGroupRcds: null,
      maxLinesPerGroupRcd: null,
      neutralBreak: null,
      selectiveFeederRcd: null,
    })
  })

  it('add gives a new panel a copy of the reference store’s incoming device rows, in one step', () => {
    const store = useTreeStore()
    store.setTree(loadedProject())
    const before = steps(store)
    const nodeId = store.add({ parentId: 'root', kind: 'panel', name: 'Гараж' })
    expect(store.nodes[nodeId].incomingDevices).toEqual(shippedCopies())
    expect(steps(store)).toBe(before + 1)
  })

  it('wrapConsumersAndAdd gives both new panels the same copy, in one step', () => {
    const store = useTreeStore()
    store.setTree(
      tree({
        id: 'root',
        kind: 'entry',
        name: 'Ввід',
        children: [{ id: 'p1', kind: 'panel', name: 'Кухня', children: [consumer('c1')] }],
      }),
    )
    const before = steps(store)
    const nodeId = store.wrapConsumersAndAdd({
      parentId: 'p1',
      panelName: 'Освітлення',
      pending: { kind: 'panel', name: 'Розетки' },
    })
    const wrapId = store.nodes.p1.childIds.find((id) => id !== nodeId)
    expect(store.nodes[wrapId].incomingDevices).toEqual(shippedCopies())
    expect(store.nodes[nodeId].incomingDevices).toEqual(shippedCopies())
    expect(steps(store)).toBe(before + 1)
  })
})

describe('tree store setProjectProperty is one undo step (003/FR-021, US1 scenario 5)', () => {
  const steps = (store) => store.history.undoStack.length
  const reserve = (store) => store.nodes[store.rootId].projectProperties.moduleReservePct

  it('commits one step', () => {
    const store = useTreeStore()
    store.setTree(loadedProject())
    const before = steps(store)

    store.setProjectProperty('moduleReservePct', 20)

    expect(reserve(store)).toBe(20)
    expect(steps(store)).toBe(before + 1)
  })

  it('adds no step for a refused value, and keeps the stored one', () => {
    const store = useTreeStore()
    store.setTree(loadedProject())
    store.setProjectProperty('moduleReservePct', 20)
    const before = steps(store)

    expect(() => store.setProjectProperty('moduleReservePct', -5)).toThrow(RuleError)

    expect(reserve(store)).toBe(20)
    expect(steps(store)).toBe(before)
  })

  it('undo brings a cleared value back and redo clears it again', () => {
    const store = useTreeStore()
    store.setTree(loadedProject())
    store.setProjectProperty('moduleReservePct', 25)
    store.setProjectProperty('moduleReservePct', null)

    store.history.undo()
    expect(reserve(store)).toBe(25)
    store.history.redo()
    expect(reserve(store)).toBeNull()
  })
})

describe('tree store setPanelOverride is one undo step (003/FR-021, US2 scenario 3)', () => {
  const steps = (store) => store.history.undoStack.length
  const own = (store) => store.nodes.p1.overrides.moduleReservePct

  it('commits one step', () => {
    const store = useTreeStore()
    store.setTree(loadedProject())
    const before = steps(store)

    store.setPanelOverride('p1', 'moduleReservePct', 40)

    expect(own(store)).toBe(40)
    expect(steps(store)).toBe(before + 1)
  })

  it('undo after a reset brings the own value back', () => {
    const store = useTreeStore()
    store.setTree(loadedProject())
    store.setPanelOverride('p1', 'moduleReservePct', 40)
    store.setPanelOverride('p1', 'moduleReservePct', null)

    store.history.undo()

    expect(own(store)).toBe(40)
  })
})

describe('tree store setPanelFeedPhases is one undo step (004/FR-023)', () => {
  const steps = (store) => store.history.undoStack.length

  it('commits one step, and undo after a reset brings the own value back', () => {
    const store = useTreeStore()
    store.setTree(loadedProject())
    const before = steps(store)

    store.setPanelFeedPhases('p1', 3)
    expect(store.nodes.p1.feedPhases).toBe(3)
    expect(steps(store)).toBe(before + 1)

    store.setPanelFeedPhases('p1', null)
    store.history.undo()
    expect(store.nodes.p1.feedPhases).toBe(3)
  })
})

describe('tree store marks (003/FR-009, 003/FR-021, 003/SC-006, US3 scenarios 4–5)', () => {
  const steps = (store) => store.history.undoStack.length
  const names = (rows) => rows.map((row) => row.name)

  it('each mark change is one undo step', () => {
    const store = useTreeStore()
    store.setTree(loadedProject())
    const floorId = store.add({ parentId: 'root', kind: 'panel', name: 'Поверх 1' })
    const deviceId = store.nodes[floorId].incomingDevices[0].id
    const before = steps(store)

    store.setIncomingDeviceMark(floorId, deviceId, true)
    store.setBuySeparately(floorId, 'blankingPlates', true)
    expect(steps(store)).toBe(before + 2)

    store.history.undo()
    expect(store.nodes[floorId].buySeparately.blankingPlates).toBe(false)
    expect(store.nodes[floorId].incomingDevices[0].install).toBe(true)
    store.history.undo()
    expect(store.nodes[floorId].incomingDevices[0].install).toBe(false)
  })

  describe('after edits of the incoming devices table', () => {
    /** Adds «Перемикач мережа-генератор», renames and widens «Рубильник», then deletes it. */
    async function editTable() {
      const reference = useReferenceTablesStore()
      const isolator = reference.tables.incomingDevices.find((row) => row.name === 'Рубильник')
      await reference.addRow('incomingDevices', 'Перемикач мережа-генератор')
      await reference.updateCell('incomingDevices', isolator.id, 'name', 'Рубильник 63 А')
      await reference.updateCell('incomingDevices', isolator.id, 'width1ph', '3')
      await reference.deleteRow('incomingDevices', isolator.id)
    }

    beforeEach(() => {
      setFs(new MemoryFs({ dataDir: '/memfs/data' }))
    })

    afterEach(async () => {
      await ReferenceTablesFileService.flush().catch(() => {})
      setFs(null)
    })

    it('an existing panel keeps its copy as it was', async () => {
      const store = useTreeStore()
      store.setTree(loadedProject())
      const floorId = store.add({ parentId: 'root', kind: 'panel', name: 'Поверх 1' })
      store.setIncomingDeviceMark(floorId, store.nodes[floorId].incomingDevices[2].id, true)
      const copied = structuredClone(store.nodes[floorId].incomingDevices)

      await editTable()

      expect(store.nodes[floorId].incomingDevices).toEqual(copied)
    })

    it('a panel added afterwards copies the table as it now is', async () => {
      const store = useTreeStore()
      store.setTree(loadedProject())

      await editTable()
      const floorId = store.add({ parentId: 'root', kind: 'panel', name: 'Поверх 2' })

      expect(names(store.nodes[floorId].incomingDevices)).toEqual([
        'Реле напруги',
        'ОПН',
        'Перемикач мережа-генератор',
      ])
      expect(store.nodes[floorId].incomingDevices).toEqual(
        useReferenceTablesStore().tables.incomingDevices.map((row) => ({ ...row, install: false })),
      )
    })
  })
})

describe('the tree store calculates every panel (004/FR-019)', () => {
  /**
   * Entry → «Кухня» with five consumers whose zone needs no RCD: six 1P breakers in all, 8 modules
   * with the reserve, so 12 × 1. Two modules a breaker make 15, so 18 × 1.
   */
  function kitchen(store) {
    const zone = useReferenceTablesStore().tables.zones.find(
      (row) => row.name === 'Критична безперервна лінія',
    )
    store.setTree(
      tree({
        id: 'root',
        kind: 'entry',
        name: 'Ввід',
        children: [
          {
            id: 'p1',
            kind: 'panel',
            name: 'Кухня',
            children: ['c1', 'c2', 'c3', 'c4', 'c5'].map((id) => consumer(id, { zone })),
          },
        ],
      }),
    )
  }
  const breakerPoles = (store) =>
    store.results.panels.p1.devices
      .filter((device) => device.kind === 'breaker')
      .map((device) => device.poles)
  const enclosure = (store) => store.results.panels.p1.enclosure
  const SMALL = { rowModularity: 12, rowCount: 1 }
  const LARGER = { rowModularity: 18, rowCount: 1 }

  it('follows a project property, and undo brings the results back', () => {
    const store = useTreeStore()
    kitchen(store)
    expect(breakerPoles(store)).toEqual(Array(5).fill('1P'))
    expect(enclosure(store)).toEqual(SMALL)

    store.setProjectProperty('neutralBreak', true)
    expect(breakerPoles(store)).toEqual(Array(5).fill('1P+N'))
    expect(enclosure(store)).toEqual(LARGER)

    store.history.undo()
    expect(breakerPoles(store)).toEqual(Array(5).fill('1P'))
    expect(enclosure(store)).toEqual(SMALL)
  })

  it('follows an edit in «Ширина за полюсністю» with no history step', async () => {
    setFs(new MemoryFs({ dataDir: '/memfs/data' }))
    try {
      const store = useTreeStore()
      const reference = useReferenceTablesStore()
      kitchen(store)
      const steps = store.history.undoStack.length
      expect(enclosure(store)).toEqual(SMALL)

      const onePole = reference.tables.deviceWidths.find((row) => row.name === '1P')
      await reference.updateCell('deviceWidths', onePole.id, 'widthModules', '2')

      expect(store.results.panels.p1.occupiedModules).toBe(12)
      expect(enclosure(store)).toEqual(LARGER)
      expect(store.nodes.p1.calculated.enclosure).toEqual({ value: LARGER, fixed: false })
      expect(store.history.undoStack.length).toBe(steps)
    } finally {
      await ReferenceTablesFileService.flush().catch(() => {})
      setFs(null)
    }
  })
})

describe('the calculated values: automatic until the electrician fixes them (004/FR-019)', () => {
  /** Entry → «Кухня» with two lighting lines; `calculated` as given, the rest empty. */
  function kitchen(store, calculated = {}) {
    const zone = useReferenceTablesStore().tables.zones.find(
      (row) => row.name === 'Критична безперервна лінія',
    )
    store.setTree(
      tree({
        id: 'root',
        kind: 'entry',
        name: 'Ввід',
        children: [
          {
            id: 'p1',
            kind: 'panel',
            name: 'Кухня',
            calculated,
            children: ['c1', 'c2'].map((id) => consumer(id, { zone })),
          },
        ],
      }),
    )
  }
  const shown = (store, field, nodeId = 'p1') => store.shownValue(nodeId, field)
  const entry = (store, field, nodeId = 'p1') => store.nodes[nodeId].calculated[field]
  const steps = (store) => store.history.undoStack.length
  /** Adds a third lighting line to «Кухня», as the add-consumer dialog does. */
  function addLine(store) {
    const { zones, loadTypes } = useReferenceTablesStore().tables
    const zone = zones.find((row) => row.name === 'Критична безперервна лінія')
    const loadType = loadTypes.find((row) => row.name === 'Освітлення загальне')
    return store.add({ parentId: 'p1', kind: 'consumer', name: 'c3', loadType, zone })
  }
  const LARGE = { rowModularity: 24, rowCount: 1 }

  it('lets the values nobody fixed follow every change, with no proposal', () => {
    const store = useTreeStore()
    kitchen(store)
    expect(shown(store, 'accessoryQuantities').cableGlands).toBe(3)

    addLine(store)

    expect(shown(store, 'accessoryQuantities').cableGlands).toBe(4)
    expect(entry(store, 'accessoryQuantities').fixed).toBe(false)
    expect(store.proposals).toEqual([])
  })

  it('keeps a value set by hand, and proposes the calculation’s once a change moves it', () => {
    const store = useTreeStore()
    kitchen(store)

    const chosen = { rowModularity: 18, rowCount: 1 }

    store.setCalculated('p1', 'enclosure', chosen)
    store.setNote('p1', 'біля вікна')
    expect(store.proposals).toEqual([])

    // 3 modules with a 600 % reserve need 21: the calculation now gives 24 × 1.
    store.setProjectProperty('moduleReservePct', 600)
    expect(shown(store, 'enclosure')).toEqual(chosen)
    expect(store.proposals[0].rows).toEqual([
      expect.objectContaining({ field: 'enclosure', current: chosen, proposed: LARGE }),
    ])
  })

  it('fixes with «Зафіксувати» the panel’s enclosure, composition and quantities and its lines’ group RCD and phase, in one undo step', () => {
    const store = useTreeStore()
    kitchen(store)
    const before = steps(store)
    const quantities = shown(store, 'accessoryQuantities')

    store.fixPanel('p1')

    expect(Object.keys(entry(store, 'accessoryQuantities').own)).toEqual([
      'enclosure',
      'commonNeutralBar',
      'peBar',
      'cableGlands',
      'blankingPlates',
    ])
    expect(entry(store, 'enclosure')?.fixed).toBe(true)
    expect(entry(store, 'phase', 'c1')?.fixed).toBe(true)
    expect(Object.keys(entry(store, 'deviceComposition').own)).toHaveLength(2)
    expect(steps(store)).toBe(before + 1)

    addLine(store)
    expect(shown(store, 'accessoryQuantities')).toEqual(quantities)
    expect(store.proposals[0].panelId).toBe('p1')
  })

  it('fixes the proposals as accepted, a value chosen over one included, in one undo step', () => {
    const store = useTreeStore()
    kitchen(store)
    store.fixPanel('p1')
    addLine(store)
    const glands = store.proposals[0].rows.find(({ row }) => row === 'cableGlands')
    expect(glands).toMatchObject({ current: 3, proposed: 4 })
    const before = steps(store)

    store.acceptProposals('p1', { [glands.key]: 6 })

    expect(shown(store, 'accessoryQuantities')).toMatchObject({ cableGlands: 6, peBar: 4 })
    expect(entry(store, 'accessoryQuantities').own).toMatchObject({ cableGlands: 6, peBar: 4 })
    expect(store.proposals).toEqual([])
    expect(steps(store)).toBe(before + 1)
  })

  it('fixes one row of a list and lets the other rows follow the calculation', () => {
    const store = useTreeStore()
    kitchen(store)

    store.setCalculatedRows('p1', 'accessoryQuantities', { cableGlands: 7 })
    addLine(store)

    expect(shown(store, 'accessoryQuantities')).toMatchObject({ cableGlands: 7, peBar: 4 })
    expect(store.proposals[0].rows.map(({ row }) => row)).toEqual(['cableGlands'])

    store.keepAllProposals()
    store.resetCalculated('p1', 'accessoryQuantities', 'cableGlands')
    expect(shown(store, 'accessoryQuantities').cableGlands).toBe(4)
  })

  it('leaves the fixed values on «Залишити», and does not ask again until a change moves them', () => {
    const store = useTreeStore()
    kitchen(store)
    store.fixPanel('p1')
    const quantities = shown(store, 'accessoryQuantities')
    addLine(store)

    store.keepProposals('p1')
    store.setNote('p1', 'біля вікна')

    expect(shown(store, 'accessoryQuantities')).toEqual(quantities)
    expect(store.proposals).toEqual([])
  })

  it('gives a field back to the calculation with «Скинути»', () => {
    const store = useTreeStore()
    kitchen(store)
    store.setCalculated('p1', 'enclosure', LARGE)

    store.resetCalculated('p1', 'enclosure')

    expect(entry(store, 'enclosure')).toEqual({
      value: store.calculation.p1.enclosure,
      fixed: false,
    })
  })

  it('proposes on request every fixed value the calculation gives otherwise', () => {
    const store = useTreeStore()
    kitchen(store)
    store.fixPanel('p1')
    store.setCalculated('p1', 'enclosure', LARGE)

    store.checkAll()

    expect(store.proposals[0].rows.map(({ field }) => field)).toEqual(['enclosure'])
  })

  it('opens a file with every value as saved, nothing calculated again, until a change moves one', () => {
    const store = useTreeStore()
    kitchen(store, {
      enclosure: { value: LARGE, fixed: true },
      accessoryQuantities: {
        value: {
          enclosure: 1,
          groupNeutralBars: [],
          commonNeutralBar: 9,
          peBar: 9,
          cableGlands: 9,
          blankingPlates: 9,
        },
        fixed: false,
      },
    })

    // The file's quantities are not those the calculation gives now (3 glands): they stay as saved.
    expect(shown(store, 'enclosure')).toEqual(LARGE)
    expect(shown(store, 'accessoryQuantities').cableGlands).toBe(9)
    expect(store.proposals).toEqual([])

    addLine(store)
    expect(shown(store, 'accessoryQuantities').cableGlands).toBe(4)
    expect(shown(store, 'enclosure')).toEqual(LARGE)
  })

  it('proposes what an edit in «Довідники» moves in a fixed value, leaving it as it is, with no history step', async () => {
    setFs(new MemoryFs({ dataDir: '/memfs/data' }))
    try {
      const store = useTreeStore()
      const reference = useReferenceTablesStore()
      kitchen(store)
      store.fixPanel('p1')
      const before = steps(store)
      const fixed = entry(store, 'enclosure')

      const onePole = reference.tables.deviceWidths.find((row) => row.name === '1P')
      await reference.updateCell('deviceWidths', onePole.id, 'widthModules', '5')

      expect(entry(store, 'enclosure')).toBe(fixed)
      expect(steps(store)).toBe(before)
      expect(store.proposals[0].rows.map(({ field }) => field)).toContain('enclosure')
    } finally {
      await ReferenceTablesFileService.flush().catch(() => {})
      setFs(null)
    }
  })
})
