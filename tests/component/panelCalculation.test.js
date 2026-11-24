// The «Розрахунок» group of a panel, filled by the calculation and kept up to date while the panel is
// selected (004/FR-018, 004/FR-019; research R10).
//
// Hooks the component provides for these tests: each calculated field carries
// `data-calculated-field="<key>"`; a panel's «Фазність вводу» is the field
// `[data-panel-properties] [data-property="feedPhases"]`, whose tag «за споживачами» carries
// `data-default` and whose «Скинути» carries `data-reset`.
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { NCheckbox, NConfigProvider, NFormItem, NMessageProvider, NSelect } from 'naive-ui'
import NodeInspector from '@/modules/tree/components/NodeInspector.vue'
import { useTreeStore } from '@/modules/tree/stores/tree.js'
import { ReferenceTablesFileService } from '@/services/ReferenceTablesFileService.js'
import { setFs, MemoryFs } from '@/services/fs/index.js'
import { tree as buildTree, consumer } from '../fixtures/tree.js'

const SHIPPED = ReferenceTablesFileService.loadBuiltin()
const shippedRow = (table, name) => SHIPPED[table].find((row) => row.name === name)

let wrapper = null

beforeEach(() => {
  setActivePinia(createPinia())
  setFs(new MemoryFs({ dataDir: '/memfs/data' }))
})

afterEach(async () => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
  await ReferenceTablesFileService.flush().catch(() => {})
  setFs(null)
})

function mountInspector() {
  const Harness = defineComponent({
    setup() {
      return () =>
        h(NConfigProvider, null, {
          default: () => h(NMessageProvider, null, { default: () => h(NodeInspector) }),
        })
    },
  })
  wrapper = mount(Harness, { attachTo: document.body })
}

/**
 * Entry → «Кухня»: three lighting lines in a zone that needs no RCD, and one bathroom line with its
 * own RCD; the panel holds a copy of the shipped incoming devices, none marked.
 */
async function showKitchen(projectProperties = {}) {
  const lighting = (id) =>
    consumer(id, {
      loadType: shippedRow('loadTypes', 'Освітлення загальне'),
      zone: shippedRow('zones', 'Критична безперервна лінія'),
    })
  const tree = useTreeStore()
  tree.setTree(
    buildTree({
      id: 'root',
      kind: 'entry',
      name: 'Ввід',
      projectProperties,
      children: [
        {
          id: 'p1',
          kind: 'panel',
          name: 'Кухня',
          incomingDevices: SHIPPED.incomingDevices.map((row) => ({ ...row, install: false })),
          children: [
            lighting('c1'),
            lighting('c2'),
            lighting('c3'),
            consumer('c4', {
              loadType: shippedRow('loadTypes', 'Розетки житлових кімнат'),
              zone: shippedRow('zones', 'Волога (санвузли)'),
            }),
          ],
        },
      ],
    }),
  )
  mountInspector()
  tree.select('p1')
  await flushPromises()
  return tree
}

/** Accepts every proposal waiting, as «Прийняти» in each panel's group of the window does. */
async function acceptAll(tree) {
  for (const { panelId } of [...tree.proposals]) tree.acceptProposals(panelId)
  await flushPromises()
}

/** The text a calculated choice shows: the fixed value, or the calculation's in grey. */
const choiceText = (key) =>
  wrapper.find(`[data-calculated-field="${key}"] .n-base-selection`).text().trim()
const enclosure = () => choiceText('enclosure')
/** The rows of «Склад апаратів» as «device poles × quantity». */
const rows = () =>
  wrapper
    .findAll('[data-calculated-field="deviceComposition"] [data-device-text]')
    .map((row) => row.attributes('data-device-text'))

describe('devices and enclosure in the inspector (004/FR-018, 004/SC-003)', () => {
  it('shows the enclosure and one row per kind of device', async () => {
    await showKitchen()

    // 1 + 3 + 1 modules, 6 with the reserve: the smallest shipped size.
    expect(enclosure()).toBe('12 × 1')
    expect(rows()).toEqual(
      expect.arrayContaining(['Ввідний автомат 1P × 1', 'Автомат 1P × 3', 'Диф 1P × 1']),
    )
  })

  it('follows the panel’s own mark and own value at once while nothing is fixed, and undo brings them back (004/FR-019)', async () => {
    const tree = await showKitchen()

    const isolator = SHIPPED.incomingDevices.find((row) => row.name === 'Рубильник')
    wrapper
      .findAllComponents(NCheckbox)
      .find((box) => box.element.matches(`[data-device="${isolator.id}"]`))
      .vm.$emit('update:checked', true)
    await flushPromises()
    expect(rows()).toContain('Рубильник × 1')
    // Its 2 modules take 2 of the 7 free in «12 × 1».
    expect(accessoryRows()).toContain('Заглушки: 5 модулів')
    expect(tree.proposals).toEqual([])

    wrapper
      .findAllComponents(NFormItem)
      .find((item) =>
        item.element.matches('[data-panel-properties] [data-property="neutralBreak"]'),
      )
      .findComponent(NSelect)
      .vm.$emit('update:value', true)
    await flushPromises()
    expect(rows()).toContain('Автомат 1P+N × 3')

    tree.history.undo()
    await flushPromises()
    expect(rows()).toContain('Автомат 1P × 3')
  })
})

/**
 * Entry → «Квартира», its lines grouped under RCDs: the laundry's washing machine (type F), five type
 * A lines of 30 mA, and one bathroom line with its own RCD. With the typical 4 lines per group RCD:
 * RCD 1 is type F, RCD 2 holds c2–c5 and RCD 3 holds c6.
 */
async function showFlat() {
  const line = (id, loadType, zone) =>
    consumer(id, { loadType: shippedRow('loadTypes', loadType), zone: shippedRow('zones', zone) })
  const tree = useTreeStore()
  tree.setTree(
    buildTree({
      id: 'root',
      kind: 'entry',
      name: 'Ввід',
      projectProperties: { useGroupRcds: true },
      children: [
        {
          id: 'p1',
          kind: 'panel',
          name: 'Квартира',
          children: [
            line('c1', 'Пральна машина', 'Технічне приміщення'),
            line('c2', 'Розетки кухні (робоча зона)', 'Кухня'),
            line('c3', 'Розетки кухні (робоча зона)', 'Кухня'),
            line('c4', 'Розетки житлових кімнат', 'Суха житлова'),
            line('c5', 'Розетки житлових кімнат', 'Суха житлова'),
            line('c6', 'Освітлення загальне', 'Суха житлова'),
            line('c7', 'Розетки житлових кімнат', 'Волога (санвузли)'),
          ],
        },
      ],
    }),
  )
  mountInspector()
  return tree
}

const groupRcdField = () => choiceText('groupRcd')

describe('group RCDs in the inspector (004/FR-009, 004/FR-018)', () => {
  it('shows a consumer’s group RCD as «ПЗВ 2 · A 30 мА», and «без» for one with its own RCD', async () => {
    const tree = await showFlat()

    tree.select('c2')
    await flushPromises()
    expect(groupRcdField()).toBe('ПЗВ 2 · A 30 мА')

    tree.select('c7')
    await flushPromises()
    expect(groupRcdField()).toBe('без')
  })

  it('lists the group RCDs in «Склад апаратів» by poles, type and leakage', async () => {
    const tree = await showFlat()

    tree.select('p1')
    await flushPromises()
    expect(rows()).toEqual(
      expect.arrayContaining(['Групове ПЗВ 2P · F 30 мА × 1', 'Групове ПЗВ 2P · A 30 мА × 2']),
    )
  })
})

/**
 * A three-phase entry → «Будинок» and «Двір». «Будинок» holds «Квартира» (a lighting line and
 * «Проточний водонагрівач», «3ф»), «Гараж» (a lighting line) and the empty «Альтанка»; «Двір» holds
 * «Сарай» (a lighting line). Every zone needs no RCD, so each line's only device is a breaker.
 */
async function showHouse() {
  const zone = shippedRow('zones', 'Критична безперервна лінія')
  const line = (id, loadType) => consumer(id, { loadType: shippedRow('loadTypes', loadType), zone })
  const panel = (id, name, children) => ({ id, kind: 'panel', name, children })
  const tree = useTreeStore()
  tree.setTree(
    buildTree({
      id: 'root',
      kind: 'entry',
      name: 'Ввід',
      projectProperties: { supplyPhases: 3 },
      children: [
        panel('house', 'Будинок', [
          panel('flat', 'Квартира', [
            line('c1', 'Освітлення загальне'),
            line('c2', 'Проточний водонагрівач'),
          ]),
          panel('garage', 'Гараж', [line('c3', 'Освітлення загальне')]),
          panel('arbour', 'Альтанка', []),
        ]),
        panel('yard', 'Двір', [panel('shed', 'Сарай', [line('c4', 'Освітлення загальне')])]),
      ],
    }),
  )
  mountInspector()
  return tree
}

async function select(tree, nodeId) {
  tree.select(nodeId)
  await flushPromises()
}

const feedField = () =>
  wrapper
    .findAllComponents(NFormItem)
    .find((item) => item.element.matches('[data-panel-properties] [data-property="feedPhases"]'))
/** The grey text of an empty «Фазність вводу»; '' when it shows none. */
const feedPlaceholder = () =>
  feedField().element.querySelector('.n-base-selection-placeholder__inner')?.textContent.trim() ??
  ''
const feedTag = () => feedField().element.querySelector('[data-default]')?.textContent.trim()
const phaseField = () => choiceText('phase')

describe('a panel’s «Фазність вводу» (004/FR-023, 004/FR-024)', () => {
  it('leaves it empty with the phases worked from the consumers in grey, and nothing for a panel with none', async () => {
    const tree = await showHouse()

    await select(tree, 'garage')
    expect(feedField().findComponent(NSelect).props('value')).toBeNull()
    expect(feedPlaceholder()).toBe('1ф')
    expect(feedTag()).toBe('за споживачами')

    await select(tree, 'flat')
    expect(feedPlaceholder()).toBe('3ф')

    await select(tree, 'arbour')
    expect(feedPlaceholder()).toBe('')
    expect(enclosure()).toBe('')
    expect(rows()).toEqual([])
  })

  it('takes its own 3ф once accepted, and «Скинути» or undo bring the single phase back', async () => {
    const tree = await showHouse()
    await select(tree, 'garage')
    const choose = async (value) => {
      feedField().findComponent(NSelect).vm.$emit('update:value', value)
      await acceptAll(tree)
    }

    await choose(3)
    expect(rows()).toContain('Ввідний автомат 3P × 1')

    await feedField().find('[data-reset]').trigger('click')
    await acceptAll(tree)
    expect(rows()).toContain('Ввідний автомат 1P × 1')

    await choose(3)
    tree.history.undo()
    await flushPromises()
    expect(rows()).toContain('Ввідний автомат 1P × 1')
  })

  it('shows it under a three-phase entry or panel only', async () => {
    const tree = await showHouse()

    await select(tree, 'yard')
    expect(feedField()).toBeTruthy()
    await select(tree, 'shed')
    expect(feedField()).toBeUndefined()

    tree.setProjectProperty('supplyPhases', 1)
    for (const panelId of ['house', 'garage']) {
      await select(tree, panelId)
      expect(feedField(), panelId).toBeUndefined()
    }
  })
})

describe('phases in the inspector (004/FR-016, 004/FR-017, 004/FR-018)', () => {
  it('shows a consumer’s phase, «L1 L2 L3» for a three-phase one, and a sub-panel’s phase', async () => {
    const tree = await showHouse()

    await select(tree, 'c1')
    expect(['L1', 'L2', 'L3']).toContain(phaseField())
    await select(tree, 'c2')
    expect(phaseField()).toBe('L1 L2 L3')
    await select(tree, 'garage')
    expect(['L1', 'L2', 'L3']).toContain(phaseField())
  })

  it('empties every automatic «Фаза» once the supply is switched to 1ф, and only proposes for a fixed one (004/FR-019)', async () => {
    const tree = await showHouse()
    tree.setCalculated('c1', 'phase', ['L2'])

    tree.setProjectProperty('supplyPhases', 1)
    for (const nodeId of ['c2', 'garage']) {
      await select(tree, nodeId)
      expect(phaseField(), nodeId).toBe('—')
    }
    await select(tree, 'c1')
    expect(phaseField()).toBe('L2')

    await acceptAll(tree)
    expect(phaseField()).toBe('—')
  })
})

/** Each accessory row as «label: quantity unit», the quantity fixed or the calculation's in grey. */
const accessoryRows = () =>
  wrapper.findAll('[data-accessory-row]').map((editor) => {
    const path = editor.attributes('data-accessory-row')
    const input = editor.find('input').element
    const label = wrapper.find(`[data-accessory-label="${path}"]`).text()
    const unit = wrapper.find(`[data-accessory-unit="${path}"]`).text()
    return `${label}: ${input.value || input.placeholder} ${unit}`.trim()
  })

describe('accessories in the inspector (004/FR-014, 004/FR-015)', () => {
  it('lists every accessory of a panel without group RCDs, with no row for their N-bars', async () => {
    await showKitchen()

    // Four lines; 5 modules occupied in «12 × 1».
    expect(accessoryRows()).toEqual([
      'Корпус: 1 шт.',
      'N-шина загальна: 5 клем',
      'PE-шина: 5 клем',
      'Кабельні вводи: 5 шт.',
      'Заглушки: 7 модулів',
    ])
  })

  it('lists one N-bar per group RCD with the terminals of each', async () => {
    const tree = await showFlat()

    tree.select('p1')
    await flushPromises()
    // RCD 1 holds c1, RCD 2 c2–c5 and RCD 3 c6.
    expect(accessoryRows()).toEqual(
      expect.arrayContaining([
        'N-шина групового ПЗВ 1: 2 клеми',
        'N-шина групового ПЗВ 2: 5 клем',
        'N-шина групового ПЗВ 3: 2 клеми',
      ]),
    )
  })

  it('ends a row with «· купувати окремо» once its accessory is marked, and leaves an unmarked one bare', async () => {
    const tree = await showKitchen()

    wrapper
      .findAllComponents(NCheckbox)
      .find((box) => box.element.matches('[data-buy-marks] [data-accessory="peBar"]'))
      .vm.$emit('update:checked', true)
    await flushPromises()

    expect(accessoryRows()).toContain('PE-шина: 5 клем · купувати окремо')
    expect(accessoryRows()).toContain('Кабельні вводи: 5 шт.')
    expect(tree.proposals).toEqual([])
  })

  it('fixes one accessory row by hand, and its own «Скинути» gives it back to the calculation', async () => {
    await showKitchen()
    const glands = wrapper.find('[data-accessory-row="cableGlands"] input')

    await glands.setValue('8')
    await glands.trigger('blur')
    await flushPromises()
    expect(accessoryRows()).toContain('Кабельні вводи: 8 шт.')
    expect(accessoryRows()).toContain('PE-шина: 5 клем')
    expect(wrapper.findAll('[data-accessory-reset]')).toHaveLength(1)

    await wrapper.find('[data-accessory-reset="cableGlands"]').trigger('click')
    await flushPromises()
    expect(accessoryRows()).toContain('Кабельні вводи: 5 шт.')
  })

  it('keeps the blanking plates row with a dash when no enclosure fits', async () => {
    const lighting = (id) =>
      consumer(id, {
        loadType: shippedRow('loadTypes', 'Освітлення загальне'),
        zone: shippedRow('zones', 'Критична безперервна лінія'),
      })
    const tree = useTreeStore()
    tree.setTree(
      buildTree({
        id: 'root',
        kind: 'entry',
        name: 'Ввід',
        projectProperties: { neutralBreak: true },
        children: [
          {
            id: 'p1',
            kind: 'panel',
            name: 'Будинок',
            children: Array.from({ length: 40 }, (_, i) => lighting(`c${i + 1}`)),
          },
        ],
      }),
    )
    mountInspector()
    tree.select('p1')
    await flushPromises()

    expect(enclosure()).toBe('не підібрано')
    expect(accessoryRows()).toContain('Заглушки: — (корпус не підібрано)')
  })
})

describe('fixing the calculated values (004/FR-019)', () => {
  const field = (key) => wrapper.find(`[data-calculated-field="${key}"]`)

  it('fixes a value chosen by hand, shows «Скинути», and gives it back to the calculation on «Скинути»', async () => {
    const tree = await showHouse()
    await select(tree, 'c1')
    const auto = phaseField()
    expect(field('phase').find('[data-auto]').exists()).toBe(true)

    wrapper
      .findAllComponents(NSelect)
      .find((select) => select.element.closest('[data-calculated-field="phase"]'))
      .vm.$emit('update:value', 'L3')
    await flushPromises()
    expect(phaseField()).toBe('L3')
    expect(field('phase').find('[data-auto]').exists()).toBe(false)

    await field('phase').find('[data-reset]').trigger('click')
    await flushPromises()
    expect(phaseField()).toBe(auto)
  })

  it('keeps the values «Зафіксувати» fixed when a change would move them, marked «≠ розрахунок»', async () => {
    const tree = await showKitchen()
    const isolator = SHIPPED.incomingDevices.find((row) => row.name === 'Рубильник')

    await wrapper.find('[data-fix-panel]').trigger('click')
    tree.setIncomingDeviceMark('p1', isolator.id, true)
    expect(tree.proposals.map(({ panelId }) => panelId)).toEqual(['p1'])
    tree.keepAllProposals()
    await flushPromises()

    expect(accessoryRows()).toContain('Заглушки: 7 модулів')
    expect(field('accessoryQuantities').find('[data-differs]').exists()).toBe(true)
  })
})

describe('«Склад апаратів» as a table (004/FR-018, 004/FR-019)', () => {
  const table = () => wrapper.find('[data-calculated-field="deviceComposition"]')

  const fixedRow = (index) =>
    table().find(`[data-device-row="${index}"]`).attributes('data-device-fixed')

  it('fixes only the row whose quantity is changed, and «Скинути» on it gives it back to the calculation', async () => {
    await showKitchen()
    expect(table().find('[data-auto]').exists()).toBe(true)

    const quantity = table().find('[data-device-quantity="1"] input')
    await quantity.setValue('4')
    await quantity.trigger('blur')
    await flushPromises()
    expect(rows()).toContain('Автомат 1P × 4')
    expect(fixedRow(1)).toBe('')
    expect(fixedRow(0)).toBeUndefined()
    expect(table().find('[data-auto]').exists()).toBe(false)

    await table().find('[data-device-reset="1"]').trigger('click')
    await flushPromises()
    expect(rows()).toContain('Автомат 1P × 3')
    expect(table().find('[data-auto]').exists()).toBe(true)
  })

  it('adds a row the table does not hold yet and removes a row', async () => {
    await showKitchen()

    await table().find('[data-device-add]').trigger('click')
    await flushPromises()
    expect(rows().at(-1)).toBe('Автомат 1P+N × 1')

    await table().find('[data-device-remove="0"]').trigger('click')
    await flushPromises()
    expect(rows()).not.toContain('Ввідний автомат 1P × 1')
  })
})
