// A dialog keeps keyboard focus inside it (LLD §14): Tab and Shift+Tab wrap at its ends, Escape closes it, focus returns to
// the opener, and focus that lands outside it (Safari's Tab skips buttons, so it can) is sent back in.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it } from '@rstest/core'
import { Dialog } from '../../../src/presentation/components/ui'

function Host() {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>opener</button>
      <button type="button">outside</button>
      {open ? (
        <Dialog title="Dialog" onClose={() => setOpen(false)}>
          <input aria-label="first" />
          <button type="button">last</button>
        </Dialog>
      ) : null}
    </div>
  )
}

afterEach(() => cleanup())

describe('Dialog focus', () => {
  it('moves focus in, wraps Tab at both ends, and closes on Escape with focus back on the opener', () => {
    render(<Host />)
    const opener = screen.getByRole('button', { name: 'opener' })
    opener.focus()
    fireEvent.click(opener)
    const dialog = screen.getByRole('dialog')
    expect(document.activeElement).toBe(screen.getByLabelText('first'))
    // Tab is done by the dialog, in document order, wrapping at both ends.
    fireEvent.keyDown(dialog, { key: 'Tab' })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'last' }))
    fireEvent.keyDown(dialog, { key: 'Tab' })
    expect(document.activeElement).toBe(screen.getByLabelText('first'))
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'last' }))
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(document.activeElement).toBe(opener)
  })

  it('sends focus back in when something outside the dialog takes it', () => {
    render(<Host />)
    fireEvent.click(screen.getByRole('button', { name: 'opener' }))
    screen.getByRole('button', { name: 'outside' }).focus()
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true)
  })

  it('makes the rest of the page inert while it is open, and gives it back when it closes', () => {
    render(<Host />)
    const page = screen.getByRole('button', { name: 'outside' }).parentElement!.parentElement!
    expect(page.hasAttribute('inert')).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'opener' }))
    expect(page.hasAttribute('inert')).toBe(true)
    expect(screen.getByRole('dialog').closest('[inert]')).toBeNull()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(page.hasAttribute('inert')).toBe(false)
  })

  it('stops guarding once the dialog is closed', () => {
    render(<Host />)
    fireEvent.click(screen.getByRole('button', { name: 'opener' }))
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    const outside = screen.getByRole('button', { name: 'outside' })
    outside.focus()
    expect(document.activeElement).toBe(outside)
  })
})
