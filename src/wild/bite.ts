// The experiment Bite it: be the caterpillar. A bite takes the veins and attractors under it. Every vein that has
// lost its way to a root goes hungry, unless a loop still feeds it from another side, as in a real leaf (Katifori et
// al. 2010). The attractors the lost veins had reached are hungry again, so growth carries on from what survived,
// and the design is an ordinary one: it saves, exports and undoes like any other.
// Plain functions of a design, with no page in them. This file loads only when the experiment is opened.
import type { Design, Growth } from '../lib/design'
import { sceneOf, veinLayout, type Scene } from '../lib/scene'
import { interweaving, type Settings } from '../lib/settings'
import type { Ring } from '../veins/geometry'
import { chains, type Chain } from '../veins/network'
import { segmentDistance } from '../veins/region'

// Veins that went hungry, in the colour of a dry leaf.
const DRY = '#b98b4e'

export type Meal = { eaten: number; hungry: number; before: number } // mm of vein

export class Bite {
  private n: number
  private point: Uint8Array // vein points under the bite; roots can't be eaten
  private edge: Uint8Array // the vein arriving at each point is cut
  private join: Uint8Array
  private link: Uint8Array
  private food: Uint8Array // attractors under the bite, eaten for good
  private shown: Uint8Array | null // what the view draws, which leaves out trimmed ends and stubs
  private touched = false

  constructor(private d: Design) {
    const g = d.growth
    this.n = g.x.length
    this.point = new Uint8Array(this.n); this.edge = new Uint8Array(this.n)
    this.join = new Uint8Array(g.joins.length / 2); this.link = new Uint8Array(g.links.length / 2)
    this.food = new Uint8Array(d.attractors.length / 2)
    this.shown = veinLayout(d.settings, this.net()).keep
  }

  private net(g: Growth = this.d.growth) { return { ...g, points: g.x.length } }

  // The mouth moves from (ax, ay) to (bx, by), r mm round.
  eat(ax: number, ay: number, bx: number, by: number, r: number) {
    const { x, y, parent, joins, links } = this.d.growth, a = this.d.attractors
    const lx = Math.min(ax, bx) - r, hx = Math.max(ax, bx) + r, ly = Math.min(ay, by) - r, hy = Math.max(ay, by) + r
    const hits = (px: number, py: number, qx: number, qy: number) =>
      !((px < lx && qx < lx) || (px > hx && qx > hx) || (py < ly && qy < ly) || (py > hy && qy > hy))
      && segmentDistance(ax, ay, bx, by, px, py, qx, qy) < r
    for (let v = 0; v < this.n; v++) {
      const p = parent[v]
      if (p < 0) continue
      // Trimmed ends and stubs aren't drawn, so a bite of nothing else is a bite of nothing.
      if (!this.edge[v] && hits(x[p], y[p], x[v], y[v])) { this.edge[v] = 1; if (!this.shown || this.shown[v]) this.touched = true }
      if (!this.point[v] && hits(x[v], y[v], x[v], y[v])) this.point[v] = 1
    }
    for (const [list, cut] of [[joins, this.join], [links, this.link]] as const)
      for (let i = 0; i < cut.length; i++) if (!cut[i] && hits(x[list[i * 2]], y[list[i * 2]], x[list[i * 2 + 1]], y[list[i * 2 + 1]])) { cut[i] = 1; this.touched = true }
    for (let i = 0; i < this.food.length; i++) if (!this.food[i] && hits(a[i * 2], a[i * 2 + 1], a[i * 2], a[i * 2 + 1])) this.food[i] = 1
  }

  // Whether any vein has been bitten.
  get bitten() { return this.touched }

  // The veins still fed, each point with the one that feeds it now: first those whose own way to a root is whole, then
  // those a loop feeds from another side. from: each point's index in the design as it was.
  private fed(): { from: number[]; parent: number[]; viaJoin: Set<number> } {
    const { parent, joins } = this.d.growth
    const now = new Int32Array(this.n).fill(-1)
    const from: number[] = [], feeds: number[] = [], viaJoin = new Set<number>()
    const take = (v: number, by: number) => { now[v] = from.length; from.push(v); feeds.push(by) }
    for (let v = 0; v < this.n; v++) {
      const p = parent[v]
      if (p < 0) take(v, -1)
      else if (!this.point[v] && !this.edge[v] && now[p] >= 0) take(v, now[p])
    }
    if (joins.length) {
      // Whole veins and loop joins, both ways, from everything fed so far.
      const next = new Map<number, [number, number][]>()
      const add = (a: number, b: number, j: number) => { if (this.point[a] || this.point[b]) return; for (const [p, q] of [[a, b], [b, a]]) { const l = next.get(p); if (l) l.push([q, j]); else next.set(p, [[q, j]]) } }
      for (let v = 0; v < this.n; v++) if (parent[v] >= 0 && !this.edge[v] && (now[v] < 0 || now[parent[v]] < 0)) add(v, parent[v], -1)
      for (let i = 0; i < this.join.length; i++) if (!this.join[i]) add(joins[i * 2], joins[i * 2 + 1], i)
      for (let q = 0; q < from.length; q++) for (const [w, j] of next.get(from[q]) ?? []) if (now[w] < 0) { take(w, q); if (j >= 0) viaJoin.add(j) }
    }
    return { from, parent: feeds, viaJoin }
  }

  // What's left, ready to grow on from. hungry: work out which attractors are hungry again, which takes a while in a
  // large design.
  growth(hungry = true): Growth {
    const g = this.d.growth, { from, parent, viaJoin } = this.fed()
    const now = new Int32Array(this.n).fill(-1)
    from.forEach((v, i) => { now[v] = i })
    // A vein fed from both its ends now closes a loop, as neither end grew from the other any more.
    const closed: number[] = []
    for (let v = 0; v < this.n; v++) { const p = g.parent[v], a = now[v], b = p >= 0 ? now[p] : -1; if (a >= 0 && b >= 0 && !this.edge[v] && parent[a] !== b && parent[b] !== a) closed.push(a, b) }
    const pairs = (list: Int32Array, cut: Uint8Array, skip?: Set<number>) => {
      const out: number[] = []
      for (let i = 0; i < cut.length; i++) { const a = now[list[i * 2]], b = now[list[i * 2 + 1]]; if (!cut[i] && !skip?.has(i) && a >= 0 && b >= 0) out.push(a, b) }
      return out
    }
    return {
      step: g.step, rng: g.rng, idle: 0, done: null,
      x: Float64Array.from(from, v => g.x[v]), y: Float64Array.from(from, v => g.y[v]), parent: Int32Array.from(parent), sys: Int32Array.from(from, v => g.sys[v]),
      joins: Int32Array.from([...pairs(g.joins, this.join, viaJoin), ...closed]), links: Int32Array.from(pairs(g.links, this.link)), used: hungry ? this.used(now) : g.used,
    }
  }

  // The attractors, with those only a lost vein had reached hungry again, and the eaten ones gone.
  private used(now: Int32Array): Uint8Array {
    const g = this.d.growth, s = this.d.settings, a = this.d.attractors, used = g.used.slice()
    const own = interweaving(s) ? s.systems : 0, cell = Math.max(s.kill, s.segment), reach = s.kill
    const grid = new Map<number, number[]>(), at = (i: number, j: number) => (i + 8) * 1e6 + j + 8
    for (let v = 0; v < this.n; v++) { const k = at(Math.floor(g.x[v] / cell), Math.floor(g.y[v] / cell)), l = grid.get(k); if (l) l.push(v); else grid.set(k, [v]) }
    for (let i = 0; i < used.length; i++) {
      if (this.food[i]) { used[i] = 1; continue }
      if (!used[i]) continue
      let lost = Infinity, left = Infinity
      const x = a[i * 2], y = a[i * 2 + 1], ci = Math.floor(x / cell), cj = Math.floor(y / cell), m = Math.ceil(reach / cell)
      for (let di = -m; di <= m; di++) for (let dj = -m; dj <= m; dj++) for (const v of grid.get(at(ci + di, cj + dj)) ?? []) {
        if (own && g.sys[v] !== i % own) continue
        const d = Math.hypot(g.x[v] - x, g.y[v] - y)
        if (now[v] < 0) lost = Math.min(lost, d); else left = Math.min(left, d)
      }
      if (lost < reach && left > s.kill) used[i] = 0
    }
    return used
  }

  // The step each hungry attractor counts from: a front spreads from the veins left, about as fast as they grow, so new
  // veins branch on the way, rather than all running straight for the far side.
  front(left: Growth): Int32Array {
    const s = this.d.settings, a = this.d.attractors, n = left.x.length
    const own = interweaving(s) ? s.systems : 0, C = 64, cell = Math.max(s.width, s.height) / C
    const at = (v: number) => Math.max(0, Math.min(C - 1, Math.floor(v / cell)))
    // The veins left, by cell: those of cell k are items[start[k]] to items[start[k + 1]].
    const start = new Int32Array(C * C + 1), items = new Int32Array(n)
    const cellOf = (v: number) => at(left.y[v]) * C + at(left.x[v])
    for (let v = 0; v < n; v++) start[cellOf(v) + 1]++
    for (let k = 0; k < C * C; k++) start[k + 1] += start[k]
    const fill = start.slice()
    for (let v = 0; v < n; v++) items[fill[cellOf(v)]++] = v
    const appear = new Int32Array(left.used.length)
    for (let i = 0; i < appear.length; i++) {
      if (left.used[i]) continue
      const x = a[i * 2], y = a[i * 2 + 1], ci = at(x), cj = at(y)
      let near = Infinity
      // Rings of cells outward, until no nearer point can be left.
      for (let r = 0; r < C && (r - 1) * cell < near; r++) for (let j = Math.max(0, cj - r); j <= Math.min(C - 1, cj + r); j++) {
        const step = r === 0 || Math.abs(j - cj) === r ? 1 : 2 * r
        for (let c = ci - r; c <= ci + r; c += step) {
          if (c < 0 || c >= C) continue
          for (let k = start[j * C + c]; k < start[j * C + c + 1]; k++) { const v = items[k]; if (!own || left.sys[v] === i % own) near = Math.min(near, Math.hypot(left.x[v] - x, left.y[v] - y)) }
        }
      }
      if (Number.isFinite(near)) appear[i] = left.step + Math.ceil(near / s.segment)
    }
    return appear
  }

  // How much was eaten and how much went hungry, of the veins the view drew before.
  meal(): Meal {
    const { x, y, parent } = this.d.growth, now = new Uint8Array(this.n)
    for (const v of this.fed().from) now[v] = 1
    let eaten = 0, hungry = 0, before = 0
    for (let v = 0; v < this.n; v++) {
      const p = parent[v]
      if (p < 0 || (this.shown && !this.shown[v])) continue
      const l = Math.hypot(x[v] - x[p], y[v] - y[p])
      before += l
      if (this.edge[v] || this.point[v]) eaten += l; else if (!now[v]) hungry += l
    }
    return { eaten, hungry, before }
  }

  // What the view shows while biting (interwoven veins aren't narrowed where they pass close until it ends, as that is
  // slow): the veins still fed, and the hungry ones to draw dry over them.
  view(rings: Ring[]): { scene: Scene; dry: Chain[] } {
    const d = this.d, s = d.settings, g = d.growth, { from } = this.fed()
    const left = this.growth(s.showAttractors), dry = new Uint8Array(this.n).fill(1)
    for (const v of from) dry[v] = 0
    for (let v = 0; v < this.n; v++) if (this.edge[v] || this.point[v] || (this.shown && !this.shown[v])) dry[v] = 0
    // Each hungry vein is drawn from the point it grew from; `chains` starts at roots, so cut ends count as roots.
    const parent = Int32Array.from(g.parent, (p, v) => (dry[v] && p >= 0 ? p : -1))
    return {
      scene: sceneOf(s, rings, this.net(left), d.attractors, left.used, d.roots, { settled: !interweaving(s) }),
      dry: s.showVeins ? chains(g.x, g.y, parent, new Int32Array(0), this.n, new Float64Array(this.n).fill(s.tipWidth), { keep: dry }) : [],
    }
  }
}

// The hungry veins, drawn on the view's canvas in sheet millimetres.
export function paintDry(ctx: CanvasRenderingContext2D, dry: Chain[], s: Settings, scale: number, dpr: number, faint = false) {
  ctx.strokeStyle = DRY
  ctx.globalAlpha = faint ? 0.4 : 1
  ctx.lineWidth = Math.max(s.tipWidth, (0.8 * dpr) / scale)
  ctx.beginPath()
  for (const { points } of dry) points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  ctx.stroke()
}

const share = (m: Meal) => { const p = (m.hungry / Math.max(1e-9, m.before)) * 100; return p > 0 && p < 1 ? 'under 1 %' : `${Math.round(p)} %` }

// While the bite is under way.
export const soFar = (m: Meal) => `Cut off and drying out: ${share(m)} of the veins.`

// What a bite did, in words.
export function mealText(m: Meal, loops: boolean, length: (mm: number) => string): string {
  const ate = `You ate ${length(m.eaten)} of vein.`
  if (m.hungry < 1e-9) return `${ate} ${loops ? 'Loops still feed the rest.' : 'Nothing else was cut off.'}`
  return `${ate} Cut off from the root, ${share(m)} of the veins dried out${loops ? '; loops feed the rest' : ''}.`
}
