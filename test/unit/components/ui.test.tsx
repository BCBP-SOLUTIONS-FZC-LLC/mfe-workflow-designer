import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from '@rstest/core'
import { Panel, statusTone } from '../../../src/presentation/components/ui'

afterEach(cleanup)

describe('statusTone', () => {
  it.each([
    ['published', 'green'],
    ['valid', 'green'],
    ['archived', 'neutral'],
    ['invalid', 'red'],
    ['draft', 'amber'],
    ['anything-else', 'blue'],
  ])('%s is %s', (status, tone) => {
    expect(statusTone(status)).toBe(tone)
  })
})

describe('Panel', () => {
  it('shows a title and actions, and the extra class', () => {
    render(
      <Panel title="Versions" actions={<button type="button">Add</button>} className="extra">
        body
      </Panel>,
    )
    expect(screen.getByRole('heading', { name: 'Versions' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument()
    expect(screen.getByText('body').closest('section')?.className).toContain('extra')
  })
  it('draws no header without a title or actions, and no heading for actions alone', () => {
    const { rerender } = render(<Panel>plain</Panel>)
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
    rerender(<Panel actions={<button type="button">Only</button>}>plain</Panel>)
    expect(screen.queryByRole('heading')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Only' })).toBeInTheDocument()
  })
})
