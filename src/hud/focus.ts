import { useEffect, type RefObject } from 'react'

/** A panel takes the focus as it opens, and gives it back to wherever it was as it shuts */
export function useFocus(box: RefObject<HTMLElement>, open: unknown) {
  useEffect(() => {
    if (!open) return
    const before = document.activeElement
    box.current?.focus({ preventScroll: true })
    return () => {
      // only if nothing else has taken it meanwhile
      requestAnimationFrame(() => { if (before instanceof HTMLElement && before.isConnected && document.activeElement === document.body) before.focus({ preventScroll: true }) })
    }
  }, [open])
}
