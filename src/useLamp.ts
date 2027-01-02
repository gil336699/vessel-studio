// The experiment Lamplight on the page: veins grow only toward what a lamp shines on, by the camera or the pointer. Its
// code loads when it's opened (wild/lamp.ts), and the worker keeps what isn't lit asleep (worker/runner.ts).
import { useCallback, useEffect, useRef, useState } from 'react'
import { startGrowth, type Design } from './lib/design'
import type { Settings } from './lib/settings'
import type { Tool } from './lib/tools'
import type { Status, useVeins } from './useVeins'
import type { LampCamera, Light } from './wild/lamp'

type Code = typeof import('./wild/lamp')

export function useLamp({ model, s, tool, setTool, setStatus }: {
  model: ReturnType<typeof useVeins>; s: Settings; tool: Tool; setTool: (tool: Tool) => void; setStatus: (status: Status) => void
}) {
  const [code, setCode] = useState<Code | null>(null)
  const [camera, setCamera] = useState<LampCamera | null>(null)
  const [light, setLight] = useState<Light | null>(null)
  const asked = useRef<LampCamera | null>(null) // the camera in use or being asked for
  const from = useRef<{ points: number; design: Design } | null>(null) // as the lamp came out: vein points, and the design before
  const parting = useRef('') // why the lamp was put away, when it wasn't by choice
  const growing = useRef(false) // veins are growing by lamplight
  const on = tool === 'lamp' || tool === 'camera'
  const { shine: send, regrow, putBack, before, change, current, pause, running, design } = model
  const latest = useRef({ s, design, running })
  useEffect(() => { latest.current = { s, design, running } }, [s, design, running])

  const shine = useCallback((at: Light | null) => { setLight(at); send(at) }, [send])
  const putAway = useCallback(() => { asked.current?.close(); asked.current = null; setCamera(null); setLight(null) }, [])

  // Takes back a request for the camera the browser hasn't answered yet.
  const cancel = useCallback(() => { if (growing.current || !asked.current) return; putAway(); setStatus(null) }, [putAway, setStatus])

  const open = async (by: 'lamp' | 'camera') => {
    let mod: Code
    try { mod = await import('./wild/lamp') } catch { setStatus({ text: 'The experiment couldn’t be loaded. Save your project, then reload the page to try again.', warning: true }); return }
    setCode(mod)
    const asking = latest.current.design, switching = growing.current
    putAway()
    send(null)
    if (by === 'camera') {
      const cam = new mod.LampCamera()
      asked.current = cam
      setStatus({ text: 'Waiting for the camera…' })
      try {
        await cam.open(spot => { if (asked.current === cam) shine(spot && mod.onSheet(spot, latest.current.s)) },
          () => { if (asked.current === cam) { parting.current = 'The camera stopped, so the lamp is put away. What grew stays.'; setTool('roots') } })
      } catch (error) {
        // Without the camera, a pointer's lamp already out stays out.
        if (asked.current === cam) { putAway(); setStatus({ text: mod.cameraProblem(error), warning: true }) }
        return
      }
      if (asked.current !== cam) return
      // While the browser asked, the veins may have grown or changed: what was agreed to no longer holds.
      if (switching ? !growing.current : latest.current.running || latest.current.design !== asking) {
        putAway()
        setStatus({ text: 'The design changed while the browser asked for the camera. Choose Use camera again.' })
        return
      }
      setCamera(cam)
    }
    setStatus(null)
    if (switching) { if (growing.current) setTool(by); return }
    if (!latest.current.s.showVeins) void change({ showVeins: true }, 'showVeins')
    const d = current(), { growth: g, settings } = d
    // Unfinished veins grow on from where they are; finished ones start again from their roots.
    const start = g.done ? startGrowth(d.roots, d.attractors.length / 2, settings.seed, settings.systems) : g
    if (!regrow(start, undefined, mod.lampSpeed(settings))) { putAway(); return }
    from.current = { points: start.x.length, design: before() ?? d }
    setTool(by)
  }

  // The lamp goes away with its growth, however that ends, and growth stops when the lamp is put away. If nothing grew,
  // the veins from before come back.
  const points = model.stats.points
  useEffect(() => {
    if (on && running) { growing.current = true; return }
    if (!growing.current) return
    growing.current = false
    putAway()
    if (on) setTool('roots')
    const why = parting.current
    parting.current = ''
    if (on || !running) return
    if (from.current && points === from.current.points) { void putBack(from.current.design); if (why) setStatus({ text: why, warning: true }); return }
    pause()
    setStatus(why ? { text: why, warning: true } : { text: 'The lamp is put away. Keep the veins as they are, or press Grow to fill in the rest. Undo brings back the ones from before.' })
  }, [on, running, points, putAway, setTool, putBack, pause, setStatus])
  // Choosing another tool takes back a request for the camera too.
  useEffect(() => { if (tool !== 'lamp' && tool !== 'camera') cancel() }, [tool, cancel])
  useEffect(() => () => asked.current?.close(), [])

  return { on, open, cancel, shine, light, camera, paint: on && code ? code.paintDusk : null }
}
