<script setup>
// The calculation never changes a value the electrician fixed (004/FR-019). A change that would give
// a fixed value another one leaves it waiting here: per panel, one row a point, what is fixed now
// beside what the calculation proposes. The proposal is chosen with the same fields as in the
// inspector, then the panel's rows are accepted or left as they are.
import { computed, ref, watch } from 'vue'
import { NButton, NModal, NSpace, useThemeVars } from 'naive-ui'
import { useTreeStore } from '../stores/tree.js'
import { CALCULATED_LABELS } from '../config/properties.js'
import {
  accessoryItems,
  deviceRowText,
  enclosureText,
  groupRcdText,
  phaseText,
} from '../engine/calculationText.js'
import { rowOfKey } from '../engine/calculatedRows.js'
import CalculatedValueEditor from './CalculatedValueEditor.vue'

const tree = useTreeStore()
const themeVars = useThemeVars()
const muted = computed(() => ({ color: themeVars.value.textColor3 }))

const TEXT = {
  enclosure: (value) => enclosureText(value) || '—',
  groupRcd: (value) => groupRcdText(value) || 'без',
  phase: (value) => phaseText(value) || '—',
}

/** What the electrician chose over a proposal, by key; a key absent here takes the proposal. */
const chosen = ref({})

// A proposal decided or gone takes its choice with it.
watch(
  () => tree.proposals,
  (groups) => {
    const keys = new Set(groups.flatMap((group) => group.rows.map((row) => row.key)))
    chosen.value = Object.fromEntries(Object.entries(chosen.value).filter(([key]) => keys.has(key)))
  },
)

const show = computed(() => tree.proposals.length > 0)
const valueOf = (row) => (row.key in chosen.value ? chosen.value[row.key] : row.proposed)

function choose(row, value) {
  chosen.value = { ...chosen.value, [row.key]: value }
}

/** A row of a list as its line names it: a device of the composition, or an accessory. */
function rowLabel(row) {
  if (row.field === 'deviceComposition') return deviceRowText(rowOfKey(row.row))
  return accessoryItems(row.list).find((item) => item.path === row.row)?.label ?? row.row
}

/** The lines of a panel's group, one a point: a field, or one fixed row of a list. */
function linesOf(group) {
  return group.rows.map((row) => {
    const owner = row.nodeId === group.panelId ? '' : `${row.nodeName} · `
    if (row.row === null) {
      return {
        row,
        label: owner + CALCULATED_LABELS[row.field],
        current: TEXT[row.field](row.current),
        type: row.field,
      }
    }
    return {
      row,
      label: owner + rowLabel(row),
      current: row.current || row.current === 0 ? String(row.current) : '—',
      type: 'count',
    }
  })
}

function accept(group) {
  const values = {}
  for (const row of group.rows) if (row.key in chosen.value) values[row.key] = chosen.value[row.key]
  tree.acceptProposals(group.panelId, values)
}
</script>

<template>
  <n-modal
    :show="show"
    preset="card"
    title="Розрахунок пропонує змінити зафіксоване"
    :mask-closable="false"
    :closable="false"
    style="width: min(820px, 94vw)"
  >
    <div data-proposals class="proposals">
      <section
        v-for="group in tree.proposals"
        :key="group.panelId"
        :data-proposal-panel="group.panelId"
        class="group"
      >
        <div class="panel-name">{{ group.panelName }}</div>
        <div class="table">
          <span class="head" :style="muted">Пункт</span>
          <span class="head" :style="muted">Зараз</span>
          <span class="head" :style="muted">Пропоную</span>
          <template v-for="line in linesOf(group)" :key="line.row.key">
            <span :data-proposal-label="line.row.key">{{ line.label }}</span>
            <span :data-current="line.row.key">{{ line.current }}</span>
            <calculated-value-editor
              :data-proposed="line.row.key"
              :type="line.type"
              :value="valueOf(line.row)"
              :node-id="line.row.nodeId"
              :nullable="line.row.row === 'blankingPlates'"
              @update="(value) => choose(line.row, value)"
            />
          </template>
        </div>
        <n-space size="small">
          <n-button size="small" type="primary" data-accept @click="accept(group)">
            Прийняти
          </n-button>
          <n-button size="small" data-keep @click="tree.keepProposals(group.panelId)">
            Залишити
          </n-button>
        </n-space>
      </section>
    </div>
    <template #footer>
      <n-button size="small" data-keep-all @click="tree.keepAllProposals()">Залишити все</n-button>
    </template>
  </n-modal>
</template>

<style scoped>
.proposals {
  display: flex;
  flex-direction: column;
  gap: 20px;
  max-height: 65vh;
  overflow-y: auto;
}

.group {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.panel-name {
  font-weight: 600;
}

.table {
  display: grid;
  grid-template-columns: minmax(160px, 1.2fr) minmax(100px, 1fr) minmax(140px, 1fr);
  align-items: center;
  gap: 6px 12px;
}

.head {
  font-size: 12px;
}
</style>
