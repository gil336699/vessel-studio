// The page's model of a design: settings, shape, roots, attractors and the veins grown so far, with undo,
// unsaved state and the growth worker. The worker owns the veins while they grow. The page keeps a mirror that
// each frame adds to, for drawing, and copies it into the design when growth stops.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Root } from './veins/engine'
import { changeRestarts, type Design, engineState, type Growth, growthKeys, hasGrown, type Imported, planChange, rootAt, type RootPlacement, shapeRings, startGrowth, undone } from './lib/design'
import { emptyHistory, record, redo as redoStep, undo as undoStep, type History } from './lib/history'
import { growthParams, LIMITS, type Settings } from './lib/settings'
import type { PictureData } from './lib/picture'
import { GrowthClient } from './worker/client'
import type { Frame, FromRunner, Light } from './worker/runner'
import { formatLength } from './lib/units'

export type Status = { text: string; warning?: boolean } | null
export type Stats = { revision: number; step: number; points: number; live: number; waiting: number; done: Growth['done']; rate: number }

// The veins as the worker last sent them, in arrays that grow as frames add points.
export class Mirror {
  x = new Float64Array(0); y = new Float64Array(0); parent = new Int32Array(0); sys = new Int32Array(0); joins = new Int32Array(0); links = new Int32Array(0); used = new Uint8Array(0)
  points = 0; joinPairs = 0; linkPairs = 0
  step = 0; rng = 0; idle = 0; done: Growth['done'] = null; live = 0; waiting = 0

  reset(g: Growth) {
    this.x = grow(new Float64Array(0), g.x.length); this.x.set(g.x)
    this.y = grow(new Float64Array(0), g.y.length); this.y.set(g.y)
    this.parent = grow(new Int32Array(0), g.parent.length); this.parent.set(g.parent)
    this.sys = grow(new Int32Array(0), g.sys.length); this.sys.set(g.sys)
    this.joins = grow(new Int32Array(0), g.joins.length); this.joins.set(g.joins)
    this.links = grow(new Int32Array(0), g.links.length); this.links.set(g.links)
    this.used = g.used.slice()
    this.points = g.x.length; this.joinPairs = g.joins.length / 2; this.linkPairs = g.links.length / 2
    this.step = g.step; this.rng = g.rng; this.idle = g.idle; this.done = g.done
    this.live = this.used.reduce((n, u) => n + (u ? 0 : 1), 0)
    this.waiting = 0
  }

  // Adds a frame's changes. False when the frame doesn't follow on from what's here.
  apply(f: Frame): boolean {
    if (f.from !== this.points || f.joinFrom !== this.joinPairs || f.linkFrom !== this.linkPairs) return false
    const n = this.points + f.x.length
    this.x = grow(this.x, n); this.y = grow(this.y, n); this.parent = grow(this.parent, n); this.sys = grow(this.sys, n)
    this.x.set(f.x, this.points); this.y.set(f.y, this.points); this.parent.set(f.parent, this.points); this.sys.set(f.sys, this.points)
    this.points = n
    const j = this.joinPairs * 2 + f.joins.length
    this.joins = grow(this.joins, j); this.joins.set(f.joins, this.joinPairs * 2)
    this.joinPairs = j / 2
    const l = this.linkPairs * 2 + f.links.length
    this.links = grow(this.links, l); this.links.set(f.links, this.linkPairs * 2)
    this.linkPairs = l / 2
    for (const s of f.used) this.used[s] = 1
    this.step = f.step; this.rng = f.rng; this.idle = f.idle; this.done = f.done; this.live = f.live; this.waiting = f.waiting
    return true
  }

  // New growth settings may let finished growth carry on, as the engine allows. True if it was finished.
  resume(): boolean {
    if (!this.done || this.done === 'empty' || this.done === 'reached') return false
    this.done = null
    return true
  }

  view() {
    return {
      x: this.x.subarray(0, this.points), y: this.y.subarray(0, this.points), parent: this.parent.subarray(0, this.points), sys: this.sys.subarray(0, this.points),
      joins: this.joins.subarray(0, this.joinPairs * 2), links: this.links.subarray(0, this.linkPairs * 2), points: this.points,
    }
  }

  growth(): Growth {
    return {
      step: this.step, rng: this.rng, idle: this.idle, done: this.done, x: this.x.slice(0, this.points), y: this.y.slice(0, this.points), parent: this.parent.slice(0, this.points),
      sys: this.sys.slice(0, this.points), joins: this.joins.slice(0, this.joinPairs * 2), links: this.links.slice(0, this.linkPairs * 2), used: this.used.slice(),
    }
  }
}

function grow<T extends Float64Array | Int32Array>(a: T, n: number): T {
  if (a.length >= n) return a
  const next = new (a.constructor as { new (n: number): T })(Math.max(n, a.length * 2, 256))
  next.set(a)
  return next
}

export type Picture = PictureData | null

const statsOf = (m: Mirror, revision: number, rate = 0): Stats =>
  ({ revision, step: m.step, points: m.points, live: m.live, waiting: m.waiting, done: m.done, rate })

export function useVeins(initial: () => { design: Design; saved: boolean }, setStatus: (status: Status) => void, picture: Picture) {
  const [first] = useState(initial)
  const [design, setDesign] = useState<Design>(first.design)
  const committed = useRef<Design>(first.design)
  // One mirror for the page's lifetime; frames add to it, and each frame's view goes into state for drawing.
  const [mirror] = useState(() => { const m = new Mirror(); m.reset(first.design.growth); return m })
  const [stats, setStats] = useState<Stats>(() => statsOf(mirror, 0))
  const [net, setNet] = useState(() => mirror.view())
  const revision = useRef(0)
  const [running, setRunning] = useState(false)
  const [stopping, setStopping] = useState(false)
  const runningRef = useRef(false)
  const runId = useRef(0)
  const gen = useRef(0)
  const waiters = useRef<(() => void)[]>([])
  const history = useRef<History<Design>>(emptyHistory())
  const [canUndo, setCanUndo] = useState(false)
  const [canRedo, setCanRedo] = useState(false)
  const [unsaved, setUnsaved] = useState(!first.saved)
  const client = useRef<GrowthClient | null>(null)
  // Why growth can't start, once the worker has failed to load too often: Grow says so instead of waiting on it.
  const broken = useRef('')
  const statusRef = useRef(setStatus)
  useEffect(() => { statusRef.current = setStatus }, [setStatus])
  const pictureRef = useRef(picture)
  useEffect(() => { pictureRef.current = picture }, [picture])

  // The design as it is now, with the veins from the latest frame.
  const current = useCallback((): Design => ({ ...committed.current, growth: mirror.growth() }), [mirror])
  const show = useCallback((rate = 0) => { setStats(statsOf(mirror, ++revision.current, rate)); setNet(mirror.view()) }, [mirror])
  const commit = useCallback((d: Design) => {
    committed.current = d
    setDesign(d)
    mirror.reset(d.growth)
    show()
  }, [show, mirror])
  const syncHistory = () => { setCanUndo(history.current.past.length > 0); setCanRedo(history.current.future.length > 0) }
  const remember = useCallback((before: Design, key: string | null) => {
    // About 20 bytes a vein point per copy: past 30,000 points keep 20 steps, past 100,000 keep 8.
    const points = before.growth.x.length
    history.current = record(history.current, before, key, Date.now(), points > 100_000 ? 8 : points > 30_000 ? 20 : 60)
    syncHistory()
  }, [])
  // Growing by lamplight: once it stops, the engine is loaded again with every attractor awake.
  const darkRef = useRef(false)
  const load = useCallback((d: Design, appear?: Int32Array, dark = false) => {
    darkRef.current = dark
    client.current?.load({ gen: ++gen.current, rings: shapeRings(d.settings, d.imported), attractors: d.attractors, params: growthParams(d.settings), roots: d.roots, state: engineState(d.growth), appear, dark })
  }, [])

  useEffect(() => {
    // Workers started in a row without a frame from any: a worker file that won't load stops the retries.
    let failures = 0
    const start = () => {
      const c = new GrowthClient(onMessage)
      client.current = c
      const d = committed.current
      darkRef.current = false
      c.load({ gen: ++gen.current, rings: shapeRings(d.settings, d.imported), attractors: d.attractors, params: growthParams(d.settings), roots: d.roots, state: engineState(d.growth) })
    }
    const onMessage = (message: FromRunner) => {
      const c = client.current
      if (message.kind === 'error') {
        runningRef.current = false
        setRunning(false); setStopping(false)
        waiters.current.splice(0).forEach(resolve => resolve())
        // A stopped worker takes no more messages: a fresh one carries on from the veins the page has drawn. The
        // design's own copy is only brought up to date when growth stops, so it can be many steps behind.
        c?.dispose()
        committed.current = { ...committed.current, growth: mirror.growth() }
        setDesign(committed.current)
        failures++
        if (failures <= 2) {
          start()
          statusRef.current({ text: `Growth stopped: ${message.message} Press Grow to carry on.`, warning: true })
        } else {
          client.current = null
          broken.current = `Growth can’t start: ${message.message} Reload the page to try again; your design is kept.`
          statusRef.current({ text: broken.current, warning: true })
        }
        return
      }
      failures = 0
      const { frame } = message
      if (frame.gen !== gen.current) { c?.ack(); return }
      const fits = mirror.apply(frame)
      // By lamplight the rest is in the dark, not waiting to appear.
      if (darkRef.current) mirror.waiting = 0
      if (message.kind === 'frame') {
        show(frame.stepsPerSecond)
        // Ready for the next frame once this one is drawn, or after a moment when the browser draws no frames
        // (a hidden pane or tab), so the counts still update.
        let acked = false
        const ack = () => { if (!acked) { acked = true; c?.ack() } }
        requestAnimationFrame(ack)
        setTimeout(ack, 250)
        if (!runningRef.current && fits) { committed.current = { ...committed.current, growth: mirror.growth() }; setDesign(committed.current) }
        return
      }
      // Stopped: the worker's final veins become the design's.
      const before = committed.current.growth.step
      committed.current = { ...committed.current, growth: mirror.growth() }
      setDesign(committed.current)
      show(0)
      c?.ack()
      if (message.run === runId.current) {
        runningRef.current = false
        setRunning(false); setStopping(false)
      }
      if (darkRef.current) load(committed.current)
      if (frame.step !== before) setUnsaved(true)
      waiters.current.splice(0).forEach(resolve => resolve())
    }
    start()
    return () => { client.current?.dispose(); client.current = null }
  }, [show, mirror, load])

  // Stops growing and waits for the worker's last veins, so nothing after it works from a stale copy.
  const halt = useCallback((): Promise<void> => {
    if (!runningRef.current) return Promise.resolve()
    // No worker to stop: nothing is growing.
    if (!client.current) { runningRef.current = false; setRunning(false); setStopping(false); return Promise.resolve() }
    setStopping(true)
    client.current?.stop()
    return new Promise(resolve => waiters.current.push(resolve))
  }, [])

  const replace = useCallback(async (next: Design, remembered = true) => {
    await halt()
    if (remembered) remember(current(), null)
    commit(next)
    load(next)
    setUnsaved(true)
  }, [halt, remember, current, commit, load])

  // A settings change. Ones that start the veins again wait for growth to stop; the rest apply live. Resolves to
  // the design after it.
  const change = useCallback((patch: Partial<Settings>, key: string | null = null, opts: { imported?: Imported | null; roots?: Root[]; rootsBy?: RootPlacement; quiet?: boolean } = {}): Promise<Design> => {
    const apply = (): Design => {
      const cur = current()
      const imported = opts.imported === undefined ? cur.imported : opts.imported
      const { next, restarts, short, noPicture } = planChange(cur, patch, imported, pictureRef.current, { roots: opts.roots, rootsBy: opts.rootsBy })
      const wanted = { ...cur.settings, ...patch }
      const L = (mm: number) => formatLength(mm, next.settings.units, next.settings.dpi)
      // A sheet size past a limit is brought within it, as a typed 4,200 mm becomes the largest sheet: say so.
      const capped = (['width', 'height'] as const).filter(k => patch[k] !== undefined && Math.abs(next.settings[k] - wanted[k]) > 1e-6)
        .map(k => `${k === 'width' ? 'Width' : 'Height'} is ${L(next.settings[k])}, the ${next.settings[k] >= LIMITS[k][1] ? 'largest' : 'smallest'} a sheet can be.`)
      // Nothing changes, as when a slider is let go where it started or a value is typed again: no undo step.
      if (!restarts && (Object.keys(next.settings) as (keyof Settings)[]).every(k => next.settings[k] === cur.settings[k])) {
        if (capped.length) statusRef.current({ text: capped.join(' ') })
        return cur
      }
      const grows = growthKeys(next.settings).some(k => next.settings[k] !== cur.settings[k])
      remember(restarts || grows ? cur : { ...cur, looksOnly: true }, key)
      setUnsaved(true)
      if (restarts) {
        commit(next)
        load(next)
        const placed = next.attractors.length / 2
        // A smaller sheet caps the margin and the edge clearance; say when that cut what was set.
        const cut = ([['margin', 'Margin'], ['clearance', 'Edge clearance']] as const).filter(([k]) => next.settings[k] < wanted[k] - 1e-9)
          .map(([k, name]) => `${name} is now ${L(next.settings[k])}`)
        // A preset fits its lengths to the sheet it's chosen on; on a much larger or smaller sheet they stay as they
        // were, so say how to fit them again.
        const side = (x: Settings) => Math.min(x.width, x.height), ratio = side(next.settings) / side(cur.settings)
        const resized = (patch.width !== undefined || patch.height !== undefined) && (ratio >= 1.5 || ratio <= 1 / 1.5)
          ? `Lengths such as Segment stay ${L(next.settings.segment)}, so the veins are ${ratio > 1 ? 'finer' : 'coarser'} for this sheet: choose a preset again to fit them to it.` : ''
        if (capped.length || cut.length) statusRef.current({ text: [...capped, cut.length ? `${cut.join(' and ')}, the most this sheet allows.` : '', resized].filter(Boolean).join(' ') })
        else if (noPicture) statusRef.current({ text: 'No picture is loaded (projects don’t keep it), so the attractors were placed evenly. Choose the picture again to place them from it.', warning: true })
        else if (short) statusRef.current({ text: `Only ${placed.toLocaleString()} of ${next.settings.count.toLocaleString()} attractors fit${next.settings.placement === 'picture' ? ': the picture is too pale for more. Use a darker picture or fewer attractors.' : next.settings.clearance > 0 ? ' in this shape, clear of its edges. Use fewer, a smaller edge clearance, or a larger shape.' : ' in this shape. Use fewer, or a larger shape.'}`, warning: true })
        else if (resized) statusRef.current({ text: hasGrown(cur) && !opts.quiet ? `The veins started again for the new sheet. ${resized}` : resized })
        else if (hasGrown(cur) && !opts.quiet) statusRef.current({ text: 'The veins started again for the new shape or attractors. Undo brings them back.' })
        return next
      }
      committed.current = { ...next, growth: cur.growth }
      setDesign(committed.current)
      if (capped.length) statusRef.current({ text: capped.join(' ') })
      if (grows) {
        client.current?.params(growthParams(next.settings))
        // New growth settings may let finished growth carry on, as the engine allows: from where the veins are,
        // not from the roots.
        if (mirror.resume()) {
          show()
          if (!opts.quiet) statusRef.current({ text: 'Growth carries on from here with the new setting. Reset to grow again from the roots with it.' })
        }
      }
      if (next.settings.speed !== cur.settings.speed) client.current?.speed(next.settings.speed)
      return committed.current
    }
    const cur = current()
    // Asked without placing attractors: placing is the slow part, and apply() does it once.
    const restarts = changeRestarts(cur, patch, opts.imported === undefined ? cur.imported : opts.imported, { roots: opts.roots })
    if (restarts && runningRef.current) return halt().then(apply)
    return Promise.resolve(apply())
  }, [current, remember, commit, load, halt, show, mirror])

  // Places attractors again for a new picture, when Placement is Picture.
  const pictureChanged = useCallback((pic: Picture) => {
    pictureRef.current = pic
    const cur = current()
    if (cur.settings.placement !== 'picture') return
    void halt().then(() => {
      const c = current()
      const { next } = planChange(c, {}, c.imported, pic, { replace: true })
      remember(c, null)
      commit(next)
      load(next)
      setUnsaved(true)
    })
  }, [current, remember, commit, load, halt])

  const play = useCallback(() => {
    if (runningRef.current) return
    if (!client.current) { statusRef.current({ text: broken.current || 'Growth is starting up. Try again in a moment.', warning: true }); return }
    remember(current(), null)
    runningRef.current = true
    setRunning(true)
    runId.current = client.current?.play(null, committed.current.settings.speed) ?? 0
  }, [remember, current])

  // Goes on growing from other veins, such as those a bite left, as one step for Undo. The design it grows, or null when it can't grow now.
  // appear: the step each attractor counts from, so growth spreads from the wound. dark: steps a screen update, by lamplight.
  const regrow = useCallback((growth: Growth, appear?: Int32Array, dark = 0): Design | null => {
    if (runningRef.current) return null
    if (!client.current) { statusRef.current({ text: broken.current || 'Growth is starting up. Try again in a moment.', warning: true }); return null }
    const cur = current(), next = { ...cur, growth }
    remember(cur, null)
    commit(next)
    load(next, appear, dark > 0)
    setUnsaved(true)
    runningRef.current = true
    setRunning(true)
    runId.current = client.current.play(null, dark || next.settings.speed)
    return next
  }, [remember, current, commit, load])

  // Puts back the veins from before regrow, given the design it returned, as if it never ran; changes since then stay.
  const putBack = useCallback(async (from: Design) => {
    await halt()
    const cur = current(), past = history.current.past
    const at = past.findIndex(d => d.growth === from.growth)
    // Steps taken since keep their changes, with the veins put back.
    if (at >= 0) { history.current = { ...history.current, past: [...past.slice(0, at), ...past.slice(at + 1).map(d => ({ ...d, growth: from.growth }))] }; syncHistory() }
    const next = { ...cur, growth: from.growth }
    commit(next)
    load(next)
  }, [halt, current, commit, load])
  const before = useCallback(() => history.current.past.at(-1), [])

  const shine = useCallback((light: Light | null) => { if (darkRef.current) client.current?.light(light) }, [])

  const step = useCallback(() => {
    if (runningRef.current) return
    if (!client.current) { statusRef.current({ text: broken.current || 'Growth is starting up. Try again in a moment.', warning: true }); return }
    remember(current(), 'step')
    runningRef.current = true
    setRunning(true)
    runId.current = client.current?.play(1, 1) ?? 0
  }, [remember, current])

  const pause = useCallback(() => { if (runningRef.current) { setStopping(true); client.current?.stop() } }, [])

  const reset = useCallback(async () => {
    await halt()
    const cur = current()
    remember(cur, null)
    const next = { ...cur, growth: startGrowth(cur.roots, cur.attractors.length / 2, cur.settings.seed, cur.settings.systems) }
    commit(next)
    load(next)
    setUnsaved(true)
  }, [halt, current, remember, commit, load])

  const undo = useCallback(async () => {
    await halt()
    const now = current(), result = undoStep(history.current, now)
    if (!result) return
    history.current = result.history
    syncHistory()
    const state = undone(result.state, now)
    commit(state)
    load(state)
    setUnsaved(true)
  }, [halt, current, commit, load])

  const redo = useCallback(async () => {
    await halt()
    const result = redoStep(history.current, current())
    if (!result) return
    history.current = result.history
    syncHistory()
    commit(result.state)
    load(result.state)
    setUnsaved(true)
  }, [halt, current, commit, load])

  // Roots. Before any growth, an edit just moves the start. After growth has begun, a new root joins in as a
  // vein of its own; moving or removing one starts the veins again (Undo brings them back). system: the system the
  // root starts, with two or three.
  const addRoot = useCallback((x: number, y: number, system = 0) => {
    const cur = current()
    remember(cur, null)
    setUnsaved(true)
    const root = rootAt([x, y], system)
    if (hasGrown(cur) || runningRef.current) {
      committed.current = { ...cur, roots: [...cur.roots, root], rootsBy: undefined }
      setDesign(committed.current)
      client.current?.root(x, y, system)
      return
    }
    const roots: Root[] = [...cur.roots, root]
    const next = { ...cur, roots, rootsBy: undefined, growth: startGrowth(roots, cur.attractors.length / 2, cur.settings.seed, cur.settings.systems) }
    commit(next)
    load(next)
  }, [current, remember, commit, load])

  // message: what to say instead of the usual note, which only comes once veins have grown. by: the rule that
  // placed them, if one did.
  const setRoots = useCallback(async (roots: Root[], key: string | null = null, message?: string, by?: RootPlacement) => {
    await halt()
    const cur = current()
    remember(cur, key)
    const next = { ...cur, roots, rootsBy: by, growth: startGrowth(roots, cur.attractors.length / 2, cur.settings.seed, cur.settings.systems) }
    commit(next)
    load(next)
    setUnsaved(true)
    if (message) statusRef.current({ text: message })
    else if (hasGrown(cur)) statusRef.current({ text: 'The veins started again from the new roots. Undo brings them back.' })
  }, [halt, current, remember, commit, load])

  const markSaved = useCallback(() => setUnsaved(false), [])

  return {
    design, stats, net, mirror, running, stopping, unsaved, canUndo, canRedo,
    current, change, pictureChanged, play, regrow, putBack, before, shine, step, pause, reset, undo, redo, addRoot, setRoots, replace, markSaved,
  }
}

