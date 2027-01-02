import { expect, it } from 'vitest'
import { Engine } from './engine'
import { engineState, freshDesign, regionOf } from '../lib/design'
import { DEFAULTS, growthParams } from '../lib/settings'

const s = DEFAULTS
const grown = () => {
  const d = freshDesign(s, null, null)
  const e = new Engine(regionOf(d.settings, null), d.attractors, growthParams(d.settings), { state: engineState(d.growth) })
  for (let i = 0; i < 3000 && !e.done; i++) e.stepOnce()
  return e
}

it('stays finished when a root is added after every attractor is reached, as it has nothing to grow toward', () => {
  const e = grown()
  expect(e.done).toBe('reached')
  e.addRoot(80, 150)
  expect(e.done).toBe('reached')
  expect(e.stepOnce()).toBeNull()
})

it('carries on from a new root while attractors are left', () => {
  const e = grown()
  e.done = 'stalled'
  e.addRoot(80, 150)
  expect(e.done).toBeNull()
})
