import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Root } from '../veins/engine'
import type { Vec } from '../veins/geometry'
import type { Region } from '../veins/region'
import { rootAt, rootInset, rootSystem } from '../lib/design'
import { movesFocus, spaceGrows } from '../lib/keys'
import { touchFirst } from '../lib/touch'
import { drawScene } from '../lib/render'
import type { Scene } from '../lib/scene'
import type { Settings } from '../lib/settings'
import { isWild, type Tool } from '../lib/tools'
import { rootRadius } from '../lib/style'

// A bite on the sheet: where the mouth is, in millimetres, and its radius.
export type BiteMove = { phase: 'start' | 'move' | 'end'; x: number; y: number; r: number } | { phase: 'cancel' }
export type StageControls = { fit: () => void; zoomBy: (factor: number) => void }

type View = { zoom: number; panX: number; panY: number }
// The mouth's radius: this many pixels, or a share of a small sheet's shorter side, as on a phone.
const MOUTH = 14, MOUTH_SHARE = 0.04
// The pointer's pool of light, as a share of the sheet's shorter side.
const LAMP_SHARE = 0.15
// Under a finger the light is at least this wide, and this far above it, so it isn't hidden.
const FINGER_PX = 26, FINGER_LIFT = 46

type Drag =
  | { kind: 'bite'; id: number }
  | { kind: 'pan'; startX: number; startY: number; panX: number; panY: number }
  // A press on empty sheet. It adds a root when released, unless it moved or a second finger made it a pinch.
  | { kind: 'tap'; clientX: number; clientY: number }
  | { kind: 'root'; index: number; moved: boolean; x: number; y: number; startX: number; startY: number; touch: boolean }
  | { kind: 'pinch'; distance: number; view: View; worldX: number; worldY: number }

const ZOOM_MIN = 0.25, ZOOM_MAX = 80
const FIT_PADDING = 20

// The sheet preview. It fills the window behind the panels and fits the sheet into the free area between them
// (the frame). With the Roots tool, click to add a root, drag one to move it, Alt-click one to remove it.
// Space-drag or the Pan tool pans, wheel or pinch zooms, and a tap of Space grows or pauses.
export function Stage({ scene, settings, roots, region, tool, frameRef, controlRef, onAddRoot, onMoveRoot, onRemoveRoot, onZoom, onNotice, onSpaceTap, onBite, shining, paint }: {
  scene: Scene
  settings: Settings
  roots: Root[]
  region: Region
  tool: Tool
  frameRef: RefObject<HTMLDivElement | null>
  controlRef: RefObject<StageControls | null>
  // moved: the click was outside the shape, or inside its edge clearance, so the root went further in.
  onAddRoot: (x: number, y: number, moved: 'outside' | 'clearance' | null) => void
  onMoveRoot: (index: number, x: number, y: number) => void
  onRemoveRoot: (index: number) => void
  onZoom: (zoom: number) => void
  onNotice: (text: string) => void
  onSpaceTap: () => void
  onBite: (move: BiteMove) => void
  shining: boolean // the lamp is lit, so its light shows where it is, not a ring
  // Drawn over the design, in sheet millimetres: the veins a bite cut off.
  paint: ((ctx: CanvasRenderingContext2D, scale: number, dpr: number) => void) | null
}) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0, frame: { x: 0, y: 0, width: 0, height: 0 } })
  const [view, setView] = useState<View>({ zoom: 1, panX: 0, panY: 0 })
  const [hover, setHover] = useState<number | null>(null)
  const [moving, setMoving] = useState<{ index: number; x: number; y: number } | null>(null)
  const [cursor, setCursor] = useState('crosshair')
  // Where the mouth is, in sheet millimetres; the arrow keys move it too.
  const [mouth, setMouth] = useState<{ x: number; y: number; px: number } | null>(null)
  const keyBite = useRef(false)
  const drag = useRef<Drag | null>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const space = useRef({ down: false, panned: false })
  const toolCursor = tool === 'pan' ? 'grab' : tool === 'camera' ? 'default' : isWild(tool) ? 'none' : 'crosshair'

  // Track the window and the free frame between panels. The frame comes after this in the page, so it's only there to
  // watch once the whole page is, in the second effect.
  const measure = useCallback(() => {
    const outer = box.current?.getBoundingClientRect()
    const inner = frameRef.current?.getBoundingClientRect()
    if (!outer) return
    const frame = inner && inner.width > 40 && inner.height > 40
      ? { x: inner.left - outer.left, y: inner.top - outer.top, width: inner.width, height: inner.height }
      : { x: 0, y: 0, width: outer.width, height: outer.height }
    setSize({ width: outer.width, height: outer.height, frame })
  }, [frameRef])
  useLayoutEffect(measure, [measure])
  useEffect(() => {
    const observer = new ResizeObserver(measure)
    if (box.current) observer.observe(box.current)
    if (frameRef.current) observer.observe(frameRef.current)
    window.addEventListener('resize', measure)
    return () => { observer.disconnect(); window.removeEventListener('resize', measure) }
  }, [measure, frameRef])

  const fitScale = Math.max(1e-6, Math.min((size.frame.width - FIT_PADDING * 2) / settings.width, (size.frame.height - FIT_PADDING * 2) / settings.height))
  const centerX = size.frame.x + size.frame.width / 2, centerY = size.frame.y + size.frame.height / 2
  const originX = useCallback((s: number, pan: number) => centerX - (settings.width / 2) * s + pan, [centerX, settings.width])
  const originY = useCallback((s: number, pan: number) => centerY - (settings.height / 2) * s + pan, [centerY, settings.height])
  const scale = fitScale * view.zoom
  const mouthPx = tool === 'lamp' ? Math.max(LAMP_SHARE * Math.min(settings.width, settings.height) * scale, touchFirst() ? FINGER_PX : 0) : Math.max(4, Math.min(MOUTH, MOUTH_SHARE * Math.min(settings.width, settings.height) * fitScale))
  const ox = originX(scale, view.panX), oy = originY(scale, view.panY)

  useEffect(() => onZoom(view.zoom), [view.zoom, onZoom])

  // Draw whenever anything visible changes, before the browser paints.
  useLayoutEffect(() => {
    const el = canvas.current
    if (!el || !size.width) return
    const dpr = window.devicePixelRatio || 1
    const w = Math.round(size.width * dpr), h = Math.round(size.height * dpr)
    if (el.width !== w || el.height !== h) { el.width = w; el.height = h }
    const ctx = el.getContext('2d')
    if (!ctx) return
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, w, h)
    // The sheet's shadow, then the design on it.
    ctx.save()
    ctx.shadowColor = 'rgba(0, 0, 0, 0.18)'
    ctx.shadowBlur = 18 * dpr
    ctx.shadowOffsetY = 4 * dpr
    ctx.fillStyle = settings.background
    ctx.fillRect(ox * dpr, oy * dpr, settings.width * scale * dpr, settings.height * scale * dpr)
    ctx.restore()
    const shown = moving && scene.roots ? { ...scene, roots: scene.roots.map((r, i): Root => (i === moving.index ? rootAt([moving.x, moving.y], rootSystem(r)) : r)) } : scene
    drawScene(ctx, shown, settings, { scale: scale * dpr, ox: ox * dpr, oy: oy * dpr }, { background: null, minPx: 0.6 * dpr })
    if (hover !== null && roots[hover] && scene.roots) {
      const [x, y] = moving && moving.index === hover ? [moving.x, moving.y] : roots[hover]
      ctx.beginPath()
      ctx.arc((ox + x * scale) * dpr, (oy + y * scale) * dpr, (Math.max(rootRadius(settings.segment, settings.tipWidth) * scale, 3) + 4) * dpr, 0, Math.PI * 2)
      ctx.strokeStyle = 'rgba(0, 113, 227, 0.8)'
      ctx.lineWidth = 2 * dpr
      ctx.stroke()
    }
    if (paint) { ctx.save(); ctx.setTransform(scale * dpr, 0, 0, scale * dpr, ox * dpr, oy * dpr); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; paint(ctx, scale * dpr, dpr); ctx.restore() }
    if ((tool === 'bite' || (tool === 'lamp' && !shining)) && mouth) {
      // White, then blue, so the mouth shows on any colour.
      ctx.beginPath()
      ctx.arc((ox + mouth.x * scale) * dpr, (oy + mouth.y * scale) * dpr, mouth.px * dpr, 0, Math.PI * 2)
      for (const [w, c] of [[4, 'rgba(255, 255, 255, 0.9)'], [2, 'rgb(0, 113, 227)']] as const) { ctx.lineWidth = w * dpr; ctx.strokeStyle = c; ctx.stroke() }
    }
    // Read-only view state for QA scripts in development builds.
    if (import.meta.env.DEV) (window as unknown as { __stage: unknown }).__stage = { scale, ox, oy, rect: box.current?.getBoundingClientRect() }
  }, [scene, settings, scale, ox, oy, size, hover, moving, roots, paint, tool, mouth, shining])

  const toWorld = useCallback((clientX: number, clientY: number) => {
    const r = box.current!.getBoundingClientRect()
    return [(clientX - r.left - ox) / scale, (clientY - r.top - oy) / scale] as const
  }, [ox, oy, scale])

  const lift = (event: React.PointerEvent) => (tool === 'lamp' && event.pointerType === 'touch' ? FINGER_LIFT : 0)

  const zoomAround = useCallback((factor: number, clientX?: number, clientY?: number) => {
    const r = box.current?.getBoundingClientRect()
    if (!r) return
    const cx = clientX === undefined ? centerX : clientX - r.left
    const cy = clientY === undefined ? centerY : clientY - r.top
    setView(v => {
      const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v.zoom * factor))
      const s0 = fitScale * v.zoom, s1 = fitScale * zoom
      const wx = (cx - originX(s0, v.panX)) / s0, wy = (cy - originY(s0, v.panY)) / s0
      return { zoom, panX: cx - wx * s1 - originX(s1, 0), panY: cy - wy * s1 - originY(s1, 0) }
    })
  }, [fitScale, centerX, centerY, originX, originY])

  useEffect(() => {
    controlRef.current = { fit: () => setView({ zoom: 1, panX: 0, panY: 0 }), zoomBy: factor => zoomAround(factor) }
  }, [controlRef, zoomAround])

  useEffect(() => {
    const el = canvas.current
    if (!el) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY
      zoomAround(Math.exp(-delta * (event.ctrlKey ? 0.01 : 0.0015)), event.clientX, event.clientY)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [zoomAround])

  // Space held while dragging pans; a tap of Space on its own grows or pauses. A button, slider or switch last
  // pressed with the pointer keeps focus, but Space still grows rather than pressing it again; reached with the
  // keyboard, Space works it as usual.
  const tapRef = useRef(onSpaceTap)
  useEffect(() => { tapRef.current = onSpaceTap }, [onSpaceTap])
  const hold = useRef(0)
  // Whether the last thing done was with the pointer: then a focused control got its focus from a click, or from a
  // dialog closed with one, and Space grows. Tab, and the arrow keys in a group of options, move focus by keyboard,
  // and Space works the control again.
  const pointerLast = useRef(false)
  useEffect(() => {
    const pointer = () => { pointerLast.current = true }
    const key = (event: KeyboardEvent) => { if (movesFocus(event.key, event.target)) pointerLast.current = false }
    const ignored = (event: KeyboardEvent) => !spaceGrows(event.target, pointerLast.current)
    const down = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || ignored(event)) return
      event.preventDefault()
      if (event.repeat || space.current.down) return
      space.current = { down: true, panned: false }
      setCursor('grab')
    }
    const up = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || !space.current.down) return
      event.preventDefault()
      const tapped = !space.current.panned
      space.current = { down: false, panned: false }
      setCursor(toolCursor)
      if (tapped) tapRef.current()
    }
    window.addEventListener('pointerdown', pointer, true)
    window.addEventListener('keydown', key, true)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('pointerdown', pointer, true); window.removeEventListener('keydown', key, true)
      window.removeEventListener('keydown', down); window.removeEventListener('keyup', up)
    }
  }, [toolCursor])
  useEffect(() => { if (!space.current.down) setCursor(toolCursor) }, [toolCursor])

  // The root under a point, within a finger's or a cursor's reach.
  const rootUnder = (x: number, y: number, touch: boolean): number => {
    const reach = Math.max(rootRadius(settings.segment, settings.tipWidth), (touch ? 22 : 10) / scale)
    let best = -1, bestD = reach
    roots.forEach(([rx, ry], i) => { const d = Math.hypot(rx - x, ry - y); if (d <= bestD) { bestD = d; best = i } })
    return best
  }
  const inside = (x: number, y: number): Vec | null => region.nearestInside(x, y, rootInset(settings))

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    try { event.currentTarget.setPointerCapture(event.pointerId) } catch { /* the pointer already ended */ }
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pointers.current.size === 2) {
      // Two fingers: pinch to zoom and drag to pan. A root drag or a bite one finger started is dropped.
      const was = drag.current
      const [a, b] = [...pointers.current.values()]
      const [wx, wy] = toWorld((a.x + b.x) / 2, (a.y + b.y) / 2)
      drag.current = { kind: 'pinch', distance: Math.hypot(a.x - b.x, a.y - b.y), view, worldX: wx, worldY: wy }
      if (was?.kind === 'bite') { setMouth(null); onBite({ phase: 'cancel' }) }
      setMoving(null)
      return
    }
    if (pointers.current.size > 2) return
    const panning = tool === 'pan' || space.current.down || event.button === 1
    if (panning) {
      if (space.current.down) space.current.panned = true
      drag.current = { kind: 'pan', startX: event.clientX, startY: event.clientY, panX: view.panX, panY: view.panY }
      setCursor('grabbing')
      return
    }
    if (event.button !== 0) return
    const [x, y] = toWorld(event.clientX, event.clientY - lift(event))
    if (tool === 'camera') return
    if (tool === 'bite' || tool === 'lamp') {
      const px = mouthPx
      drag.current = { kind: 'bite', id: event.pointerId }
      setMouth({ x, y, px })
      onBite({ phase: 'start', x, y, r: px / scale })
      return
    }
    const hit = rootUnder(x, y, event.pointerType === 'touch')
    if (hit >= 0 && event.altKey) { onRemoveRoot(hit); setHover(null); return }
    if (hit >= 0) {
      const touch = event.pointerType === 'touch'
      drag.current = { kind: 'root', index: hit, moved: false, x: roots[hit][0], y: roots[hit][1], startX: event.clientX, startY: event.clientY, touch }
      // On a touch screen, which has no Alt key, pressing and holding a root removes it.
      window.clearTimeout(hold.current)
      if (touch) hold.current = window.setTimeout(() => {
        const d = drag.current
        if (d?.kind !== 'root' || d.index !== hit || d.moved) return
        drag.current = null
        setMoving(null)
        onRemoveRoot(hit)
      }, 600)
      return
    }
    if (x < 0 || y < 0 || x > settings.width || y > settings.height) return
    drag.current = { kind: 'tap', clientX: event.clientX, clientY: event.clientY }
  }

  const addRootAt = (clientX: number, clientY: number) => {
    const [x, y] = toWorld(clientX, clientY)
    const p = inside(x, y)
    if (!p) {
      const where = settings.invert ? 'in the space round the shape, as it grows outside it' : 'inside the shape'
      onNotice(settings.clearance > 0 ? `Roots go ${where}, clear of its edges by the edge clearance. Click further in, or lower the clearance.` : `Roots go ${where}. Click there.`)
      return
    }
    const moved = !region.contains(x, y) ? 'outside' : settings.clearance > 0 && (p[0] !== x || p[1] !== y) ? 'clearance' : null
    onAddRoot(p[0], p[1], moved)
  }

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (pointers.current.has(event.pointerId)) pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const d = drag.current
    if (d?.kind === 'pinch') {
      const [a, b] = [...pointers.current.values()]
      if (!a || !b) return
      const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, d.view.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, d.distance))))
      const r = box.current!.getBoundingClientRect()
      const mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top
      const s1 = fitScale * zoom
      setView({ zoom, panX: mx - d.worldX * s1 - originX(s1, 0), panY: my - d.worldY * s1 - originY(s1, 0) })
      return
    }
    if (d?.kind === 'pan') { setView(v => ({ ...v, panX: d.panX + event.clientX - d.startX, panY: d.panY + event.clientY - d.startY })); return }
    // A press that moves is a drag, not a tap, so it adds no root.
    if (d?.kind === 'tap' && Math.hypot(event.clientX - d.clientX, event.clientY - d.clientY) > 8) drag.current = null
    const [x, y] = toWorld(event.clientX, event.clientY - lift(event))
    if (d?.kind === 'root') {
      // A finger wobbles: a press that stays within 8 px holds the root still, for press and hold.
      if (d.touch && !d.moved && Math.hypot(event.clientX - d.startX, event.clientY - d.startY) < 8) return
      window.clearTimeout(hold.current)
      const p = inside(x, y)
      if (!p) return
      d.moved = true; d.x = p[0]; d.y = p[1]
      setMoving({ index: d.index, x: p[0], y: p[1] })
      return
    }
    if ((tool === 'bite' || tool === 'lamp') && !space.current.down) {
      const px = mouthPx
      setMouth({ x, y, px })
      if (d?.kind === 'bite') onBite({ phase: 'move', x, y, r: px / scale })
      return
    }
    if (event.pointerType === 'touch' || tool !== 'roots' || space.current.down) { if (hover !== null) setHover(null); return }
    const hit = rootUnder(x, y, false)
    setHover(hit >= 0 ? hit : null)
    setCursor(hit >= 0 ? (event.altKey ? 'not-allowed' : 'move') : 'crosshair')
  }

  const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    window.clearTimeout(hold.current)
    pointers.current.delete(event.pointerId)
    const d = drag.current
    if (d?.kind === 'pinch' && pointers.current.size === 1) {
      const [p] = [...pointers.current.values()]
      drag.current = { kind: 'pan', startX: p.x, startY: p.y, panX: view.panX, panY: view.panY }
      return
    }
    if (pointers.current.size === 0) {
      drag.current = null
      setMoving(null)
      setCursor(space.current.down ? 'grab' : toolCursor)
      if (d?.kind === 'bite') {
        const [x, y] = toWorld(event.clientX, event.clientY - lift(event))
        onBite(event.type === 'pointerup' ? { phase: 'end', x, y, r: 0 } : { phase: 'cancel' })
        if (event.pointerType === 'touch') setMouth(null)
      }
      if (d?.kind === 'root' && d.moved && event.type === 'pointerup') onMoveRoot(d.index, d.x, d.y)
      if (d?.kind === 'tap' && event.type === 'pointerup') addRootAt(d.clientX, d.clientY)
    }
  }

  // The experiment by keyboard: arrows move the mouth, and Enter held down eats.
  const biting = tool === 'bite' || tool === 'lamp', wild = isWild(tool)
  useEffect(() => {
    if (!biting) keyBite.current = false
    if (!wild) return
    if (biting) canvas.current?.focus({ preventScroll: true })
    // On a phone the way in is far below the sheet: bring the sheet back into view.
    frameRef.current?.parentElement?.scrollIntoView({ block: 'start' })
  }, [biting, wild, frameRef])
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (!biting || event.metaKey || event.ctrlKey || event.altKey) return
    const step = (event.shiftKey ? 24 : 6) / scale
    const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key]
    if (!by && event.key !== 'Enter') return
    event.preventDefault(); event.stopPropagation()
    if (drag.current) return
    // From where the mouse left it, or the middle of the sheet when that's off it.
    const on = mouth && mouth.x >= 0 && mouth.y >= 0 && mouth.x <= settings.width && mouth.y <= settings.height
    const from = on ? mouth : { x: settings.width / 2, y: settings.height / 2 }
    const x = Math.min(settings.width, Math.max(0, from.x + (by?.[0] ?? 0))), y = Math.min(settings.height, Math.max(0, from.y + (by?.[1] ?? 0)))
    setMouth({ x, y, px: mouthPx })
    if (event.key === 'Enter' && !keyBite.current && !event.repeat) { keyBite.current = true; onBite({ phase: 'start', x, y, r: mouthPx / scale }) }
    else if (by && keyBite.current) onBite({ phase: 'move', x, y, r: mouthPx / scale })
  }
  const endKeyBite = (phase: 'end' | 'cancel') => {
    if (!keyBite.current) return
    keyBite.current = false
    onBite(phase === 'end' && mouth ? { phase, x: mouth.x, y: mouth.y, r: 0 } : { phase: 'cancel' })
  }

  return <div ref={box} className="stage-canvas">
    <canvas ref={canvas} style={{ cursor }} role={biting ? 'application' : 'img'} tabIndex={biting ? 0 : undefined}
      onKeyDown={onKeyDown} onKeyUp={event => { if (event.key === 'Enter') endKeyBite('end') }} onBlur={() => endKeyBite('cancel')}
      aria-label={tool === 'lamp' ? 'Lamplight: the arrow keys move the lamp, Shift moves it faster, and holding Enter shines it. Veins grow toward the light.' : tool === 'bite' ? 'Bite it: the arrow keys move the mouth, Shift moves it faster, and holding Enter eats the veins under it.' : touchFirst() ? 'Sheet preview. With the Roots tool, tap to add a root where veins start, drag a root to move it, or press and hold it to remove it.'
        : 'Sheet preview. With the Roots tool, click to add a root where veins start, drag a root to move it, or Alt-click it to remove it.'}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
      onPointerLeave={() => { if (!drag.current) { setHover(null); setMouth(null) } }} onContextMenu={event => event.preventDefault()} />
  </div>
}

// What the camera sees in the experiment Lamplight, as in a looking glass, to help aim the lamp.
export function LampView({ video }: { video: HTMLVideoElement }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.replaceChildren(video); void video.play().catch(() => { /* it plays when the browser lets it */ }) }, [video])
  return <div className="lamp-view" ref={box} />
}
