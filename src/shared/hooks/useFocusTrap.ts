import { useEffect, type RefObject } from 'react'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Keyboard use of a dialog (LLD §14): focus moves into it when it opens, Tab and Shift+Tab stay inside, Escape closes it,
 * and focus goes back to what had it before when it closes.
 */
export function useFocusTrap(ref: RefObject<HTMLElement | null>, onClose: () => void): void {
  useEffect(() => {
    const root = ref.current
    if (!root) return
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const focusables = () => [...root.querySelectorAll<HTMLElement>(FOCUSABLE)]
    ;(focusables()[0] ?? root).focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
        return
      }
      if (event.key !== 'Tab') return
      // Tab is done here, not left to the browser: Safari's Tab skips buttons and can leave the page for its own toolbar, and
      // neither is visible to the page. Moving focus ourselves keeps it in the dialog, in document order, in every browser.
      const items = focusables()
      event.preventDefault()
      if (items.length === 0) return
      const at = items.indexOf(document.activeElement as HTMLElement)
      const next = event.shiftKey ? (at <= 0 ? items.length - 1 : at - 1) : at === items.length - 1 || at < 0 ? 0 : at + 1
      items[next]!.focus()
    }
    // Safari's Tab skips buttons by default, so focus can leave without ever reaching the last element above: whatever takes
    // focus outside the dialog while it is open is sent back into it.
    const onFocusIn = (event: FocusEvent) => {
      if (event.target instanceof Node && !root.contains(event.target)) (focusables()[0] ?? root).focus()
    }
    root.addEventListener('keydown', onKey)
    document.addEventListener('focusin', onFocusIn)
    return () => {
      root.removeEventListener('keydown', onKey)
      document.removeEventListener('focusin', onFocusIn)
      before?.focus()
    }
    // The handlers read the latest onClose through the closure of the render that opened the dialog; a dialog is closed
    // by its owner removing it, so re-running on every onClose change would move focus around while the user types.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref])
}
