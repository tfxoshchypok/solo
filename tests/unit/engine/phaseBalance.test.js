// The split of a panel's single-phase items over L1, L2 and L3 by the electrician's method (004/FR-016,
// research R8): the largest first, each onto the phase with the smallest sum at that moment; then,
// while one exists, the move of one item or the swap of two that lowers the spread the most. Loads are
// whole watts of P × Кп; the spread is the largest minus the smallest phase sum.
import { describe, it, expect } from 'vitest'
import fc from 'fast-check'
import { balancePhases } from '@/modules/tree/engine/phaseBalance.js'
import { ReferenceTablesFileService } from '@/services/ReferenceTablesFileService.js'

/** P × Кп in whole watts of every shipped load type a line reads as single-phase. */
const SHIPPED_LOADS = ReferenceTablesFileService.loadBuiltin()
  .loadTypes.filter((row) => row.phases.trim() !== '3ф')
  .map((row) => Math.round(row.ratedPowerKw * row.demandFactor * 1000))

function sumsOf(loads, phases, start = [0, 0, 0]) {
  const sums = start.slice()
  phases.forEach((phase, i) => {
    sums[phase] += loads[i]
  })
  return sums
}
const spread = (sums) => Math.max(...sums) - Math.min(...sums)
const sorted = (sums) => sums.slice().sort((a, b) => b - a)

/** The spread the first pass alone leaves: the largest first, each onto the lightest phase. */
function firstPassSpread(loads) {
  const sums = [0, 0, 0]
  for (const load of loads.slice().sort((a, b) => b - a)) {
    sums[sums.indexOf(Math.min(...sums))] += load
  }
  return spread(sums)
}

/** True when no move of one item and no swap of two lowers the spread. */
function noStepLowers(loads, phases) {
  const sums = sumsOf(loads, phases)
  const now = spread(sums)
  for (let i = 0; i < loads.length; i += 1) {
    for (let to = 0; to < 3; to += 1) {
      const moved = sums.slice()
      moved[phases[i]] -= loads[i]
      moved[to] += loads[i]
      if (spread(moved) < now) return false
    }
    for (let j = i + 1; j < loads.length; j += 1) {
      if (phases[i] === phases[j]) continue
      const swapped = sums.slice()
      swapped[phases[i]] += loads[j] - loads[i]
      swapped[phases[j]] += loads[i] - loads[j]
      if (spread(swapped) < now) return false
    }
  }
  return true
}

const isPhase = (phase) => [0, 1, 2].includes(phase)

describe('balancePhases (004/FR-016)', () => {
  it('puts the largest first, each onto the lightest phase: [3000, 2000, 2000, 1000, 1000] gives 3000 | 3000 | 3000', () => {
    const loads = [3000, 2000, 2000, 1000, 1000]

    expect(sumsOf(loads, balancePhases(loads))).toEqual([3000, 3000, 3000])
  })

  it('places equal and zero loads: [600, 600, 600, 600] gives 1200 | 600 | 600', () => {
    const equal = [600, 600, 600, 600]
    expect(sorted(sumsOf(equal, balancePhases(equal)))).toEqual([1200, 600, 600])

    const zeros = balancePhases([0, 0, 0])
    expect(zeros).toHaveLength(3)
    expect(zeros.every(isPhase)).toBe(true)
  })

  it('improves on the first pass: the kitchen loads go from a spread of 1170 to 1070', () => {
    const loads = [4810, 2100, 2000, 1400, 1200, 750, 240]

    expect(firstPassSpread(loads)).toBe(1170)
    expect(sorted(sumsOf(loads, balancePhases(loads)))).toEqual([4810, 3950, 3740])
  })

  it('leaves no move or swap that lowers the spread, and never more than the first pass, for shipped loads', () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom(...SHIPPED_LOADS), { maxLength: 24 }), (loads) => {
        const phases = balancePhases(loads)
        expect(phases).toHaveLength(loads.length)
        expect(phases.every(isPhase)).toBe(true)
        expect(noStepLowers(loads, phases)).toBe(true)
        expect(spread(sumsOf(loads, phases))).toBeLessThanOrEqual(firstPassSpread(loads))
      }),
      { seed: 20261108, numRuns: 300 },
    )
  })

  it('counts a three-phase sub-panel’s fixed sums: with [2000, 600, 0] a 2000 W load goes onto L3', () => {
    expect(balancePhases([2000], [2000, 600, 0])).toEqual([2])
  })

  it('gives the same loads the same phases each time', () => {
    const loads = SHIPPED_LOADS.slice(0, 16)

    expect(balancePhases(loads)).toEqual(balancePhases(loads))
  })
})
