import { memo } from 'react'
import type { Placement } from '../veins/attractors'
import type { Coupling, PullMode } from '../veins/engine'
import { interweaving, joining, LIMITS, PRESETS, SYSTEM_NAMES, type PresetName, type Settings } from '../lib/settings'
import { decimals, toUnits, trimZeros, UNIT_LABEL } from '../lib/units'
import { Button, RangeField, Section, Segmented, SliderField, SwitchField, type Option } from './Controls'
import { touchFirst } from '../lib/touch'
import { Icon } from './Icon'
import type { Change } from './ShapePanel'

const placements = (picture: boolean): Option<Placement>[] => [
  { value: 'even', label: 'Even', tip: 'Spread evenly, without a grid; gives the smoothest veins.' },
  { value: 'random', label: 'Random', tip: 'Scattered at random, with clumps and gaps, so veins wander more.' },
  { value: 'grid', label: 'Grid', tip: 'A loose grid: one point at random in each of its squares.' },
  { value: 'edge', label: 'Edge', tip: 'Crowded near the outline, so fine twigs fill the edge, as in a tree’s crown.' },
  { value: 'picture', label: 'Picture', tip: 'More attractors where a picture is darker, so veins follow its dark areas.', unavailable: !picture && 'Choose a picture first, with the button below.' },
]
const PULLS: Option<PullMode>[] = [
  { value: 'up', label: 'Up', tip: 'Pull veins upward, as light draws a tree.' },
  { value: 'down', label: 'Down', tip: 'Pull veins downward, as gravity draws roots.' },
  { value: 'left', label: 'Left', tip: 'Pull veins to the left.' },
  { value: 'right', label: 'Right', tip: 'Pull veins to the right, as a river flows.' },
  { value: 'out', label: 'Out', tip: 'Pull each vein away from its root, so veins spread outward.' },
]

const SYSTEMS: Option<'1' | '2' | '3'>[] = [
  { value: '1', label: 'One', tip: 'One system of veins.' },
  { value: '2', label: 'Two', tip: 'Two systems that grow together, each from its own roots: they join into one network, or interweave and stay apart.' },
  { value: '3', label: 'Three', tip: 'Three systems that interweave and stay apart, each from its own roots, like the artery, portal vein and hepatic vein of a liver.' },
]
const COUPLINGS: Option<Coupling>[] = [
  { value: 'join', label: 'Join', tip: 'An inlet tree and an outlet tree grow toward each other and join where they meet, so flow can pass from one to the other (mutual tree attraction, Kinstlinger et al. 2020).' },
  { value: 'interweave', label: 'Interweave', tip: 'Two separate systems that fill the same shape and never touch.' },
]
const percent = (v: number) => `${Math.round(v * 100)} %`

export const GrowPanel = memo(function GrowPanel({ s, change, onPreset, onShuffle, picture, onPicture, onBite, biting, noBite, onLamp, lamp, noLamp }: {
  s: Settings; change: Change; onPreset: (name: PresetName) => void; onShuffle: () => void; picture: string | null; onPicture: () => void
  // The experiments: open or not, and why it can't be yet.
  onBite: () => void; biting: boolean; noBite: string | false
  onLamp: (by: 'lamp' | 'camera') => void; lamp: 'lamp' | 'camera' | null; noLamp: string | false
}) {
  // Lengths are stored in mm and shown in the sheet's unit.
  const k = toUnits(1, s.units, s.dpi), unit = UNIT_LABEL[s.units], digits = decimals(s.units, true)
  const span = Math.max(s.width, s.height)
  const segMax = Math.max(1, span / 20), killMax = Math.max(2, span / 8), reachMax = Math.max(5, span / 2), gapMax = Math.max(2, span / 40)
  const join = joining(s), weave = interweaving(s)
  return <>
    <Section title="Preset" tip="Sets the growth, widths, colour and a matching built-in shape for this sheet; an imported shape stays.">
      <div className="button-row preset-row">
        {PRESETS.map(p => <Button key={p.id} tip={p.tip} onClick={() => onPreset(p.id)}>{p.label}</Button>)}
      </div>
    </Section>

    <Section title="Systems" tip="One system of veins, or two or three that grow together, each from its own roots.">
      <Segmented label="Systems" options={SYSTEMS} value={String(s.systems) as '1' | '2' | '3'}
        onChange={v => change({ systems: Number(v), ...(v === '3' ? { coupling: 'interweave' as const } : {}) }, 'systems')} />
      {s.systems === 2 && <Segmented label="How they grow" options={COUPLINGS} value={s.coupling} onChange={coupling => change({ coupling }, 'coupling')} />}
      {join && <>
        <SliderField label="Tip pull" value={s.tipPull} min={0} max={1} step={0.05} format={percent}
          tip="How strongly each tree’s free vein ends pull the other tree, so the two meet and join." onChange={tipPull => change({ tipPull }, 'tipPull')} />
        <SwitchField label="Trim dead ends" checked={s.trim}
          tip="Leave out vein ends that never met the other tree, so every vein shown and exported carries flow from inlet to outlet; the view trims them once growth pauses." onChange={trim => change({ trim }, 'trim')} />
      </>}
      {weave && <>
        <RangeField label="Gap" value={s.gap} min={0} max={gapMax} step={0.01} digits={digits} scale={k} suffix={unit}
          tip="The space kept between the veins of different systems, edge to edge; where they pass closer, veins are drawn narrower." onChange={gap => change({ gap }, 'gap')} />
        <SliderField label="Repel" value={s.repel} min={0} max={1} step={0.05} format={percent}
          tip="How strongly veins steer away from other systems as they grow." onChange={repel => change({ repel }, 'repel')} />
      </>}
      {s.systems > 1 && <p className="hint">Each system grows from its own roots. Default, under Roots on the Shape tab, gives each its own; or pick {SYSTEM_NAMES.slice(0, s.systems).join(', ').replace(/, (?=[^,]*$)/, ' or ')} in the bar above the sheet and add roots with the Roots tool.</p>}
    </Section>

    <Section title="Attractors" tip="Points veins grow toward, each used up once a vein comes within the kill distance.">
      <RangeField label={weave ? 'Count per system' : 'Count'} value={s.count} min={LIMITS.count[0]} max={LIMITS.count[1]} step={1} digits={0} log onRelease
        tip={weave ? 'How many attractors fill the shape for each system: each system has its own, so more gives each denser veins.' : 'How many attractors fill the shape: more gives denser veins and smoother branches.'}
        onChange={count => change({ count: Math.round(count) }, 'count')} />
      <Segmented label="Placement" options={placements(Boolean(picture))} value={s.placement} columns={3} onChange={placement => change({ placement }, 'placement')} />
      <div className="button-row one-line">
        <Button tip="New random attractors and wiggle, with the same settings." onClick={onShuffle}><Icon name="dice" />New pattern</Button>
        <Button tip={picture ? 'Choose another picture (PNG or JPEG): with Placement set to Picture, darker areas get more attractors.' : 'Choose a picture (PNG or JPEG): with Placement set to Picture, darker areas get more attractors.'} onClick={onPicture}>Picture…</Button>
      </div>
      <p className="hint">Pattern {s.seed.toLocaleString()}{picture ? ` · picture ${picture}` : ''}</p>
    </Section>

    <Section title="Growth">
      <RangeField label="Segment length" value={s.segment} min={Math.min(0.05, segMax)} max={segMax} step={0.01} digits={digits} scale={k} suffix={unit}
        tip="Distance between neighbouring vein points: smaller gives finer detail and takes more steps." onChange={segment => change({ segment }, 'segment')} />
      <RangeField label="Kill distance" value={s.kill} min={0.05} max={killMax} step={0.01} digits={digits} scale={k} suffix={unit}
        tip="How close a vein must come to use up an attractor; smaller gives finer, denser veins."
        onChange={kill => change({ kill }, 'kill')} />
      <SwitchField label="Limit attraction distance" checked={s.attraction > 0}
        tip="On, veins feel only attractors within the distance below, so their tips wander; off, every attractor pulls, as in a leaf."
        onChange={on => change({ attraction: on ? Math.min(reachMax, Math.max(s.kill * 4, s.segment * 20)) : 0 }, 'attraction')} />
      {s.attraction > 0 && <RangeField label="Attraction distance" value={s.attraction} min={Math.max(0.1, s.kill)} max={reachMax} step={0.1} digits={digits} scale={k} suffix={unit}
        tip="How far a vein point senses attractors: smaller makes branch tips wander between them, for a wiggly, gnarly look." onChange={attraction => change({ attraction }, 'attraction')} />}
      {s.kill < s.segment && <p className="hint warning">The kill distance is shorter than a segment, so veins can step past attractors without using them up. Make it at least {trimZeros((s.segment * k).toFixed(digits))} {unit}.</p>}
      <SwitchField label="Loops" checked={s.loops && !join} unavailable={join && 'Join closes the network itself, where its two trees meet.'}
        tip={weave ? 'Veins of the same system from several sides grow to the same attractor and join, closing loops; each system makes its own net. Slower.'
          : 'Veins from several sides grow to the same attractor and join, closing loops like a leaf’s fine net; slower.'}
        onChange={loops => change({ loops }, 'loops')} />
      {s.loops && !join && <SwitchField label="Leave out stubs" checked={s.tidy}
        tip="Leave out vein ends of one or two segments, left where a vein set out toward an attractor another vein reached first; longer free ends stay, as in real leaves. The view tidies once growth pauses."
        onChange={tidy => change({ tidy }, 'tidy')} />}
      <SwitchField label="Leaf growth" checked={s.leafGrowth}
        tip={weave
          ? 'Attractors appear as a front spreading from each system’s own roots, so each tree fans out and branches on the way, rather than every root sending one straight trunk to the middle.'
          : 'The shape grows out from the first root, so main veins form first and finer ones fill in after.'}
        onChange={leafGrowth => change({ leafGrowth }, 'leafGrowth')} />
      {s.leafGrowth && <SliderField label="Grows over" value={s.leafSteps} min={LIMITS.leafSteps[0]} max={2000} step={10} format={v => `${Math.round(v)} steps`}
        tip={weave
          ? 'How many steps the front takes to reach the attractors farthest from their roots: slower gives more winding veins.'
          : 'How many steps the outline takes to reach full size: faster growth keeps the main veins straight, and slower makes them zigzag.'} onChange={leafSteps => change({ leafSteps }, 'leafSteps')} />}
      <SwitchField label="Keep veins apart" checked={s.apart}
        tip={s.systems > 1 ? 'Refuses a new point that would land on another vein of its own system, so points never pile up; the systems keep apart regardless.'
          : 'Refuses a new point that would land on another vein, so points never pile up.'}
        onChange={apart => change({ apart }, 'apart')} />
      <SliderField label="Speed" value={s.speed} min={LIMITS.speed[0]} max={LIMITS.speed[1]} step={1} format={v => `${Math.round(v)} ${Math.round(v) === 1 ? 'step' : 'steps'} a frame`}
        tip="Steps grown between screen updates: higher grows faster, and lower lets you watch each step." onChange={speed => change({ speed: Math.round(speed) }, 'speed')} />
    </Section>

    <Section title="Feel" folded="Keep heading, wiggle, pull">
      <SliderField label="Keep heading" value={s.inertia} min={0} max={0.95} step={0.05} format={v => `${Math.round(v * 100)} %`}
        tip="How much of its last heading a vein keeps, for smooth, steady curves like arteries."
        onChange={inertia => change({ inertia }, 'inertia')} />
      <SliderField label="Wiggle" value={s.wiggle} min={0} max={1.5} step={0.05} format={v => `${Math.round(v * 100)} %`}
        tip="A wobble added to each step, so veins never run dead straight; the pattern number sets it." onChange={wiggle => change({ wiggle }, 'wiggle')} />
      <SliderField label="Pull" value={s.pull} min={0} max={1} step={0.05} format={v => (v ? `${Math.round(v * 100)} %` : 'Off')}
        tip="A steady pull on every vein, in the direction below: up for trees, down for roots." onChange={pull => change({ pull }, 'pull')} />
      {s.pull > 0 && <Segmented label="Pull toward" options={PULLS} value={s.pullMode} onChange={pullMode => change({ pullMode }, 'pullMode')} />}
    </Section>

    <Section title="Experiments" folded="Bite it, Lamplight">
      <p className="hint"><b>Bite it.</b> Be the caterpillar. Eat some veins, and those cut off from their root dry out. Then the design grows back from what’s left. Try it on Leaf, then on Leaf with loops.</p>
      <div className="button-row single">
        <Button pressed={biting} unavailable={noBite} tip="Drag across the grown veins to eat them, and watch them grow back; Undo takes each bite back." onClick={onBite}>Bite it</Button>
      </div>
      <p className="hint experiment"><b>Lamplight.</b> Veins grow only where you shine a light: {touchFirst() ? 'hold a finger' : 'press and hold'} on the sheet, or move a real lamp in front of the camera. The camera’s picture stays on this device.</p>
      <div className="button-row one-line">
        <Button pressed={lamp === 'lamp'} unavailable={noLamp} tip="You hold the lamp, with no camera: press and hold on the sheet to shine; Undo brings your veins back." onClick={() => onLamp('lamp')}>{touchFirst() ? 'Use finger' : 'Use pointer'}</Button>
        <Button pressed={lamp === 'camera'} unavailable={noLamp} tip="Lead the veins with a real lamp or a phone’s torch: the browser asks for the camera first, and Undo brings your veins back." onClick={() => onLamp('camera')}>Use camera</Button>
      </div>
    </Section>
  </>
})
