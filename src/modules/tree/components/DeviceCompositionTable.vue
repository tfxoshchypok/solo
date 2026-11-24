<script setup>
// «Склад апаратів» as a table: one row per kind of device and pole count, with its quantity
// (004/FR-018, 004/FR-019). Each row is fixed on its own: a row the electrician changed keeps its
// quantity and has its reset button; the others follow the calculation and are shown in grey. The
// device is chosen from the kinds the calculation knows, the group RCD settings and the panel's
// incoming devices; the pole count from «Ширина за полюсністю»; the quantity is a number.
//
// Emits `set` with the rows to fix, by row name (0 removes a row), and `reset` with a row's name.
import { computed } from 'vue'
import { NButton, NIcon, NInputGroup, NInputNumber, NSelect } from 'naive-ui'
import { AddOutline, RefreshOutline, TrashOutline } from '@vicons/ionicons5'
import { useReferenceTablesStore } from '@/modules/reference/stores/referenceTables.js'
import { deviceRowText } from '../engine/calculationText.js'
import { rowKey } from '../engine/calculatedRows.js'

const props = defineProps({
  rows: { type: Array, required: true },
  /** The rows the electrician fixed, by row name. */
  own: { type: Object, default: () => ({}) },
  /** Group RCD settings and incoming device names the device choice offers besides the plain kinds. */
  settings: { type: Array, default: () => [] },
  incomingNames: { type: Array, default: () => [] },
})

const emit = defineEmits(['set', 'reset'])
const reference = useReferenceTablesStore()

/** A device as the choice names it: its kind with a group RCD setting or an incoming device name. */
const deviceOf = (row) => ({
  kind: row.kind,
  name: row.kind === 'incomingDevice' ? row.name : null,
  groupRcd: row.kind === 'groupRcd' ? row.groupRcd : null,
})
const deviceKeyOf = (device) => JSON.stringify([device.kind, device.name, device.groupRcd])

const PLAIN = ['incomingBreaker', 'breaker', 'rcbo', 'rcd', 'selectiveRcd']
const RCD_KINDS = ['rcd', 'selectiveRcd', 'groupRcd']

const deviceOptions = computed(() => {
  const devices = [
    ...PLAIN.map((kind) => ({ kind, name: null, groupRcd: null })),
    ...props.settings.map((groupRcd) => ({ kind: 'groupRcd', name: null, groupRcd })),
    ...props.incomingNames.map((name) => ({ kind: 'incomingDevice', name, groupRcd: null })),
    ...props.rows.map(deviceOf),
  ]
  const unique = new Map(devices.map((device) => [deviceKeyOf(device), device]))
  return [...unique.values()].map((device) => ({
    label: deviceRowText({ ...device, poles: null }),
    value: deviceKeyOf(device),
    device,
  }))
})

const poleNames = computed(() =>
  reference.tables.deviceWidths.map((row) => row.name).filter(Boolean),
)
const poleOptions = computed(() => poleNames.value.map((name) => ({ label: name, value: name })))

const quantityOf = (key) => props.rows.find((row) => rowKey(row) === key)?.quantity ?? 0

/** Moves a row's quantity to another device or pole count. */
function moveRow(row, next) {
  const from = rowKey(row)
  const to = rowKey(next)
  if (from === to) return
  emit('set', { [from]: 0, [to]: quantityOf(to) + row.quantity })
}

function chooseDevice(row, key) {
  const { device } = deviceOptions.value.find((option) => option.value === key)
  const poles =
    device.kind === 'incomingDevice'
      ? null
      : (row.poles ?? (RCD_KINDS.includes(device.kind) ? '2P' : '1P'))
  moveRow(row, { ...device, poles })
}

/** A new row: the first breaker pole count the table does not hold yet, else one more of the first. */
function add() {
  const shown = new Set(props.rows.map(rowKey))
  const candidates = poleNames.value.map((poles) =>
    rowKey({ kind: 'breaker', poles, name: null, groupRcd: null }),
  )
  const key = candidates.find((candidate) => !shown.has(candidate)) ?? candidates[0]
  emit('set', { [key]: quantityOf(key) + 1 })
}
</script>

<template>
  <div class="composition">
    <span class="head">Апарат</span>
    <span class="head">Полюсність</span>
    <span class="head">Кількість</span>
    <template v-for="(row, index) in rows" :key="rowKey(row)">
      <n-select
        size="small"
        :class="{ auto: !(rowKey(row) in own) }"
        :data-device-row="index"
        :data-device-text="`${deviceRowText(row)} × ${row.quantity}`"
        :data-device-fixed="rowKey(row) in own ? '' : undefined"
        :value="deviceKeyOf(deviceOf(row))"
        :options="deviceOptions"
        :virtual-scroll="false"
        @update:value="(key) => chooseDevice(row, key)"
      />
      <n-select
        v-if="row.kind !== 'incomingDevice'"
        size="small"
        :class="{ auto: !(rowKey(row) in own) }"
        :value="row.poles"
        :options="poleOptions"
        :virtual-scroll="false"
        @update:value="(poles) => moveRow(row, { ...row, poles })"
      />
      <span v-else class="dash">—</span>
      <n-input-group>
        <n-input-number
          size="small"
          :class="{ auto: !(rowKey(row) in own) }"
          :value="row.quantity"
          :min="1"
          :precision="0"
          :show-button="false"
          :data-device-quantity="index"
          @update:value="(quantity) => emit('set', { [rowKey(row)]: Math.max(1, quantity ?? 1) })"
        />
        <n-button
          v-if="rowKey(row) in own"
          size="small"
          title="Скинути до розрахунку"
          aria-label="Скинути до розрахунку"
          :data-device-reset="index"
          @click="emit('reset', rowKey(row))"
        >
          <template #icon>
            <n-icon><RefreshOutline /></n-icon>
          </template>
        </n-button>
        <n-button
          size="small"
          title="Видалити рядок"
          aria-label="Видалити рядок"
          :data-device-remove="index"
          @click="emit('set', { [rowKey(row)]: 0 })"
        >
          <template #icon>
            <n-icon><TrashOutline /></n-icon>
          </template>
        </n-button>
      </n-input-group>
    </template>
    <n-button
      class="add"
      size="small"
      title="Додати апарат"
      aria-label="Додати апарат"
      data-device-add
      @click="add"
    >
      <template #icon>
        <n-icon><AddOutline /></n-icon>
      </template>
    </n-button>
  </div>
</template>

<style scoped>
.composition {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 0.8fr) minmax(0, 1fr);
  align-items: center;
  gap: 4px 6px;
  width: 100%;
}

.auto :deep(.n-base-selection-label),
.auto :deep(input) {
  opacity: 0.6;
}

.head {
  font-size: 12px;
  opacity: 0.6;
}

.dash {
  padding-left: 8px;
  opacity: 0.6;
}

.add {
  grid-column: 1 / -1;
  justify-self: start;
}
</style>
