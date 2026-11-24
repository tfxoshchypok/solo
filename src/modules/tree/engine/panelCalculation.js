// Every panel of the project calculated by Part 2 of the source document: the devices of each line,
// the group RCDs, the incoming devices, the modules they take, the enclosure chosen for them and the
// phase of each line (004/FR-001 … 004/FR-017, 004/FR-021 … 004/FR-024). Plain data in, plain data
// out: the tree store derives the results on every change and never writes them into the tree
// (research R1).
//
// An empty input is read as its typical value; the stored input stays empty (004/FR-002, research R4).
import builtinTables from '@/data/referenceTables.builtin.json'
import { nameKey } from '@/schemas/index.js'
import { INCOMING_TERMINALS, INCOMING_WIDTH, TYPICAL } from '../config/calculation.js'
import { effectiveProperty } from './panelProperties.js'
import { balancePhases } from './phaseBalance.js'

const PHASE_NAMES = ['L1', 'L2', 'L3']

// `50 × 1.1` is `55.00000000000001` in floating point; far below any real fraction of a module
// (research R7).
const EPSILON = 1e-9

/** Width by pole name, from the edited table, or the shipped one where it has no width (research R6). */
function widthLookup(rows) {
  const shipped = new Map(
    builtinTables.deviceWidths.map((row) => [nameKey(row.name), row.widthModules]),
  )
  const edited = new Map(rows.map((row) => [nameKey(row.name), row.widthModules]))
  return (poles) => edited.get(nameKey(poles)) ?? shipped.get(nameKey(poles))
}

const breakerPoles = (threePhase, neutralBreak) =>
  threePhase ? (neutralBreak ? '4P' : '3P') : neutralBreak ? '1P+N' : '1P'
const rcdPoles = (threePhase) => (threePhase ? '4P' : '2P')

/** `fn` of a node id, worked once per id. */
function memoized(fn) {
  const known = new Map()
  return (nodeId) => {
    if (!known.has(nodeId)) known.set(nodeId, fn(nodeId))
    return known.get(nodeId)
  }
}

const readsThreePhase = ({ loadType }) => (loadType.phases ?? TYPICAL.phases).trim() === '3ф'

/** P × Кп in whole watts (research R8). */
const wattsOf = ({ loadType }) =>
  Math.round(
    (loadType.ratedPowerKw ?? TYPICAL.ratedPowerKw) *
      (loadType.demandFactor ?? TYPICAL.demandFactor) *
      1000,
  )

/**
 * The phases of the tree's panels and lines (004/FR-003, 004/FR-010, 004/FR-024, research R5, R15,
 * R16), each worked once.
 */
function phaseRules(nodes, threePhaseSupply) {
  const hasConsumer = memoized((nodeId) => {
    const node = nodes[nodeId]
    return node.kind === 'consumer' || node.childIds.some(hasConsumer)
  })
  // The default of an empty «Фазність вводу»: a line needs three phases when its consumer reads
  // «3ф», or when its sub-panel's own value is 3ф, or is empty and one of its lines needs them.
  const needsThree = memoized((nodeId) => {
    const node = nodes[nodeId]
    if (node.kind === 'consumer') return readsThreePhase(node)
    if (!hasConsumer(nodeId)) return false
    return (node.feedPhases ?? (node.childIds.some(needsThree) ? 3 : 1)) === 3
  })
  // A panel's own phases: one when its parent is fed single-phase, else its own value or the default;
  // none with no consumer below it.
  const phasesOf = memoized((panelId) => {
    if (!hasConsumer(panelId)) return null
    const panel = nodes[panelId]
    const parent = nodes[panel.parentId]
    const parentThreePhase = parent.kind === 'entry' ? threePhaseSupply : phasesOf(parent.id) === 3
    if (!parentThreePhase) return 1
    return panel.feedPhases ?? (needsThree(panelId) ? 3 : 1)
  })
  // A line is three-phase only in a panel of three phases: a consumer reading «3ф», a sub-panel of
  // three phases.
  const isThreePhaseLine = (lineId) => {
    const line = nodes[lineId]
    return line.kind === 'consumer'
      ? phasesOf(line.parentId) === 3 && readsThreePhase(line)
      : phasesOf(lineId) === 3
  }
  return { hasConsumer, phasesOf, isThreePhaseLine }
}

const needsRcd = ({ zone }) => zone.rcdRequired ?? TYPICAL.rcdRequired
const hasSeparateRcd = ({ zone }) => zone.separateRcd ?? TYPICAL.separateRcd

/**
 * The panel's group RCDs (004/FR-009, research R9): the lines grouped by RCD type and leakage, the
 * groups in the order of their first line, each cut into RCDs of at most `maxLines` lines and numbered
 * across the panel. Each RCD lists its lines in tree order (004/FR-022).
 */
function groupRcdsOf(groupLineIds, nodes, maxLines, isThreePhase) {
  const groups = new Map()
  for (const lineId of groupLineIds) {
    const { loadType, zone } = nodes[lineId]
    const rcdType = loadType.rcdType ?? TYPICAL.rcdType
    const leakageMa = zone.leakageMa ?? TYPICAL.leakageMa
    const key = JSON.stringify([rcdType, leakageMa])
    if (!groups.has(key)) groups.set(key, { rcdType, leakageMa, lineIds: [] })
    groups.get(key).lineIds.push(lineId)
  }
  const rcds = []
  for (const { rcdType, leakageMa, lineIds } of groups.values()) {
    for (let start = 0; start < lineIds.length; start += maxLines) {
      const rcdLineIds = lineIds.slice(start, start + maxLines)
      rcds.push({
        lineIds: rcdLineIds,
        threePhase: rcdLineIds.some(isThreePhase),
        groupRcd: { number: rcds.length + 1, rcdType, leakageMa },
      })
    }
  }
  return rcds
}

/** The panel's effective value of a project property, or its typical value (research R4). */
const inputOf = (nodes, rootId, panelId) => (key) =>
  effectiveProperty(nodes, rootId, panelId, key) ?? TYPICAL[key]

/** The smallest capacity not below `required`; of equal capacities, fewer rows (004/FR-013). */
function chooseEnclosure(rows, required) {
  let best = null
  for (const { rowModularity, rowCount } of rows) {
    if (rowModularity === null || rowCount === null) continue
    const capacity = rowModularity * rowCount
    if (capacity < required) continue
    const bestCapacity = best && best.rowModularity * best.rowCount
    if (
      !best ||
      capacity < bestCapacity ||
      (capacity === bestCapacity && rowCount < best.rowCount)
    ) {
      best = { rowModularity, rowCount }
    }
  }
  return best
}

/**
 * The panel's accessory quantities (004/FR-014): the enclosure itself; an N-bar for each group RCD with
 * a terminal per line under it plus 1; a common N-bar with a terminal per line without a group RCD and
 * per group RCD, plus 1; a PE bar and cable glands of one per line, plus 1; the blanking plates the
 * enclosure leaves free, none known without an enclosure. The marked incoming devices add their
 * terminals to the common N-bar and the PE bar (research R17).
 */
function accessoriesOf(lineCount, groupRcds, enclosure, occupiedModules, incomingTerminals) {
  const groupedLines = groupRcds.reduce((sum, { lineIds }) => sum + lineIds.length, 0)
  return {
    enclosure: 1,
    groupNeutralBars: groupRcds.map(({ lineIds }) => lineIds.length + 1),
    commonNeutralBar: lineCount - groupedLines + groupRcds.length + 1 + incomingTerminals.neutral,
    peBar: lineCount + 1 + incomingTerminals.pe,
    cableGlands: lineCount + 1,
    blankingPlates: enclosure
      ? enclosure.rowModularity * enclosure.rowCount - occupiedModules
      : null,
  }
}

/**
 * Fills the phase of every line (004/FR-016, 004/FR-017, research R8, R14). A panel of three phases
 * splits its single-phase items by the electrician's method, a three-phase sub-panel before its
 * parent, as its sums are the parent's starting sums. A single-phase sub-panel's lines take the phase
 * of its feeding line, worked top-down. A single-phase panel under the entry has no phase to give.
 */
function fillPhases(nodes, rootId, rules, groupRcdsByPanel, lines) {
  const { hasConsumer, phasesOf, isThreePhaseLine } = rules
  /** The index of the one phase the electrician fixed for a line, or `null`. */
  const fixedPhaseIndex = (lineId) => {
    const entry = nodes[lineId].calculated?.phase
    if (!entry?.fixed || entry.value?.length !== 1) return null
    return PHASE_NAMES.indexOf(entry.value[0])
  }
  const loadBelow = memoized((nodeId) => {
    const node = nodes[nodeId]
    if (node.kind === 'consumer') return wattsOf(node)
    return node.childIds.reduce((sum, childId) => sum + loadBelow(childId), 0)
  })

  // The split of a panel of three phases: the phase index of each single-phase line, and the sums.
  const splitOf = memoized((panelId) => {
    const twoPoleRcdOf = new Map()
    for (const { lineIds, threePhase, groupRcd } of groupRcdsByPanel.get(panelId)) {
      if (!threePhase) for (const lineId of lineIds) twoPoleRcdOf.set(lineId, groupRcd.number)
    }
    const start = [0, 0, 0]
    const items = []
    const itemOfRcd = new Map()
    for (const lineId of nodes[panelId].childIds) {
      if (!hasConsumer(lineId)) continue
      if (isThreePhaseLine(lineId)) {
        // A three-phase consumer loads every phase alike and changes no difference.
        if (nodes[lineId].kind === 'panel') {
          splitOf(lineId).sums.forEach((sum, phase) => {
            start[phase] += sum
          })
        }
        continue
      }
      // The lines under one 2P group RCD are one item: the RCD is a single-phase device.
      const rcdNumber = twoPoleRcdOf.get(lineId)
      let item = itemOfRcd.get(rcdNumber)
      if (!item) {
        item = { load: 0, lineIds: [] }
        items.push(item)
        if (rcdNumber !== undefined) itemOfRcd.set(rcdNumber, item)
      }
      item.load += loadBelow(lineId)
      item.lineIds.push(lineId)
    }
    // A phase the electrician fixed stays where it is; the split places the other items around it
    // (004/FR-019).
    const phaseOf = new Map()
    const free = []
    for (const item of items) {
      const fixed = item.lineIds.map(fixedPhaseIndex).find((index) => index !== null)
      if (fixed === undefined) {
        free.push(item)
        continue
      }
      start[fixed] += item.load
      for (const lineId of item.lineIds) phaseOf.set(lineId, fixed)
    }
    const indices = balancePhases(
      free.map(({ load }) => load),
      start,
    )
    const sums = start.slice()
    free.forEach(({ load, lineIds }, k) => {
      sums[indices[k]] += load
      for (const lineId of lineIds) phaseOf.set(lineId, indices[k])
    })
    return { sums, phaseOf }
  })

  // `feedPhase` is the phase of the line that feeds a single-phase panel, null when none names it.
  const fill = (panelId, feedPhase) => {
    const split = phasesOf(panelId) === 3 ? splitOf(panelId) : null
    for (const lineId of nodes[panelId].childIds) {
      if (!hasConsumer(lineId)) continue
      let phase = feedPhase && [...feedPhase]
      if (split) {
        phase = isThreePhaseLine(lineId)
          ? [...PHASE_NAMES]
          : [PHASE_NAMES[split.phaseOf.get(lineId)]]
      }
      lines[lineId].phase = phase
      if (nodes[lineId].kind === 'panel') fill(lineId, phase)
    }
  }
  for (const panelId of nodes[rootId].childIds) {
    if (nodes[panelId].kind === 'panel' && hasConsumer(panelId)) fill(panelId, null)
  }
}

/**
 * @param {object} nodes the tree store's normalized map
 * @param {string} rootId
 * @param {object} tables the reference store's tables; only `enclosureSizes` and `deviceWidths` are read
 * @returns {{ panels: object, lines: object }} as `data-model.md` gives them
 */
export function calculateProject(nodes, rootId, tables) {
  const supplyPhases = nodes[rootId].projectProperties.supplyPhases ?? TYPICAL.supplyPhases
  const rules = phaseRules(nodes, supplyPhases === 3)
  const { hasConsumer, phasesOf, isThreePhaseLine } = rules
  const widthOf = widthLookup(tables.deviceWidths)
  const device = (kind, poles, lineIds, groupRcd = null) => ({
    kind,
    poles,
    modules: widthOf(poles),
    lineIds,
    name: null,
    groupRcd,
  })

  const panels = {}
  const lines = {}
  const groupRcdsByPanel = new Map()
  for (const panel of Object.values(nodes)) {
    // A panel with no consumer below it gets nothing, and is no line of its parent (004/FR-024).
    if (panel.kind !== 'panel' || !hasConsumer(panel.id)) continue
    const input = inputOf(nodes, rootId, panel.id)
    const neutralBreak = input('neutralBreak')
    // The incoming devices follow the panel's own phases (004/FR-010, research R13, R15).
    const phases = phasesOf(panel.id)
    const ownThreePhase = phases === 3

    const devices = [device('incomingBreaker', breakerPoles(ownThreePhase, neutralBreak), [])]
    const incomingTerminals = { neutral: 0, pe: 0 }
    for (const row of panel.incomingDevices) {
      if (!row.install) continue
      const terminals = INCOMING_TERMINALS[row.id]
      if (terminals) {
        incomingTerminals.neutral += terminals.neutral[phases]
        incomingTerminals.pe += terminals.pe
      }
      const width = ownThreePhase ? row.width3ph : row.width1ph
      devices.push({
        kind: 'incomingDevice',
        poles: null,
        modules: width ?? INCOMING_WIDTH[ownThreePhase ? 3 : 1],
        lineIds: [],
        name: row.name,
        groupRcd: null,
      })
    }

    // Each direct child is one line (004/FR-004). A line that needs an RCD but none of its own goes
    // under a group RCD only while the panel groups its lines (004/FR-005, 004/FR-021).
    const useGroupRcds = input('useGroupRcds')
    const groupLineIds = []
    let lineCount = 0
    for (const lineId of panel.childIds) {
      if (!hasConsumer(lineId)) continue
      lineCount += 1
      const line = nodes[lineId]
      const threePhase = isThreePhaseLine(lineId)
      const poles = breakerPoles(threePhase, neutralBreak)
      if (line.kind === 'panel') {
        devices.push(device('breaker', poles, [lineId]))
        if (input('selectiveFeederRcd')) {
          devices.push(device('selectiveRcd', rcdPoles(threePhase), [lineId]))
        }
      } else if (!needsRcd(line)) {
        devices.push(device('breaker', poles, [lineId]))
      } else if (useGroupRcds && !hasSeparateRcd(line)) {
        devices.push(device('breaker', poles, [lineId]))
        groupLineIds.push(lineId)
      } else if (input('separateRcdMode') === 'rcbo') {
        devices.push(device('rcbo', poles, [lineId]))
      } else {
        devices.push(
          device('breaker', poles, [lineId]),
          device('rcd', rcdPoles(threePhase), [lineId]),
        )
      }
      lines[lineId] = { groupRcd: null, phase: null }
    }

    const groupRcds = groupRcdsOf(
      groupLineIds,
      nodes,
      input('maxLinesPerGroupRcd'),
      isThreePhaseLine,
    )
    groupRcdsByPanel.set(panel.id, groupRcds)
    for (const { lineIds, threePhase, groupRcd } of groupRcds) {
      devices.push(device('groupRcd', rcdPoles(threePhase), lineIds, groupRcd))
      for (const lineId of lineIds) lines[lineId].groupRcd = groupRcd
    }

    const occupiedModules = devices.reduce((sum, { modules }) => sum + modules, 0)
    const requiredModules = Math.ceil(
      (occupiedModules * (100 + input('moduleReservePct'))) / 100 - EPSILON,
    )
    const enclosure = chooseEnclosure(tables.enclosureSizes, requiredModules)
    panels[panel.id] = {
      devices,
      phases,
      occupiedModules,
      requiredModules,
      enclosure,
      accessories: accessoriesOf(
        lineCount,
        groupRcds,
        enclosure,
        occupiedModules,
        incomingTerminals,
      ),
    }
  }
  fillPhases(nodes, rootId, rules, groupRcdsByPanel, lines)
  return { panels, lines }
}

/**
 * The panel's devices as the rows of «Склад апаратів»: one per kind of device and pole count, a group
 * RCD's type and leakage, or an incoming device's name, with its quantity, in the order the devices
 * come (004/FR-018, research R10).
 */
export function compositionRows(devices) {
  const rows = new Map()
  for (const { kind, poles, name, groupRcd } of devices) {
    const setting = groupRcd ? { rcdType: groupRcd.rcdType, leakageMa: groupRcd.leakageMa } : null
    const key = JSON.stringify([kind, poles, name, setting])
    if (!rows.has(key)) rows.set(key, { kind, poles, name, groupRcd: setting, quantity: 0 })
    rows.get(key).quantity += 1
  }
  return [...rows.values()]
}

/** The calculated fields of a panel and of a line (004/FR-018). */
export const PANEL_FIELDS = ['enclosure', 'deviceComposition', 'accessoryQuantities']
export const LINE_FIELDS = ['groupRcd', 'phase']

/**
 * What the calculation gives each calculated field of every panel and consumer:
 * `{ [nodeId]: { [field]: value | null } }`, `null` where it gives nothing.
 */
export function autoValues(nodes, results) {
  const values = {}
  for (const node of Object.values(nodes)) {
    if (node.kind === 'entry') continue
    const fields = {}
    if (node.kind === 'panel') {
      const panel = results.panels[node.id]
      fields.enclosure = panel?.enclosure ?? null
      fields.deviceComposition = panel ? compositionRows(panel.devices) : null
      fields.accessoryQuantities = panel?.accessories ?? null
    }
    const line = results.lines[node.id]
    fields.groupRcd = line?.groupRcd ?? null
    fields.phase = line?.phase ?? null
    values[node.id] = fields
  }
  return values
}

/**
 * A copy of `nodes` for the file: each calculated field the electrician did not fix holds the
 * calculation's value, marked not fixed, so the file keeps every value shown (004/FR-020).
 */
export function withAutoValues(nodes, values) {
  const copy = {}
  for (const [nodeId, node] of Object.entries(nodes)) {
    if (!values[nodeId]) {
      copy[nodeId] = node
      continue
    }
    const calculated = { ...node.calculated }
    for (const [field, value] of Object.entries(values[nodeId])) {
      if (!calculated[field]) calculated[field] = { value, fixed: false }
    }
    copy[nodeId] = { ...node, calculated }
  }
  return copy
}
