// The normalized tree, the selection, and the undo/redo handle.
//
// The store calls engines and reads the reference tables store, to find the row a consumer copies
// (002/FR-010); it never touches the filesystem. Structural
// change goes through treeOps, which returns a new frozen map, so `commit()` on the history handle
// costs a reference rather than a deep clone — that is why `clone: false` is correct here (R5).
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { useManualRefHistory } from '@vueuse/core'
import { freeze } from 'immer'
import { childrenKindAfter } from '../engine/homogeneity.js'
import { useReferenceTablesStore } from '@/modules/reference/stores/referenceTables.js'
import {
  addNode,
  moveNode,
  removeNode,
  renameNode,
  reorderSibling,
  setNote as setNoteOn,
  setConsumerLoadType,
  setConsumerZone,
  setConsumerCopyValue,
  setCableSection as setCableSectionOn,
  setCalculatedEntries,
  wrapChildrenInPanel,
} from '../engine/treeOps.js'
import {
  setBuySeparately as setBuySeparatelyOn,
  setIncomingDeviceMark as setIncomingDeviceMarkOn,
  setPanelFeedPhases as setPanelFeedPhasesOn,
  setPanelOverride as setPanelOverrideOn,
  setProjectProperty as setProjectPropertyOn,
} from '../engine/panelProperties.js'
import {
  LINE_FIELDS,
  PANEL_FIELDS,
  autoValues,
  calculateProject,
} from '../engine/panelCalculation.js'
import { ROW_FIELDS, ownRows, rowValue, rowsOf, withOwnRows } from '../engine/calculatedRows.js'

/** Steps of undo history kept. 100 snapshots of a 500-node map is a few megabytes (R5). */
export const HISTORY_CAPACITY = 100

/** A new project is exactly one node of kind `entry` (FR-002), its properties empty (003/FR-003). */
export function createEmptyTree(name = 'Ввід') {
  const rootId = `n-${globalThis.crypto.randomUUID()}`
  return {
    rootId,
    nodes: freeze(
      {
        [rootId]: {
          id: rootId,
          kind: 'entry',
          name,
          parentId: null,
          childIds: [],
          childrenKind: 'undecided',
          projectProperties: {
            supplyPhases: null,
            moduleReservePct: null,
            separateRcdMode: null,
            useGroupRcds: null,
            maxLinesPerGroupRcd: null,
            neutralBreak: null,
            selectiveFeederRcd: null,
          },
        },
      },
      true,
    ),
  }
}

export const useTreeStore = defineStore('tree', () => {
  const initial = createEmptyTree()
  const nodes = ref(initial.nodes)
  const rootId = ref(initial.rootId)
  const selectedId = ref(initial.rootId)
  const expandedIds = ref([initial.rootId])

  const history = useManualRefHistory(nodes, { capacity: HISTORY_CAPACITY, clone: false })

  const root = computed(() => nodes.value[rootId.value])
  const selected = computed(() => (selectedId.value ? nodes.value[selectedId.value] : null))
  const nodeCount = computed(() => Object.keys(nodes.value).length)

  /**
   * Every panel calculated from the tree and the reference tables. A calculated field the
   * electrician did not fix shows this and follows it; a fixed one keeps its value (004/FR-019).
   */
  const results = computed(() =>
    calculateProject(nodes.value, rootId.value, useReferenceTablesStore().tables),
  )
  /** What the calculation gives each calculated field now. */
  const calculation = computed(() => autoValues(nodes.value, results.value))

  const isRows = (field) => ROW_FIELDS.includes(field)
  /** A list's entry: the calculation's value, and the fixed rows when there are any. */
  const listEntry = (value, own) =>
    Object.keys(own).length ? { value, fixed: false, own } : { value, fixed: false }

  /**
   * A calculated field as shown: a fixed value, or the calculation's as the project holds it; a list
   * with its fixed rows put over the calculation's.
   */
  function shownValue(nodeId, field) {
    const entry = nodes.value[nodeId]?.calculated?.[field]
    const value = entry ? entry.value : (calculation.value[nodeId]?.[field] ?? null)
    return isRows(field) ? withOwnRows(field, value, ownRows(field, entry)) : value
  }

  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

  // The calculation at the last check: a fixed value is proposed only when a change moves the
  // calculation's value, so a value the electrician fixed is not asked about again and again.
  let checkedValues = null
  // Set while the store itself replaces `nodes`, so the watch below leaves that change to the caller.
  let applying = false
  /** The fixed values waiting for the electrician's decision: a field, or one row of a list. */
  const pendingKeys = ref([])
  const keyOf = (nodeId, field, row = null) => JSON.stringify([nodeId, field, row])

  function addPending(keys) {
    if (keys.length) pendingKeys.value = [...new Set([...pendingKeys.value, ...keys])]
  }

  function dropPending(keys) {
    const gone = new Set(keys)
    pendingKeys.value = pendingKeys.value.filter((key) => !gone.has(key))
  }

  /**
   * What the latest change moved in the calculation. A value not fixed takes the calculation's, so the
   * project always holds what is shown; a fixed value, or a fixed row of a list, the change moved away
   * from is flagged for the electrician. A value nothing moved stays as it is, as the file saved it
   * (004/FR-019, 004/FR-020).
   */
  function check() {
    const now = calculation.value
    const flagged = []
    const updates = []
    for (const [nodeId, fields] of Object.entries(now)) {
      for (const [field, value] of Object.entries(fields)) {
        const entry = nodes.value[nodeId].calculated[field]
        const before = checkedValues?.[nodeId]?.[field]
        const moved = !checkedValues?.[nodeId] || !same(before, value)
        if (!isRows(field)) {
          if (entry?.fixed) {
            if (moved && !same(entry.value, value)) flagged.push(keyOf(nodeId, field))
          } else if ((moved || !entry) && !(entry && same(entry.value, value))) {
            updates.push({ nodeId, field, entry: { value, fixed: false } })
          }
          continue
        }
        const own = ownRows(field, entry)
        for (const [row, kept] of Object.entries(own)) {
          const given = rowValue(field, value, row)
          const rowMoved = !checkedValues?.[nodeId] || rowValue(field, before, row) !== given
          if (rowMoved && kept !== given) flagged.push(keyOf(nodeId, field, row))
        }
        // An entry that fixed a whole list becomes the calculation's value with every row fixed.
        const whole = entry?.fixed && !entry.own
        if (!entry || whole || (moved && !same(entry.value, value))) {
          updates.push({ nodeId, field, entry: listEntry(value, own) })
        }
      }
    }
    checkedValues = now
    return { flagged, updates }
  }

  /** Writes the calculation's values into the fields not fixed, outside any undo step. */
  function writeUpdates(updates) {
    if (!updates.length) return
    applying = true
    try {
      nodes.value = setCalculatedEntries(nodes.value, updates)
    } finally {
      applying = false
    }
  }

  /**
   * The proposals waiting for a decision, one group per panel: its own fields and the line fields of
   * its consumers and sub-panels, each fixed value or fixed row beside the calculation's.
   */
  const proposals = computed(() => {
    const groups = new Map()
    for (const key of pendingKeys.value) {
      const [nodeId, field, row] = JSON.parse(key)
      const node = nodes.value[nodeId]
      const entry = node?.calculated[field]
      if (!entry) continue
      const given = calculation.value[nodeId]?.[field] ?? null
      let current
      let proposed
      if (row === null) {
        if (!entry.fixed) continue
        current = entry.value
        proposed = given
      } else {
        const own = ownRows(field, entry)
        if (!(row in own)) continue
        current = own[row]
        proposed = rowValue(field, given, row)
      }
      if (same(current, proposed)) continue
      const panelId = PANEL_FIELDS.includes(field) ? nodeId : node.parentId
      if (!groups.has(panelId)) {
        groups.set(panelId, { panelId, panelName: nodes.value[panelId].name, rows: [] })
      }
      groups.get(panelId).rows.push({
        key,
        nodeId,
        nodeName: node.name,
        field,
        row,
        current,
        proposed,
        // The list the row belongs to, as the calculation gives it, to name the row by.
        list: row === null ? null : (given ?? entry.value),
      })
    }
    return [...groups.values()]
  })

  // An undo or a redo brings back the values as they were; what it moves in a fixed value waits for
  // the electrician like any other change.
  watch(
    nodes,
    () => {
      if (applying) return
      addPending(check().flagged)
    },
    { flush: 'sync' },
  )

  // An edit of the reference tables is a change too: the values not fixed follow it, and what it moves
  // in a fixed value waits for the electrician.
  watch(
    () => useReferenceTablesStore().tables,
    () => {
      if (applying) return
      const { flagged, updates } = check()
      writeUpdates(updates)
      addPending(flagged)
    },
    { flush: 'sync' },
  )

  /**
   * The nested array `n-tree` wants. `children` is derived here and never stored, so `childIds`
   * stays the single source of sibling order.
   */
  const nestedOptions = computed(() => {
    const build = (id) => {
      const node = nodes.value[id]
      if (!node) return null
      const option = {
        key: node.id,
        label: node.name,
        kind: node.kind,
        node,
      }
      if (node.kind === 'consumer') {
        option.isLeaf = true
      } else {
        option.isLeaf = false
        option.childrenKind = childrenKindAfter(nodes.value, node.id)
        option.children = node.childIds.map(build).filter(Boolean)
      }
      return option
    }
    const built = build(rootId.value)
    return built ? [built] : []
  })

  /**
   * Replaces the whole tree — used by project load and by "new project". Every value the file holds
   * is shown as it was saved, nothing calculated again; only a field it leaves empty, as a file
   * written before the calculation did, is filled. A change made afterwards moves the values not
   * fixed (004/FR-020).
   */
  function setTree({ nodes: nextNodes, rootId: nextRootId }) {
    applying = true
    try {
      rootId.value = nextRootId
      nodes.value = freeze(nextNodes, true)
      const empty = []
      for (const [nodeId, fields] of Object.entries(calculation.value)) {
        for (const [field, value] of Object.entries(fields)) {
          if (!nodes.value[nodeId].calculated[field]) {
            empty.push({ nodeId, field, entry: { value, fixed: false } })
          }
        }
      }
      if (empty.length) nodes.value = setCalculatedEntries(nodes.value, empty)
      checkedValues = calculation.value
      pendingKeys.value = []
    } finally {
      applying = false
    }
    selectedId.value = nextRootId
    expandedIds.value = [nextRootId]
    // `commit()` before `clear()`, and in that order: `clear()` empties both stacks but leaves the
    // handle's `last` snapshot pointing at the tree from before the load, so the next commit would
    // push that one onto the undo stack and the first undo would throw the loaded project away.
    // `commit()` re-reads the source into `last`, `clear()` then drops the entry it just pushed.
    history.commit()
    history.clear()
  }

  function reset() {
    setTree(createEmptyTree())
  }

  function select(nodeId) {
    selectedId.value = nodeId
  }

  /**
   * Every structural action has the same three beats: call the engine, take the map it returns,
   * commit one history step. A `RuleError` escapes before the assignment, so a refused action
   * leaves both the tree and the history exactly as they were — which is what lets the UI catch
   * it and offer the fix without first undoing anything (FR-011, FR-015).
   */
  function apply(nextNodes) {
    applying = true
    try {
      nodes.value = nextNodes
      // The values not fixed take the calculation's in the same undo step.
      const { flagged, updates } = check()
      if (updates.length) nodes.value = setCalculatedEntries(nodes.value, updates)
      addPending(flagged)
    } finally {
      applying = false
    }
    history.commit()
  }

  // A value chosen in a window may come wrapped by Vue's reactivity; the tree holds plain data.
  const plain = (value) =>
    value === null || value === undefined ? null : JSON.parse(JSON.stringify(value))
  const fixedEntry = (value) => ({ value: plain(value), fixed: true })

  /** A list's entry with rows fixed (`sets`) and rows given back to the calculation (`resets`). */
  function rowsEntry(nodeId, field, sets = {}, resets = []) {
    const entry = nodes.value[nodeId].calculated[field]
    const own = { ...ownRows(field, entry), ...plain(sets) }
    for (const row of resets) delete own[row]
    const value =
      entry && !(entry.fixed && !entry.own) ? entry.value : calculation.value[nodeId][field]
    return listEntry(value, own)
  }

  /**
   * Fixes a panel's proposals as the electrician accepted them, each the calculation's value or the
   * one they chose over it in `values` (by key); one undo step.
   */
  function acceptProposals(panelId, values = {}) {
    const group = proposals.value.find((candidate) => candidate.panelId === panelId)
    if (!group) return
    dropPending(group.rows.map((row) => row.key))
    const fields = []
    const lists = new Map()
    for (const { key, nodeId, field, row, proposed } of group.rows) {
      const value = key in values ? values[key] : proposed
      if (row === null) {
        fields.push({ nodeId, field, entry: fixedEntry(value) })
        continue
      }
      const list = JSON.stringify([nodeId, field])
      if (!lists.has(list)) lists.set(list, {})
      lists.get(list)[row] = value
    }
    for (const [list, sets] of lists) {
      const [nodeId, field] = JSON.parse(list)
      fields.push({ nodeId, field, entry: rowsEntry(nodeId, field, sets) })
    }
    apply(setCalculatedEntries(nodes.value, fields))
  }

  /** Leaves a panel's fixed values as they are. */
  function keepProposals(panelId) {
    const group = proposals.value.find((candidate) => candidate.panelId === panelId)
    if (group) dropPending(group.rows.map((row) => row.key))
  }

  function keepAllProposals() {
    pendingKeys.value = []
  }

  /** A calculated value the electrician chose by hand: it is fixed; one undo step (004/FR-019). */
  function setCalculated(nodeId, field, value) {
    dropPending([keyOf(nodeId, field)])
    apply(setCalculatedEntries(nodes.value, [{ nodeId, field, entry: fixedEntry(value) }]))
  }

  /**
   * Rows of a list the electrician set by hand, by row name: each is fixed, the others follow the
   * calculation; one undo step (004/FR-019).
   */
  function setCalculatedRows(nodeId, field, sets) {
    dropPending(Object.keys(sets).map((row) => keyOf(nodeId, field, row)))
    apply(
      setCalculatedEntries(nodes.value, [{ nodeId, field, entry: rowsEntry(nodeId, field, sets) }]),
    )
  }

  /** «Скинути»: the field, or one row of a list, follows the calculation again; one undo step. */
  function resetCalculated(nodeId, field, row = null) {
    dropPending([keyOf(nodeId, field, row)])
    const entry = row === null ? null : rowsEntry(nodeId, field, {}, [row])
    apply(setCalculatedEntries(nodes.value, [{ nodeId, field, entry }]))
  }

  /**
   * «Зафіксувати»: the panel's enclosure, every row of its device composition and accessory
   * quantities, and the group RCD and phase of each of its lines, are fixed as they are shown; one
   * undo step.
   */
  function fixPanel(panelId) {
    const panel = nodes.value[panelId]
    const targets = [
      ...PANEL_FIELDS.map((field) => [panelId, field]),
      ...panel.childIds.flatMap((lineId) => LINE_FIELDS.map((field) => [lineId, field])),
    ]
    const entries = []
    for (const [nodeId, field] of targets) {
      const entry = nodes.value[nodeId].calculated[field]
      if (isRows(field)) {
        const own = ownRows(field, entry)
        const sets = Object.fromEntries(
          rowsOf(field, shownValue(nodeId, field))
            .filter(({ key }) => !(key in own))
            .map(({ key, value }) => [key, value]),
        )
        if (Object.keys(sets).length)
          entries.push({ nodeId, field, entry: rowsEntry(nodeId, field, sets) })
      } else if (!entry?.fixed) {
        entries.push({ nodeId, field, entry: fixedEntry(shownValue(nodeId, field)) })
      }
    }
    if (entries.length) apply(setCalculatedEntries(nodes.value, entries))
  }

  /** On request: proposes every fixed value, or fixed row, the calculation would now give otherwise. */
  function checkAll() {
    const keys = []
    for (const [nodeId, fields] of Object.entries(calculation.value)) {
      for (const [field, value] of Object.entries(fields)) {
        const entry = nodes.value[nodeId].calculated[field]
        if (!isRows(field)) {
          if (entry?.fixed && !same(entry.value, value)) keys.push(keyOf(nodeId, field))
          continue
        }
        for (const [row, kept] of Object.entries(ownRows(field, entry))) {
          if (kept !== rowValue(field, value, row)) keys.push(keyOf(nodeId, field, row))
        }
      }
    }
    addPending(keys)
  }

  /** The rows a new panel copies, as the table stands at this moment (003/FR-009). */
  function incomingDeviceRows() {
    return useReferenceTablesStore().tables.incomingDevices
  }

  function add({ parentId, kind, name, loadType, zone }) {
    const { nodes: next, nodeId } = addNode(nodes.value, {
      parentId,
      kind,
      name,
      loadType,
      zone,
      incomingDevices: incomingDeviceRows(),
    })
    apply(next)
    // The parent opens whatever was added: a new panel is a place the user is about to fill, and a
    // new consumer is a row they need to see to rename it.
    expandTo(parentId)
    return nodeId
  }

  function rename(nodeId, name) {
    apply(renameNode(nodes.value, nodeId, name))
  }

  function setNote(nodeId, note) {
    apply(setNoteOn(nodes.value, nodeId, note))
  }

  /** The row as it stands in the table at this moment; the engine copies it (002/FR-014). */
  function setLoadType(nodeId, loadTypeId) {
    const { loadTypeById } = useReferenceTablesStore()
    apply(setConsumerLoadType(nodes.value, nodeId, loadTypeById.get(loadTypeId)))
  }

  function setZone(nodeId, zoneId) {
    const { zoneById } = useReferenceTablesStore()
    apply(setConsumerZone(nodes.value, nodeId, zoneById.get(zoneId)))
  }

  /** One value of the consumer's copy; the reference tables are never touched (002/FR-021). */
  function setCopyValue(nodeId, part, key, value) {
    apply(setConsumerCopyValue(nodes.value, nodeId, part, key, value))
  }

  function setCableSection(nodeId, mm2) {
    apply(setCableSectionOn(nodes.value, nodeId, mm2))
  }

  /** One project property, set or cleared with `null`; one undo step (003/FR-002, 003/FR-021). */
  function setProjectProperty(key, value) {
    apply(setProjectPropertyOn(nodes.value, rootId.value, key, value))
  }

  /** A panel's own value, set or reset with `null`; one undo step (003/FR-006, 003/FR-021). */
  function setPanelOverride(nodeId, key, value) {
    apply(setPanelOverrideOn(nodes.value, nodeId, key, value))
  }

  /** A panel's own «Фазність вводу», set or cleared with `null`; one undo step (004/FR-023). */
  function setPanelFeedPhases(nodeId, value) {
    apply(setPanelFeedPhasesOn(nodes.value, nodeId, value))
  }

  /** One «встановлювати» mark of a panel; one undo step (003/FR-010, 003/FR-021). */
  function setIncomingDeviceMark(nodeId, deviceId, install) {
    apply(setIncomingDeviceMarkOn(nodes.value, nodeId, deviceId, install))
  }

  /** One «купувати окремо» mark of a panel; one undo step (003/FR-010, 003/FR-021). */
  function setBuySeparately(nodeId, key, checked) {
    apply(setBuySeparatelyOn(nodes.value, nodeId, key, checked))
  }

  /** @returns {string[]} the ids that went, which the confirmation counted beforehand (FR-010) */
  function remove(nodeId) {
    const parentId = nodes.value[nodeId]?.parentId ?? rootId.value
    const { nodes: next, removedIds } = removeNode(nodes.value, nodeId)
    apply(next)
    // Selecting a node that no longer exists leaves the inspector bound to nothing.
    const gone = new Set([nodeId, ...removedIds])
    if (gone.has(selectedId.value)) selectedId.value = next[parentId] ? parentId : rootId.value
    expandedIds.value = expandedIds.value.filter((id) => !gone.has(id))
    return removedIds
  }

  /**
   * The fix FR-016 offers: the panel already holds consumers, the user asked for a sub-panel, so
   * the consumers move into a new sub-panel of their own and the requested one lands beside them.
   *
   * Three engine calls, one `commit`. The user pressed one button, so one undo has to take all of
   * it back — committing per call would leave them pressing undo three times to reverse a single
   * confirmation, with two of the intermediate states being trees they never asked for.
   *
   * @returns {string} the id of the node the user originally wanted to add
   */
  function wrapConsumersAndAdd({ parentId, panelName, pending }) {
    // Chained through a local, never through `nodes.value`: the store must not hold an
    // intermediate tree at any point, or a reactive reader would render one.
    const rows = incomingDeviceRows()
    const wrap = wrapChildrenInPanel(nodes.value, parentId, panelName, rows)
    const added = addNode(wrap.nodes, { parentId, ...pending, incomingDevices: rows })

    apply(added.nodes)
    expandedIds.value = [...new Set([...expandedIds.value, parentId, wrap.nodeId])]
    return added.nodeId
  }

  /**
   * The same fix as `wrapConsumersAndAdd`, for a node that is already in the tree. A user who
   * drags a panel onto a consumer-holding panel, or presses Alt+Right into one, is refused by the
   * same rule and deserves the same one-button way out (SC-002).
   *
   * Two engine calls, one `commit`, for the reason spelled out above: one confirmation has to
   * cost one undo.
   *
   * @returns {string} the id of the node that was moved, which is the one the caller selected
   */
  function wrapConsumersAndMove({ parentId, panelName, nodeId, index }) {
    const wrap = wrapChildrenInPanel(nodes.value, parentId, panelName, incomingDeviceRows())
    const at = index ?? wrap.nodes[parentId].childIds.length
    // Throws before `apply`, so a refused move leaves the wrap unapplied too — the tree never
    // holds the intermediate state where the consumers moved but the node did not arrive.
    const next = moveNode(wrap.nodes, nodeId, parentId, at)

    apply(next)
    expandedIds.value = [...new Set([...expandedIds.value, parentId, wrap.nodeId])]
    return nodeId
  }

  function move(nodeId, newParentId, index = 0) {
    apply(moveNode(nodes.value, nodeId, newParentId, index))
    // Same reason as `add`: a node carried into a collapsed panel would otherwise vanish from view.
    expandTo(newParentId)
  }

  function reorder(nodeId, index) {
    apply(reorderSibling(nodes.value, nodeId, index))
  }

  function setExpanded(ids) {
    expandedIds.value = [...ids]
  }

  /**
   * Opens every ancestor of `nodeId`, the node itself included, so a node the code just touched is
   * actually on screen. Adding a consumer to a collapsed panel used to leave it invisible: the
   * selection moved to a row nobody could see.
   */
  function expandTo(nodeId) {
    const chain = []
    const seen = new Set()
    let current = nodeId
    while (current && nodes.value[current] && !seen.has(current)) {
      seen.add(current)
      chain.push(current)
      current = nodes.value[current].parentId
    }
    if (chain.length === 0) return
    expandedIds.value = [...new Set([...expandedIds.value, ...chain])]
  }

  return {
    nodes,
    rootId,
    selectedId,
    expandedIds,
    root,
    selected,
    nodeCount,
    results,
    calculation,
    shownValue,
    proposals,
    acceptProposals,
    keepProposals,
    keepAllProposals,
    setCalculated,
    setCalculatedRows,
    resetCalculated,
    fixPanel,
    checkAll,
    nestedOptions,
    history,
    setTree,
    reset,
    select,
    setExpanded,
    expandTo,
    add,
    rename,
    setNote,
    setLoadType,
    setZone,
    setCopyValue,
    setCableSection,
    setProjectProperty,
    setPanelOverride,
    setPanelFeedPhases,
    setIncomingDeviceMark,
    setBuySeparately,
    wrapConsumersAndAdd,
    wrapConsumersAndMove,
    remove,
    move,
    reorder,
  }
})
