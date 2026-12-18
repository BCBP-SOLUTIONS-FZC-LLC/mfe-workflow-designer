// D5 against a fake Definition Service (LLD §7.7, spec D5): cards by category with their scope, paging and filters in the URL,
// "Use" into New workflow, upload with the service's refusals, delete of a workspace's own starter only, and who may do what.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, rs } from '@rstest/core'
import App from '../../src/App'
import { currentPlatform, startPlatform } from '../fixtures/platform'
import { fakeDefinition, published, STARTER } from '../fixtures/fakeDefinition'

function Where() {
  const location = useLocation()
  return <output data-testid="where">{location.pathname + location.search}</output>
}
const where = () => screen.getByTestId('where').textContent

function renderAt(path = '/t/demo/workflows/starters') {
  const { Wrapper } = currentPlatform()
  render(
    <Wrapper>
      <MemoryRouter initialEntries={[path]}>
        <Where />
        <Routes>
          <Route path="/t/demo/workflows/*" element={<App />} />
        </Routes>
      </MemoryRouter>
    </Wrapper>,
  )
}

const starter = (n: number, over: Record<string, unknown> = {}) => ({ ...STARTER, id: `s-${String(n).padStart(2, '0')}`, name: `Starter ${n}`, category: 'procurement', description: `About ${n}`, scope: 'tenant', ...over })
const SEED = [starter(1, { name: 'Purchase request' }), starter(2, { name: 'Review kit', category: 'review' }), starter(3, { name: 'Platform kickoff', scope: 'global' }), starter(4, { name: 'Loose end', category: '' })]
const W = [published(1)]

afterEach(() => {
  rs.unstubAllGlobals()
  cleanup()
})

async function asReader() {
  startPlatform(['read:workflows'])
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

describe('D5 gallery', () => {
  it('shows cards by category, with the platform\'s marked, and a text for every card', async () => {
    fakeDefinition(W, SEED)
    renderAt()
    expect(await screen.findByRole('article', { name: 'Purchase request' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'procurement' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'review' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'No category' })).toBeInTheDocument()
    expect(within(screen.getByRole('article', { name: 'Platform kickoff' })).getByText('Platform')).toBeInTheDocument()
    expect(within(screen.getByRole('article', { name: 'Purchase request' })).getByText('Your workspace')).toBeInTheDocument()
    expect(screen.getByText('About 1')).toBeInTheDocument()
  })

  it('pages the cards and keeps the page in the URL', async () => {
    const server = fakeDefinition(W, Array.from({ length: 14 }, (_, i) => starter(i + 1)))
    renderAt()
    await screen.findByText('Page 1 of 2')
    expect(screen.getAllByRole('article')).toHaveLength(12)
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    await screen.findByText('Page 2 of 2')
    expect(where()).toContain('page=2')
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(2))
    expect(server.callsTo('GET', '/api/v1/starters').some((c) => c.query.get('page') === '2' && c.query.get('limit') === '12')).toBe(true)
  })

  it('searches and filters by category on the server after a pause in typing', async () => {
    const server = fakeDefinition(W, SEED)
    renderAt()
    await screen.findByRole('article', { name: 'Purchase request' })
    // The search and the category are in the Filters drawer.
    expect(screen.queryByLabelText('Search')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'kit' } })
    await waitFor(() => expect(screen.queryByRole('article', { name: 'Purchase request' })).not.toBeInTheDocument())
    expect(screen.getByRole('article', { name: 'Review kit' })).toBeInTheDocument()
    expect(where()).toContain('q=kit')
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'procurement' } })
    await waitFor(() => expect(where()).toContain('category=procurement'))
    // The URL changes first; the request for it follows, so wait for it instead of reading the last call at once.
    await waitFor(() => expect(server.callsTo('GET', '/api/v1/starters').at(-1)!.query.get('category')).toBe('procurement'))
  })

  it('says what is missing: no starters, nothing that matches, a failure with Retry', async () => {
    fakeDefinition(W, [])
    renderAt()
    expect(await screen.findByText(/There are no starters yet/)).toBeInTheDocument()
    cleanup()
    fakeDefinition(W, SEED)
    renderAt('/t/demo/workflows/starters?q=zzz')
    expect(await screen.findByText('No starters match these filters.')).toBeInTheDocument()
    cleanup()
    const server = fakeDefinition(W, SEED)
    server.failNext(500, 'INTERNAL_ERROR')
    renderAt()
    expect(await screen.findByText('The starters could not be loaded.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByRole('article', { name: 'Purchase request' })).toBeInTheDocument()
  })
})

describe('D5 use', () => {
  it('opens New workflow with that starter chosen', async () => {
    fakeDefinition(W, SEED)
    renderAt()
    fireEvent.click(await screen.findByRole('link', { name: 'Use this starter: Review kit' }))
    expect(where()).toBe('/t/demo/workflows/new?starter=s-02')
    const dialog = await screen.findByRole('dialog', { name: 'New workflow' })
    await waitFor(() => expect(within(dialog).getByLabelText('Starter')).toHaveValue('s-02'))
  })
})

describe('D5 upload', () => {
  async function open() {
    fireEvent.click(await screen.findByRole('button', { name: 'Upload a starter' }))
    return screen.findByRole('dialog', { name: 'Upload a starter' })
  }
  const choose = async (dialog: HTMLElement, text: string, size?: number) => {
    const file = new File([text], 'kit.bpmn', { type: 'text/xml' })
    if (size) Object.defineProperty(file, 'size', { value: size })
    fireEvent.change(within(dialog).getByLabelText('BPMN file'), { target: { files: [file] } })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
  }

  it('uploads with a name, category and description, sends one keyed call, and the card appears', async () => {
    const server = fakeDefinition(W, SEED)
    renderAt()
    const dialog = await open()
    fireEvent.change(within(dialog).getByLabelText('Starter name'), { target: { value: 'Onboarding' } })
    fireEvent.change(within(dialog).getByLabelText('Category'), { target: { value: 'hr' } })
    fireEvent.change(within(dialog).getByLabelText('Description'), { target: { value: 'New starters' } })
    await choose(dialog, '<bpmn:definitions/>')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Upload starter' }))
    expect(await screen.findByText('Uploaded the starter Onboarding.')).toBeInTheDocument()
    const post = server.callsTo('POST', '/api/v1/starters')
    expect(post).toHaveLength(1)
    expect(post[0]!.body).toEqual({ name: 'Onboarding', bpmn_xml: '<bpmn:definitions/>', category: 'hr', description: 'New starters' })
    expect(post[0]!.idempotencyKey).toBeTruthy()
    expect(await screen.findByRole('article', { name: 'Onboarding' })).toBeInTheDocument()
  })

  it('checks the limits first: nothing is sent without a name or a file, over 10 MB, or with a category over 64', async () => {
    const server = fakeDefinition(W, SEED)
    renderAt()
    const dialog = await open()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Upload starter' }))
    expect((await within(dialog).findAllByText('This is required.')).length).toBe(2)
    fireEvent.change(within(dialog).getByLabelText('Starter name'), { target: { value: 'Big' } })
    fireEvent.change(within(dialog).getByLabelText('Category'), { target: { value: 'c'.repeat(65) } })
    await choose(dialog, '<bpmn:definitions/>', 11 * 1024 * 1024)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Upload starter' }))
    expect(await within(dialog).findByText('Diagrams are limited to 10 MB.')).toBeInTheDocument()
    expect(within(dialog).getByText('This is too long.')).toBeInTheDocument()
    expect(server.callsTo('POST', '/api/v1/starters')).toHaveLength(0)
  })

  it('lists the problems of a refused diagram, and says a damaged file is damaged', async () => {
    const server = fakeDefinition(W, SEED)
    renderAt()
    const dialog = await open()
    fireEvent.change(within(dialog).getByLabelText('Starter name'), { target: { value: 'Broken' } })
    await choose(dialog, '<bpmn:definitions>BAD</bpmn:definitions>')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Upload starter' }))
    expect(await within(dialog).findByText('Task_1: Put this step in a department lane')).toBeInTheDocument()
    await choose(dialog, '<DAMAGED/>')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Upload starter' }))
    expect(await within(dialog).findByText("This file isn't a valid BPMN diagram.")).toBeInTheDocument()
    const keys = server.callsTo('POST', '/api/v1/starters').map((c) => c.idempotencyKey)
    expect(keys).toHaveLength(2)
    expect(keys[0]).not.toBe(keys[1])
  })
})

describe('D5 delete', () => {
  it('deletes a workspace\'s own starter after a confirm, and offers no delete on the platform\'s', async () => {
    const server = fakeDefinition(W, SEED)
    renderAt()
    await screen.findByRole('article', { name: 'Purchase request' })
    expect(screen.queryByRole('button', { name: 'Delete Platform kickoff' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Delete Purchase request' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete Purchase request?' })
    expect(within(dialog).getByText('The starter is deleted for good. Workflows made from it are not affected.')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Deleted the starter Purchase request.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('article', { name: 'Purchase request' })).not.toBeInTheDocument())
    expect(server.callsTo('DELETE', '/api/v1/starters/s-01')).toHaveLength(1)
  })

  it('does nothing when the confirm is cancelled, and says why when the service refuses', async () => {
    const server = fakeDefinition(W, SEED)
    renderAt()
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Purchase request' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }))
    expect(server.callsTo('DELETE', '/api/v1/starters/s-01')).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Delete Purchase request' }))
    const dialog = await screen.findByRole('dialog')
    for (let attempt = 0; attempt < 3; attempt += 1) server.failNext(503, 'UPSTREAM_UNAVAILABLE')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    expect(await within(dialog).findByText('Nothing was changed. Try again.')).toBeInTheDocument()
    expect(screen.getByRole('article', { name: 'Purchase request' })).toBeInTheDocument()
  })
})

describe('D5 who may do what', () => {
  it('lets a reader look and nothing else', async () => {
    await asReader()
    fakeDefinition(W, SEED)
    renderAt()
    await screen.findByRole('article', { name: 'Purchase request' })
    expect(screen.getByRole('button', { name: 'Upload a starter' })).toBeDisabled()
    expect(screen.queryByRole('link', { name: /Use this starter/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Delete / })).not.toBeInTheDocument()
  })
})
