// D1 against a fake Definition Service (LLD §7.1, §14): the server-paged list with its filters in the URL, the derived
// status chip and "Needs attention" chip, and the New workflow dialog with each answer the service can give.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, rs } from '@rstest/core'
import App from '../../src/App'
import { startPlatform } from '../fixtures/platform'
import { fakeDefinition, published, STARTER, wire } from '../fixtures/fakeDefinition'

function Where() {
  const location = useLocation()
  return <output data-testid="where">{location.pathname + location.search}</output>
}

function renderAt(path = '/t/demo/workflows') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Where />
      <Routes>
        <Route path="/t/:slug/workflows/*" element={<App />} />
      </Routes>
    </MemoryRouter>,
  )
}
const where = () => screen.getByTestId('where').textContent

afterEach(() => {
  rs.unstubAllGlobals()
  cleanup()
})

const many = (count: number) => Array.from({ length: count }, (_, i) => wire(i + 1))

describe('D1 workflow list', () => {
  it('opens the studio from the site root, with no workspace in the URL', async () => {
    fakeDefinition(many(1))
    render(<App />)
    expect(await screen.findByRole('heading', { name: /Workflows\s+All workflows/ })).toBeInTheDocument()
    expect(await screen.findByText('Workflow 1')).toBeInTheDocument()
  })

  it('lists what the service returns, one page at a time, with the page in the URL', async () => {
    const server = fakeDefinition(many(25))
    renderAt()
    expect(await screen.findByText('Workflow 1')).toBeInTheDocument()
    expect(screen.queryByText('Workflow 21')).not.toBeInTheDocument()
    expect(screen.getByText('25 workflows')).toBeInTheDocument()
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Workflow 21')).toBeInTheDocument()
    expect(where()).toContain('page=2')
    expect(server.callsTo('GET', '/api/v1/workflows').some((c) => c.query.get('page') === '2' && c.query.get('limit') === '20')).toBe(true)
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
  })

  it('shows only the columns the list returns and the derived status of each row', async () => {
    fakeDefinition([published(1, { active_version_number: 3, has_draft: true }), wire(2, { has_draft: true }), wire(3)])
    renderAt()
    await screen.findByText('Published v3')
    const rows = screen.getAllByRole('row')
    expect(within(rows[1]!).getByText('Published v3')).toBeInTheDocument()
    expect(within(rows[1]!).getByText('Draft in progress')).toBeInTheDocument()
    expect(within(rows[2]!).getByText('Draft')).toBeInTheDocument()
    expect(within(rows[3]!).getByText('Archived')).toBeInTheDocument()
    for (const gone of ['Validity', 'Stage binding', 'Published by']) expect(screen.queryByText(gone)).not.toBeInTheDocument()
  })

  it('sends each filter to the service, keeps it in the URL, and starts again from page 1', async () => {
    const server = fakeDefinition([...many(25).map((w, i) => (i % 2 ? w : published(i + 1)))])
    renderAt('/t/demo/workflows?page=2')
    await screen.findByText('Workflow 21')
    // The filters are in a drawer: hidden until the Filters button opens it.
    expect(screen.queryByLabelText('Status')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'active' } })
    await waitFor(() => expect(where()).toContain('status=active'))
    expect(where()).not.toContain('page=')
    fireEvent.change(screen.getByLabelText('Draft'), { target: { value: 'no' } })
    await waitFor(() => expect(where()).toContain('draft=no'))
    const last = server.callsTo('GET', '/api/v1/workflows').at(-1)!
    expect(last.query.get('status')).toBe('active')
    expect(last.query.get('has_draft')).toBe('false')
  })

  it('opens the filters in a drawer, counts the active ones, clears them and closes on Escape or the scrim', async () => {
    fakeDefinition([wire(1, { name: 'Tender review' })])
    renderAt('/t/demo/workflows?status=active&draft=no')
    const trigger = await screen.findByRole('button', { name: /^Filters/ })
    expect(trigger).toHaveTextContent('2')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.click(trigger)
    const drawer = screen.getByRole('dialog', { name: 'Filters' })
    expect(within(drawer).getByLabelText('Status')).toHaveValue('active')
    fireEvent.click(within(drawer).getByRole('button', { name: 'Clear' }))
    await waitFor(() => expect(where()).not.toContain('status='))
    expect(where()).not.toContain('draft=')
    fireEvent.keyDown(drawer, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
    // The scrim is the first of the two "Close filters" buttons (the other is the X in the drawer's header).
    fireEvent.click(screen.getAllByRole('button', { name: 'Close filters', hidden: true })[0]!)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('searches 300 ms after the last key, by name, on the server', async () => {
    const server = fakeDefinition([wire(1, { name: 'Tender review' }), wire(2, { name: 'Payroll close' })])
    renderAt()
    await screen.findByText('Tender review')
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'pay' } })
    expect(server.callsTo('GET', '/api/v1/workflows').some((c) => c.query.get('search') === 'pay')).toBe(false)
    await waitFor(() => expect(screen.queryByText('Tender review')).not.toBeInTheDocument())
    expect(screen.getByText('Payroll close')).toBeInTheDocument()
    expect(where()).toContain('q=pay')
    expect(server.callsTo('GET', '/api/v1/workflows').some((c) => c.query.get('search') === 'pay')).toBe(true)
  })

  it('counts the workflows that need attention and filters to them', async () => {
    const server = fakeDefinition([published(1, { invalid: true }), published(2), published(3, { invalid: true })])
    renderAt()
    const chip = await screen.findByRole('button', { name: 'Needs attention (2)' })
    fireEvent.click(chip)
    await waitFor(() => expect(screen.queryByText('Workflow 2')).not.toBeInTheDocument())
    expect(screen.getByText('Workflow 1')).toBeInTheDocument()
    expect(where()).toContain('attention=1')
    expect(server.callsTo('GET', '/api/v1/workflows').some((c) => c.query.get('is_valid') === 'false' && c.query.get('limit') === '1')).toBe(true)
  })

  it('reads the filters from the URL it was opened with', async () => {
    const server = fakeDefinition(many(3))
    renderAt('/t/demo/workflows?q=Workflow%202&status=archived&draft=no&junk=1&page=zero')
    await screen.findByText('Workflow 2')
    const first = server.callsTo('GET', '/api/v1/workflows')[0]!
    expect(first.query.get('search')).toBe('Workflow 2')
    expect(first.query.get('status')).toBe('archived')
    expect(first.query.get('page')).toBe('1')
  })

  it('says so when there is nothing, and when nothing matches', async () => {
    fakeDefinition([])
    renderAt()
    expect(await screen.findByText('No workflows yet — start from a starter')).toBeInTheDocument()
    cleanup()
    fakeDefinition(many(2))
    renderAt('/t/demo/workflows?q=zzz')
    expect(await screen.findByText('No workflows match these filters')).toBeInTheDocument()
  })

  it('shows a load failure with Retry that asks again', async () => {
    const server = fakeDefinition(many(2))
    server.failNext(500, 'INTERNAL_ERROR')
    renderAt()
    expect(await screen.findByText('The workflows could not be loaded.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('Workflow 1')).toBeInTheDocument()
  })

  it('lets a reader look and keeps them from creating', async () => {
    startPlatform(['read:workflows'])
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    fakeDefinition(many(2))
    renderAt()
    await screen.findByText('Workflow 1')
    expect(screen.getByRole('button', { name: 'New workflow' })).toBeDisabled()
    expect(screen.getByText('You can look at workflows but not create them.')).toBeInTheDocument()
  })

  it('does not widen access with update:tender', async () => {
    startPlatform(['read:tender', 'update:tender'])
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    fakeDefinition(many(1))
    renderAt()
    await screen.findByText('Workflow 1')
    expect(screen.getByRole('button', { name: 'New workflow' })).toBeDisabled()
  })
})

const open = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'New workflow' }))
  return screen.findByRole('dialog', { name: 'New workflow' })
}

describe('D1 New workflow dialog', () => {
  it('creates a blank workflow: the key follows the name, one keyed POST, then the editor', async () => {
    const server = fakeDefinition(many(1))
    renderAt()
    await open()
    fireEvent.change(screen.getByLabelText('Workflow name'), { target: { value: 'Nightly close' } })
    expect(screen.getByLabelText('Key')).toHaveValue('nightly-close')
    fireEvent.click(screen.getByRole('button', { name: 'Create workflow' }))
    await waitFor(() => expect(where()).toMatch(/\/t\/demo\/workflows\/[0-9a-f-]+\/edit$/))
    const post = server.callsTo('POST', '/api/v1/workflows')
    expect(post).toHaveLength(1)
    expect(post[0]!.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/)
    const body = post[0]!.body as { key: string; name: string; bpmn_xml: string }
    expect(body).toMatchObject({ key: 'nightly-close', name: 'Nightly close' })
    expect(body.bpmn_xml).toContain('xmlns:zeebe="http://camunda.org/schema/zeebe/1.0"')
    expect(body.bpmn_xml).toContain('isExecutable="true"')
  })

  it('checks the limits first: nothing is sent for an empty name or a key that is too long', async () => {
    const server = fakeDefinition(many(1))
    renderAt()
    await open()
    fireEvent.click(screen.getByRole('button', { name: 'Create workflow' }))
    expect(await screen.findAllByText('This is required.')).not.toHaveLength(0)
    fireEvent.change(screen.getByLabelText('Workflow name'), { target: { value: 'Ok' } })
    fireEvent.change(screen.getByLabelText('Key'), { target: { value: 'k'.repeat(256) } })
    fireEvent.click(screen.getByRole('button', { name: 'Create workflow' }))
    expect(await screen.findByText('This is too long.')).toBeInTheDocument()
    expect(server.callsTo('POST', '/api/v1/workflows')).toHaveLength(0)
  })

  it('shows a taken key on the key field, and a changed form is a new intent with a new Idempotency-Key', async () => {
    const server = fakeDefinition(many(1))
    renderAt()
    await open()
    fireEvent.change(screen.getByLabelText('Workflow name'), { target: { value: 'Workflow 1' } })
    fireEvent.change(screen.getByLabelText('Key'), { target: { value: 'workflow-1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create workflow' }))
    expect(await screen.findByText('That key is taken.')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Key'), { target: { value: 'workflow-one' } })
    expect(screen.queryByText('That key is taken.')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Create workflow' }))
    await waitFor(() => expect(where()).toMatch(/\/edit$/))
    const keys = server.callsTo('POST', '/api/v1/workflows').map((c) => c.idempotencyKey)
    expect(keys).toHaveLength(2)
    expect(keys[0]).not.toBe(keys[1])
  })

  it('lists the problems of a refused diagram, with friendly text for a known code and the service\'s words for the rest', async () => {
    const server = fakeDefinition(many(1))
    renderAt()
    await open()
    fireEvent.click(screen.getByLabelText('A BPMN file'))
    fireEvent.change(screen.getByLabelText('Workflow name'), { target: { value: 'Upload' } })
    const file = new File(['<bpmn:definitions>BAD</bpmn:definitions>'], 'bad.bpmn', { type: 'text/xml' })
    fireEvent.change(screen.getByLabelText('BPMN file'), { target: { files: [file] } })
    await waitFor(() => expect(screen.getByLabelText('Workflow name')).toHaveValue('Upload'))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create workflow' }))
    const alert = await screen.findByText('The diagram has problems:')
    const list = alert.parentElement!
    expect(within(list).getByText('Task_1: Put this step in a department lane')).toBeInTheDocument()
    expect(within(list).getByText('something the service says')).toBeInTheDocument()
    expect(within(screen.getByRole('dialog')).getByText('The diagram has problems:')).toBeInTheDocument()
    expect(server.callsTo('POST', '/api/v1/workflows')).toHaveLength(1)
  })

  it('refuses a file over 10 MB without sending it', async () => {
    const server = fakeDefinition(many(1))
    renderAt()
    await open()
    fireEvent.click(screen.getByLabelText('A BPMN file'))
    fireEvent.change(screen.getByLabelText('Workflow name'), { target: { value: 'Big' } })
    const file = new File(['<bpmn:definitions/>'], 'big.bpmn')
    Object.defineProperty(file, 'size', { value: 11 * 1024 * 1024 })
    fireEvent.change(screen.getByLabelText('BPMN file'), { target: { files: [file] } })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create workflow' }))
    expect(await screen.findByText('Diagrams are limited to 10 MB.')).toBeInTheDocument()
    expect(server.callsTo('POST', '/api/v1/workflows')).toHaveLength(0)
  })

  it('creates from a starter, sending the starter\'s diagram', async () => {
    const server = fakeDefinition(many(1))
    renderAt()
    await open()
    fireEvent.click(screen.getByLabelText('A starter'))
    await screen.findByRole('option', { name: 'Purchase request' })
    fireEvent.change(screen.getByLabelText('Starter'), { target: { value: STARTER.id } })
    fireEvent.change(screen.getByLabelText('Workflow name'), { target: { value: 'From starter' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create workflow' }))
    await waitFor(() => expect(where()).toMatch(/\/edit$/))
    expect((server.callsTo('POST', '/api/v1/workflows')[0]!.body as { bpmn_xml: string }).bpmn_xml).toBe(STARTER.bpmn_xml)
  })

  it('opens at /new?starter=<id> with that starter chosen, and closing returns to the list', async () => {
    fakeDefinition(many(1))
    renderAt(`/t/demo/workflows/new?starter=${STARTER.id}`)
    const dialog = await screen.findByRole('dialog', { name: 'New workflow' })
    expect(within(dialog).getByLabelText('A starter')).toBeChecked()
    await waitFor(() => expect(within(dialog).getByLabelText('Starter')).toHaveValue(STARTER.id))
    fireEvent.keyDown(dialog, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(where()).toBe('/t/demo/workflows')
  })

  it('shows the plan limit as a prompt with the numbers the service sent', async () => {
    const server = fakeDefinition(many(1))
    renderAt()
    await open()
    fireEvent.change(screen.getByLabelText('Workflow name'), { target: { value: 'One too many' } })
    server.failNext(403, 'PLAN_QUOTA_EXCEEDED', { plan_code: 'starter', limit: 5, current_count: 5 })
    fireEvent.click(screen.getByRole('button', { name: 'Create workflow' }))
    expect(await screen.findByText('Your plan allows 5 workflows (5 in use).')).toBeInTheDocument()
    expect(screen.getByText('Reference: trace-1')).toBeInTheDocument()
    // Without read:billing the prompt names who can change the plan, and offers no link (commercial spec §9.4).
    expect(screen.getByText('Ask your workspace admin to change the plan.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'View plans and billing' })).not.toBeInTheDocument()
  })

  it('says a read-only workspace is read-only, not "forbidden", and reads the code in any letter case', async () => {
    const server = fakeDefinition(many(1))
    renderAt()
    await open()
    fireEvent.change(screen.getByLabelText('Workflow name'), { target: { value: 'Frozen' } })
    server.failNext(403, 'deny_tenant_read_only')
    fireEvent.click(screen.getByRole('button', { name: 'Create workflow' }))
    expect(await screen.findByText(/workspace is read-only/)).toBeInTheDocument()
    expect(screen.queryByText('Only administrators can create workflows.')).not.toBeInTheDocument()
  })

  it('says the request is still being processed on an idempotency answer, and keeps the form for another look', async () => {
    const server = fakeDefinition(many(1))
    renderAt()
    await open()
    fireEvent.change(screen.getByLabelText('Workflow name'), { target: { value: 'Twice' } })
    server.failNext(409, 'IDEMPOTENCY_REQUEST_IN_PROGRESS')
    fireEvent.click(screen.getByRole('button', { name: 'Create workflow' }))
    expect(await screen.findByText(/already being processed/)).toBeInTheDocument()
  })

  it('says nothing was saved after a 500', async () => {
    const server = fakeDefinition(many(1))
    renderAt()
    await open()
    fireEvent.change(screen.getByLabelText('Workflow name'), { target: { value: 'Unlucky' } })
    server.failNext(500, 'INTERNAL_ERROR')
    fireEvent.click(screen.getByRole('button', { name: 'Create workflow' }))
    expect(await screen.findByText('The workflow could not be created (INTERNAL_ERROR).')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Create workflow' })).toBeEnabled()
  })

  it('keeps the keyboard inside the dialog, closes on Escape, and returns focus to the button', async () => {
    fakeDefinition(many(1))
    renderAt()
    const button = await screen.findByRole('button', { name: 'New workflow' })
    button.focus()
    fireEvent.click(button)
    const dialog = await screen.findByRole('dialog', { name: 'New workflow' })
    expect(dialog.contains(document.activeElement)).toBe(true)
    const cancel = within(dialog).getByRole('button', { name: 'Cancel' })
    const submit = within(dialog).getByRole('button', { name: 'Create workflow' })
    submit.focus()
    fireEvent.keyDown(dialog, { key: 'Tab' })
    expect(dialog.contains(document.activeElement)).toBe(true)
    cancel.focus()
    fireEvent.keyDown(dialog, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(document.activeElement).toBe(button)
  })
})
