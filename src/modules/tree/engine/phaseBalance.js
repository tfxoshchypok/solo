// The split of a panel's single-phase items over L1, L2 and L3 as an electrician makes it on paper
// (004/FR-016, research R8): the largest first, each onto the phase with the smallest sum at that
// moment; then, while one exists, the move of one item or the swap of two that lowers the spread — the
// largest minus the smallest phase sum — the most. Every choice has a fixed order, so the same loads
// give the same phases.

const spreadOf = (sums) => Math.max(...sums) - Math.min(...sums)

/**
 * @param {number[]} loads whole watts of the items, in tree order
 * @param {number[]} start fixed sums on L1, L2, L3, those of the panel's three-phase sub-panels
 * @returns {number[]} the phase index, 0 | 1 | 2, of each item
 */
export function balancePhases(loads, start = [0, 0, 0]) {
  const sums = start.slice()
  const phases = new Array(loads.length)

  // First pass: largest first, ties in tree order; of equal sums, the lowest phase.
  const order = loads.map((_, i) => i).sort((a, b) => loads[b] - loads[a] || a - b)
  for (const i of order) {
    const phase = sums.indexOf(Math.min(...sums))
    phases[i] = phase
    sums[phase] += loads[i]
  }

  // Improvement: moves before swaps, each in item order; of equal results the first wins. Each step
  // lowers the spread by at least 1 W, so it ends.
  for (;;) {
    let best = null
    let bestSpread = spreadOf(sums)
    const consider = (next, apply) => {
      const spread = spreadOf(next)
      if (spread < bestSpread) {
        bestSpread = spread
        best = { next, apply }
      }
    }
    for (let i = 0; i < loads.length; i += 1) {
      for (let to = 0; to < 3; to += 1) {
        if (to === phases[i]) continue
        const next = sums.slice()
        next[phases[i]] -= loads[i]
        next[to] += loads[i]
        consider(next, () => {
          phases[i] = to
        })
      }
    }
    for (let i = 0; i < loads.length; i += 1) {
      for (let j = i + 1; j < loads.length; j += 1) {
        if (phases[i] === phases[j]) continue
        const next = sums.slice()
        next[phases[i]] += loads[j] - loads[i]
        next[phases[j]] += loads[i] - loads[j]
        consider(next, () => {
          ;[phases[i], phases[j]] = [phases[j], phases[i]]
        })
      }
    }
    if (!best) return phases
    best.apply()
    sums.splice(0, 3, ...best.next)
  }
}
