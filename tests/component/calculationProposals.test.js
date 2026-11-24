// The window that asks before the calculation changes a value the electrician fixed (004/FR-019):
// per panel, one row a point — what is fixed now beside what the calculation proposes, the proposal
// chosen with the same fields as in the inspector — then «Прийняти» or «Залишити».
//
// Hooks the component provides for these tests: the window's body carries `data-proposals`, each
// panel's group `data-proposal-panel="<panelId>"`; a row's three cells carry `data-proposal-label`,
// `data-current` and `data-proposed`, each set to the row's id; the buttons carry `data-accept` and
// `data-keep`.
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { NConfigProvider } from 'naive-ui'
import CalculationProposals from '@/modules/tree/components/CalculationProposals.vue'
import { useTreeStore } from '@/modules/tree/stores/tree.js'
import { useReferenceTablesStore } from '@/modules/reference/stores/referenceTables.js'
import { tree as buildTree, consumer } from '../fixtures/tree.js'

let wrapper = null

beforeEach(() => {
  setActivePinia(createPinia())
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  document.body.innerHTML = ''
})

/**
 * Entry → «Кухня» with two lighting lines, fixed with «Зафіксувати», then a third line added: the
 * window asks about the quantities of «Кухня».
 */
async function kitchenWithNewLine() {
  const reference = useReferenceTablesStore()
  const zone = reference.tables.zones.find((row) => row.name === 'Критична безперервна лінія')
  const loadType = reference.tables.loadTypes.find((row) => row.name === 'Освітлення загальне')
  const tree = useTreeStore()
  tree.setTree(
    buildTree({
      id: 'root',
      kind: 'entry',
      name: 'Ввід',
      children: [
        {
          id: 'p1',
          kind: 'panel',
          name: 'Кухня',
          children: ['c1', 'c2'].map((id) => consumer(id, { zone, loadType })),
        },
      ],
    }),
  )
  tree.fixPanel('p1')
  const Harness = defineComponent({
    setup: () => () => h(NConfigProvider, null, { default: () => h(CalculationProposals) }),
  })
  wrapper = mount(Harness, { attachTo: document.body })
  tree.add({ parentId: 'p1', kind: 'consumer', name: 'Витяжка', loadType, zone })
  await flushPromises()
  return tree
}

const GLANDS = JSON.stringify(['p1', 'accessoryQuantities', 'cableGlands'])
const body = () => document.body.querySelector('[data-proposals]')
const cell = (hook, id) =>
  [...body().querySelectorAll(`[${hook}]`)].find((element) => element.getAttribute(hook) === id)
const click = async (selector) => {
  body().querySelector(`[data-proposal-panel="p1"] ${selector}`).click()
  await flushPromises()
}

describe('the proposals window (004/FR-019)', () => {
  it('shows «Кухня» with each point in one row: the point, what is fixed now and the proposal', async () => {
    await kitchenWithNewLine()

    expect(body().querySelector('[data-proposal-panel="p1"]').textContent).toContain('Кухня')
    expect(cell('data-proposal-label', GLANDS).textContent).toBe('Кабельні вводи')
    expect(cell('data-current', GLANDS).textContent).toBe('3')
    expect(cell('data-proposed', GLANDS).querySelector('input').value).toBe('4')
  })

  it('shows a composition row whose quantity would change: «Автомат 1P | 2 | 3»', async () => {
    await kitchenWithNewLine()
    const id = [...body().querySelectorAll('[data-proposal-label]')]
      .find((label) => label.textContent === 'Автомат 1P')
      .getAttribute('data-proposal-label')

    expect(cell('data-current', id).textContent).toBe('2')
    expect(cell('data-proposed', id).querySelector('input').value).toBe('3')
  })

  it('fixes the proposals as chosen on «Прийняти»', async () => {
    const tree = await kitchenWithNewLine()
    const input = cell('data-proposed', GLANDS).querySelector('input')

    input.value = '6'
    input.dispatchEvent(new window.Event('input'))
    input.dispatchEvent(new window.Event('blur'))
    await flushPromises()
    await click('[data-accept]')

    expect(tree.shownValue('p1', 'accessoryQuantities')).toMatchObject({
      cableGlands: 6,
      peBar: 4,
    })
    expect(tree.proposals).toEqual([])
  })

  it('leaves the fixed values as they are on «Залишити»', async () => {
    const tree = await kitchenWithNewLine()

    await click('[data-keep]')

    expect(tree.shownValue('p1', 'accessoryQuantities').cableGlands).toBe(3)
    expect(tree.proposals).toEqual([])
  })
})
