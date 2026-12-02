import { describe, expect, it } from 'vitest'
import { freshDesign, regionOf } from './design'
import { applyPreset, DEFAULTS, growthParams, type Settings } from './settings'
import { Engine } from '../veins/engine'

// Pull bends veins toward its direction but never turns them back from their attractors (1.8.0). Before, Arterial with
// a strong pull up zig-zagged below its root, where veins grow against the pull, and at full pull grew no veins there.
function grown(pull: number) {
  const s: Settings = { ...applyPreset({ ...DEFAULTS }, 'arterial'), pull, pullMode: 'up' }
  const d = freshDesign(s, null, null)
  const e = new Engine(regionOf(s, null), d.attractors, growthParams(s), { roots: d.roots })
  for (let i = 0; i < 20000 && !e.done; i++) e.stepOnce()
  return { e, total: d.attractors.length / 2 }
}

// The mean turn between successive segments of the veins that feed 64 ends or more, worked out here on its own.
function meanTurn(e: Engine): number {
  const n = e.points, kids = new Int32Array(n), feeds = new Float64Array(n)
  for (let v = 0; v < n; v++) if (e.parent[v] >= 0) kids[e.parent[v]]++
  for (let v = n - 1; v >= 0; v--) { if (!feeds[v]) feeds[v] = 1; if (e.parent[v] >= 0) feeds[e.parent[v]] += feeds[v] }
  let turn = 0, count = 0
  for (let v = 0; v < n; v++) {
    const p = e.parent[v]
    if (p < 0 || e.parent[p] < 0 || kids[p] !== 1 || feeds[v] < 64) continue
    const q = e.parent[p]
    let a = Math.abs(Math.atan2(e.y[v] - e.y[p], e.x[v] - e.x[p]) - Math.atan2(e.y[p] - e.y[q], e.x[p] - e.x[q]))
    if (a > Math.PI) a = 2 * Math.PI - a
    turn += a; count++
  }
  return (turn / count) * (180 / Math.PI)
}

describe('pull', () => {
  it('bends Arterial’s veins up at 75 % without zig-zagging them where they grow down', () => {
    // 29.7° in 1.7.0; 1.8° with no pull.
    expect(meanTurn(grown(0.75).e)).toBeLessThan(15)
  })

  it('at full strength still grows veins below the root, to every attractor there', () => {
    // 55 % of the attractors were left in 1.7.0, the whole lower half.
    const { e, total } = grown(1)
    expect(e.live / total).toBeLessThan(0.01)
    let below = 0
    for (let v = 0; v < e.points; v++) if (e.y[v] > e.y[0] + 50) below++
    expect(below).toBeGreaterThan(1000)
  })
})
