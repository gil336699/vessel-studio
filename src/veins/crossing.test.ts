import { describe, expect, it } from 'vitest'
import { placeAttractors } from './attractors'
import { Engine, type GrowthParams, type Root } from './engine'
import { ellipseRing } from './geometry'
import { Region } from './region'

// Veins never cross (1.7.0): not a system's own veins, not a loop join across a vein, not a join between Join's trees
// across the other tree. The 1.6.0 sweep found crossings in every interwoven design and most with loops.
const region = new Region([ellipseRing(50, 70, 45, 65)])
const base: GrowthParams = {
  segment: 0.5, kill: 1, attraction: 0, topology: 'open', inertia: 0.3, wiggle: 0.08, pull: 0, pullMode: 'up', crowd: 0.45, clearance: 0,
  leafSteps: 0, minLoop: 8, maxPoints: 400_000, seed: 1, widths: { rule: 'murray', tip: 0.11, max: 1.3, exponent: 3 },
}
const around = (n: number, T: number): Root[] => Array.from({ length: n }, (_, k) => { const t = ((k + 0.5) / n) * 2 * Math.PI; return [50 + 43.5 * Math.cos(t), 70 + 63.5 * Math.sin(t), k % T] })

function grow(p: GrowthParams, count: number, roots: Root[]) {
  const T = p.systems ?? 1, interwoven = T > 1 && p.coupling !== 'join'
  const e = new Engine(region, placeAttractors(region, interwoven ? count * T : count, 'even', 1).points, p, { roots })
  for (let i = 0; i < 4000 && !e.done; i++) e.stepOnce()
  return e
}

// Whether two segments cross or touch, worked out here on its own.
function meet(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): boolean {
  const side = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => (qx - px) * (ry - py) - (qy - py) * (rx - px)
  const d1 = side(cx, cy, dx, dy, ax, ay), d2 = side(cx, cy, dx, dy, bx, by), d3 = side(ax, ay, bx, by, cx, cy), d4 = side(ax, ay, bx, by, dx, dy)
  return d1 * d2 <= 0 && d3 * d4 <= 0 && !(d1 === 0 && d2 === 0)
}

// Every pair of drawn segments (vein, loop join or link) that cross, other than those sharing a point.
function crossings(e: Engine): { kinds: Record<string, number>; total: number } {
  const segs: [number, number, string][] = []
  for (let v = 0; v < e.points; v++) if (e.parent[v] >= 0) segs.push([e.parent[v], v, 'vein'])
  for (let i = 0; i < e.joins.length; i += 2) segs.push([e.joins[i], e.joins[i + 1], 'join'])
  for (let i = 0; i < e.links.length; i += 2) segs.push([e.links[i], e.links[i + 1], 'link'])
  const { x, y } = e, kinds: Record<string, number> = {}
  let total = 0
  for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) {
    const [a, b, ka] = segs[i], [c, d, kb] = segs[j]
    if (a === c || a === d || b === c || b === d || Math.abs(x[a] - x[c]) > 3 || Math.abs(y[a] - y[c]) > 3) continue
    if (!meet(x[a], y[a], x[b], y[b], x[c], y[c], x[d], y[d])) continue
    kinds[`${ka}/${kb}`] = (kinds[`${ka}/${kb}`] ?? 0) + 1; total++
  }
  return { kinds, total }
}

describe('veins never cross', () => {
  it('in two interwoven systems, not even a system its own veins', () => {
    const e = grow({ ...base, systems: 2, coupling: 'interweave', gap: 0.3, repel: 0.3 }, 600, around(12, 2))
    expect(e.points).toBeGreaterThan(2000)
    expect(crossings(e)).toEqual({ kinds: {}, total: 0 })
  }, 30_000)

  it('with loops: no loop join crosses a vein or another join', () => {
    const e = grow({ ...base, topology: 'closed', kill: 1.5, inertia: 0.4, wiggle: 0.3 }, 1500, [[50, 70]])
    expect(e.joins.length / 2).toBeGreaterThan(200)
    expect(crossings(e)).toEqual({ kinds: {}, total: 0 })
  }, 30_000)

  it('in Join: no join between the two trees crosses a vein', () => {
    const e = grow({ ...base, systems: 2, coupling: 'join', tipPull: 0.6 }, 1500, [[50, 134, 0], [50, 6, 1]])
    expect(e.links.length / 2).toBeGreaterThan(20)
    expect(crossings(e)).toEqual({ kinds: {}, total: 0 })
  }, 30_000)

  it('in one open tree pulled hard one way, with Keep veins apart on', () => {
    const e = grow({ ...base, wiggle: 0.8, inertia: 0.2, pull: 1 }, 1500, [[50, 70]])
    expect(e.points).toBeGreaterThan(2000)
    expect(crossings(e)).toEqual({ kinds: {}, total: 0 })
  }, 30_000)
})

describe('two interwoven systems with Keep veins apart off', () => {
  it('grow no pile of points: a step turned away from the other system never lands on a child of its own', () => {
    const e = grow({ ...base, systems: 2, coupling: 'interweave', gap: 0.3, repel: 0.3, crowd: 0 }, 600, around(12, 2))
    const seen = new Set<string>()
    let piled = 0
    for (let v = 0; v < e.points; v++) { const k = `${e.x[v].toFixed(6)},${e.y[v].toFixed(6)}`; if (seen.has(k)) piled++; seen.add(k) }
    expect(e.points).toBeGreaterThan(1000)
    expect(piled).toBe(0)
  }, 30_000)
})
