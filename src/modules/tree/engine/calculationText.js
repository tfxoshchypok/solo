// The texts of the «Розрахунок» fields, from the results of `panelCalculation.js` (004/FR-018,
// research R10).
import { ACCESSORY_TEXT, DEVICE_LABELS } from '../config/calculation.js'

/** `13 × 2`, or empty when no enclosure fits (004/FR-013). */
export function enclosureText(enclosure) {
  return enclosure ? `${enclosure.rowModularity} × ${enclosure.rowCount}` : ''
}

const rcdSetting = ({ rcdType, leakageMa }) => `${rcdType} ${leakageMa} мА`

const TERMINALS = ['клема', 'клеми', 'клем']
const MODULES = ['модуль', 'модулі', 'модулів']

/** The form of a counted word: 1 клема, 3 клеми, 5 клем, 12 клем, 21 клема. */
function counted(count, [one, few, many]) {
  const units = count % 10
  const tens = count % 100
  if (units === 1 && tens !== 11) return one
  if (units >= 2 && units <= 4 && (tens < 12 || tens > 14)) return few
  return many
}

/** `ПЗВ 2 · A 30 мА`, or empty for a line under no group RCD (research R10). */
export function groupRcdText(groupRcd) {
  return groupRcd ? `ПЗВ ${groupRcd.number} · ${rcdSetting(groupRcd)}` : ''
}

/** `L1`, `L1 L2 L3`, or empty for a line no split names a phase for (004/FR-017, research R10). */
export function phaseText(phase) {
  return phase ? phase.join(' ') : ''
}

const UNITS = {
  enclosure: ['шт.', 'шт.', 'шт.'],
  terminals: TERMINALS,
  glands: ['шт.', 'шт.', 'шт.'],
  modules: MODULES,
}

/**
 * The accessory quantities as rows to show and edit one by one, in the order of «Кількість
 * комплектуючих»: each with a `path` into the quantities, its label, unit and «купувати окремо» mark.
 */
export function accessoryItems(accessories) {
  if (!accessories) return []
  const markOf = Object.fromEntries(ACCESSORY_TEXT.map(({ key, mark }) => [key, mark]))
  const labelOf = Object.fromEntries(ACCESSORY_TEXT.map(({ key, label }) => [key, label]))
  const item = (path, key, label, units, value) => ({
    path,
    label,
    mark: markOf[key],
    value,
    // Only the blanking plates can be unknown: no enclosure fits (research R10).
    unit: value === null ? '(корпус не підібрано)' : counted(value, units),
  })
  return [
    item('enclosure', 'enclosure', labelOf.enclosure, UNITS.enclosure, accessories.enclosure),
    ...accessories.groupNeutralBars.map((terminals, i) =>
      item(
        `groupNeutralBars.${i}`,
        'groupNeutralBars',
        `${labelOf.groupNeutralBars} ${i + 1}`,
        UNITS.terminals,
        terminals,
      ),
    ),
    item(
      'commonNeutralBar',
      'commonNeutralBar',
      labelOf.commonNeutralBar,
      UNITS.terminals,
      accessories.commonNeutralBar,
    ),
    item('peBar', 'peBar', labelOf.peBar, UNITS.terminals, accessories.peBar),
    item('cableGlands', 'cableGlands', labelOf.cableGlands, UNITS.glands, accessories.cableGlands),
    item(
      'blankingPlates',
      'blankingPlates',
      labelOf.blankingPlates,
      UNITS.modules,
      accessories.blankingPlates,
    ),
  ]
}

/** The quantity at `path`, as `accessoryItems` names it. */
export function accessoryAt(accessories, path) {
  const [key, index] = path.split('.')
  return index === undefined ? accessories?.[key] : accessories?.[key]?.[Number(index)]
}

/** A copy of the quantities with the one at `path` set to `value`. */
export function withAccessory(accessories, path, value) {
  const [key, index] = path.split('.')
  if (index === undefined) return { ...accessories, [key]: value }
  const list = [...accessories[key]]
  list[Number(index)] = value
  return { ...accessories, [key]: list }
}

/** A row of «Склад апаратів» as it reads: «Автомат 1P», «Групове ПЗВ 2P · A 30 мА», «Реле напруги». */
export function deviceRowText(row) {
  if (row.kind === 'incomingDevice') return row.name ?? ''
  const label = row.poles ? `${DEVICE_LABELS[row.kind]} ${row.poles}` : DEVICE_LABELS[row.kind]
  return row.groupRcd ? `${label} · ${rcdSetting(row.groupRcd)}` : label
}
