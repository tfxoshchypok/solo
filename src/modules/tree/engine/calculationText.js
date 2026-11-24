// The texts of the «Розрахунок» fields, from the results of `panelCalculation.js` (004/FR-018,
// research R10).
import { ACCESSORY_TEXT, DEVICE_LABELS } from '../config/calculation.js'

/** `13 × 2`, or empty when no enclosure fits (004/FR-013). */
export function enclosureText(enclosure) {
  return enclosure ? `${enclosure.rowModularity} × ${enclosure.rowCount}` : ''
}

const deviceLabel = ({ kind, poles }) => `${DEVICE_LABELS[kind]} ${poles}`
const rcdSetting = ({ rcdType, leakageMa }) => `${rcdType} ${leakageMa} мА`

/**
 * One row per kind of device and pole count with its quantity, the incoming ones without. A line's
 * breaker and RCD are one row, «Автомат 1P + ПЗВ 2P», as the pair belongs to that line. A group RCD's
 * row also names its type and leakage, «Групове ПЗВ 2P · A 30 мА».
 */
export function devicesText(devices) {
  const rcdOfLine = new Map(
    devices.filter(({ kind }) => kind === 'rcd').map((device) => [device.lineIds[0], device]),
  )
  const incoming = []
  const counts = new Map()
  for (const device of devices) {
    if (device.kind === 'incomingBreaker') incoming.push(deviceLabel(device))
    else if (device.kind === 'incomingDevice') incoming.push(device.name)
    else if (device.kind !== 'rcd') {
      const rcd = device.kind === 'breaker' && rcdOfLine.get(device.lineIds[0])
      const label =
        device.kind === 'groupRcd'
          ? `${deviceLabel(device)} · ${rcdSetting(device.groupRcd)}`
          : rcd
            ? `${deviceLabel(device)} + ${deviceLabel(rcd)}`
            : deviceLabel(device)
      counts.set(label, (counts.get(label) ?? 0) + 1)
    }
  }
  return [...incoming, ...[...counts].map(([label, count]) => `${label} × ${count}`)].join('\n')
}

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

const withTerminals = (numbers) => {
  const last = numbers.at(-1)
  const list = numbers.length > 1 ? `${numbers.slice(0, -1).join(', ')} і ${last}` : `${last}`
  return `${list} ${counted(last, TERMINALS)}`
}

/** Each accessory's quantity as its row reads it, or `null` for a row left out (research R10). */
const QUANTITY_TEXT = {
  enclosure: (count) => `${count}`,
  groupNeutralBars: (bars) => (bars.length ? `${bars.length} (${withTerminals(bars)})` : null),
  commonNeutralBar: (terminals) => `1 (${withTerminals([terminals])})`,
  peBar: (terminals) => `1 (${withTerminals([terminals])})`,
  cableGlands: (count) => `${count}`,
  blankingPlates: (modules) =>
    modules === null ? '— (корпус не підібрано)' : `${modules} ${counted(modules, MODULES)}`,
}

/**
 * One row per accessory with its quantity, ending with «· купувати окремо» when the panel's matching
 * mark is set (004/FR-014, 004/FR-015).
 */
export function accessoriesText(accessories, buySeparately) {
  const rows = []
  for (const { key, label, mark } of ACCESSORY_TEXT) {
    const quantity = QUANTITY_TEXT[key](accessories[key])
    if (quantity === null) continue
    rows.push(`${label}: ${quantity}${mark && buySeparately[mark] ? ' · купувати окремо' : ''}`)
  }
  return rows.join('\n')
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
