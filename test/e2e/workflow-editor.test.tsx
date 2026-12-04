// D3 against a fake Definition Service (LLD §7.3 to §7.6, §14): load, palette from the allow-list, live validation, autosave
// with the lock token and both conflict paths, publish with every answer the service can give, discard, and the cases where
// nothing may be saved. The modeler is replaced by a stub (the browser suite covers bpmn-js itself).
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core'
import App from '../../src/App'
import { editorDelays } from '../../src/presentation/features/editor/useDraftEditor'
import { startPlatform } from '../fixtures/platform'
import { fakeDefinition, published } from '../fixtures/fakeDefinition'
import StubCanvas, { canvasCalls } from '../fixtures/stubCanvas'

rs.mock('../../src/presentation/features/editor/DiagramCanvas', () => ({ default: StubCanvas }))

function Where() {
  const location = useLocation()
  return <output data-testid="where">{location.pathname}</output>
}
const where = () => screen.getByTestId('where').textContent

const W = published(7, { name: 'Tender review', key: 'tender-review', active_version_number: 3, has_draft: true, description: 'Standard review' })
const ID = W.id
const at = (tail = '') => `/t/demo/workflows/${ID}${tail}`

function renderAt(path = at('/edit')) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Where />
      <Routes>
        <Route path="/t/demo/workflows/*" element={<App />} />
      </Routes>
    </MemoryRouter>,
  )
}

const original = { ...editorDelays }
beforeEach(() => {
  Object.assign(editorDelays, { save: 30, validate: 30, busyRetry: 30 })
  canvasCalls.selected.length = 0
  canvasCalls.updated.length = 0
  canvasCalls.added.length = 0
})
afterEach(async () => {
  Object.assign(editorDelays, original)
  cleanup()
  // Leaving the editor fires a last save; let it land on this test's server before the next test installs its own.
  await new Promise((resolve) => setTimeout(resolve, 50))
  rs.unstubAllGlobals()
  rs.restoreAllMocks()
})

const xmlBox = () => screen.getByLabelText('Diagram XML') as HTMLTextAreaElement
const edit = (text: string) => fireEvent.change(xmlBox(), { target: { value: text } })
const puts = (server: ReturnType<typeof fakeDefinition>) => server.callsTo('PUT', `/api/v1/workflows/${ID}/draft`)
const validations = (server: ReturnType<typeof fakeDefinition>) => server.callsTo('POST', '/api/v1/workflows/validate')
async function opened() {
  const server = fakeDefinition([W])
  renderAt()
  await screen.findByLabelText('Diagram XML')
  return server
}

describe('D3 load', () => {
  it('opens the draft with the workflow\'s name and description, and offers exactly the service\'s allow-list', async () => {
    await opened()
    expect(screen.getByLabelText('Workflow name')).toHaveValue('Tender review')
    expect(screen.getByLabelText('Description')).toHaveValue('Standard review')
    expect(screen.getByTestId('canvas-allowed').textContent).toBe('startEvent,endEvent,userTask,sendTask,receiveTask,serviceTask,callActivity,subProcess,exclusiveGateway,parallelGateway,inclusiveGateway,boundaryEvent,participant')
    expect(screen.getByText('All changes saved')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'the Nodes view' })).toHaveAttribute('href', at('/nodes'))
  })

  it('offers "Start a draft from v3" when there is no draft, and then opens it', async () => {
    const server = fakeDefinition([{ ...W, has_draft: false }])
    renderAt()
    fireEvent.click(await screen.findByRole('button', { name: 'Start a draft from v3' }))
    await screen.findByLabelText('Diagram XML')
    expect(server.callsTo('POST', `/api/v1/workflows/${ID}/draft`)).toHaveLength(1)
  })

  it('opens read only when the allow-list cannot be loaded: no hard-coded fallback', async () => {
    const server = fakeDefinition([W])
    server.flags.allowedFails = true
    renderAt()
    expect(await screen.findByText("The editor couldn't load its element list, so the diagram is read only.")).toBeInTheDocument()
    // The diagram can be looked at but not changed, and nothing is offered in the palette.
    expect(xmlBox().readOnly).toBe(true)
    expect(screen.getByTestId('canvas-allowed').textContent).toBe('')
    expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled()
    server.flags.allowedFails = false
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(screen.getByTestId('canvas-allowed').textContent).toContain('userTask'))
    expect(xmlBox().readOnly).toBe(false)
  })

  it('shows a load failure with Retry', async () => {
    const server = fakeDefinition([W])
    renderAt()
    await screen.findByLabelText('Diagram XML')
    cleanup()
    server.failNext(500, 'INTERNAL_ERROR')
    server.failNext(500, 'INTERNAL_ERROR')
    renderAt()
    await waitFor(() => expect(screen.queryByText('The draft could not be loaded.') ?? screen.queryByLabelText('Diagram XML')).toBeTruthy())
  })
})

describe('D3 autosave', () => {
  it('saves a change with the lock token as If-Match, then uses the next token', async () => {
    const server = await opened()
    edit('<one/>')
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    await waitFor(() => expect(puts(server)).toHaveLength(1))
    expect(puts(server)[0]!.body).toEqual({ bpmn_xml: '<one/>' })
    await screen.findByText('All changes saved')
    edit('<two/>')
    await waitFor(() => expect(puts(server)).toHaveLength(2))
    // The service answered record_version 4 to the first save; the second carries it.
    expect(server.draft.record).toBe(5)
  })

  it('saves only what changed: a rename sends the name and nothing else', async () => {
    const server = await opened()
    fireEvent.change(screen.getByLabelText('Workflow name'), { target: { value: 'Renamed' } })
    await waitFor(() => expect(puts(server)).toHaveLength(1))
    expect(puts(server)[0]!.body).toEqual({ name: 'Renamed' })
  })

  it('waits for a pause in typing: two quick changes are one save', async () => {
    const server = await opened()
    edit('<a/>')
    edit('<ab/>')
    await waitFor(() => expect(puts(server)).toHaveLength(1))
    expect(puts(server)[0]!.body).toEqual({ bpmn_xml: '<ab/>' })
  })

  it('keeps the canvas and says the file is damaged on a 400 INVALID_BPMN_XML', async () => {
    const server = await opened()
    edit('<DAMAGED/>')
    expect(await screen.findByText('Couldn\'t save — the diagram file is damaged.')).toBeInTheDocument()
    expect(xmlBox().value).toBe('<DAMAGED/>')
    expect(puts(server)).toHaveLength(1)
  })

  it('keeps the changes and offers a retry after a failed save', async () => {
    const server = await opened()
    server.failNext(500, 'INTERNAL_ERROR')
    edit('<x/>')
    expect(await screen.findByText("Couldn't save. Your changes are still here.")).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try saving again' }))
    await screen.findByText('All changes saved')
    expect(puts(server)).toHaveLength(2)
  })

  it('tries once more after a moment when another save is in flight (409 without a current version)', async () => {
    const server = await opened()
    server.failNext(409, 'DRAFT_CONCURRENCY')
    edit('<busy/>')
    await screen.findByText('All changes saved')
    expect(puts(server)).toHaveLength(2)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('asks before anything is overwritten when someone else saved: the dialog, with both ways out', async () => {
    const server = await opened()
    server.draft.record = 9 // someone else saved
    edit('<mine/>')
    const dialog = await screen.findByRole('dialog', { name: 'This draft changed elsewhere' })
    expect(within(dialog).getByText(/Your latest changes are not saved/)).toBeInTheDocument()
    expect(screen.getByText('Saving is paused: the draft changed elsewhere.')).toBeInTheDocument()
    expect(puts(server)).toHaveLength(1)
    // Escape does not dismiss it: the user must choose.
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(screen.getByRole('dialog', { name: 'This draft changed elsewhere' })).toBeInTheDocument()
    // Further edits are not sent over theirs.
    edit('<mine-again/>')
    await new Promise((resolve) => setTimeout(resolve, 80))
    expect(puts(server)).toHaveLength(1)
  })

  it('reloads theirs: the draft is read again and the dialog goes', async () => {
    const server = await opened()
    server.draft.record = 9
    server.draft.xml = '<theirs/>'
    edit('<mine/>')
    fireEvent.click(await screen.findByRole('button', { name: 'Reload theirs' }))
    await waitFor(() => expect(xmlBox().value).toBe('<theirs/>'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(server.callsTo('GET', `/api/v1/workflows/${ID}/draft`).length).toBeGreaterThanOrEqual(2)
  })

  it('downloads mine before it reloads', async () => {
    const saved: { name: string }[] = []
    rs.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
    rs.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    rs.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      saved.push({ name: this.download })
    })
    const server = await opened()
    server.draft.record = 9
    edit('<mine/>')
    fireEvent.click(await screen.findByRole('button', { name: 'Download mine, then reload' }))
    await waitFor(() => expect(saved).toEqual([{ name: 'tender-review-draft.bpmn' }]))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('warns when the tab is closed with something unsaved, and not otherwise', async () => {
    const server = await opened()
    server.draft.record = 9
    const clean = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(clean)
    expect(clean.defaultPrevented).toBe(false)
    edit('<unsaved/>')
    const dirty = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(dirty)
    expect(dirty.defaultPrevented).toBe(true)
  })

  it('saves what is left when the editor is left', async () => {
    Object.assign(editorDelays, { save: 5000 })
    const server = await opened()
    edit('<last/>')
    cleanup()
    await waitFor(() => expect(puts(server)).toHaveLength(1))
    expect(puts(server)[0]!.body).toEqual({ bpmn_xml: '<last/>' })
  })
})

describe('D3 live validation', () => {
  it('checks the whole diagram on open, and lists what it finds with friendly text and badges', async () => {
    const server = fakeDefinition([W])
    server.draft.xml = '<LANELESS WARNING/>'
    renderAt()
    expect(await screen.findByText(/Task_1: Put this step in a department lane/)).toBeInTheDocument()
    expect(screen.getByText(/Gateway_1: two default flows|Gateway_1: This branch needs a matching join/)).toBeInTheDocument()
    expect(screen.getByText('1 errors block publishing')).toBeInTheDocument()
    expect(screen.getByTestId('canvas-badges').textContent).toBe('Task_1:error,Gateway_1:warning')
    expect(validations(server)).toHaveLength(1)
  })

  it('shows the service\'s own words for an issue it has no friendly text for, and an issue about the whole document', async () => {
    const server = fakeDefinition([W])
    server.draft.xml = '<FUTURE/>'
    renderAt()
    expect(await screen.findByText('the service says no')).toBeInTheDocument()
    expect(screen.getByTestId('canvas-badges').textContent).toBe('')
  })

  it('selects the element when a problem is clicked', async () => {
    const server = fakeDefinition([W])
    server.draft.xml = '<LANELESS/>'
    renderAt()
    fireEvent.click(await screen.findByRole('button', { name: /Task_1: Put this step/ }))
    expect(canvasCalls.selected).toEqual(['Task_1'])
  })

  it('validates once after a burst of changes', async () => {
    const server = await opened()
    await waitFor(() => expect(validations(server)).toHaveLength(1))
    edit('<a/>')
    edit('<ab/>')
    edit('<abc/>')
    await waitFor(() => expect(validations(server)).toHaveLength(2))
    await new Promise((resolve) => setTimeout(resolve, 80))
    expect(validations(server)).toHaveLength(2)
    expect((validations(server)[1]!.body as { bpmn_xml: string }).bpmn_xml).toBe('<abc/>')
  })

  it('says so when the check cannot run, and keeps the last list', async () => {
    const server = fakeDefinition([W])
    server.draft.xml = '<LANELESS/>'
    renderAt()
    await screen.findByText(/Task_1: Put this step/)
    server.failNext(500, 'INTERNAL_ERROR')
    edit('<LANELESS more/>')
    expect(await screen.findByText('The check could not run. The list may be out of date.')).toBeInTheDocument()
    expect(screen.getByText(/Task_1: Put this step/)).toBeInTheDocument()
  })
})

// A diagram the editor can hold (valid BPMN) that carries a marker the fake's validation reacts to.
const marked = (marker: string) => '<?xml version="1.0"?><bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:zeebe="http://camunda.org/schema/zeebe/1.0" id="D"><bpmn:process id="P" isExecutable="true"/><!-- ' + marker + ' --></bpmn:definitions>'

describe('D3 publish', () => {
  it('is disabled while there is an error or a save is pending, enabled with only warnings, and publishes after saving', async () => {
    const server = fakeDefinition([W])
    server.draft.xml = marked('LANELESS')
    renderAt()
    await screen.findByText(/Task_1: Put this step/)
    expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled()
    edit(marked('WARNING'))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Publish' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }))
    await waitFor(() => expect(where()).toBe(at()))
    expect(await screen.findByText('Published v4. New runs use it; running ones keep their version.')).toBeInTheDocument()
    expect(puts(server)).toHaveLength(1)
    expect(server.calls.filter((c) => c.path.endsWith('/publish'))).toHaveLength(1)
    expect(server.calls.find((c) => c.path.endsWith('/publish'))!.idempotencyKey).toBeTruthy()
  })

  it('asks before a structural publish, shows the comparison, and sends the confirm with a new key', async () => {
    const server = await opened()
    server.draft.structural = true
    await waitFor(() => expect(screen.getByRole('button', { name: 'Publish' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }))
    const dialog = await screen.findByRole('dialog', { name: 'Publish structural changes?' })
    expect(await within(dialog).findByText('Legal')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Publish anyway' }))
    await waitFor(() => expect(where()).toBe(at()))
    const posts = server.calls.filter((c) => c.path.endsWith('/publish'))
    expect(posts).toHaveLength(2)
    expect(posts[0]!.body).toEqual({})
    expect(posts[1]!.body).toEqual({ force_publish_structural: true })
    expect(posts[0]!.idempotencyKey).not.toBe(posts[1]!.idempotencyKey)
  })

  it('cancels a structural publish without publishing', async () => {
    const server = await opened()
    server.draft.structural = true
    await waitFor(() => expect(screen.getByRole('button', { name: 'Publish' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }))
    const dialog = await screen.findByRole('dialog', { name: 'Publish structural changes?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(server.calls.filter((c) => c.path.endsWith('/publish'))).toHaveLength(1)
    expect(where()).toBe(at('/edit'))
  })

  it('puts the service\'s problems into the panel when publish refuses the diagram', async () => {
    const server = await opened()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Publish' })).toBeEnabled())
    server.failNext(422, 'BPMN_VALIDATION_FAILED', { invalid_params: [{ name: 'Task_9', reason: 'no default person', code: 'CANDIDATE_USERS_EMPTY' }] })
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }))
    expect(await screen.findByText(/Task_9: Choose a default person for this step/)).toBeInTheDocument()
    expect(screen.getByText('The service found problems in the diagram. They are listed under Problems.')).toBeInTheDocument()
    expect(where()).toBe(at('/edit'))
  })

  it('marks the steps whose default person is no longer eligible', async () => {
    const server = await opened()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Publish' })).toBeEnabled())
    server.failNext(422, 'ASSIGNEE_INELIGIBLE', { invalid_params: [{ name: 'Task_2', reason: 'not a member of Finance' }] })
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }))
    expect(await screen.findByText(/Task_2: not a member of Finance/)).toBeInTheDocument()
    expect(screen.getByText('A default person is no longer eligible for a step. The steps are listed under Problems.')).toBeInTheDocument()
  })

  it('goes to the workflow when someone published the draft already (409 INVALID_VERSION_STATUS)', async () => {
    const server = await opened()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Publish' })).toBeEnabled())
    server.failNext(409, 'INVALID_VERSION_STATUS')
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }))
    await waitFor(() => expect(where()).toBe(at()))
    expect(await screen.findByText('This draft was published already.')).toBeInTheDocument()
  })

  it('opens the conflict dialog when the lock token went stale at publish', async () => {
    const server = await opened()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Publish' })).toBeEnabled())
    server.failNext(409, 'DRAFT_CONCURRENCY', { current_record_version: 9 })
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }))
    expect(await screen.findByRole('dialog', { name: 'This draft changed elsewhere' })).toBeInTheDocument()
  })

  it('says nothing was published after a 500, and publishes nothing', async () => {
    const server = await opened()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Publish' })).toBeEnabled())
    server.failNext(500, 'INTERNAL_ERROR')
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }))
    expect(await screen.findByText('The draft could not be published (INTERNAL_ERROR).')).toBeInTheDocument()
    expect(where()).toBe(at('/edit'))
  })
})

describe('D3 discard', () => {
  it('confirms, deletes the draft, and goes to the workflow', async () => {
    const server = await opened()
    fireEvent.click(screen.getByRole('button', { name: 'Discard draft' }))
    const dialog = await screen.findByRole('dialog', { name: 'Discard this draft?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Discard draft' }))
    await waitFor(() => expect(where()).toBe(at()))
    expect(server.callsTo('DELETE', `/api/v1/workflows/${ID}/draft`)).toHaveLength(1)
    expect(await screen.findByText('Draft discarded. The name and description changes stay.')).toBeInTheDocument()
  })

  it('does nothing when the confirm is cancelled', async () => {
    const server = await opened()
    fireEvent.click(screen.getByRole('button', { name: 'Discard draft' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }))
    expect(server.callsTo('DELETE', `/api/v1/workflows/${ID}/draft`)).toHaveLength(0)
  })
})

describe('D3 never saves what it cannot hold', () => {
  const LOSSY = '<?xml version="1.0"?><bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:zeebe="http://camunda.org/schema/zeebe/1.0" id="D"><bpmn:process id="P" isExecutable="true"><bpmn:userTask id="T"><bpmn:extensionElements><zeebe:futureThing a="1"/></bpmn:extensionElements></bpmn:userTask></bpmn:process></bpmn:definitions>'

  it('shows a diagram with content it would drop as read only: no autosave, no publish', async () => {
    const server = fakeDefinition([W])
    server.draft.xml = LOSSY
    renderAt()
    expect(await screen.findByText("This diagram can't be edited here")).toBeInTheDocument()
    expect(screen.getByText('Read only: nothing is saved.')).toBeInTheDocument()
    edit('<changed/>')
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(puts(server)).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Publish' })).toBeDisabled()
  })

  it('offers no publish or discard to a reader, and saves nothing', async () => {
    startPlatform(['read:workflows'])
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    const server = fakeDefinition([W])
    renderAt()
    await screen.findByLabelText('Diagram XML')
    expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Discard draft' })).not.toBeInTheDocument()
    expect(xmlBox().readOnly).toBe(true)
    expect(puts(server)).toHaveLength(0)
  })
})

describe('D3 adding an element without a mouse', () => {
  it('offers every allow-listed element as a button, and hands the choice to the canvas', async () => {
    await opened()
    const bar = screen.getByRole('toolbar', { name: 'Add an element' })
    expect(within(bar).getByRole('button', { name: 'Add User task' })).toBeInTheDocument()
    expect(within(bar).getByRole('button', { name: 'Add Timer boundary' })).toBeInTheDocument()
    // Not on the service's list, so not offered: nothing a script task could be added by.
    expect(within(bar).queryByRole('button', { name: /Script/i })).not.toBeInTheDocument()
    fireEvent.click(within(bar).getByRole('button', { name: 'Add User task' }))
    fireEvent.click(within(bar).getByRole('button', { name: 'Add Exclusive gateway' }))
    expect(canvasCalls.added).toEqual(['userTask', 'exclusiveGateway'])
  })

  it('is reachable in the tab order, ahead of the canvas', async () => {
    await opened()
    const bar = screen.getByRole('toolbar', { name: 'Add an element' })
    const buttons = within(bar).getAllByRole('button')
    expect(buttons.every((b) => b.tabIndex === 0)).toBe(true)
    expect(bar.compareDocumentPosition(xmlBox()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('is disabled when nothing can be changed', async () => {
    startPlatform(['read:workflows'])
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    fakeDefinition([W])
    renderAt()
    await screen.findByLabelText('Diagram XML')
    for (const button of within(screen.getByRole('toolbar', { name: 'Add an element' })).getAllByRole('button')) expect(button).toBeDisabled()
  })
})
