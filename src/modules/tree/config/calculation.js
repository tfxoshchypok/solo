// What the calculation reads in place of an empty input, and the words its results are shown in
// (004/FR-002, 004/FR-018). The values are those of the spec's *Typical Values*, approved by the user
// on 2026-10-27, `useGroupRcds` on 2026-11-04.

/** An empty input is calculated with this value; the stored input stays empty (004/FR-002). */
export const TYPICAL = {
  supplyPhases: 1,
  moduleReservePct: 20,
  separateRcdMode: 'rcbo',
  useGroupRcds: false,
  maxLinesPerGroupRcd: 4,
  neutralBreak: false,
  selectiveFeederRcd: false,
  rcdRequired: true,
  separateRcd: false,
  leakageMa: 30,
  rcdType: 'A',
  ratedPowerKw: 0,
  demandFactor: 1,
  phases: '1ф',
}

/** Modules of an incoming device whose copy has no width, by phase count (research R6). */
export const INCOMING_WIDTH = { 1: 2, 3: 4 }

/**
 * The bar terminals a marked incoming device takes, by the panel's own phases, keyed by the id of the
 * shipped row its copy came from, so a renamed copy keeps them (004/FR-014, research R17). «Реле
 * напруги» takes the neutral for its measuring input, one relay a phase; «ОПН» 1+1 or 3+1 takes N and
 * PE. Any other device takes none.
 */
export const INCOMING_TERMINALS = {
  'iw-442163ab-4eb0-4740-b4c6-6bfa56df0649': { neutral: { 1: 1, 3: 3 }, pe: 0 },
  'iw-5760ce89-b9de-4c99-bfb3-9df1d57fc92c': { neutral: { 1: 1, 3: 1 }, pe: 1 },
}

/** How «Склад апаратів» names each kind of device (research R10). */
export const DEVICE_LABELS = {
  incomingBreaker: 'Ввідний автомат',
  breaker: 'Автомат',
  rcbo: 'Диф',
  rcd: 'ПЗВ',
  selectiveRcd: 'Селективне ПЗВ',
  groupRcd: 'Групове ПЗВ',
}

/**
 * The rows of «Кількість комплектуючих», in order, each with the «купувати окремо» mark it shows
 * (004/FR-014, 004/FR-015). The enclosure is bought always and has no mark.
 */
export const ACCESSORY_TEXT = [
  { key: 'enclosure', label: 'Корпус', mark: null },
  { key: 'groupNeutralBars', label: 'N-шина групового ПЗВ', mark: 'neutralBars' },
  { key: 'commonNeutralBar', label: 'N-шина загальна', mark: 'neutralBars' },
  { key: 'peBar', label: 'PE-шина', mark: 'peBar' },
  { key: 'cableGlands', label: 'Кабельні вводи', mark: 'cableGlands' },
  { key: 'blankingPlates', label: 'Заглушки', mark: 'blankingPlates' },
]
