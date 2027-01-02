import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { freshDesign, shapeRings } from '../lib/design'
import { applyPreset, DEFAULTS, growthParams, type PresetName } from '../lib/settings'
import { createRunner, type FromRunner, type Light } from '../worker/runner'
import { cameraProblem, findLamp, lampSpeed, onSheet } from './lamp'

// A camera picture of w × h: a grey room with round lamps.
const W = 64, H = 48
function picture(room: number, lamps: [u: number, v: number, r: number, level?: number][]) {
  const p = new Uint8ClampedArray(W * H * 4)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const lit = lamps.find(([u, v, r]) => Math.hypot(x + 0.5 - u * W, y + 0.5 - v * H) < r)
    p.fill(lit ? lit[3] ?? 255 : room, (y * W + x) * 4, (y * W + x) * 4 + 3)
    p[(y * W + x) * 4 + 3] = 255
  }
  return p
}

describe('the lamp in a camera picture', () => {
  it('is the largest bright patch, where it is', () => {
    const spot = findLamp(picture(60, [[0.25, 0.7, 5], [0.8, 0.2, 2]]), W, H)!
    expect(spot.u).toBeCloseTo(0.25, 1)
    expect(spot.v).toBeCloseTo(0.7, 1)
    expect(spot.size).toBeCloseTo((Math.PI * 25) / (W * H), 2)
  })
  it('is none in a dim room, in a picture bright all over, or from a glint', () => {
    expect(findLamp(picture(60, []), W, H)).toBeNull()
    expect(findLamp(picture(90, [[0.5, 0.5, 6, 150]]), W, H)).toBeNull()
    expect(findLamp(picture(240, [[0.5, 0.5, 6]]), W, H)).toBeNull()
    expect(findLamp(picture(60, [[0.5, 0.5, 0.8]]), W, H)).toBeNull()
  })
  it('falls on the sheet as in a looking glass, and reaches its corners', () => {
    const s = { width: 200, height: 300 }
    expect(onSheet({ u: 0.5, v: 0.5, size: 0.02 }, s)).toMatchObject({ x: 100, y: 150 })
    expect(onSheet({ u: 0.05, v: 0.95, size: 0.02 }, s)).toMatchObject({ x: 200, y: 300 })
    expect(onSheet({ u: 0.5, v: 0.5, size: 0.1 }, s).r).toBeGreaterThan(onSheet({ u: 0.5, v: 0.5, size: 0.01 }, s).r)
  })
  it('says why there is none, and what works without it', () => {
    expect(cameraProblem(new DOMException('', 'NotAllowedError'))).toMatch(/isn’t allowed.*Use pointer/)
    expect(cameraProblem(new TypeError('x'))).toMatch(/couldn’t be used/)
  })
  it('leads at a speed that suits the sheet', () => {
    expect(lampSpeed({ width: 210, height: 297, segment: 1 })).toBe(1)
    expect(lampSpeed({ width: 210, height: 297, segment: 0.1 })).toBe(10)
  })
})

describe('growing in the dark', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  // Runs the worker by lamplight: each light for so many screen updates. What the page would hold after each.
  function lit(preset: PresetName, lights: [Light | null, number][], load = {}, more = {}) {
    const d = freshDesign({ ...applyPreset(DEFAULTS, preset), count: 1500, ...more }, null, null)
    let clock = 0
    const x = Array.from(d.growth.x), y = Array.from(d.growth.y), used = new Set<number>(), got: FromRunner[] = [], counts: number[] = []
    const runner = createRunner(m => {
      got.push(m)
      if (m.kind === 'error') throw new Error(m.message)
      x.push(...m.frame.x); y.push(...m.frame.y); m.frame.used.forEach(i => used.add(i))
    }, () => (clock += 0.01))
    runner.handle({ kind: 'load', load: { gen: 1, rings: shapeRings(d.settings, null), attractors: d.attractors, params: growthParams(d.settings), roots: d.roots, state: null, dark: true, ...load } })
    runner.handle({ kind: 'play', run: 1, steps: null, perBatch: 2 })
    const steps: number[] = []
    for (const [light, frames] of lights) {
      runner.handle({ kind: 'light', light })
      for (let i = 0; i < frames; i++) { clock += 16; vi.advanceTimersByTime(16); runner.handle({ kind: 'ack' }) }
      counts.push(x.length)
      const last = got.at(-1)
      steps.push(last && last.kind !== 'error' ? last.frame.step : 0)
    }
    return { d, x, y, used, got, counts, steps, runner }
  }
  const left: Light = { x: 60, y: 160, r: 30 }, right: Light = { x: 150, y: 160, r: 30 }

  it('nothing grows without light, and the steps stand still', () => {
    const { counts, steps } = lit('leaf', [[null, 60]])
    expect(counts).toEqual([1])
    expect(steps).toEqual([0])
  })
  it('only attractors the light falls on are used up', () => {
    for (const preset of ['leaf', 'loops', 'join', 'interweave'] as const) {
      const { d, used, counts } = lit(preset, [[left, 400]])
      expect(counts[0], preset).toBeGreaterThan(60)
      expect(used.size, preset).toBeGreaterThan(20)
      const lit_ = [...used].filter(i => Math.hypot(d.attractors[i * 2] - left.x, d.attractors[i * 2 + 1] - left.y) <= left.r)
      expect(lit_.length, preset).toBe(used.size)
    }
  })
  it('follows the light, rests when it goes, and goes on when it comes back', () => {
    const { x, counts, got } = lit('leaf', [[left, 300], [null, 50], [right, 300]])
    expect(counts[1]).toBe(counts[0])
    expect(counts[2]).toBeGreaterThan(counts[1] + 60)
    const mean = (a: number[]) => a.reduce((p, q) => p + q, 0) / a.length
    expect(mean(x.slice(100, counts[0]))).toBeLessThan(105)
    expect(mean(x.slice(counts[1] + 100))).toBeGreaterThan(105)
    expect(got.some(m => m.kind === 'stopped')).toBe(false)
  })
  it('rests, rather than ends or spins, where nothing lit is left to reach, though a camera reports the lamp again and again', () => {
    for (const preset of ['leaf', 'loops', 'interweave'] as const) {
      const { got } = lit(preset, [[left, 1500]])
      const before = got.length
      const again = lit(preset, [[left, 1500], ...Array.from({ length: 100 }, (_, i): [Light, number] => [{ ...left, x: left.x + (i % 2) * 0.1 }, 4])])
      expect(again.got.length, preset).toBe(before)
      expect(got.some(m => m.kind === 'stopped')).toBe(false)
    }
  })
  it('leaves leaf growth’s clock where it was, so the rest grows main veins first', () => {
    const { steps, counts } = lit('leaf', [[left, 400]])
    expect(counts[0]).toBeGreaterThan(200)
    expect(steps).toEqual([1])
  })
  it('ends with Join too, once every attractor is used up', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { got } = lit('join', [[{ x: 105, y: 148, r: 400 }, 1500]], {}, { seed })
      expect(got.some(m => m.kind === 'stopped'), `seed ${seed}`).toBe(true)
    }
  })
  it('ends as reached once the light has been everywhere', () => {
    const { got } = lit('arterial', [[{ x: 105, y: 148, r: 400 }, 1500]])
    const end = got.find(m => m.kind === 'stopped')
    expect(end?.kind === 'stopped' && end.frame.done).toMatch(/reached|stalled/)
  })
  it('doesn’t touch ordinary growth', () => {
    const { counts } = lit('leaf', [[null, 400]], { dark: false })
    expect(counts[0]).toBeGreaterThan(1000)
  })
})
