<script setup>
// One calculated value chosen from what it may be (004/FR-019): an enclosure size of «Типорозміри
// корпусів», a phase, a group RCD of the line's panel, or a count. The inspector and the proposals
// window both edit through it, so a value is never typed as free text. The value is shown as it is,
// fixed or the calculation's; what it is says the field's tag. Choosing a value fixes it.
import { computed } from 'vue'
import { NInputNumber, NSelect } from 'naive-ui'
import { useReferenceTablesStore } from '@/modules/reference/stores/referenceTables.js'
import { useTreeStore } from '../stores/tree.js'
import { enclosureText, groupRcdText, phaseText } from '../engine/calculationText.js'

const props = defineProps({
  /** @type {'enclosure'|'phase'|'groupRcd'|'count'} */
  type: { type: String, required: true },
  value: { type: [Object, Array, Number], default: null },
  /** For a group RCD: the line whose panel's group RCDs are offered. */
  nodeId: { type: String, default: null },
  /** For a count: whether it may be left empty. */
  nullable: { type: Boolean, default: false },
  /** False where nothing is calculated at all, such as a panel with no consumer: the field stays blank. */
  calculated: { type: Boolean, default: true },
})

const emit = defineEmits(['update'])

const tree = useTreeStore()
const reference = useReferenceTablesStore()
const NONE = 'none'

const keyOf = {
  enclosure: (value) => `${value.rowModularity}x${value.rowCount}`,
  phase: (value) => value.join(' '),
  groupRcd: (value) => String(value.number),
}
const textOf = { enclosure: enclosureText, phase: phaseText, groupRcd: groupRcdText }
/** What an empty value reads as: the calculation gives none. */
const EMPTY = { enclosure: 'не підібрано', phase: '—', groupRcd: 'без' }

/** Every value the field may take, each keyed for `NSelect`. */
const choices = computed(() => {
  if (props.type === 'enclosure') {
    return reference.tables.enclosureSizes
      .filter((row) => row.rowModularity !== null && row.rowCount !== null)
      .map(({ rowModularity, rowCount }) => ({ rowModularity, rowCount }))
  }
  if (props.type === 'phase') return [['L1'], ['L2'], ['L3'], ['L1', 'L2', 'L3']]
  if (props.type === 'groupRcd') {
    const panelId = tree.nodes[props.nodeId]?.parentId
    return (tree.results.panels[panelId]?.devices ?? [])
      .filter((device) => device.kind === 'groupRcd')
      .map((device) => device.groupRcd)
  }
  return []
})

const options = computed(() => {
  const list = choices.value.map((choice) => ({
    label: textOf[props.type](choice),
    value: keyOf[props.type](choice),
    choice,
  }))
  // A value fixed earlier stays offered, though the table or the panel no longer has it.
  if (props.value && !list.some((option) => option.value === keyOf[props.type](props.value))) {
    list.push({
      label: textOf[props.type](props.value),
      value: keyOf[props.type](props.value),
      choice: props.value,
    })
  }
  if (props.type === 'groupRcd') list.push({ label: EMPTY.groupRcd, value: NONE, choice: null })
  return list
})

const selected = computed(() => {
  if (props.value) return keyOf[props.type](props.value)
  return props.type === 'groupRcd' && props.calculated ? NONE : null
})

function choose(key) {
  if (key === null) return
  emit('update', options.value.find((option) => option.value === key)?.choice ?? null)
}

function count(number) {
  emit('update', number === null && !props.nullable ? 0 : number)
}
</script>

<template>
  <n-input-number
    v-if="type === 'count'"
    size="small"
    :value="value"
    :min="0"
    :precision="0"
    placeholder="—"
    :show-button="false"
    @update:value="count"
  />
  <n-select
    v-else
    size="small"
    :value="selected"
    :options="options"
    :placeholder="calculated ? EMPTY[type] : ' '"
    :virtual-scroll="false"
    @update:value="choose"
  />
</template>
