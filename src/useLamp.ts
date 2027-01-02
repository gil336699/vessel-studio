// The experiment Lamplight on the page: veins grow only toward what a lamp shines on, by the camera or the pointer. Its
// code loads when it's opened (wild/lamp.ts), and the worker keeps what isn't lit asleep (worker/runner.ts).
import { useCallback, useEffect, useRef, useState } from 'react'
import { startGrowth } from './lib/design'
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
  const from = useRef(0) // vein points when the lamp came out
  const growing = useRef(false) // veins are growing by lamplight
  const on = tool === 'lamp' || tool === 'camera'
  const { shine: send, regrow, change, current, pause, undo, running } = model
  const sheet = useRef(s)
  useEffect(() => { sheet.current = s }, [s])

  const shine = useCallback((at: Light | null) => { setLight(at); send(at) }, [send])
  const putAway = useCallback(() => { asked.current?.close(); asked.current = null; setCamera(null); setLight(null) }, [])

  const open = async (by: 'lamp' | 'camera') => {
    let mod: Code
    try { mod = await import('./wild/lamp') } catch { setStatus({ text: 'The experiment couldn’t be loaded. Save your project, then reload the page to try again.', warning: true }); return }
    setCode(mod)
    putAway()
    if (by === 'camera') {
      const cam = new mod.LampCamera()
      asked.current = cam
      setStatus({ text: 'Waiting for the camera…' })
      try {
        await cam.open(spot => { if (asked.current === cam) shine(spot && mod.onSheet(spot, sheet.current)) },
          () => { if (asked.current === cam) { setTool('roots'); setStatus({ text: 'The camera stopped, so the lamp is put away. What grew stays.', warning: true }) } })
      } catch (error) {
        if (asked.current === cam) { putAway(); setStatus({ text: mod.cameraProblem(error), warning: true }) }
        return
      }
      if (asked.current !== cam) return
      setCamera(cam)
    }
    setStatus(null)
    if (!sheet.current.showVeins) void change({ showVeins: true }, 'showVeins')
    const d = current(), { growth: g, settings } = d
    // Unfinished veins grow on from where they are; finished ones start again from their roots.
    const start = g.done ? startGrowth(d.roots, d.attractors.length / 2, settings.seed, settings.systems) : g
    if (!regrow(start, undefined, mod.lampSpeed(settings))) { putAway(); return }
    from.current = start.x.length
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
    else if (running) { if (points === from.current) void undo(); else { pause(); setStatus({ text: 'What grew by lamplight stays. Grow fills in the rest as usual, and Undo brings back the veins from before.' }) } }
  }, [on, running, points, putAway, setTool, undo, pause, setStatus])
  useEffect(() => () => asked.current?.close(), [])

  return { on, open, shine, light, camera, paint: on && code ? code.paintDusk : null }
}
