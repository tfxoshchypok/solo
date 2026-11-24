// The two calculated fields that are lists — the device composition and the accessory quantities —
// fixed row by row (004/FR-019). Their entry keeps the calculation's value as `value` and the rows the
// electrician fixed as `own`, by row: a quantity the calculation never changes. A row not in `own`
// follows the calculation.
//
// A composition row is named by its device — kind, pole count, incoming device name, group RCD
// setting — and holds a quantity; `own` at 0 removes a row the calculation gives, and `own` of a
// device the calculation does not give adds a row. An accessory row is named by its path in the
// quantities, as `accessoryItems` gives it.
import { accessoryAt, accessoryItems, withAccessory } from './calculationText.js'

export const ROW_FIELDS = ['deviceComposition', 'accessoryQuantities']

/** The name of a composition row: its device without the quantity. */
export const rowKey = ({ kind, poles, name, groupRcd }) =>
  JSON.stringify([kind, poles ?? null, name ?? null, groupRcd ?? null])

/** The composition row a name stands for, with no quantity. */
export function rowOfKey(key) {
  const [kind, poles, name, groupRcd] = JSON.parse(key)
  return { kind, poles, name, groupRcd }
}

/** Each row of a list value as `{ key, value }`: a device and its quantity, or a path and its number. */
export function rowsOf(field, value) {
  if (!value) return []
  if (field === 'deviceComposition') {
    return value.map((row) => ({ key: rowKey(row), value: row.quantity }))
  }
  return accessoryItems(value).map((item) => ({ key: item.path, value: item.value }))
}

/** The number one row of a list value holds: 0 for a device it does not hold. */
export function rowValue(field, value, key) {
  if (field === 'deviceComposition') {
    return (value ?? []).find((row) => rowKey(row) === key)?.quantity ?? 0
  }
  return accessoryAt(value, key) ?? null
}

/**
 * The rows the electrician fixed. An entry that fixed the whole list, as `fixed: true` with no `own`,
 * fixed every row it held.
 */
export function ownRows(field, entry) {
  if (!entry) return {}
  if (entry.own) return entry.own
  if (!entry.fixed) return {}
  return Object.fromEntries(rowsOf(field, entry.value).map(({ key, value }) => [key, value]))
}

/** The list as shown: the calculation's rows with the fixed ones put over them. */
export function withOwnRows(field, value, own) {
  const keys = Object.keys(own ?? {})
  if (!keys.length) return value
  if (field === 'accessoryQuantities') {
    return keys.reduce(
      (shown, path) =>
        accessoryAt(shown, path) === undefined ? shown : withAccessory(shown, path, own[path]),
      value,
    )
  }
  const given = new Set((value ?? []).map(rowKey))
  const rows = (value ?? [])
    .map((row) => (rowKey(row) in own ? { ...row, quantity: own[rowKey(row)] } : row))
    .filter((row) => row.quantity > 0)
  const added = keys
    .filter((key) => !given.has(key) && own[key] > 0)
    .map((key) => ({ ...rowOfKey(key), quantity: own[key] }))
  return [...rows, ...added]
}
