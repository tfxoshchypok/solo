<script setup>
// The properties of whatever is selected, editable where it stands (FR-029). The entry and a panel
// carry a name and a note (FR-006, FR-012). A consumer shows its own fields — name and cable section —
// and below them, as a group of their own, the copies of its load type and zone rows (002/FR-022).
// Each select shows the copied name whatever the table now says, and choosing a row copies it afresh;
// each copied value is edited on this consumer only (002/FR-015, 002/FR-021, research R14, R17).
// Below name and note, the entry edits the six project properties, and a panel shows the five it may
// override, inherited ones empty with the project's value in grey and the mark «з проекту» (003/FR-002,
// 003/FR-005, 003 research R10, R11).
import { computed, nextTick, ref, watch } from 'vue'
import {
  NButton,
  NCheckbox,
  NEmpty,
  NForm,
  NFormItem,
  NIcon,
  NInput,
  NInputGroup,
  NSelect,
  NTabPane,
  NTabs,
  NTag,
  useMessage,
  useThemeVars,
} from 'naive-ui'
import { useTreeStore } from '../stores/tree.js'
import { accessoryItems } from '../engine/calculationText.js'
import { ROW_FIELDS, ownRows, rowValue } from '../engine/calculatedRows.js'
import { PANEL_FIELDS } from '../engine/panelCalculation.js'
import { LockClosedOutline, RefreshOutline } from '@vicons/ionicons5'
import CalculatedValueEditor from './CalculatedValueEditor.vue'
import DeviceCompositionTable from './DeviceCompositionTable.vue'
import { RuleError } from '../engine/treeOps.js'
import { effectiveProperty, isInherited } from '../engine/panelProperties.js'
import { ACCESSORIES, CALCULATED_LABELS, PROJECT_PROPERTIES } from '../config/properties.js'
import { TYPICAL } from '../config/calculation.js'
import { useReferenceTablesStore } from '@/modules/reference/stores/referenceTables.js'
import { columns } from '@/modules/reference/config/columns.js'
import { formatCell, parseCell, parseNumberCell } from '@/modules/reference/engine/cells.js'
import { TableRuleError } from '@/modules/reference/engine/tableOps.js'
import CellEditor from '@/modules/reference/components/CellEditor.vue'

const tree = useTreeStore()
const reference = useReferenceTablesStore()
const message = useMessage()
const themeVars = useThemeVars()
const muted = computed(() => ({ color: themeVars.value.textColor3 }))

const node = computed(() => tree.selected)

const nameInput = ref(null)

/** F2 in the canvas puts the cursor here — the rename path that needs no pointer (FR-030). */
async function focusName() {
  await nextTick()
  nameInput.value?.focus()
  nameInput.value?.select?.()
}

defineExpose({ focusName })

const KIND_LABEL = { entry: 'Ввід', panel: 'Щиток', consumer: 'Споживач' }
const kindLabel = computed(() => KIND_LABEL[node.value?.kind] ?? '')

/**
 * The text fields hold a draft of their own. `n-input` is controlled — it renders exactly what
 * `value` gives it — so binding it straight to the store meant every keystroke was painted back
 * to the stored name and the field looked frozen. The draft is what the user is typing; the store
 * is what has been committed.
 *
 * Committed on blur and on Enter rather than on every keystroke: one rename is one undo step, so
 * typing a name would otherwise fill the 100-step history with prefixes of it (FR-011).
 */
const nameDraft = ref('')
const noteDraft = ref('')
const sectionDraft = ref('')

// Watching the value, not only the selection: a name changed underneath the field — an undo, a
// rename from elsewhere — has to reach it too. While the user types, the stored value does not
// move, so this does not fight them for the field.
watch(
  () => [node.value?.id, node.value?.name],
  () => {
    nameDraft.value = node.value?.name ?? ''
  },
  { immediate: true },
)

watch(
  () => [node.value?.id, node.value?.note],
  () => {
    noteDraft.value = node.value?.note ?? ''
  },
  { immediate: true },
)

watch(
  () => [node.value?.id, node.value?.cableSectionMm2],
  () => {
    sectionDraft.value = formatCell('number', node.value?.cableSectionMm2)
  },
  { immediate: true },
)

/** A blank name is refused by the schema, so the field returns to the name that still stands. */
function commitName(value) {
  if (!node.value) return
  const next = (value ?? '').trim()
  if (next === '' || next === node.value.name) {
    nameDraft.value = node.value.name
    return
  }
  tree.rename(node.value.id, next)
}

function commitNote(value) {
  if (!node.value) return
  const next = value ?? ''
  if (next === (node.value.note ?? '')) return
  tree.setNote(node.value.id, next)
}

/**
 * The value both row selects are bound to, which no option carries. `NSelect` then always shows the
 * fallback option, labelled with the copied name, whether the row was since renamed or deleted
 * (002/FR-015), and choosing even the row the copy came from reaches the handler (research R14).
 */
const COPY = '@copy'

const optionsOf = (rows) => rows.map((row) => ({ label: row.name, value: row.id }))
const valueColumns = (table) => columns[table].filter((column) => column.key !== 'name')

/** The two copies, in the order the group shows them. Both names change only by choosing a row. */
const copyParts = computed(() => [
  {
    key: 'loadType',
    label: 'Тип навантаження',
    options: optionsOf(reference.tables.loadTypes),
    columns: valueColumns('loadTypes'),
    filterable: true,
  },
  {
    key: 'zone',
    label: 'Зона',
    options: optionsOf(reference.tables.zones),
    columns: valueColumns('zones'),
    filterable: false,
  },
])

/** A refused edit is said out loud; the field then shows what is still stored. */
function refused(error) {
  if (!(error instanceof RuleError) && !(error instanceof TableRuleError)) throw error
  message.warning(error.message)
}

/** Copies the chosen row afresh, the row the copy came from included (002/FR-014). */
function chooseRow(part, rowId) {
  if (node.value?.kind !== 'consumer') return
  try {
    if (part === 'loadType') tree.setLoadType(node.value.id, rowId)
    else tree.setZone(node.value.id, rowId)
  } catch (error) {
    refused(error)
  }
}

/** The input is parsed as the table parses it, so both refuse the same text (research R16). */
function commitCopy(part, column, input) {
  if (node.value?.kind !== 'consumer') return
  try {
    tree.setCopyValue(node.value.id, part, column.key, parseCell(column.kind, input))
  } catch (error) {
    refused(error)
  }
}

/** The text the editor parses as the table does, then the engine checks against the property's rule. */
function commitProjectProperty(property, input) {
  try {
    tree.setProjectProperty(property.key, parseCell(property.kind, input))
  } catch (error) {
    refused(error)
  }
}

/** An empty commit gives `null`, as «Скинути» does: the panel inherits again (003/FR-006). */
function commitPanelOverride(property, input) {
  if (node.value?.kind !== 'panel') return
  try {
    tree.setPanelOverride(node.value.id, property.key, parseCell(property.kind, input))
  } catch (error) {
    refused(error)
  }
}

const OVERRIDABLE = PROJECT_PROPERTIES.filter((property) => property.overridable)

/** A panel's own «Фазність вводу» offers what the project's does: 1ф or 3ф (004/FR-023). */
const SUPPLY_PHASES = PROJECT_PROPERTIES.find((property) => property.key === 'supplyPhases')

/**
 * Shown while the panel's parent is fed three-phase: a three-phase supply for a panel under the entry,
 * a panel of three phases for a sub-panel (004/FR-023, research R15).
 */
const feedPhasesShown = computed(() => {
  const current = node.value
  if (current?.kind !== 'panel') return false
  const parent = tree.nodes[current.parentId]
  if (parent.kind === 'entry') {
    return (parent.projectProperties.supplyPhases ?? TYPICAL.supplyPhases) === 3
  }
  return tree.results.panels[parent.id]?.phases === 3
})

/** The phases the panel is calculated with, «1ф» or «3ф»; empty while it has no result (004/FR-024). */
const calculatedFeedPhases = computed(() => {
  const phases = tree.results.panels[node.value?.id]?.phases
  return SUPPLY_PHASES.options.find((option) => option.value === phases)?.label ?? ''
})

function setFeedPhases(value) {
  if (node.value?.kind !== 'panel') return
  tree.setPanelFeedPhases(node.value.id, value)
}

/**
 * The «Розрахунок» fields: a panel's own three, then the line pair for a consumer or a panel under a
 * panel (003/FR-011, 003/FR-012). Computed from the parent, so a move of the selected panel shows
 * the pair at once.
 */
const calculatedKeys = computed(() => {
  const current = node.value
  if (!current || current.kind === 'entry') return []
  const keys =
    current.kind === 'panel' ? ['enclosure', 'deviceComposition', 'accessoryQuantities'] : []
  if (current.kind === 'consumer' || tree.nodes[current.parentId]?.kind === 'panel') {
    keys.push('groupRcd', 'phase')
  }
  return keys
})

/** The editor each calculated field is chosen with (004/FR-019). */
const EDITOR = { enclosure: 'enclosure', groupRcd: 'groupRcd', phase: 'phase' }

/**
 * Each «Розрахунок» field as shown. A field is fixed as a whole; a list — the device composition and
 * the accessory quantities — row by row. A field with nothing fixed is tagged «розрахунок»; one whose
 * fixed value or rows the calculation would now give otherwise, «≠ розрахунок» (004/FR-018,
 * 004/FR-019).
 */
const calculatedFields = computed(() => {
  const id = node.value?.id
  return calculatedKeys.value.map((key) => {
    const entry = node.value.calculated[key]
    const value = tree.shownValue(id, key)
    const auto = tree.calculation[id]?.[key] ?? null
    const rows = ROW_FIELDS.includes(key)
    const own = rows ? ownRows(key, entry) : {}
    const fixed = rows ? Object.keys(own).length > 0 : Boolean(entry?.fixed)
    const differs = rows
      ? Object.entries(own).some(([row, kept]) => kept !== rowValue(key, auto, row))
      : fixed && JSON.stringify(value) !== JSON.stringify(auto)
    // A panel with no consumer below it, or a consumer under the entry, has nothing calculated.
    const calculated = PANEL_FIELDS.includes(key)
      ? Boolean(tree.results.panels[id])
      : Boolean(tree.results.lines[id])
    return { key, rows, own, fixed, value, differs, calculated }
  })
})

/** The accessory quantities as rows, as shown, each fixed or following the calculation. */
const accessoryRows = computed(() => {
  const field = calculatedFields.value.find(({ key }) => key === 'accessoryQuantities')
  if (!field?.value) return []
  return accessoryItems(field.value).map((item) => ({
    ...item,
    fixed: item.path in field.own,
    bought: item.mark ? node.value.buySeparately[item.mark] : false,
  }))
})

/** What the device choice offers: the panel's group RCD settings and its incoming devices. */
const compositionChoices = computed(() => {
  if (node.value?.kind !== 'panel') return { settings: [], incomingNames: [] }
  const rows = tree.calculation[node.value.id]?.deviceComposition ?? []
  return {
    settings: rows.filter((row) => row.kind === 'groupRcd').map((row) => row.groupRcd),
    incomingNames: node.value.incomingDevices.map((device) => device.name),
  }
})

/**
 * The groups of parameters, one tab each, by kind of node. The tab chosen stays chosen while the
 * user moves between nodes of one kind.
 */
const TABS = {
  entry: [{ name: 'project', label: 'Властивості проекту' }],
  panel: [
    { name: 'panel', label: 'Властивості щитка' },
    { name: 'install', label: 'Встановлювати' },
    { name: 'buy', label: 'Купувати окремо' },
    { name: 'calculated', label: 'Розрахунок' },
  ],
  consumer: [
    { name: 'copy', label: 'Довідник' },
    { name: 'calculated', label: 'Розрахунок' },
  ],
}
/** A panel's four labels take 433 px in 14 px Noto Sans, near the 455 px the inspector leaves them;
 * at 13 px with the 12 px gap of the .groups styles they keep to one row. */
const TABS_THEME = { tabFontSizeSmall: '13px' }
const tabs = computed(() => TABS[node.value?.kind] ?? [])
const chosenTab = ref(null)
const activeTab = computed({
  get: () =>
    tabs.value.some((tab) => tab.name === chosenTab.value) ? chosenTab.value : tabs.value[0]?.name,
  set: (name) => {
    chosenTab.value = name
  },
})

/** A panel with a calculation has something to fix. */
const canFix = computed(
  () => node.value?.kind === 'panel' && Boolean(tree.results.panels[node.value.id]),
)

const inherited = (property) => isInherited(tree.nodes, node.value.id, property.key)

/** What the panel shows for an inherited property: the project's value as the user reads it. */
function inheritedLabel(property) {
  if (!inherited(property)) return ''
  const value = effectiveProperty(tree.nodes, tree.rootId, node.value.id, property.key)
  return propertyText(property, value ?? TYPICAL[property.key])
}

/** A property's value as the user reads it: an option's label, так or ні, a number. */
function propertyText(property, value) {
  if (property.kind === 'choice') {
    return property.options.find((option) => option.value === value)?.label ?? ''
  }
  return formatCell(property.kind, value)
}

/**
 * True while neither the panel nor the project gives a value, so the calculation takes the typical
 * one (004/FR-002): the field shows it with «типове».
 */
const typical = (property) =>
  inherited(property) &&
  effectiveProperty(tree.nodes, tree.rootId, node.value.id, property.key) === null

/** Empty means no cable yet (`null`); `2,5` and `2.5` are both 2.5 mm² (002/FR-011). */
function commitSection() {
  if (node.value?.kind !== 'consumer') return
  const stored = node.value.cableSectionMm2
  try {
    const next = parseNumberCell(sectionDraft.value)
    if (next === stored) {
      sectionDraft.value = formatCell('number', stored)
      return
    }
    tree.setCableSection(node.value.id, next)
  } catch (error) {
    refused(error)
    sectionDraft.value = formatCell('number', stored)
  }
}
</script>

<template>
  <div class="inspector">
    <n-empty v-if="!node" size="small" description="Виберіть вузол" />

    <n-form v-else label-placement="top" size="small">
      <div class="inspector-kind">
        <n-tag size="small" :bordered="false">{{ kindLabel }}</n-tag>
      </div>

      <div data-project-group class="head-block" :style="{ background: themeVars.actionColor }">
        <!-- The entry is the project's parameters: its name says what it is and is not edited (FR-006). -->
        <n-form-item label="Назва">
          <n-input
            ref="nameInput"
            v-model:value="nameDraft"
            :disabled="node.kind === 'entry'"
            placeholder="Назва вузла"
            :maxlength="120"
            @change="commitName"
            @blur="commitName(nameDraft)"
          />
        </n-form-item>

        <n-form-item v-if="node.kind === 'consumer'" label="Переріз кабелю, мм²">
          <n-input
            v-model:value="sectionDraft"
            placeholder="Порожньо, поки кабель не прокладено"
            @change="commitSection"
            @blur="commitSection"
          />
        </n-form-item>

        <n-form-item v-else label="Нотатка">
          <n-input
            v-model:value="noteDraft"
            type="textarea"
            placeholder="Довільний текст"
            :maxlength="2000"
            :autosize="{ minRows: 2, maxRows: 6 }"
            @change="commitNote"
            @blur="commitNote(noteDraft)"
          />
        </n-form-item>
      </div>

      <!-- Built anew for each kind of node: the line under the active tab is placed when the tab changes,
           and a panel's «Розрахунок» is another tab than a consumer's though the name is the same.
           Tabs that do not fit the inspector width wrap onto another row (the .groups styles). -->
      <n-tabs
        :key="node.kind"
        v-model:value="activeTab"
        type="line"
        size="small"
        :theme-overrides="TABS_THEME"
        class="groups"
        data-groups
      >
        <n-tab-pane
          v-for="tab in tabs"
          :key="tab.name"
          :name="tab.name"
          :tab="tab.label"
          display-directive="show"
        >
          <div v-if="tab.name === 'project'" data-project-properties class="properties-group">
            <n-form-item
              v-for="property in PROJECT_PROPERTIES"
              :key="property.key"
              :label="property.label"
              :data-property="property.key"
            >
              <cell-editor
                :kind="property.kind"
                :value="node.projectProperties[property.key]"
                :options="property.options"
                :placeholder="propertyText(property, TYPICAL[property.key])"
                @commit="(input) => commitProjectProperty(property, input)"
              />
            </n-form-item>
          </div>

          <!-- Keyed by the node, so a half-typed value never carries over to the next panel. -->
          <div
            v-if="tab.name === 'panel'"
            :key="node.id"
            data-panel-properties
            class="properties-group"
          >
            <!-- Its own value, not an override: empty, it shows the phases worked from the consumers below. -->
            <n-form-item v-if="feedPhasesShown" data-property="feedPhases">
              <template #label>
                <span class="property-label">
                  {{ SUPPLY_PHASES.label }}
                  <n-tag
                    v-if="node.feedPhases === null && calculatedFeedPhases"
                    data-default
                    size="small"
                    :bordered="false"
                  >
                    за споживачами
                  </n-tag>
                </span>
              </template>
              <n-input-group>
                <cell-editor
                  kind="choice"
                  :value="node.feedPhases"
                  :options="SUPPLY_PHASES.options"
                  :placeholder="calculatedFeedPhases"
                  @commit="setFeedPhases"
                />
                <n-button
                  v-if="node.feedPhases !== null"
                  data-reset
                  size="small"
                  title="Скинути до розрахунку за споживачами"
                  aria-label="Скинути до розрахунку за споживачами"
                  @click="setFeedPhases(null)"
                >
                  <template #icon>
                    <n-icon><RefreshOutline /></n-icon>
                  </template>
                </n-button>
              </n-input-group>
            </n-form-item>
            <n-form-item
              v-for="property in OVERRIDABLE"
              :key="property.key"
              :label="property.label"
              :data-property="property.key"
            >
              <template #label>
                <span class="property-label">
                  {{ property.label }}
                  <n-tag v-if="inherited(property)" data-inherited size="small" :bordered="false">
                    {{ typical(property) ? 'типове' : 'з проекту' }}
                  </n-tag>
                </span>
              </template>
              <!-- «Скинути» sits beside the editor: inside the label a click on the label's text would press it. -->
              <n-input-group>
                <cell-editor
                  :kind="property.kind"
                  :value="node.overrides[property.key]"
                  :options="property.options"
                  :placeholder="inheritedLabel(property)"
                  @commit="(input) => commitPanelOverride(property, input)"
                />
                <n-button
                  v-if="!inherited(property)"
                  data-reset
                  size="small"
                  title="Скинути до значення проекту"
                  aria-label="Скинути до значення проекту"
                  @click="commitPanelOverride(property, null)"
                >
                  <template #icon>
                    <n-icon><RefreshOutline /></n-icon>
                  </template>
                </n-button>
              </n-input-group>
            </n-form-item>
          </div>

          <!-- Each panel's own copy of the incoming devices, so a table edit never relabels a mark. -->
          <div v-if="tab.name === 'install'" data-install-marks class="properties-group">
            <div class="marks">
              <n-checkbox
                v-for="device in node.incomingDevices"
                :key="device.id"
                :data-device="device.id"
                :checked="device.install"
                @update:checked="
                  (checked) => tree.setIncomingDeviceMark(node.id, device.id, checked)
                "
              >
                {{ device.name }}
              </n-checkbox>
            </div>
          </div>

          <div v-if="tab.name === 'buy'" data-buy-marks class="properties-group">
            <div class="marks">
              <n-checkbox
                v-for="accessory in ACCESSORIES"
                :key="accessory.key"
                :data-accessory="accessory.key"
                :checked="node.buySeparately[accessory.key]"
                @update:checked="
                  (checked) => tree.setBuySeparately(node.id, accessory.key, checked)
                "
              >
                {{ accessory.label }}
              </n-checkbox>
            </div>
          </div>

          <!-- Keyed by the node, so a half-typed copied value never carries over to the next consumer. -->
          <div
            v-if="tab.name === 'copy'"
            :key="node.id"
            data-copy-group
            class="copy-group"
            :style="{ background: themeVars.actionColor }"
          >
            <div class="copy-caption" :style="muted">З довідника · копія</div>
            <section
              v-for="part in copyParts"
              :key="part.key"
              :data-copy="part.key"
              class="copy-part"
            >
              <div data-copy-label>{{ part.label }}</div>
              <n-select
                data-row-select
                size="small"
                :value="COPY"
                :options="part.options"
                :fallback-option="() => ({ label: node[part.key].name })"
                :virtual-scroll="false"
                :filterable="part.filterable"
                @update:value="(rowId) => chooseRow(part.key, rowId)"
              />
              <div class="copy-grid">
                <template v-for="column in part.columns" :key="column.key">
                  <span
                    data-copy-label
                    class="copy-label"
                    :class="{ 'copy-wide': column.key === 'purpose' }"
                    :style="muted"
                  >
                    {{ column.header }}
                  </span>
                  <cell-editor
                    :class="{ 'copy-wide': column.key === 'purpose' }"
                    :kind="column.kind"
                    :value="node[part.key][column.key]"
                    :multiline="column.key === 'purpose'"
                    :data-cell="column.key"
                    @commit="(input) => commitCopy(part.key, column, input)"
                  />
                </template>
              </div>
            </section>
          </div>

          <!-- Last for a panel, after the copy group for a consumer. -->
          <div
            v-if="tab.name === 'calculated' && calculatedFields.length"
            data-calculated
            class="properties-group"
          >
            <div v-if="canFix" class="calculated-caption">
              <n-button
                v-if="canFix"
                data-fix-panel
                size="tiny"
                quaternary
                title="Зафіксувати всі значення щитка"
                aria-label="Зафіксувати всі значення щитка"
                @click="tree.fixPanel(node.id)"
              >
                <template #icon>
                  <n-icon><LockClosedOutline /></n-icon>
                </template>
              </n-button>
            </div>
            <n-form-item
              v-for="field in calculatedFields"
              :key="`${node.id}-${field.key}`"
              :label="CALCULATED_LABELS[field.key]"
              :data-calculated-field="field.key"
              :data-fixed="field.fixed ? '' : undefined"
            >
              <template #label>
                <span class="property-label">
                  {{ CALCULATED_LABELS[field.key] }}
                  <n-tag v-if="!field.fixed" data-auto size="small" :bordered="false">
                    розрахунок
                  </n-tag>
                  <n-tag v-if="field.differs" data-differs size="small" :bordered="false">
                    ≠ розрахунок
                  </n-tag>
                </span>
              </template>
              <device-composition-table
                v-if="field.key === 'deviceComposition'"
                :rows="field.value ?? []"
                :own="field.own"
                :settings="compositionChoices.settings"
                :incoming-names="compositionChoices.incomingNames"
                @set="(sets) => tree.setCalculatedRows(node.id, field.key, sets)"
                @reset="(row) => tree.resetCalculated(node.id, field.key, row)"
              />
              <div v-else-if="field.key === 'accessoryQuantities'" class="accessories">
                <template v-for="row in accessoryRows" :key="row.path">
                  <span :style="muted" class="accessory-label" :data-accessory-label="row.path">
                    {{ row.label }}
                  </span>
                  <n-input-group>
                    <calculated-value-editor
                      type="count"
                      :data-accessory-row="row.path"
                      :value="row.value"
                      :nullable="row.path === 'blankingPlates'"
                      @update="
                        (value) => tree.setCalculatedRows(node.id, field.key, { [row.path]: value })
                      "
                    />
                    <n-button
                      v-if="row.fixed"
                      size="small"
                      title="Скинути до розрахунку"
                      aria-label="Скинути до розрахунку"
                      :data-accessory-reset="row.path"
                      @click="tree.resetCalculated(node.id, field.key, row.path)"
                    >
                      <template #icon>
                        <n-icon><RefreshOutline /></n-icon>
                      </template>
                    </n-button>
                  </n-input-group>
                  <span :style="muted" class="accessory-unit" :data-accessory-unit="row.path">
                    {{ row.unit }}<template v-if="row.bought"> · купувати окремо</template>
                  </span>
                </template>
              </div>
              <n-input-group v-else>
                <calculated-value-editor
                  :type="EDITOR[field.key]"
                  :value="field.value"
                  :node-id="node.id"
                  :calculated="field.calculated"
                  @update="(value) => tree.setCalculated(node.id, field.key, value)"
                />
                <n-button
                  v-if="field.fixed"
                  size="small"
                  title="Скинути до розрахунку"
                  aria-label="Скинути до розрахунку"
                  data-reset
                  @click="tree.resetCalculated(node.id, field.key)"
                >
                  <template #icon>
                    <n-icon><RefreshOutline /></n-icon>
                  </template>
                </n-button>
              </n-input-group>
            </n-form-item>
          </div>
        </n-tab-pane>
      </n-tabs>
    </n-form>
  </div>
</template>

<style scoped>
.inspector {
  padding: var(--app-gutter);
}

.inspector-kind {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: var(--app-gutter);
  min-width: 0;
}

.properties-group {
  margin-top: 4px;
}

.group-caption {
  font-size: 12px;
  margin-bottom: 6px;
}

.marks {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 12px;
}

.property-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.head-block {
  padding: 8px 10px 0;
  border-radius: 6px;
  margin-bottom: 8px;
}

.groups :deep(.n-tabs-pane-wrapper) {
  padding-top: 4px;
}

/* The tab colours change at once: WebKitGTK, which the Neutralino window draws with on Linux, could
   leave a faded colour on the tab just left, so another tab than the active one read as highlighted. */
.groups :deep(.n-tabs-tab),
.groups :deep(.n-tabs-tab__label) {
  transition: none;
}

/* Tabs that do not fit wrap onto another row rather than scroll out of sight. The gap is a column gap,
   so a wrapped row starts at the left edge. Naive UI draws the active line as one bar under the whole
   tab block, which would stand under the wrong row, so the active tab underlines itself in its own
   text colour, the theme's primary colour as the bar's. `.n-tabs` outweighs Naive UI's own
   `.n-tabs.n-tabs--top > .n-tabs-nav …` rules. */
.groups.n-tabs :deep(.n-tabs-nav .n-tabs-nav-scroll-content) {
  width: 100%;
}

.groups.n-tabs :deep(.n-tabs-nav .n-tabs-wrapper) {
  display: flex;
  flex-wrap: wrap;
  column-gap: 12px;
}

.groups.n-tabs :deep(.n-tabs-nav .n-tabs-tab-pad),
.groups.n-tabs :deep(.n-tabs-nav .n-tabs-bar) {
  display: none;
}

.groups.n-tabs :deep(.n-tabs-nav .n-tabs-tab--active) {
  box-shadow: inset 0 -2px 0 currentColor;
}

.calculated-caption {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 4px;
}

.accessories {
  display: grid;
  grid-template-columns: auto 112px auto;
  align-items: center;
  gap: 4px 8px;
}

.copy-group {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 10px;
  border-radius: 6px;
}

.copy-caption {
  font-size: 12px;
}

.copy-part {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.copy-grid {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 4px 8px;
  padding-left: 8px;
}

.copy-label {
  font-size: 12px;
}

.copy-wide {
  grid-column: 1 / -1;
}
</style>
