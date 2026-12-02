import { describe, expect, it } from 'vitest'
import { freshDesign, regionOf } from './design'
import { applyPreset, DEFAULTS, growthParams, type PresetName, type Settings } from './settings'
import { Engine } from '../veins/engine'

// Veins never cross, in full-size designs from the 1.7.0 sweep where they did: a loop junction across a vein, a join
// between Join's trees made while growing, and a step across a join. And an interwoven design finishes, as the
// attractors a vein hides are used up.
function grown(preset: PresetName, patch: Partial<Settings>) {
  const s: Settings = { ...applyPreset({ ...DEFAULTS }, preset), ...patch }
  const d = freshDesign(s, null, null)
  const e = new Engine(regionOf(s, null), d.attractors, growthParams(s), { roots: d.roots })
  for (let i = 0; i < 20000 && !e.done; i++) e.stepOnce()
  return e
}

// Pairs of segments (veins, loop joins and links) that cross or touch, other than at a shared point, found on their
// own here: segments sorted by their left end, each compared with those that start before it ends.
function crossings(e: Engine): number {
  const a: number[] = [], b: number[] = []
  for (let v = 0; v < e.points; v++) if (e.parent[v] >= 0) { a.push(e.parent[v]); b.push(v) }
  for (const list of [e.joins, e.links]) for (let i = 0; i < list.length; i += 2) { a.push(list[i]); b.push(list[i + 1]) }
  const { x, y } = e, n = a.length
  const order = Array.from({ length: n }, (_, i) => i).sort((i, j) => Math.min(x[a[i]], x[b[i]]) - Math.min(x[a[j]], x[b[j]]))
  const side = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => (qx - px) * (ry - py) - (qy - py) * (rx - px)
  let count = 0
  for (let k = 0; k < n; k++) {
    const i = order[k], p = a[i], q = b[i], right = Math.max(x[p], x[q])
    for (let m = k + 1; m < n; m++) {
      const j = order[m], r = a[j], t = b[j]
      if (Math.min(x[r], x[t]) > right) break
      if (p === r || p === t || q === r || q === t) continue
      if (Math.max(y[r], y[t]) < Math.min(y[p], y[q]) || Math.min(y[r], y[t]) > Math.max(y[p], y[q])) continue
      const d1 = side(x[r], y[r], x[t], y[t], x[p], y[p]), d2 = side(x[r], y[r], x[t], y[t], x[q], y[q])
      const d3 = side(x[p], y[p], x[q], y[q], x[r], y[r]), d4 = side(x[p], y[p], x[q], y[q], x[t], y[t])
      if (d1 * d2 <= 0 && d3 * d4 <= 0 && !(d1 === 0 && d2 === 0)) count++
    }
  }
  return count
}

describe('veins never cross, in full-size designs', () => {
  it('Leaf with loops in an ellipse, attractors at random: no loop junction crosses a vein', () => {
    const e = grown('loops', { shape: 'ellipse', placement: 'random', inertia: 0.5, count: 4000 })
    expect(e.joins.length / 2).toBeGreaterThan(500)
    expect(crossings(e)).toBe(0)
  }, 60_000)

  it('Inlet to outlet in a leaf: no join between the trees crosses a vein, nor a vein a join', () => {
    const e = grown('join', { shape: 'leaf', placement: 'even', inertia: 0.1 })
    expect(e.links.length / 2).toBeGreaterThan(50)
    expect(crossings(e)).toBe(0)
  }, 60_000)

  it('Inlet to outlet in an ellipse on a grid: none either', () => {
    const e = grown('join', { shape: 'ellipse', placement: 'grid', inertia: 0.5 })
    expect(crossings(e)).toBe(0)
  }, 60_000)

  it('Two interwoven in an ellipse finishes: attractors a vein hides from a step are used up', () => {
    const e = grown('interweave', { shape: 'ellipse', placement: 'even', inertia: 0.1 })
    expect(crossings(e)).toBe(0)
    expect(e.done).toBe('reached')
  }, 60_000)
})
