import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core'

// The viewer needs a layout engine (browser suite); here it is a marker, so only the loading rule is tested.
rs.mock('../../../src/presentation/features/viewer/BpmnViewer', () => ({ default: ({ xml }: { xml: string }) => <div data-testid="viewer">{xml}</div> }))

import StarterThumbnail from '../../../src/presentation/features/starters/StarterThumbnail'

type Callback = (entries: { isIntersecting: boolean }[]) => void
let callback: Callback | undefined
let disconnected = 0

beforeEach(() => {
  callback = undefined
  disconnected = 0
})
afterEach(() => {
  cleanup()
  rs.unstubAllGlobals()
})

describe('StarterThumbnail', () => {
  it('loads the viewer at once when the browser has no IntersectionObserver', async () => {
    rs.stubGlobal('IntersectionObserver', undefined)
    render(<StarterThumbnail xml="<a/>" />)
    expect(await screen.findByTestId('viewer')).toHaveTextContent('<a/>')
  })

  it('waits until the card is on screen, then loads the viewer and stops watching', async () => {
    rs.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: Callback) {
          callback = cb
        }
        observe() {}
        disconnect() {
          disconnected += 1
        }
      },
    )
    render(<StarterThumbnail xml="<b/>" />)
    expect(screen.queryByTestId('viewer')).not.toBeInTheDocument()
    await act(async () => callback?.([{ isIntersecting: false }]))
    expect(screen.queryByTestId('viewer')).not.toBeInTheDocument()
    await act(async () => callback?.([{ isIntersecting: true }]))
    expect(await screen.findByTestId('viewer')).toBeInTheDocument()
    expect(disconnected).toBeGreaterThan(0)
  })
})
