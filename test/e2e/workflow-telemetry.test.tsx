// Each finished action is counted once, with how the Definition Service answered, and nothing else (docs/observability/metrics.md):
// no ID, key, connector or value is ever a label. The metric call is replaced by a recorder; the flows are the real screens.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core'
import App from '../../src/App'
import { editorDelays } from '../../src/presentation/features/editor/useDraftEditor'
import { currentPlatform } from '../fixtures/platform'
import { fakeDefinition, published, STARTER, wire } from '../fixtures/fakeDefinition'
import StubCanvas from '../fixtures/stubCanvas'

const recorded: [string, string][] = []
rs.mock('../../src/infrastructure/telemetry/metrics', () => ({ recordWorkflowAction: (action: string, outcome: string) => recorded.push([action, outcome]) }))
rs.mock('../../src/presentation/features/editor/DiagramCanvas', () => ({ default: StubCanvas }))

const W = published(7, { name: 'Tender review', key: 'tender-review', active_version_number: 3, has_draft: true })
const at = (tail = '') => `/t/demo/workflows/${W.id}${tail}`

function renderAt(path: string) {
  const { Wrapper } = currentPlatform()
  render(
    <Wrapper>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/t/demo/workflows/*" element={<App />} />
        </Routes>
      </MemoryRouter>
    </Wrapper>,
  )
}

const original = { ...editorDelays }
beforeEach(() => {
  recorded.length = 0
  Object.assign(editorDelays, { save: 20, validate: 20, busyRetry: 20 })
})
afterEach(() => {
  Object.assign(editorDelays, original)
  rs.unstubAllGlobals()
  rs.restoreAllMocks()
  cleanup()
})

describe('actions are counted', () => {
  it('create: a success, and a failure for a taken key', async () => {
    fakeDefinition([wire(1, { key: 'taken' })])
    renderAt('/t/demo/workflows')
    fireEvent.click(await screen.findByRole('button', { name: 'New workflow' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Workflow name'), { target: { value: 'Taken' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create workflow' }))
    await within(dialog).findByText('That key is taken.')
    fireEvent.change(within(dialog).getByLabelText('Key'), { target: { value: 'free' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create workflow' }))
    await waitFor(() => expect(recorded).toEqual([['create', 'failure'], ['create', 'success']]))
  })

  it('promote, archive, validate (re-check), export and start_draft', async () => {
    rs.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
    rs.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    rs.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    fakeDefinition([{ ...W, has_draft: false }])
    renderAt(at('/versions'))
    fireEvent.click(await screen.findByRole('button', { name: 'Promote v2' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Promote' }))
    await screen.findByText('Version 2 is now active.')
    fireEvent.click(screen.getByRole('button', { name: 'Re-check v2' }))
    await screen.findByRole('dialog', { name: 'Re-check of v2' })
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }))
    fireEvent.click(screen.getByRole('button', { name: 'Export v2' }))
    await screen.findByText(/Exported tender-review-v2\.bpmn/)
    fireEvent.click(screen.getByRole('button', { name: 'Start a draft' }))
    await waitFor(() => expect(recorded.map((r) => r[0])).toContain('start_draft'))
    expect(recorded).toEqual([['promote', 'success'], ['validate', 'success'], ['export', 'success'], ['start_draft', 'success']])
  })

  it('archive', async () => {
    fakeDefinition([{ ...W, has_draft: false }])
    renderAt(at())
    fireEvent.click(await screen.findByRole('button', { name: 'Archive workflow' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Archive workflow' }))
    await screen.findByText('Workflow archived.')
    expect(recorded).toEqual([['archive', 'success']])
  })

  it('clone and save_starter', async () => {
    fakeDefinition([W])
    renderAt(at('/versions'))
    fireEvent.click(await screen.findByRole('button', { name: 'Save as starter v3' }))
    fireEvent.change(within(await screen.findByRole('dialog')).getByLabelText('Starter name'), { target: { value: 'Kit' } })
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Save starter' }))
    await screen.findByText('Saved the starter Kit.')
    fireEvent.click(screen.getByRole('button', { name: 'Clone v3' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Clone workflow' }))
    await waitFor(() => expect(recorded).toEqual([['save_starter', 'success'], ['clone', 'success']]))
  })

  it('publish: a structural refusal is a failure, the confirmed publish a success; discard', async () => {
    const server = fakeDefinition([W])
    server.draft.structural = true
    renderAt(at('/edit'))
    await screen.findByLabelText('Diagram XML')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Publish' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }))
    fireEvent.click(await within(await screen.findByRole('dialog')).findByRole('button', { name: 'Publish anyway' }))
    await waitFor(() => expect(recorded).toEqual([['publish', 'failure'], ['publish', 'success']]))
    cleanup()
    recorded.length = 0
    const second = fakeDefinition([W])
    void second
    renderAt(at('/edit'))
    await screen.findByLabelText('Diagram XML')
    fireEvent.click(screen.getByRole('button', { name: 'Discard draft' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Discard draft' }))
    await waitFor(() => expect(recorded).toEqual([['discard', 'success']]))
  })

  it('upload_starter, delete_starter', async () => {
    fakeDefinition([W], [STARTER])
    renderAt('/t/demo/workflows/starters')
    fireEvent.click(await screen.findByRole('button', { name: 'Upload a starter' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Starter name'), { target: { value: 'Uploaded' } })
    fireEvent.change(within(dialog).getByLabelText('BPMN file'), { target: { files: [new File(['<bpmn:definitions/>'], 'a.bpmn')] } })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Upload starter' }))
    await screen.findByText('Uploaded the starter Uploaded.')
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Uploaded' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }))
    await screen.findByText('Deleted the starter Uploaded.')
    expect(recorded).toEqual([['upload_starter', 'success'], ['delete_starter', 'success']])
  })

  it('write_credential and revoke_credential count the action and the outcome, and nothing of the secret', async () => {
    const server = fakeDefinition([W])
    renderAt('/t/demo/workflows/connectors')
    fireEvent.click(await screen.findByRole('button', { name: 'Replace accessKey for Store a document' }))
    ;(screen.getByLabelText('New value for accessKey') as HTMLInputElement).value = 'sekret-value'
    server.failNext(403, 'FORBIDDEN')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Only administrators can change credentials.')
    ;(screen.getByLabelText('New value for accessKey') as HTMLInputElement).value = 'sekret-value'
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText(/Saved the accessKey credential/)
    fireEvent.click(screen.getByRole('button', { name: 'Remove accessKey for Store a document' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove' }))
    await screen.findByText(/Removed the accessKey credential/)
    expect(recorded).toEqual([['write_credential', 'failure'], ['write_credential', 'success'], ['revoke_credential', 'success']])
    expect(JSON.stringify(recorded)).not.toContain('sekret')
    expect(JSON.stringify(recorded)).not.toContain('accessKey')
  })

  it('does not count autosave, live validation or an abandoned dialog', async () => {
    fakeDefinition([W])
    renderAt(at('/edit'))
    const box = await screen.findByLabelText('Diagram XML')
    fireEvent.change(box, { target: { value: '<changed/>' } })
    await screen.findByText('All changes saved')
    fireEvent.click(screen.getByRole('button', { name: 'Discard draft' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }))
    expect(recorded).toEqual([])
  })
})
