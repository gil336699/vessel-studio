import { useEffect, useRef } from 'react'

// The browser's Back closes what's open over the page, a dialog for example, rather than leaving the page. Opening
// adds a history entry for Back to use up; closing any other way takes it out again.
let leaving: number | undefined
export function useBack(open: boolean, close: () => void) {
  const latest = useRef(close)
  useEffect(() => { latest.current = close }, [close])
  useEffect(() => {
    if (!open) return
    // One dialog that closes as the next opens keeps the entry.
    if (leaving !== undefined) { window.clearTimeout(leaving); leaving = undefined }
    else window.history.pushState({ open: true }, '')
    let used = false
    const back = () => { used = true; latest.current() }
    window.addEventListener('popstate', back)
    return () => {
      window.removeEventListener('popstate', back)
      if (!used) leaving = window.setTimeout(() => { leaving = undefined; window.history.back() }, 0)
    }
  }, [open])
}
