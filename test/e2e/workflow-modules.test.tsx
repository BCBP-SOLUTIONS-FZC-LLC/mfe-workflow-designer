// D4 against a fake Definition Service (LLD §7.7, spec D4): the library, one module with its versions, contract and usages,
// the writes (new module, new version, publish, archive) with each answer the service can give, platform modules as read
// only, and the editor in module mode, which saves only as a new version because the service has no route to save a draft.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core'
import App from '../../src/App'
import { currentPlatform, startPlatform } from '../fixtures/platform'
import { fakeDefinition, MODULE, published } from '../fixtures/fakeDefinition'
import StubCanvas, { canvasCalls, pick } from '../fixtures/stubCanvas'

rs.mock('../../src/presentation/features/editor/DiagramCanvas', () => ({ default: StubCanvas }))

function Where() {
  const location = useLocation()
  return <output data-testid="where">{location.pathname + location.search}</output>
}
const where = () => screen.getByTestId('where').textContent

function renderAt(path = '/t/demo/workflows/modules') {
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
const W = [published(1)]
const detail = (id = MODULE.id) => `/t/demo/workflows/modules/${id}`

beforeEach(() => {
  canvasCalls.updated.length = 0
  pick.view = null
})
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

describe('D4 library', () => {
  it('lists the modules with their scope, and marks one with no active version', async () => {
    fakeDefinition(W)
    renderAt()
    expect(await screen.findByRole('link', { name: 'Legal check' })).toHaveAttribute('href', detail())
    expect(within(screen.getByRole('link', { name: 'Platform notify' }).closest('tr')!).getByText('Platform')).toBeInTheDocument()
    expect(within(screen.getByRole('link', { name: 'Idle module' }).closest('tr')!).getByText('No active version')).toBeInTheDocument()
  })

  it('filters by scope and by name, on the server, with both in the URL', async () => {
    const server = fakeDefinition(W)
    renderAt()
    await screen.findByRole('link', { name: 'Legal check' })
    // Scope and search are in the Filters drawer.
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
    fireEvent.change(screen.getByLabelText('Scope'), { target: { value: 'global' } })
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Legal check' })).not.toBeInTheDocument())
    expect(where()).toContain('scope=global')
    fireEvent.change(screen.getByLabelText('Scope'), { target: { value: 'all' } })
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'idle' } })
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Legal check' })).not.toBeInTheDocument())
    expect(screen.getByRole('link', { name: 'Idle module' })).toBeInTheDocument()
    expect(server.callsTo('GET', '/api/v1/modules').at(-1)!.query.get('q')).toBe('idle')
  })

  it('says what is missing and offers Retry on a failure', async () => {
    const server = fakeDefinition(W)
    renderAt('/t/demo/workflows/modules?q=zzz')
    expect(await screen.findByText('No modules match these filters.')).toBeInTheDocument()
    cleanup()
    server.failNext(500, 'INTERNAL_ERROR')
    renderAt()
    expect(await screen.findByText('The modules could not be loaded.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByRole('link', { name: 'Legal check' })).toBeInTheDocument()
  })

  it('creates a blank module with one keyed call and opens it', async () => {
    const server = fakeDefinition(W)
    renderAt()
    fireEvent.click(await screen.findByRole('button', { name: 'New module' }))
    const dialog = await screen.findByRole('dialog', { name: 'New module' })
    fireEvent.change(within(dialog).getByLabelText('Module name'), { target: { value: 'Sign-off' } })
    fireEvent.change(within(dialog).getByLabelText('Description'), { target: { value: 'Two signatures' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create module' }))
    await waitFor(() => expect(where()).toMatch(/\/modules\/mod-\d+$/))
    expect(await screen.findByText('Module created. Publish its draft version to make it available.')).toBeInTheDocument()
    const post = server.callsTo('POST', '/api/v1/modules')
    expect(post).toHaveLength(1)
    expect(post[0]!.idempotencyKey).toBeTruthy()
    const sent = post[0]!.body as { name: string; description: string; bpmn_xml: string }
    expect(sent).toMatchObject({ name: 'Sign-off', description: 'Two signatures' })
    expect(sent.bpmn_xml).toContain('isExecutable="true"')
  })

  it('checks the name first, and the file when uploading', async () => {
    const server = fakeDefinition(W)
    renderAt()
    fireEvent.click(await screen.findByRole('button', { name: 'New module' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create module' }))
    expect(await within(dialog).findByText('Enter a name.')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByLabelText('A BPMN file'))
    fireEvent.change(within(dialog).getByLabelText('Module name'), { target: { value: 'Upload' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create module' }))
    expect(await within(dialog).findByText('Choose a BPMN file.')).toBeInTheDocument()
    expect(server.callsTo('POST', '/api/v1/modules')).toHaveLength(0)
  })

  it('says a process id is taken, and lists a refused diagram', async () => {
    const server = fakeDefinition(W)
    renderAt()
    fireEvent.click(await screen.findByRole('button', { name: 'New module' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByLabelText('A BPMN file'))
    fireEvent.change(within(dialog).getByLabelText('Module name'), { target: { value: 'Dup' } })
    const choose = async (text: string) => {
      fireEvent.change(within(dialog).getByLabelText('BPMN file'), { target: { files: [new File([text], 'm.bpmn')] } })
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20))
      })
      fireEvent.click(within(dialog).getByRole('button', { name: 'Create module' }))
    }
    await choose('<TAKEN/>')
    expect(await within(dialog).findByText('A module with that process id already exists. Change the process id in the diagram.')).toBeInTheDocument()
    await choose('<BAD/>')
    expect(await within(dialog).findByText('Lane_1: Choose the department for this lane')).toBeInTheDocument()
    const keys = server.callsTo('POST', '/api/v1/modules').map((c) => c.idempotencyKey)
    expect(keys[0]).not.toBe(keys[1])
  })

  it('lets a reader look and nothing else', async () => {
    await asReader()
    fakeDefinition(W)
    renderAt()
    await screen.findByRole('link', { name: 'Legal check' })
    expect(screen.getByRole('button', { name: 'New module' })).toBeDisabled()
  })
})

describe('D4 one module', () => {
  it('shows the module, its versions, and the contract of the active version', async () => {
    fakeDefinition(W)
    renderAt(detail())
    expect(await screen.findByRole('heading', { name: /Legal check/ })).toBeInTheDocument()
    expect(screen.getByText('Legal_check')).toBeInTheDocument()
    const contract = screen.getByRole('region', { name: 'Contract' })
    expect(await within(contract).findByText('Checker: open, the calling workflow chooses')).toBeInTheDocument()
    expect(await within(contract).findByText('Fixed: fixed to Legal')).toBeInTheDocument()
    expect(within(contract).getByText(/Legal review \(Legal_review\), Checker/)).toBeInTheDocument()
    expect(within(contract).getByText('This module names nobody: the calling workflow gives each step a person.')).toBeInTheDocument()
    const versions = screen.getByRole('region', { name: 'Versions' })
    expect(within(versions).getByText('v2')).toBeInTheDocument()
    expect(within(versions).getByText('v1')).toBeInTheDocument()
  })

  it('shows the contract of another version when asked', async () => {
    const server = fakeDefinition(W)
    renderAt(detail())
    fireEvent.click(await screen.findByRole('button', { name: 'Show the contract of v1' }))
    await waitFor(() => expect(server.calls.some((c) => c.path.endsWith('/versions/mod-v1/contract'))).toBe(true))
  })

  it('lists where it is used, and marks a workflow that is behind', async () => {
    fakeDefinition(W)
    renderAt(detail())
    const used = await screen.findByRole('region', { name: 'Used by' })
    const behind = await within(used).findByText('Tender review')
    expect(within(behind.closest('li')!).getByText('Behind')).toBeInTheDocument()
    expect(within(behind.closest('li')!).getByText(/uses module v1/)).toBeInTheDocument()
    expect(within(behind.closest('li')!).getByText(/v\d+ is current/)).toBeInTheDocument()
    expect(within(used.querySelectorAll('li')[1] as HTMLElement).queryByText('Behind')).not.toBeInTheDocument()
    expect(within(used).getByText('A workflow marked behind picks up the newer module version when it is next published.')).toBeInTheDocument()
  })

  it('says a module is not found, and a module nobody uses', async () => {
    fakeDefinition(W)
    renderAt(detail('missing'))
    expect(await screen.findByText('Module not found.')).toBeInTheDocument()
    cleanup()
    fakeDefinition(W)
    renderAt(detail('mod-idle'))
    expect(await within(await screen.findByRole('region', { name: 'Used by' })).findByText('No workflow uses this module.')).toBeInTheDocument()
  })

  it('shows a platform module as read only: nothing to change, and a note', async () => {
    fakeDefinition(W)
    renderAt(detail('mod-global'))
    expect(await screen.findByText(/This is a platform module/)).toBeInTheDocument()
    for (const name of ['Edit in the editor', 'New version', 'Archive module', 'Publish']) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Edit in the editor' })).not.toBeInTheDocument()
  })

  it('shows a reader no writes on a workspace module either', async () => {
    await asReader()
    fakeDefinition(W)
    renderAt(detail())
    await screen.findByRole('heading', { name: /Legal check/ })
    expect(screen.queryByRole('link', { name: 'Edit in the editor' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Archive module' })).not.toBeInTheDocument()
  })
})

describe('D4 publish', () => {
  it('publishes a draft after a confirm, with one keyed call', async () => {
    const server = fakeDefinition(W)
    renderAt(detail('mod-idle'))
    fireEvent.click(await screen.findByRole('button', { name: 'Publish' }))
    const dialog = await screen.findByRole('dialog', { name: 'Publish Draft' })
    expect(within(dialog).getByText(/every new call to the module uses it/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Publish' }))
    expect(await screen.findByText('Published a new version of Idle module.')).toBeInTheDocument()
    const post = server.calls.filter((c) => c.path.endsWith('/publish'))
    expect(post).toHaveLength(1)
    expect(post[0]!.idempotencyKey).toBeTruthy()
    await waitFor(() => expect(screen.queryByText('No active version')).not.toBeInTheDocument())
  })

  it('lists what the service found when the draft no longer validates', async () => {
    const server = fakeDefinition(W)
    server.flags.publishInvalid = true
    renderAt(detail('mod-idle'))
    fireEvent.click(await screen.findByRole('button', { name: 'Publish' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Publish' }))
    expect(await within(dialog).findByText(/Task_1: /)).toBeInTheDocument()
    expect(within(dialog).getByText('The diagram has problems:')).toBeInTheDocument()
  })
})

describe('D4 new version', () => {
  it('copies the active version when asked to: no BPMN is sent', async () => {
    const server = fakeDefinition(W)
    renderAt(detail())
    fireEvent.click(await screen.findByRole('button', { name: 'New version' }))
    const dialog = await screen.findByRole('dialog', { name: 'New version' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save draft version' }))
    expect(await screen.findByText('Saved a draft version. Publish it from the versions list.')).toBeInTheDocument()
    expect(server.addedBodies).toEqual([undefined])
    expect(await screen.findByRole('button', { name: 'Publish' })).toBeInTheDocument()
  })

  it('uploads a file as the new version, and says a draft already exists', async () => {
    const server = fakeDefinition(W)
    renderAt(detail())
    fireEvent.click(await screen.findByRole('button', { name: 'New version' }))
    let dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByLabelText('A BPMN file'))
    fireEvent.change(within(dialog).getByLabelText('BPMN file'), { target: { files: [new File(['<bpmn:definitions/>'], 'v.bpmn')] } })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save draft version' }))
    await screen.findByText('Saved a draft version. Publish it from the versions list.')
    expect(server.addedBodies).toEqual(['<bpmn:definitions/>'])
    fireEvent.click(await screen.findByRole('button', { name: 'New version' }))
    dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save draft version' }))
    expect(await within(dialog).findByText('This module already has a draft version.')).toBeInTheDocument()
  })

  it('requires a file when uploading', async () => {
    const server = fakeDefinition(W)
    renderAt(detail())
    fireEvent.click(await screen.findByRole('button', { name: 'New version' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByLabelText('A BPMN file'))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save draft version' }))
    expect(await within(dialog).findByText('Choose a BPMN file.')).toBeInTheDocument()
    expect(server.addedBodies).toEqual([])
  })
})

describe('D4 archive', () => {
  it('archives after a confirm and returns to the library', async () => {
    const server = fakeDefinition(W)
    renderAt(detail())
    fireEvent.click(await screen.findByRole('button', { name: 'Archive module' }))
    const dialog = await screen.findByRole('dialog', { name: 'Archive Legal check?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Archive module' }))
    await waitFor(() => expect(where()).toBe('/t/demo/workflows/modules'))
    expect(await screen.findByText('Archived Legal check.')).toBeInTheDocument()
    expect(server.callsTo('DELETE', `/api/v1/modules/${MODULE.id}`)).toHaveLength(1)
  })

  it('lists the workflows that use it when it is in use, and archives nothing', async () => {
    const server = fakeDefinition(W)
    server.flags.moduleInUse = true
    renderAt(detail())
    fireEvent.click(await screen.findByRole('button', { name: 'Archive module' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Archive module' }))
    expect(await within(dialog).findByText('These workflows use it. Change them first:')).toBeInTheDocument()
    expect(within(dialog).getByText('tender-review · v3')).toBeInTheDocument()
    expect(within(dialog).getByText('drafty · Draft')).toBeInTheDocument()
    expect(where()).toBe(detail())
    expect(server.mods.some((m) => m.id === MODULE.id)).toBe(true)
  })
})

describe('D4 editor in module mode', () => {
  const edit = () => detail() + '/edit'
  const xmlBox = () => screen.getByLabelText('Diagram XML') as HTMLTextAreaElement

  it('opens the active version, and nothing is saved by itself', async () => {
    const server = fakeDefinition(W)
    renderAt(edit())
    await screen.findByLabelText('Diagram XML')
    expect(screen.getByText('No changes')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save as a new version' })).toBeDisabled()
    fireEvent.change(xmlBox(), { target: { value: '<edited/>' } })
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument()
    await new Promise((resolve) => setTimeout(resolve, 150))
    expect(server.addedBodies).toEqual([])
    expect(server.callsTo('PUT', `/api/v1/modules/${MODULE.id}/versions/${MODULE.active_version_id}`)).toHaveLength(0)
  })

  it('saves the whole diagram as a new version, then goes to the module', async () => {
    const server = fakeDefinition(W)
    renderAt(edit())
    await screen.findByLabelText('Diagram XML')
    fireEvent.change(xmlBox(), { target: { value: '<edited/>' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save as a new version' }))
    await waitFor(() => expect(where()).toBe(detail()))
    expect(server.addedBodies).toEqual(['<edited/>'])
    expect(await screen.findByText('Saved a draft version. Publish it from the versions list.')).toBeInTheDocument()
  })

  it('lists the service\'s problems in the problems panel and keeps the edit', async () => {
    fakeDefinition(W)
    renderAt(edit())
    await screen.findByLabelText('Diagram XML')
    fireEvent.change(xmlBox(), { target: { value: '<BAD/>' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save as a new version' }))
    expect(await screen.findByText(/Lane_1: Choose the department for this lane/)).toBeInTheDocument()
    expect(xmlBox().value).toBe('<BAD/>')
    expect(where()).toBe(edit())
  })

  it('shows a draft that exists as read only, since it cannot be replaced from here', async () => {
    fakeDefinition(W)
    renderAt('/t/demo/workflows/modules/mod-idle/edit')
    expect(await screen.findByText(/already has a draft version, which cannot be replaced/)).toBeInTheDocument()
    expect(xmlBox().readOnly).toBe(true)
    expect(screen.queryByRole('button', { name: 'Save as a new version' })).not.toBeInTheDocument()
  })

  it('shows a platform module as read only', async () => {
    fakeDefinition(W)
    renderAt('/t/demo/workflows/modules/mod-global/edit')
    await screen.findByLabelText('Diagram XML')
    expect(xmlBox().readOnly).toBe(true)
    expect(screen.queryByRole('button', { name: 'Save as a new version' })).not.toBeInTheDocument()
  })

  it('warns when the tab is closed with unsaved edits, and not before', async () => {
    fakeDefinition(W)
    renderAt(edit())
    await screen.findByLabelText('Diagram XML')
    const quiet = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(quiet)
    expect(quiet.defaultPrevented).toBe(false)
    fireEvent.change(xmlBox(), { target: { value: '<edited/>' } })
    const loud = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(loud)
    expect(loud.defaultPrevented).toBe(true)
  })

  it('lets a lane stay open in module mode: the department is optional', async () => {
    fakeDefinition(W)
    renderAt(edit())
    await screen.findByLabelText('Diagram XML')
    pick.view = { id: 'Lane_1', type: 'bpmn:Lane', name: 'Checker', lanes: [], inputs: [], outputs: [] }
    fireEvent.click(screen.getByRole('button', { name: 'pick element' }))
    const panel = screen.getByRole('region', { name: 'Selected element' })
    expect(await within(panel).findByRole('option', { name: 'Open (the calling workflow chooses)' })).toBeInTheDocument()
    expect(within(panel).getByText(/An open lane has no department/)).toBeInTheDocument()
    expect(within(panel).queryByText('Choose the department for this lane')).not.toBeInTheDocument()
  })
})
