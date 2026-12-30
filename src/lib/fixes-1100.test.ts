import { describe, expect, it } from 'vitest'
import { Engine } from '../veins/engine'
import { networkStats, widestVein } from '../veins/network'
import { freshDesign, regionOf, shapeRings, undone } from './design'
import { sceneOf, veinLayout } from './scene'
import { applyPreset, DEFAULTS, growthParams, PRESETS } from './settings'

describe('presets', () => {
  it('grow the same whatever preset came before', () => {
    const start = { ...DEFAULTS, width: 148, height: 210 }
    // Only what the growth uses: a setting for loops or for systems, say, can stay from before while they're off.
    const grows = (s: typeof start) => growthParams(s)
    for (const p of PRESETS) for (const before of PRESETS) {
      expect(grows(applyPreset(applyPreset(start, before.id), p.id)), `${p.label} after ${before.label}`).toEqual(grows(applyPreset(start, p.id)))
    }
  })
})

describe('Undo', () => {
  it('of a change of looks made while veins grew keeps the veins grown since', () => {
    const before = freshDesign({ ...DEFAULTS, width: 60, height: 80, count: 200 }, null, null)
    const later = { ...before, settings: { ...before.settings, showAttractors: true }, growth: { ...before.growth, step: 90 } }
    const back = undone({ ...before, looksOnly: true }, later)
    expect(back.growth.step).toBe(90)
    expect(back.settings.showAttractors).toBe(false)
    expect(back.looksOnly).toBeUndefined()
    // Any other change goes back to the veins as they were.
    expect(undone(before, later)).toBe(before)
  })
})

describe('Measurements with Join', () => {
  const s = applyPreset({ ...DEFAULTS, width: 148, height: 210 }, 'join')
  const d = freshDesign(s, null, null)
  const e = new Engine(regionOf(s, null), d.attractors, growthParams(s), { roots: d.roots })
  while (!e.done) e.stepOnce()
  const net = { x: e.x, y: e.y, parent: e.parent, joins: e.joins, links: e.links, sys: e.sys, points: e.points }
  const { widths, keep } = veinLayout(s, net)

  it('give the length and the widest of the veins drawn and exported, not of the dead ends left out', () => {
    const veins = sceneOf(s, shapeRings(s, null), net, d.attractors, e.used, d.roots).veins!
    const drawn = veins.reduce((sum, c) => sum + c.points.slice(1).reduce((l, p, i) => l + Math.hypot(p[0] - c.points[i][0], p[1] - c.points[i][1]), 0), 0)
    const stats = networkStats(e.x, e.y, e.parent, e.joins, e.points, { links: e.links, keep })
    expect(stats.length).toBeCloseTo(drawn, 6)
    expect(stats.length).toBeLessThan(0.8 * networkStats(e.x, e.y, e.parent, e.joins, e.points).length)
    // Trimmed, every vein left ends in a join.
    expect(stats.ends).toBe(0)
    expect(widestVein(e.parent, e.points, widths, keep)).toBeCloseTo(Math.max(...veins.map(c => c.width)), 9)
  })

  it('don’t count a vein that joined the other tree as a free end', () => {
    const linked = new Set(e.links), kids = new Set(e.parent)
    let free = 0
    for (let v = 0; v < e.points; v++) if (e.parent[v] >= 0 && !kids.has(v) && !linked.has(v)) free++
    expect(networkStats(e.x, e.y, e.parent, e.joins, e.points, { links: e.links }).ends).toBe(free)
    expect(networkStats(e.x, e.y, e.parent, e.joins, e.points).ends).toBeGreaterThan(free)
  })
})
