// The experiment Lamplight: the sheet is dark, and only the attractors a lamp shines on pull the veins. The lamp is a
// real one, seen by the camera, or the pointer. The engine's rules are the same; an attractor in the dark is one that
// hasn't appeared yet (see worker/runner.ts). What grows is an ordinary design: it saves, exports and undoes like any.
// The camera's picture is looked at here, a small copy at a time, and never kept or sent anywhere.
// This file loads only when the experiment is opened.
import type { Settings } from '../lib/settings'
import { attractorRadius } from '../lib/style'
import { touchFirst } from '../lib/touch'

// Where the light falls on the sheet, in millimetres.
export type Light = { x: number; y: number; r: number }

const shortSide = (s: Pick<Settings, 'width' | 'height'>) => Math.min(s.width, s.height)
// How wide the camera's pool of light is, as a share of the sheet's shorter side: a nearer lamp looks larger.
const POOL_MIN = 0.1, POOL_MAX = 0.28

// Steps a screen update, so a vein crosses any sheet in about six seconds: slow enough to lead.
export const lampSpeed = (s: Pick<Settings, 'width' | 'height' | 'segment'>) => Math.max(1, Math.min(40, Math.round(Math.hypot(s.width, s.height) / s.segment / 380)))

// The lamp in a small camera picture (RGBA): the largest patch of pixels near white. u, v: its middle, 0 to 1; size: its
// share of the picture. Null when nothing stands out, as in a dim room or a picture that's bright all over.
export type Spot = { u: number; v: number; size: number }
export function findLamp(rgba: ArrayLike<number>, w: number, h: number): Spot | null {
  const n = w * h, lum = new Float32Array(n)
  let peak = 0, sum = 0
  for (let i = 0; i < n; i++) { const l = 0.2126 * rgba[i * 4] + 0.7152 * rgba[i * 4 + 1] + 0.0722 * rgba[i * 4 + 2]; lum[i] = l; sum += l; if (l > peak) peak = l }
  if (peak < 200 || peak - sum / n < 50) return null
  const least = Math.max(200, peak - 20), seen = new Uint8Array(n)
  let best: Spot | null = null
  for (let start = 0; start < n; start++) {
    if (seen[start] || lum[start] < least) continue
    const patch = [start]
    seen[start] = 1
    let sx = 0, sy = 0
    for (let q = 0; q < patch.length; q++) {
      const i = patch[q], x = i % w, y = (i - x) / w
      sx += x; sy += y
      for (const [a, b] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        const j = b * w + a
        if (a < 0 || b < 0 || a >= w || b >= h || seen[j] || lum[j] < least) continue
        seen[j] = 1
        patch.push(j)
      }
    }
    // A few pixels are glitter, not a lamp.
    if (patch.length > 5 && (!best || patch.length / n > best.size)) best = { u: (sx / patch.length + 0.5) / w, v: (sy / patch.length + 0.5) / h, size: patch.length / n }
  }
  return best && best.size < 0.5 ? best : null
}

// The spot on the sheet, mirrored as in a looking glass, so moving the lamp right moves the light right. The middle four
// fifths of the picture cover the sheet, so its edges are easy to reach.
export function onSheet(spot: Spot, s: Pick<Settings, 'width' | 'height'>): Light {
  const across = (t: number) => Math.min(1, Math.max(0, (t - 0.1) / 0.8))
  return { x: across(1 - spot.u) * s.width, y: across(spot.v) * s.height, r: Math.min(POOL_MAX, POOL_MIN + 0.45 * Math.sqrt(spot.size)) * shortSide(s) }
}

const LOOK_MS = 60 // how often the picture is looked at
const LOST_MS = 400 // a lamp lost for less than this stays lit, so the light never flickers
const W = 64, H = 48

// The camera, watched for a lamp. video: its mirrored picture, for the page to show.
export class LampCamera {
  readonly video = document.createElement('video')
  private timer = 0
  private stream: MediaStream | null = null
  private last: Spot | null = null
  private seenAt = 0
  private closed = false

  // Asks for the camera. Throws what the browser says when it can't be used.
  async open(onSpot: (spot: Spot | null) => void, onEnd: () => void) {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } } })
    if (this.closed) { stream.getTracks().forEach(t => t.stop()); return }
    this.stream = stream
    stream.getVideoTracks()[0]?.addEventListener('ended', onEnd)
    Object.assign(this.video, { srcObject: stream, muted: true, playsInline: true, autoplay: true })
    this.video.setAttribute('aria-label', 'What the camera sees, mirrored')
    void this.video.play().catch(() => { /* it plays once it's on the page */ })
    const canvas = document.createElement('canvas')
    canvas.width = W; canvas.height = H
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const look = () => {
      if (this.closed) return
      this.timer = window.setTimeout(look, LOOK_MS)
      let spot: Spot | null = null
      if (ctx && this.video.readyState >= 2 && !document.hidden) { ctx.drawImage(this.video, 0, 0, W, H); spot = findLamp(ctx.getImageData(0, 0, W, H).data, W, H) }
      const t = performance.now()
      if (spot) {
        // Half way to the new place each look, so a shaking hand draws a steady light.
        const p = this.last
        this.last = p ? { u: (p.u + spot.u) / 2, v: (p.v + spot.v) / 2, size: (p.size + spot.size) / 2 } : spot
        this.seenAt = t
      } else if (this.last && t - this.seenAt > LOST_MS) this.last = null
      onSpot(this.last)
    }
    look()
  }

  close() {
    this.closed = true
    window.clearTimeout(this.timer)
    this.stream?.getTracks().forEach(t => t.stop())
    this.video.srcObject = null
  }
}

// Why the camera can't be used, in words.
export function cameraProblem(error: unknown): string {
  const name = error instanceof Error || error instanceof DOMException ? error.name : ''
  const why = name === 'NotAllowedError' ? 'The camera isn’t allowed for this page.' : name === 'NotFoundError' ? 'This device has no camera.' : name === 'NotReadableError' ? 'The camera couldn’t be started; another app may be using it.' : 'The camera couldn’t be used.'
  return `${why} ${touchFirst() ? 'Use finger' : 'Use pointer'} does the same without it.`
}

// Dusk over the sheet, with the light let in and the attractors it wakes. Drawn in sheet millimetres.
export function paintDusk(ctx: CanvasRenderingContext2D, light: Light | null, s: Pick<Settings, 'width' | 'height' | 'segment'>, attractors: Float64Array, used: Uint8Array) {
  const dark = (a: number) => `rgba(14, 20, 38, ${a})`
  if (!light) { ctx.fillStyle = dark(0.5); ctx.fillRect(0, 0, s.width, s.height); return }
  const g = ctx.createRadialGradient(light.x, light.y, 0, light.x, light.y, light.r * 1.25)
  g.addColorStop(0, 'rgba(255, 196, 92, 0.3)'); g.addColorStop(0.6, 'rgba(255, 196, 92, 0.14)'); g.addColorStop(0.8, dark(0.1)); g.addColorStop(1, dark(0.5))
  ctx.fillStyle = g
  ctx.fillRect(0, 0, s.width, s.height)
  const dot = Math.max(attractorRadius(s.segment), shortSide(s) * 0.0018)
  ctx.beginPath()
  for (let i = 0; i < used.length; i++) {
    const x = attractors[i * 2], y = attractors[i * 2 + 1]
    if (!used[i] && Math.hypot(x - light.x, y - light.y) <= light.r) { ctx.moveTo(x + dot, y); ctx.arc(x, y, dot, 0, Math.PI * 2) }
  }
  ctx.fillStyle = 'rgba(176, 98, 0, 0.75)'
  ctx.fill()
}
