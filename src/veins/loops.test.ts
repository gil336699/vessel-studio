import { describe, expect, it } from 'vitest'
import { freshDesign, regionOf, shapeRings } from '../lib/design'
import { sceneOf } from '../lib/scene'
import { applyPreset, DEFAULTS, growthParams, type Settings } from '../lib/settings'
import { placeAttractors } from './attractors'
import { Engine, type GrowthParams } from './engine'
import { ellipseRing } from './geometry'
import { Region } from './region'

// Loop quality (1.6.0): veins that stop just short of a neighbour close the loop, stubs of a segment or two are left
// out of the view, and Leaf with loops grows a midrib that keeps its heading.
const region = new Region([ellipseRing(50, 70, 45, 65)])
const loops: GrowthParams = {
  segment: 0.5, kill: 0.6, attraction: 0, topology: 'closed', inertia: 0.1, wiggle: 0.05, pull: 0, pullMode: 'up', crowd: 0.45, clearance: 0,
  leafSteps: 0, minLoop: 8, maxPoints: 400_000, seed: 1,
}

function grown(p: GrowthParams) {
  const e = new Engine(region, placeAttractors(region, 2500, 'even', 1).points, p, { roots: [[50, 70]] })
  for (let i = 0; i < 4000 && !e.done; i++) e.stepOnce()
  return e
}

// Segments between two points along the tree, worked out here on its own; Infinity past `limit`.
function along(parent: ArrayLike<number>, a: number, b: number, limit: number): number {
  const depth = (v: number) => { let d = 0; for (let p = v; parent[p] >= 0; p = parent[p]) d++; return d }
  let da = depth(a), db = depth(b), steps = 0
  while (da > db) { a = parent[a]; da--; steps++ }
  while (db > da) { b = parent[b]; db--; steps++ }
  while (a !== b) { if (parent[a] < 0 || parent[b] < 0) return Infinity; a = parent[a]; b = parent[b]; steps += 2 }
  return steps > limit ? Infinity : steps
}

describe('loops', () => {
  it('close where a vein stops within the kill distance of another, far enough along the tree', () => {
    const e = grown(loops)
    const n = e.points, kids = new Int32Array(n), joined = new Set(Array.from(e.joins))
    for (let v = 0; v < n; v++) if (e.parent[v] >= 0) kids[e.parent[v]]++
    let ends = 0, open = 0
    for (let v = 0; v < n; v++) {
      if (kids[v] !== 0 || joined.has(v) || e.parent[v] < 0) continue
      ends++
      for (let u = 0; u < n; u++) {
        if (u === v || Math.hypot(e.x[u] - e.x[v], e.y[u] - e.y[v]) >= loops.kill) continue
        if (along(e.parent, u, v, loops.minLoop) > loops.minLoop) { open++; break }
      }
    }
    expect(ends).toBeGreaterThan(50)
    expect(open).toBe(0)
  })

  it('leave stubs of one or two segments out of the view once growth pauses, and keep them while it grows or with the switch off', () => {
    const s: Settings = { ...applyPreset({ ...DEFAULTS }, 'capillary'), width: 100, height: 140, count: 1500 }
    const d = freshDesign(s, null, null)
    const e = new Engine(regionOf(s, null), d.attractors, growthParams(s), { roots: d.roots })
    for (let i = 0; i < 4000 && !e.done; i++) e.stepOnce()
    const net = { x: e.x, y: e.y, parent: e.parent, joins: e.joins, points: e.points }
    const drawn = (t: Settings, settled = true) => sceneOf(t, shapeRings(t, null), net, d.attractors, e.used, d.roots, { settled }).veins!
    const segments = (t: Settings, settled = true) => drawn(t, settled).reduce((k, c) => k + c.points.length - 1, 0)
    // A chain that ends freely: its last point has no child and no join.
    const kids = new Int32Array(e.points), joined = new Set(Array.from(e.joins))
    for (let v = 0; v < e.points; v++) if (e.parent[v] >= 0) kids[e.parent[v]]++
    const freeEnd = (x: number, y: number) => { for (let v = 0; v < e.points; v++) if (e.x[v] === x && e.y[v] === y) return kids[v] === 0 && !joined.has(v); return false }
    const stubs = (t: Settings) => drawn(t).filter(c => !c.join && c.points.length <= 3 && freeEnd(...c.points[c.points.length - 1])).length
    expect(stubs({ ...s, tidy: false })).toBeGreaterThan(20)
    expect(stubs(s)).toBe(0)
    expect(segments(s)).toBeLessThan(segments({ ...s, tidy: false }))
    expect(segments(s, false)).toBe(segments({ ...s, tidy: false }))
  })

  it('grow Leaf with loops with a midrib and main veins that keep their heading, not zig-zag', () => {
    const s = applyPreset({ ...DEFAULTS }, 'loops')
    const d = freshDesign(s, null, null)
    const e = new Engine(regionOf(s, null), d.attractors, growthParams(s), { roots: d.roots })
    for (let i = 0; i < 4000 && !e.done; i++) e.stepOnce()
    // The mean turn between successive segments of the veins that feed the most ends: 21.8° in 1.5.0.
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
    expect(count).toBeGreaterThan(100)
    expect((turn / count) * (180 / Math.PI)).toBeLessThan(10)
  })
})
