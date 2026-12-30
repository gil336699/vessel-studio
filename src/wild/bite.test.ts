import { describe, expect, it } from 'vitest'
import { Engine } from '../veins/engine'
import { engineState, freshDesign, regionOf, shapeRings, type Design } from '../lib/design'
import { veinLayout } from '../lib/scene'
import { segmentDistance } from '../veins/region'
import { parseProject, projectJson } from '../lib/project'
import { applyPreset, DEFAULTS, growthParams, PRESETS, type PresetName, type Settings } from '../lib/settings'
import { Bite, mealText } from './bite'

const sheet: Settings = { ...DEFAULTS, width: 105, height: 148 }
function grow(d: Design): Design {
  const e = new Engine(regionOf(d.settings, d.imported), d.attractors, growthParams(d.settings), { state: engineState(d.growth) })
  for (let i = 0; i < 3000 && !e.done; i++) e.stepOnce()
  expect(e.done).not.toBeNull()
  return { ...d, growth: { ...d.growth, ...e.snapshot() } as Design['growth'] }
}
const made = new Map<PresetName, Design>()
const leaf = (name: PresetName) => { const d = made.get(name) ?? grow(freshDesign({ ...applyPreset(sheet, name), count: 1200 }, null, null)); made.set(name, d); return d }
const live = (d: Design) => d.growth.used.reduce((n, u) => n + (u ? 0 : 1), 0)
// Pairs of segments (veins, loop joins and links) that cross, as crossings.test.ts counts them.
function segmentsCross(g: Design['growth']): number {
  const a: number[] = [], b: number[] = []
  for (let v = 0; v < g.x.length; v++) if (g.parent[v] >= 0) { a.push(g.parent[v]); b.push(v) }
  for (const list of [g.joins, g.links]) for (let i = 0; i < list.length; i += 2) { a.push(list[i]); b.push(list[i + 1]) }
  const { x, y } = g, n = a.length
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
// Across the middle of the midrib.
const across = (d: Design, y = 80) => { const b = new Bite(d); b.eat(46, y, 59, y, 1.5); return b }

describe('a bite', () => {
  it('cuts off everything past it in a tree of veins, and much less where loops feed the rest', () => {
    const open = across(leaf('leaf')).meal(), loops = across(leaf('loops')).meal()
    expect(open.eaten).toBeGreaterThan(5)
    expect(open.hungry / open.before).toBeGreaterThan(0.15)
    expect(loops.hungry / loops.before).toBeLessThan(0.05)
    expect(mealText(open, false, mm => `${mm.toFixed(0)} mm`)).toMatch(/^You ate \d+ mm of vein\. Cut off from the root, \d+ % of the veins dried out\.$/)
  })

  it('leaves an ordinary design for every preset: rooted, in order, clear of the bite, and it saves and opens the same', () => {
    for (const { id } of PRESETS) {
      const d = leaf(id), b = across(d), g = b.growth()
      const roots = Array.from(d.growth.parent).filter(p => p < 0).length
      expect(Array.from(g.parent).filter(p => p < 0).length, id).toBe(roots)
      g.parent.forEach((p, v) => { expect(p).toBeLessThan(v); if (p >= 0) expect(g.sys[p]).toBe(g.sys[v]) })
      const near = (v: number) => Math.hypot(Math.max(46 - g.x[v], 0, g.x[v] - 59), g.y[v] - 80)
      for (let v = 0; v < g.x.length; v++) if (g.parent[v] >= 0) expect(near(v)).toBeGreaterThanOrEqual(1.5)
      for (const j of [...g.joins, ...g.links]) expect(j).toBeLessThan(g.x.length)
      const left: Design = { ...d, growth: g }
      expect(engineState(parseProject(projectJson(left, 'test')).growth)).toEqual(engineState(g))
    }
  })

  it('grows back: hungry attractors are reached again, inside the shape, and no vein crosses another', () => {
    for (const { id } of PRESETS) {
      const d = leaf(id), left: Design = { ...d, growth: across(d).growth() }, healed = grow(left)
      expect(live(left), id).toBeGreaterThanOrEqual(live(d))
      expect(healed.growth.x.length, id).toBeGreaterThanOrEqual(left.growth.x.length)
      expect(live(healed), id).toBeLessThanOrEqual(live(d) + 0.03 * d.attractors.length / 2)
      const region = regionOf(d.settings, null), { x, y, parent } = healed.growth
      for (let v = 0; v < x.length; v++) if (parent[v] >= 0) expect(region.crosses(x[parent[v]], y[parent[v]], x[v], y[v])).toBe(false)
      expect(segmentsCross(healed.growth), id).toBe(0)
    }
  }, 60_000)

  it('grows back as a front from the wound, nearest first, and branches on the way', () => {
    const d = leaf('leaf'), b = across(d), left = b.growth(), appear = b.front(left), s = d.settings
    const run = (front: boolean) => {
      const e = new Engine(regionOf(s, null), d.attractors, growthParams(s), { state: engineState(left) })
      if (front) e.appear.set(appear)
      const waiting = e.waiting
      for (let i = 0; i < 3000 && !e.done; i++) e.stepOnce()
      return { waiting, e }
    }
    // Each hungry attractor waits for the front: its distance from the nearest vein left, a segment a step.
    for (let i = 0; i < appear.length; i += 7) {
      if (left.used[i]) { expect(appear[i]).toBe(0); continue }
      let near = Infinity
      left.x.forEach((x, v) => { near = Math.min(near, Math.hypot(x - d.attractors[i * 2], left.y[v] - d.attractors[i * 2 + 1])) })
      expect(appear[i]).toBe(left.step + Math.ceil(near / s.segment))
    }
    const front = run(true), all = run(false)
    expect(front.waiting).toBeGreaterThan(50)
    expect(front.e.done).not.toBeNull()
    expect(front.e.live).toBeLessThan(0.03 * d.attractors.length / 2)
    expect(front.e.points).not.toBe(all.e.points)
  })

  it('at the root takes every vein, and the root grows them again', () => {
    const d = leaf('leaf'), b = new Bite(d), [x, y] = d.roots[0]
    b.eat(x - 6, y - 4, x + 6, y - 4, 3)
    const g = b.growth()
    expect(g.x.length).toBeLessThan(0.1 * d.growth.x.length)
    expect(grow({ ...d, growth: g }).growth.x.length).toBeGreaterThan(0.8 * d.growth.x.length)
  })

  it('leaves every vein it didn’t eat that is still fed from either end', () => {
    for (const id of ['loops', 'capillary'] as const) {
      const d = leaf(id), old = d.growth, g = across(d).growth()
      const key = (x: number, y: number) => `${x},${y}`, left = new Set(Array.from(g.x, (x, v) => key(x, g.y[v])))
      const edges = new Set<string>(), add = (a: number, b: number) => { edges.add(key(g.x[a], g.y[a]) + key(g.x[b], g.y[b])); edges.add(key(g.x[b], g.y[b]) + key(g.x[a], g.y[a])) }
      g.parent.forEach((p, v) => { if (p >= 0) add(v, p) })
      for (let i = 0; i < g.joins.length; i += 2) add(g.joins[i], g.joins[i + 1])
      let lost = 0
      old.parent.forEach((p, v) => {
        if (p < 0) return
        const a = key(old.x[v], old.y[v]), b = key(old.x[p], old.y[p])
        const eaten = segmentDistance(46, 80, 59, 80, old.x[v], old.y[v], old.x[p], old.y[p]) < 1.5
        if (!eaten && left.has(a) && left.has(b) && !edges.has(a + b)) lost++
      })
      expect(lost, id).toBe(0)
      expect(edges.size / 2, id).toBe(g.parent.filter(p => p >= 0).length + g.joins.length / 2)
    }
  })

  it('of a trimmed end, which isn’t drawn, is a bite of nothing', () => {
    const d = leaf('join'), g = d.growth, keep = veinLayout(d.settings, { ...g, points: g.x.length }).keep!
    const far = (v: number) => g.x.every((x, w) => !keep[w] || Math.hypot(x - g.x[v], g.y[w] - g.y[v]) > 1.5)
    const v = Array.from(g.x.keys()).find(v => !keep[v] && g.parent[v] >= 0 && far(v))!
    const b = new Bite(d)
    b.eat(g.x[v], g.y[v], g.x[v], g.y[v], 0.3)
    expect(b.bitten).toBe(false)
  })

  it('changes nothing of the design it bites, and knows when it met no vein', () => {
    const d = leaf('loops'), before = projectJson(d, 'test'), b = new Bite(d)
    b.eat(1, 1, 2, 1, 0.5)
    expect(b.bitten).toBe(false)
    b.eat(46, 80, 59, 80, 1.5); b.view(shapeRings(d.settings, null)); b.growth()
    expect(b.bitten).toBe(true)
    expect(projectJson(d, 'test')).toBe(before)
  })

  it('shows every vein as fed, hungry or eaten', () => {
    const d = leaf('leaf'), b = across(d), { scene, dry } = b.view(shapeRings(d.settings, null)), m = b.meal()
    const length = (list: { points: [number, number][] }[]) => list.reduce((s, c) => s + c.points.slice(1).reduce((l, p, i) => l + Math.hypot(p[0] - c.points[i][0], p[1] - c.points[i][1]), 0), 0)
    expect(length(dry)).toBeCloseTo(m.hungry, 6)
    expect(length(scene.veins!)).toBeCloseTo(m.before - m.eaten - m.hungry, 6)
  })
})
