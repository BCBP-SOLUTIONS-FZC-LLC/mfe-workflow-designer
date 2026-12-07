// D2 against a fake Definition Service (LLD §7.2, §14): the header and its draft action, the needs-attention banner, and the
// Overview, Versions, Nodes and Diff tabs with every version action and the failures the service can give.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, rs } from '@rstest/core'
import App from '../../src/App'
import { startPlatform } from '../fixtures/platform'
import { fakeDefinition, published, wire } from '../fixtures/fakeDefinition'

function Where() {
  const location = useLocation()
  return <output data-testid="where">{location.pathname + location.search}</output>
}
const where = () => screen.getByTestId('where').textContent

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Where />
      <Routes>
        <Route path="/t/demo/workflows/*" element={<App />} />
      </Routes>
    </MemoryRouter>,
  )
}

const W = published(7, { name: 'Tender review', key: 'tender-review', active_version_number: 3, has_draft: true, description: 'Standard review' })
const ID = W.id
const at = (tail = '') => `/t/demo/workflows/${ID}${tail}`

afterEach(() => {
  rs.unstubAllGlobals()
  rs.restoreAllMocks()
  cleanup()
})

async function readOnlyPlatform() {
  startPlatform(['read:workflows'])
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

describe('D2 header and overview', () => {
  it('shows the workflow, its status and the active version, and offers "Edit draft" when a draft exists', async () => {
    fakeDefinition([W])
    renderAt(at())
    expect(await screen.findByRole('heading', { name: /Tender review/ })).toBeInTheDocument()
    expect(screen.getByText('Standard review')).toBeInTheDocument()
    expect(screen.getByText('Published v3')).toBeInTheDocument()
    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Edit draft' }))
    expect(where()).toBe(at('/edit'))
  })

  it('starts a draft with one keyed call, then opens the editor', async () => {
    const server = fakeDefinition([published(7, { name: 'No draft yet' })])
    renderAt(at())
    fireEvent.click(await screen.findByRole('button', { name: 'Start a draft' }))
    await waitFor(() => expect(where()).toBe(at('/edit')))
    const post = server.callsTo('POST', `/api/v1/workflows/${ID}/draft`)
    expect(post).toHaveLength(1)
    expect(post[0]!.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('opens the existing draft when someone else started one first (409 DRAFT_ALREADY_EXISTS)', async () => {
    const server = fakeDefinition([published(7)])
    renderAt(at())
    const button = await screen.findByRole('button', { name: 'Start a draft' })
    server.failNext(409, 'DRAFT_ALREADY_EXISTS')
    fireEvent.click(button)
    await waitFor(() => expect(where()).toBe(at('/edit')))
  })

  it('says so when a draft cannot be started, and changes nothing', async () => {
    const server = fakeDefinition([published(7)])
    renderAt(at())
    const button = await screen.findByRole('button', { name: 'Start a draft' })
    server.failNext(409, 'NO_ACTIVE_VERSION')
    fireEvent.click(button)
    expect(await screen.findByText('This workflow has no active version.')).toBeInTheDocument()
    expect(where()).toBe(at())
  })

  it('lists the steps that need attention in a banner, with the step names, and points at the earlier versions', async () => {
    fakeDefinition([published(7, { invalid: true, active_version_number: 3 })])
    renderAt(at())
    const banner = await screen.findByText('This workflow needs attention')
    expect(screen.getAllByText('Needs attention').length).toBeGreaterThan(0)
    expect(await within(banner.parentElement!).findByText('Review request: default person left the department')).toBeInTheDocument()
    expect(within(banner.parentElement!).getByRole('link', { name: 'Fix in a draft' })).toHaveAttribute('href', at('/edit'))
    fireEvent.click(within(banner.parentElement!).getByRole('link', { name: 'Promote an earlier valid version' }))
    expect(where()).toBe(at('/versions'))
  })

  it('shows "View runs" as a paged list from Execution, not a count', async () => {
    const server = fakeDefinition([W])
    renderAt(at())
    expect(screen.queryByText(/running instances/)).not.toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: 'View runs' }))
    expect(await screen.findByText(/stage-1 · RUNNING/)).toBeInTheDocument()
    expect(screen.queryByText(/stage-3/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }))
    expect(await screen.findByText(/stage-3 · RUNNING/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
    expect(server.callsTo('GET', '/api/v1/instances').every((c) => c.query.get('workflow_version_id') === W.active_version_id)).toBe(true)
  })

  it('says a workflow is not found, and offers a way back', async () => {
    fakeDefinition([W])
    renderAt('/t/demo/workflows/00000000-0000-4000-8000-00000000dead')
    expect(await screen.findByText('Workflow not found.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to workflows' })).toBeInTheDocument()
  })

  it('shows a load failure with Retry', async () => {
    const server = fakeDefinition([W])
    server.failNext(500, 'INTERNAL_ERROR')
    renderAt(at())
    expect(await screen.findByText('The workflow could not be loaded.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByRole('heading', { name: /Tender review/ })).toBeInTheDocument()
  })

  it('redirects the old Usage address to the overview', async () => {
    fakeDefinition([W])
    renderAt(at('/usage'))
    await screen.findByRole('heading', { name: /Tender review/ })
    expect(where()).toBe(at())
  })
})

describe('D2 archive', () => {
  it('confirms, archives, and says so', async () => {
    const server = fakeDefinition([{ ...W, has_draft: false }])
    renderAt(at())
    fireEvent.click(await screen.findByRole('button', { name: 'Archive workflow' }))
    const dialog = await screen.findByRole('dialog', { name: 'Archive workflow' })
    expect(within(dialog).getByText("New runs can't start from this workflow. Running ones finish on their version.")).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Archive workflow' }))
    expect(await screen.findByText('Workflow archived.')).toBeInTheDocument()
    expect(server.callsTo('POST', `/api/v1/workflows/${ID}/archive`)[0]!.idempotencyKey).toBeTruthy()
    expect(await screen.findByText('Archived')).toBeInTheDocument()
  })

  it('explains a refusal while workflows are running, and a 503 as "nothing was archived"', async () => {
    const server = fakeDefinition([W])
    renderAt(at())
    fireEvent.click(await screen.findByRole('button', { name: 'Archive workflow' }))
    let dialog = await screen.findByRole('dialog', { name: 'Archive workflow' })
    server.failNext(409, 'ACTIVE_INSTANCES_EXIST')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Archive workflow' }))
    expect(await within(dialog).findByText('Wait for running workflows to finish or cancel them first.')).toBeInTheDocument()
    server.failNext(500, 'INTERNAL_ERROR')
    dialog = screen.getByRole('dialog', { name: 'Archive workflow' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Archive workflow' }))
    expect(await within(dialog).findByText('The action failed (INTERNAL_ERROR).')).toBeInTheDocument()
  })

  it('hides every write for a reader but keeps looking', async () => {
    await readOnlyPlatform()
    fakeDefinition([W])
    renderAt(at())
    await screen.findByRole('heading', { name: /Tender review/ })
    expect(screen.queryByRole('button', { name: 'Archive workflow' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit draft' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'View runs' })).toBeInTheDocument()
  })
})

describe('D2 versions tab', () => {
  it('lists the versions with who made them, and the actions each one allows', async () => {
    fakeDefinition([W])
    renderAt(at('/versions'))
    expect(await screen.findByText('v3')).toBeInTheDocument()
    expect((await screen.findAllByText('Ada Lovelace')).length).toBeGreaterThan(0)
    expect(screen.getByText('Active')).toBeInTheDocument()
    // The draft can be viewed, exported and compared, but not promoted, cloned or saved as a starter, or re-checked.
    expect(screen.getByRole('button', { name: 'View Draft' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Promote Draft' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Clone Draft' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Re-check Draft' })).not.toBeInTheDocument()
    // The active version cannot be promoted again; an earlier one can.
    expect(screen.queryByRole('button', { name: 'Promote v3' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Promote v2' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Clone v3' })).toBeInTheDocument()
  })

  it('promotes an earlier version after a confirm, with one keyed call', async () => {
    const server = fakeDefinition([W])
    renderAt(at('/versions'))
    fireEvent.click(await screen.findByRole('button', { name: 'Promote v2' }))
    const dialog = await screen.findByRole('dialog', { name: 'Promote v2' })
    expect(within(dialog).getByText(/Running workflows keep the version they started with/)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Promote' }))
    expect(await screen.findByText('Version 2 is now active.')).toBeInTheDocument()
    const post = server.calls.filter((c) => c.method === 'POST' && c.path.endsWith('/promote'))
    expect(post).toHaveLength(1)
    expect(post[0]!.idempotencyKey).toBeTruthy()
  })

  it('shows why a promote was refused, in the dialog', async () => {
    const server = fakeDefinition([W])
    renderAt(at('/versions'))
    fireEvent.click(await screen.findByRole('button', { name: 'Promote v2' }))
    const dialog = await screen.findByRole('dialog', { name: 'Promote v2' })
    server.failNext(409, 'INVALID_VERSION_STATUS')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Promote' }))
    expect(await within(dialog).findByText('This version changed since you opened the page. Reload and try again.')).toBeInTheDocument()
    server.failNext(403, 'PLAN_QUOTA_EXCEEDED', { plan_code: 'starter', limit: 5, current_count: 5 })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Promote' }))
    expect(await within(dialog).findByText('Your plan allows 5 workflows (5 in use).')).toBeInTheDocument()
  })

  it('exports the stored diagram as <key>-v<n>.bpmn', async () => {
    const saved: string[] = []
    rs.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
    rs.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
    rs.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      saved.push(this.download)
    })
    fakeDefinition([W])
    renderAt(at('/versions'))
    fireEvent.click(await screen.findByRole('button', { name: 'Export v3' }))
    expect(await screen.findByText('Exported tender-review-v3.bpmn.')).toBeInTheDocument()
    expect(saved).toEqual(['tender-review-v3.bpmn'])
  })

  it('re-checks a version with today\'s rules and lists what it finds', async () => {
    fakeDefinition([W])
    renderAt(at('/versions'))
    fireEvent.click(await screen.findByRole('button', { name: 'Re-check v3' }))
    const dialog = await screen.findByRole('dialog', { name: 'Re-check of v3' })
    expect(within(dialog).getByText(/Put this step in a department lane/)).toBeInTheDocument()
    expect(within(dialog).getByText(/a new rule says so/)).toBeInTheDocument()
  })

  it('clones to a new workflow, then opens it; a taken key stays in the dialog', async () => {
    const server = fakeDefinition([W, wire(8, { key: 'copy-of-tender-review' })])
    renderAt(at('/versions'))
    fireEvent.click(await screen.findByRole('button', { name: 'Clone v3' }))
    const dialog = await screen.findByRole('dialog', { name: 'Clone to a new workflow' })
    expect(within(dialog).getByLabelText('Workflow name')).toHaveValue('Copy of Tender review')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Clone workflow' }))
    expect(await within(dialog).findByText('That key is taken.')).toBeInTheDocument()
    fireEvent.change(within(dialog).getByLabelText('Key'), { target: { value: 'tender-review-2' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Clone workflow' }))
    await waitFor(() => expect(where()).toMatch(/\/t\/demo\/workflows\/[0-9a-f-]+$/))
    expect(where()).not.toBe(at('/versions'))
    const keys = server.calls.filter((c) => c.path.endsWith('/clone')).map((c) => c.idempotencyKey)
    expect(keys).toHaveLength(2)
    expect(keys[0]).not.toBe(keys[1])
  })

  it('saves a version as a starter, a copy with its own name and category', async () => {
    const server = fakeDefinition([W])
    renderAt(at('/versions'))
    fireEvent.click(await screen.findByRole('button', { name: 'Save as starter v3' }))
    const dialog = await screen.findByRole('dialog', { name: 'Save as a starter' })
    fireEvent.change(within(dialog).getByLabelText('Starter name'), { target: { value: 'Review kit' } })
    fireEvent.change(within(dialog).getByLabelText('Category'), { target: { value: 'review' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save starter' }))
    expect(await screen.findByText('Saved the starter Review kit.')).toBeInTheDocument()
    expect(server.calls.find((c) => c.path.includes('/starters/from-workflow-version/'))!.body).toEqual({ name: 'Review kit', category: 'review' })
  })

  it('opens a version\'s diagram in a dialog and closes it with Escape', async () => {
    fakeDefinition([W])
    renderAt(at('/versions'))
    fireEvent.click(await screen.findByRole('button', { name: 'View v3' }))
    const dialog = await screen.findByRole('dialog', { name: 'Diagram of v3' })
    expect(dialog).toBeInTheDocument()
    fireEvent.keyDown(dialog, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('goes to the comparison with the version chosen', async () => {
    fakeDefinition([W])
    renderAt(at('/versions'))
    fireEvent.click(await screen.findByRole('button', { name: 'Compare v2' }))
    expect(where()).toBe(at(`/diff?base=${W.active_version_id!.slice(0, -2)}e2&target=${W.active_version_id}`))
  })

  it('shows only what a reader may do: look, export, compare and re-check', async () => {
    await readOnlyPlatform()
    fakeDefinition([W])
    renderAt(at('/versions'))
    await screen.findByText('v3')
    for (const name of ['Promote v2', 'Clone v3', 'Save as starter v3']) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    for (const name of ['View v3', 'Export v3', 'Compare v3', 'Re-check v3']) expect(screen.getByRole('button', { name })).toBeInTheDocument()
  })
})

describe('D2 nodes and diff tabs', () => {
  it('lists the human steps of the active version with names, the tenant\'s level words and default people', async () => {
    fakeDefinition([W])
    renderAt(at('/nodes'))
    expect(await screen.findByText('Review request')).toBeInTheDocument()
    expect(screen.getByText('Task_approve')).toBeInTheDocument()
    expect(screen.getByText('Finance')).toBeInTheDocument()
    expect(await screen.findByText('Ada Lovelace, Unknown user')).toBeInTheDocument()
    expect(screen.getByText('Nobody')).toBeInTheDocument()
    expect(screen.getByText('Waits for supplier-quote')).toBeInTheDocument()
  })

  it('says there is nothing to list before the first publish', async () => {
    fakeDefinition([wire(7, { has_draft: true })])
    renderAt(at('/nodes'))
    expect(await screen.findByText('No version has been published yet, so there are no steps to list.')).toBeInTheDocument()
  })

  it('compares two versions and says what changed', async () => {
    const server = fakeDefinition([W])
    renderAt(at(`/diff?base=${W.active_version_id}&target=d-${ID}`))
    expect(await screen.findByText('Structural change')).toBeInTheDocument()
    expect(screen.getByText('Legal')).toBeInTheDocument()
    expect(screen.getByText('dept/Task_review')).toBeInTheDocument()
    expect(screen.getByText('Change 1')).toBeInTheDocument()
    expect(server.callsTo('GET', `/api/v1/workflows/${ID}/versions/${W.active_version_id}/diff/d-${ID}`)).toHaveLength(1)
  })

  it('asks for two different versions, and for at least two versions', async () => {
    fakeDefinition([W])
    renderAt(at(`/diff?base=${W.active_version_id}&target=${W.active_version_id}`))
    expect(await screen.findByText('Choose two different versions.')).toBeInTheDocument()
    cleanup()
    fakeDefinition([published(9, { active_version_number: 1 })])
    renderAt(`/t/demo/workflows/${published(9).id}/diff`)
    expect(await screen.findByText('A comparison needs at least two versions.')).toBeInTheDocument()
  })
})
