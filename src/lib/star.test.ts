import { describe, expect, it } from 'vitest'
import { freshDesign, regionOf, startRoots } from './design'
import { applyPreset, DEFAULTS, growthParams } from './settings'
import { Engine } from '../veins/engine'

// Two interwoven grows from roots round the edge with Leaf growth on (1.9.0): attractors appear as a front spreading
// from each system's roots, so each tree fans out and branches on the way. Before, every root sent one straight trunk
// to the middle of the shape, 75 mm on average, and the twelve trunks met in a star.
function grown() {
  const s = applyPreset({ ...DEFAULTS }, 'interweave')
  const region = regionOf(s, null)
  const d = freshDesign(s, null, null, startRoots(s, region, 'edge'))
  const e = new Engine(region, d.attractors, growthParams(s), { roots: d.roots })
  for (let i = 0; i < 20000 && !e.done; i++) e.stepOnce()
  return e
}

// From each root, its main trunk (each step, the child that feeds the most ends) and how far it runs straight: the
// longest start of it that stays within 1.5 mm of the line from the root to its end.
function straightRuns(e: Engine): number[] {
  const n = e.points, feeds = new Float64Array(n), best = new Int32Array(n).fill(-1)
  for (let v = n - 1; v >= 0; v--) {
    if (!feeds[v]) feeds[v] = 1
    const p = e.parent[v]
    if (p >= 0) { feeds[p] += feeds[v]; if (best[p] < 0 || feeds[v] > feeds[best[p]]) best[p] = v }
  }
  const runs: number[] = []
  for (let r = 0; r < n; r++) {
    if (e.parent[r] >= 0) continue
    const path = [r]
    for (let v = best[r]; v >= 0; v = best[v]) path.push(v)
    let straight = 0
    for (let k = 2; k < path.length; k++) {
      const bx = e.x[path[k]], by = e.y[path[k]], L = Math.hypot(bx - e.x[r], by - e.y[r])
      let off = 0
      for (let m = 1; m < k; m++) off = Math.max(off, Math.abs((bx - e.x[r]) * (e.y[r] - e.y[path[m]]) - (e.x[r] - e.x[path[m]]) * (by - e.y[r])) / L)
      if (off > 1.5) break
      straight = L
    }
    runs.push(straight)
  }
  return runs
}

describe('Two interwoven', () => {
  it('fans out from each root instead of sending straight trunks to the middle in a star', () => {
    const e = grown()
    const runs = straightRuns(e)
    expect(runs.length).toBe(12)
    expect(runs.reduce((a, b) => a + b, 0) / runs.length).toBeLessThan(20)
    expect(Math.max(...runs)).toBeLessThan(30)
    expect(e.done).toBe('reached')
  }, 30_000)
})
