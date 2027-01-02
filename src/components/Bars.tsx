import { memo, type ReactNode } from 'react'
import { networkStats, widestVein } from '../veins/network'
import { interweaving, joining, SYSTEM_NAMES, systemColor, type Settings } from '../lib/settings'
import { veinLayout } from '../lib/scene'
import { formatLength, formatLong } from '../lib/units'
import type { Stats } from '../useVeins'
import { Button } from './Controls'
import { Icon, type IconName } from './Icon'
import { isWild, type Tool } from '../lib/tools'
import { touchFirst } from '../lib/touch'
import type { Mirror } from '../lib/scene'

// The floating bars round the sheet: tools and what's shown on top, growth controls and status below, and the
// measurements panel.

const TOOLS: { id: Tool; label: string; icon: IconName; key: string; tip: string }[] = [
  { id: 'roots', label: 'Roots', icon: 'draw', key: 'O', tip: 'Click to add a root where veins start, drag one to move it, or Alt-click one to remove it.' },
  { id: 'pan', label: 'Pan', icon: 'pan', key: 'H', tip: 'Drag to move the view; holding Space pans with any tool.' },
]

const TOOL_CAPTION: Record<Tool, string> = {
  roots: 'Click to add a root · Drag one to move it · Alt-click to remove · Space+drag to pan · Scroll to zoom',
  pan: 'Drag to move the view · Scroll or pinch to zoom · Esc for Roots',
  bite: 'Drag across veins to eat them · Scroll to zoom',
  lamp: 'Press and hold on the sheet to shine · Veins grow toward the light',
  camera: 'Point a phone’s torch at the camera',
}
const TOUCH_CAPTION: Record<Tool, string> = {
  roots: 'Tap to add a root · Drag one to move it · Press and hold one to remove it · Pinch to zoom, two fingers to pan',
  pan: 'Drag to move the view · Pinch to zoom',
  bite: 'Drag to eat veins · Pinch to zoom',
  lamp: 'Hold a finger down: the light is just above it',
  camera: 'Point a torch at the camera',
}

export type ViewKey = 'showVeins' | 'showAttractors' | 'showBoundary' | 'showRoots'
// Named "Show …" for screen readers, so the Roots toggle isn't mistaken for the Roots tool.
const VIEW: { key: ViewKey; label: string; name: string; shortcut: string; tip: string }[] = [
  { key: 'showVeins', label: 'Veins', name: 'Show veins', shortcut: '1', tip: 'Show or hide the veins; exports hold what’s shown.' },
  { key: 'showAttractors', label: 'Attractors', name: 'Show attractors', shortcut: '2', tip: 'Show or hide the attractors still in play, the points veins grow toward; exports hold what’s shown.' },
  { key: 'showBoundary', label: 'Outline', name: 'Show the shape’s outline', shortcut: '3', tip: 'Show or hide the shape’s outline; exports hold what’s shown.' },
  { key: 'showRoots', label: 'Roots', name: 'Show roots', shortcut: '4', tip: 'Show or hide the roots, where veins start; exports hold what’s shown.' },
]

// system: the system the next root starts, with two or three.
// hint: what the experiment says now, in place of the tool's caption.
export function ViewBar({ hint, tool, setTool, s, system, setSystem, toggle, zoom, onFit, onZoom }: {
  hint: string | null; tool: Tool; setTool: (tool: Tool) => void; s: Settings; system: number; setSystem: (t: number) => void
  toggle: (key: ViewKey) => void; zoom: number; onFit: () => void; onZoom: (factor: number) => void
}) {
  return <div className="viewport-bars">
    <div className="viewport-bar-row">
      <div className="floating-bar glass" role="toolbar" aria-label="Tools">
        {TOOLS.map(t => <Button key={t.id} pressed={tool === t.id} tip={t.tip} shortcut={t.key} label={t.label} onClick={() => setTool(t.id)}>
          <Icon name={t.icon} /><span className="compact-label">{t.label}</span></Button>)}
        {s.systems > 1 && <>
          <span className="bar-divider" aria-hidden="true" />
          {SYSTEM_NAMES.slice(0, s.systems).map((name, t) => <Button key={name} pressed={system === t} shortcut={name} label={`Next root starts system ${name}`}
            tip={`The next root you add starts system ${name}${joining(s) ? (t === 0 ? ', the inlet tree' : ', the outlet tree') : ''}.`} onClick={() => setSystem(t)}>
            <span className="system-dot" style={{ background: systemColor(s, t) }} aria-hidden="true" />{name}</Button>)}
        </>}
      </div>
      <div className="floating-bar glass" role="toolbar" aria-label="Show">
        {VIEW.map(v => <Button key={v.key} pressed={s[v.key]} shortcut={v.shortcut} tip={v.tip} label={v.name} onClick={() => toggle(v.key)}>{v.label}</Button>)}
        <span className="bar-divider" aria-hidden="true" />
        <Button className="icon-button zoom-step" label="Zoom out" shortcut="−" tip="Zoom out." onClick={() => onZoom(1 / 1.25)}><Icon name="minus" /></Button>
        <Button className="zoom-readout" shortcut="F" tip="Fit the whole sheet in the window." label={`Zoom ${Math.round(zoom * 100)} percent. Fit to window`} onClick={onFit}>{Math.round(zoom * 100)}%</Button>
        <Button className="icon-button zoom-step" label="Zoom in" shortcut="+" tip="Zoom in." onClick={() => onZoom(1.25)}><Icon name="plus" /></Button>
      </div>
    </div>
    <div className="view-caption" data-wild={isWild(tool)}><span>{hint ?? (touchFirst() ? TOUCH_CAPTION : TOOL_CAPTION)[tool]}</span>
      {isWild(tool) && <Button className="bite-done" shortcut="Esc" tip={`Leave the experiment. What grew stays; Undo brings back the veins from before ${tool === 'bite' ? 'a bite' : 'the lamp'}.`} onClick={() => setTool('roots')}>Done</Button>}</div>
  </div>
}

export function Dock({ running, stopping, canGrow, onGrow, onPause, onStep, onReset, canReset, status, warning, canUndo, canRedo, onUndo, onRedo }: {
  running: boolean; stopping: boolean; canGrow: string | false
  onGrow: () => void; onPause: () => void; onStep: () => void; onReset: () => void; canReset: string | false
  status: ReactNode; warning: boolean; canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void
}) {
  const busy = running && 'Pause the growth first.'
  return <div className="dock">
    <div className="timeline glass">
      <div className="transport" role="group" aria-label="Growth">
        {running
          ? <Button className="primary" shortcut="Space" unavailable={stopping && 'Stopping after the current step…'} tip="Pause the growth. Press Grow to carry on." onClick={onPause}>
            <Icon name="pause" />{stopping ? 'Stopping…' : 'Pause'}</Button>
          : <Button className="primary" shortcut="Space" unavailable={canGrow} tip="Grow the veins until every attractor is reached or you pause, changing growth settings as they grow if you like." onClick={onGrow}>
            <Icon name="play" />Grow</Button>}
        <Button shortcut="S" unavailable={busy || canGrow} tip="Grow by a single step." onClick={onStep}><Icon name="step" /><span className="compact-label">Step</span></Button>
        <Button shortcut="R" unavailable={canReset} tip="Go back to the roots, before any growth; Undo brings the veins back." onClick={onReset}><Icon name="reset" /><span className="compact-label">Reset</span></Button>
      </div>
      <span className="timeline-status" role="status" aria-live={running ? 'off' : 'polite'} data-warning={warning} data-tip={typeof status === 'string' && status.length > 90 ? status : undefined}>{status}</span>
      <div className="transport" role="group" aria-label="History">
        <Button className="icon-button" label="Undo" shortcut="⌘Z" unavailable={!canUndo && 'Nothing to undo yet.'} tip="Undo the last change, pausing growth first if the veins are growing." onClick={onUndo}><Icon name="undo" /></Button>
        <Button className="icon-button" label="Redo" shortcut="⇧⌘Z" unavailable={!canRedo && 'Nothing to redo.'} tip="Redo the change you undid." onClick={onRedo}><Icon name="redo" /></Button>
      </div>
    </div>
  </div>
}

// Memoised on the frame counter, so it measures the veins once per frame. running: the closest gap between interwoven
// systems searches every vein, so it waits until growth pauses.
export const Inspector = memo(function Inspector({ s, stats, net, attractors, roots, running }: { s: Settings; stats: Stats; net: Mirror; attractors: number; roots: number; running: boolean }) {
  // The veins as they're drawn and exported, once growth pauses: without trimmed dead ends or stubs, and narrowed.
  const { widths, keep, closest } = veinLayout(s, net, !running)
  const n = networkStats(net.x, net.y, net.parent, net.joins, net.points, { links: joining(s) ? net.links : null, keep })
  const L = (mm: number) => formatLength(mm, s.units, s.dpi, true)
  // Max width is a cap: how wide veins get depends on how many ends they feed, so show the widest.
  const widest = widestVein(net.parent, net.points, widths, keep)
  const several = s.systems > 1 && net.sys
  const perSystem = several ? SYSTEM_NAMES.slice(0, s.systems).map((name, t) => { let c = 0; for (let v = 0; v < net.points; v++) if (net.sys![v] === t) c++; return `${name} ${c.toLocaleString()}` }).join(' · ') : ''
  const links = joining(s) && net.links ? net.links.length / 2 : 0
  // Join's dead ends: vein ends that never met the other tree.
  let deadEnds = 0
  if (joining(s) && net.links) {
    const linked = new Set(Array.from(net.links)), kids = new Int32Array(net.points)
    for (let v = 0; v < net.points; v++) if (net.parent[v] >= 0) kids[net.parent[v]]++
    for (let v = 0; v < net.points; v++) if (kids[v] === 0 && net.parent[v] >= 0 && !linked.has(v)) deadEnds++
  }
  const rows: [string, ReactNode, string][] = [
    ['Sheet', `${formatLength(s.width, s.units, s.dpi)} × ${formatLength(s.height, s.units, s.dpi)}`, 'Width × height of the sheet, which is also the size of every export.'],
    ['Vein points', n.points.toLocaleString(), 'Points the veins are made of, one segment length apart.'],
    ...(several ? [['Per system', perSystem, 'Vein points in each system.'] as [string, ReactNode, string]] : []),
    ...(joining(s) ? [
      ['Joins', links.toLocaleString(), 'Places where the inlet tree and the outlet tree met and joined, so flow can pass from one to the other.'],
      ['Dead ends', deadEnds.toLocaleString(), 'Vein ends that never met the other tree; with Trim dead ends on, the view and exports leave them out.'],
    ] as [string, ReactNode, string][] : []),
    ...(interweaving(s) ? [['Closest gap', running ? 'after growing' : Number.isFinite(closest) ? L(Math.max(0, closest)) : '—',
      'The closest two systems’ veins come, edge to edge, after narrowing veins where they pass close.'] as [string, ReactNode, string]] : []),
    ['Forks', n.forks.toLocaleString(), 'Vein points where a vein drawn splits in two or more.'],
    ['Vein ends', n.ends.toLocaleString(), 'Veins that end freely, not in a loop or a join.'],
    ['Loops', n.loops.toLocaleString(), 'Places where veins from two sides met at an attractor and joined, closing a loop, with Loops on (Grow tab).'],
    ['Roots', roots.toLocaleString(), 'Where veins start, added with the Roots tool.'],
    // With leaf growth, the waiting count can go to the next line rather than be cut off in a narrow panel.
    ['Attractors left', stats.waiting ? <><span className="then">{stats.live.toLocaleString()} of {attractors.toLocaleString()}</span> <span className="then">· {stats.waiting.toLocaleString()} waiting</span></>
      : `${stats.live.toLocaleString()} of ${attractors.toLocaleString()}`, 'Attractors not yet reached by a vein; with leaf growth, some wait for the growing outline to reach them.'],
    ['Total length', formatLong(n.length, s.units), 'Length of every vein drawn and exported, to estimate plotter or laser time.'],
    ['Widest vein', widest ? L(widest) : '—', 'The widest vein, near the roots; Max width caps it, and a lower Murray exponent thickens veins faster.'],
    ['Segment', L(s.segment), 'Distance between neighbouring vein points.'],
    ['Steps', stats.step.toLocaleString(), 'Growth steps since the roots, not counting those by lamplight.'],
    ['Speed', stats.rate ? `${Math.round(stats.rate).toLocaleString()} steps/s` : '—', 'Steps per second while growing.'],
  ]
  return <section className="measurements" aria-labelledby="measure-title">
    <h2 id="measure-title">Measurements</h2>
    <dl>{rows.map(([term, value, tip]) => <div key={term}><dt data-tip={tip} tabIndex={0}>{term}</dt><dd>{value}</dd></div>)}</dl>
  </section>
}, (a, b) => a.stats.revision === b.stats.revision && a.s === b.s && a.attractors === b.attractors && a.roots === b.roots && a.running === b.running)
