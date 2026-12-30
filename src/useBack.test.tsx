// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useBack } from './useBack'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('Back', () => {
  let push: ReturnType<typeof vi.spyOn>, back: ReturnType<typeof vi.spyOn>
  beforeEach(() => {
    vi.useFakeTimers()
    push = vi.spyOn(window.history, 'pushState').mockImplementation(() => {})
    back = vi.spyOn(window.history, 'back').mockImplementation(() => {})
  })
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })
  const Page = ({ open, close }: { open: boolean; close: () => void }) => { useBack(open, close); return null }

  it('closes what’s open, and takes its entry out when it closes another way', () => {
    const close = vi.fn(), root = createRoot(document.createElement('div'))
    const show = (open: boolean) => act(() => root.render(createElement(Page, { open, close })))
    show(false)
    expect(push).not.toHaveBeenCalled()
    show(true)
    expect(push).toHaveBeenCalledTimes(1)
    act(() => { window.dispatchEvent(new Event('popstate')) })
    expect(close).toHaveBeenCalledTimes(1)
    show(false)
    vi.runAllTimers()
    expect(back).not.toHaveBeenCalled()
    // Closed with its own button: the entry goes, so the next Back leaves the page as it should.
    show(true); show(false)
    vi.runAllTimers()
    expect(back).toHaveBeenCalledTimes(1)
    act(() => root.unmount())
  })
})
