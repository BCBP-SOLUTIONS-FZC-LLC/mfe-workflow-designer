// D3's properties panel (LLD §6.3, spec D3, guide §7): what each kind of element offers, what each field writes (as a patch
// the canvas applies in one command), and what it refuses to write. The modeler is a stub that reports whatever element the
// test picks and records the patches it is given; pickers read a fake IAM, registry and module library.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core'
import App from '../../src/App'
import { currentPlatform, startPlatform } from '../fixtures/platform'
import { ADA, BOB, CY, DEPT_FIN, DEPT_OLD, DEPT_SLASH, fakeDefinition, published } from '../fixtures/fakeDefinition'
import StubCanvas, { canvasCalls, pick } from '../fixtures/stubCanvas'

rs.mock('../../src/presentation/features/editor/DiagramCanvas', () => ({ default: StubCanvas }))

const W = published(7, { name: 'Tender review', has_draft: true })
const view = (over: Record<string, unknown>) => ({ id: 'El_1', type: 'bpmn:UserTask', name: 'Review', lanes: [], inputs: [], outputs: [], ...over })

async function open(element: Record<string, unknown>, readOnly = false) {
  if (readOnly) startPlatform(['read:workflows'])
  const server = fakeDefinition([W])
  const { Wrapper } = currentPlatform()
  render(
    <Wrapper>
      <MemoryRouter initialEntries={[`/t/demo/workflows/${W.id}/edit`]}>
        <Routes>
          <Route path="/t/demo/workflows/*" element={<App />} />
        </Routes>
      </MemoryRouter>
    </Wrapper>,
  )
  await screen.findByLabelText('Diagram XML')
  pick.view = element
  fireEvent.click(screen.getByRole('button', { name: 'pick element' }))
  return server
}
const last = () => canvasCalls.updated.at(-1)
const panel = () => screen.getByRole('region', { name: 'Selected element' })

beforeEach(() => {
  canvasCalls.updated.length = 0
  pick.view = null
})
afterEach(() => {
  rs.unstubAllGlobals()
  cleanup()
})

describe('properties panel: the basics', () => {
  it('asks to select something when nothing is, and shows the kind and id when something is', async () => {
    await open(view({}))
    expect(within(panel()).getByText('UserTask · El_1')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'pick nothing' }))
    expect(within(panel()).getByText('Select an element to see it.')).toBeInTheDocument()
  })

  it('renames an element', async () => {
    await open(view({}))
    fireEvent.change(within(panel()).getByLabelText('Name'), { target: { value: 'Check request' } })
    expect(last()).toEqual(['El_1', { name: 'Check request' }])
  })

  it('has no inputs at all for a reader', async () => {
    await open(view({ lane: { id: 'L', name: 'Finance', deptId: DEPT_FIN }, level: 'reviewer' }), true)
    for (const select of within(panel()).getAllByRole('combobox')) expect(select).toBeDisabled()
    expect(within(panel()).getByLabelText('Due date')).toBeDisabled()
  })
})

describe('properties panel: a lane', () => {
  const lane = { id: 'Lane_1', type: 'bpmn:Lane', name: 'Untitled' }

  it('offers the active departments and writes the department and a matching name', async () => {
    await open(view(lane))
    const select = await within(panel()).findByLabelText('Department')
    await waitFor(() => expect(within(select).queryByRole('option', { name: 'Finance' })).toBeInTheDocument())
    expect(within(select).queryByRole('option', { name: 'Old Dept' })).not.toBeInTheDocument()
    expect(within(panel()).getByText('Choose the department for this lane')).toBeInTheDocument()
    fireEvent.change(select, { target: { value: DEPT_FIN } })
    expect(last()).toEqual(['Lane_1', { deptId: DEPT_FIN, name: 'Finance' }])
  })

  it('keeps the lane\'s name when the department\'s name would be refused (a "/" in it), and says what is wrong with a name that already is', async () => {
    await open(view({ ...lane, name: 'Ops/Field' }))
    expect(within(panel()).getByText('A lane name cannot contain /, :: or ~.')).toBeInTheDocument()
    const select = await within(panel()).findByLabelText('Department')
    await waitFor(() => expect(within(select).queryByRole('option', { name: 'Ops/Field' })).toBeInTheDocument())
    fireEvent.change(select, { target: { value: DEPT_SLASH } })
    expect(last()).toEqual(['Lane_1', { deptId: DEPT_SLASH }])
  })

  it('shows a retired department as retired and asks for an active one', async () => {
    await open(view({ ...lane, name: 'Old Dept', deptId: DEPT_OLD }))
    expect(await within(panel()).findByRole('option', { name: 'Old Dept (retired)' })).toBeInTheDocument()
    expect(within(panel()).getByText('This department was retired. Choose an active one.')).toBeInTheDocument()
  })

  it('marks the lane as an outside party', async () => {
    await open(view({ ...lane, deptId: DEPT_FIN, ignore: false }))
    fireEvent.click(within(panel()).getByLabelText('Outside party (drawn, never run)'))
    expect(last()).toEqual(['Lane_1', { ignore: true }])
  })

  it('marks a pool as an outside party', async () => {
    await open(view({ id: 'P_1', type: 'bpmn:Participant', name: 'Supplier', ignore: false }))
    fireEvent.click(within(panel()).getByLabelText('Outside party (drawn, never run)'))
    expect(last()).toEqual(['P_1', { ignore: true }])
  })
})

describe('properties panel: a user task', () => {
  const inLane = { lane: { id: 'Lane_fin', name: 'Finance', deptId: DEPT_FIN } }

  it('says a step must sit in a lane', async () => {
    await open(view({}))
    expect(within(panel()).getByText('Put this step in a department lane')).toBeInTheDocument()
  })

  it('writes the step type, with plain words for the three types', async () => {
    await open(view(inLane))
    const select = within(panel()).getByLabelText('Step type')
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['Choose…', 'Prepare', 'Review', 'Approve'])
    fireEvent.change(select, { target: { value: 'review' } })
    expect(last()).toEqual(['El_1', { stepType: 'review' }])
  })

  it('shows a step type the editor does not know as it was sent', async () => {
    await open(view({ ...inLane, stepType: 'sign-off' }))
    expect(within(within(panel()).getByLabelText('Step type')).getByRole('option', { name: 'sign-off' })).toBeInTheDocument()
  })

  it('writes the level, shown with the tenant\'s own words', async () => {
    await open(view(inLane))
    const select = within(panel()).getByLabelText('Required level')
    await waitFor(() => expect(within(select).queryByRole('option', { name: 'Checker' })).toBeInTheDocument())
    expect(within(select).getByRole('option', { name: 'approver' })).toBeInTheDocument()
    fireEvent.change(select, { target: { value: 'reviewer' } })
    expect(last()).toEqual(['El_1', { level: 'reviewer' }])
  })

  it('cannot pick a person before the lane has a department and the step a level, and says why', async () => {
    await open(view({ lane: { id: 'L', name: 'Untitled' } }))
    expect(within(panel()).getByLabelText('Default person')).toBeDisabled()
    expect(within(panel()).getByText("Choose the department for this step's lane first.")).toBeInTheDocument()
    cleanup()
    await open(view(inLane))
    expect(within(panel()).getByLabelText('Default person')).toBeDisabled()
    expect(within(panel()).getByText('Choose a level first.')).toBeInTheDocument()
  })

  it('offers only the department\'s members who hold the level, by name, and writes the ID', async () => {
    await open(view({ ...inLane, level: 'reviewer' }))
    const select = within(panel()).getByLabelText('Default person')
    await waitFor(() => expect(within(select).queryByRole('option', { name: 'Ada Lovelace' })).toBeInTheDocument())
    expect(within(select).getByRole('option', { name: 'Cy Reed' })).toBeInTheDocument()
    expect(within(select).queryByRole('option', { name: 'Bob Stone' })).not.toBeInTheDocument()
    fireEvent.change(select, { target: { value: CY } })
    expect(last()).toEqual(['El_1', { person: CY }])
    fireEvent.change(select, { target: { value: '' } })
    expect(last()).toEqual(['El_1', { person: null }])
  })

  it('keeps a person who is no longer eligible visible, marked, so the author can replace them', async () => {
    await open(view({ ...inLane, level: 'reviewer', person: BOB }))
    expect(await within(panel()).findByRole('option', { name: 'Bob Stone (not eligible at this level)' })).toBeInTheDocument()
  })

  it('writes a due date that passes the rules, empties it with null, and does not write one that fails', async () => {
    await open(view(inLane))
    const due = within(panel()).getByLabelText('Due date')
    fireEvent.change(due, { target: { value: 'tomorrow' } })
    expect(canvasCalls.updated).toHaveLength(0)
    expect(within(panel()).getByText('Use a full date and time')).toBeInTheDocument()
    fireEvent.change(due, { target: { value: '2026-12-01T09:00:00Z' } })
    expect(last()).toEqual(['El_1', { dueDate: '2026-12-01T09:00:00Z' }])
    expect(within(panel()).queryByText('Use a full date and time')).not.toBeInTheDocument()
    fireEvent.change(due, { target: { value: '' } })
    expect(last()).toEqual(['El_1', { dueDate: null }])
    fireEvent.change(within(panel()).getByLabelText('Follow-up date'), { target: { value: '2026-11-28T09:00:00+04:00' } })
    expect(last()).toEqual(['El_1', { followUpDate: '2026-11-28T09:00:00+04:00' }])
  })
})

describe('properties panel: a connector task', () => {
  const connector = { id: 'Task_c', type: 'bpmn:ServiceTask', name: 'Store', connectorType: 'storage' }

  it('lists the connector types from the registry and writes the choice', async () => {
    await open(view({ ...connector, connectorType: undefined }))
    const select = await within(panel()).findByLabelText('Connector')
    await waitFor(() => expect(within(select).queryByRole('option', { name: 'Store a document' })).toBeInTheDocument())
    expect(within(select).getByRole('option', { name: 'Call a web service' })).toBeInTheDocument()
    fireEvent.change(select, { target: { value: 'rest-call' } })
    expect(last()).toEqual(['Task_c', { connectorType: 'rest-call' }])
  })

  it('builds one input per field that is not a secret, and never an input for a secret', async () => {
    await open(view(connector))
    expect(await within(panel()).findByLabelText('provider (required)')).toBeInTheDocument()
    expect(within(panel()).getByLabelText('key (required)')).toBeInTheDocument()
    expect(within(panel()).getByLabelText('overwrite')).toBeInTheDocument()
    expect(within(panel()).queryByLabelText('accessKey')).not.toBeInTheDocument()
    expect(within(panel()).queryByRole('textbox', { name: /accessKey/ })).not.toBeInTheDocument()
    expect(within(panel()).getByText('Uses the stored accessKey credential.')).toBeInTheDocument()
    expect(within(panel()).getByRole('link', { name: 'Set it under Connectors' })).toHaveAttribute('href', '/t/demo/workflows/connectors')
  })

  it('writes inputs as literal text, a variable, an enum choice or a bool, keeping the others', async () => {
    await open(view({ ...connector, inputs: [{ source: 'aws-s3', target: 'provider' }] }))
    fireEvent.change(await within(panel()).findByLabelText('key (required)'), { target: { value: '=request_id' } })
    expect(last()).toEqual(['Task_c', { inputs: [{ source: 'aws-s3', target: 'provider' }, { source: '=request_id', target: 'key' }] }])
    fireEvent.change(within(panel()).getByLabelText('provider (required)'), { target: { value: 'azure-blob' } })
    expect(last()![1]).toEqual({ inputs: [{ source: 'azure-blob', target: 'provider' }] })
    fireEvent.change(within(panel()).getByLabelText('overwrite'), { target: { value: 'true' } })
    expect(last()![1]).toEqual({ inputs: [{ source: 'aws-s3', target: 'provider' }, { source: 'true', target: 'overwrite' }] })
  })

  it('writes where each result is kept', async () => {
    await open(view({ ...connector, outputs: [] }))
    fireEvent.change(await within(panel()).findByLabelText('contentRef'), { target: { value: 'stored_document' } })
    expect(last()).toEqual(['Task_c', { outputs: [{ source: 'contentRef', target: 'stored_document' }] }])
  })

  it('warns about a connector type the registry does not have', async () => {
    await open(view({ ...connector, connectorType: 'telegraph' }))
    expect(await within(panel()).findByRole('option', { name: 'telegraph (unavailable)' })).toBeInTheDocument()
    expect(within(panel()).getByText("This connector type isn't available")).toBeInTheDocument()
  })
})

describe('properties panel: a module call', () => {
  const call = (over: Record<string, unknown> = {}) =>
    view({
      id: 'Call_1',
      type: 'bpmn:CallActivity',
      name: 'Legal check',
      lane: { id: 'L1', name: 'Finance', deptId: DEPT_FIN },
      lanes: [{ id: 'L1', name: 'Finance', deptId: DEPT_FIN }, { id: 'L2', name: 'Procurement' }],
      called: { processId: '', depts: {}, assignees: {} },
      ...over,
    })

  it('lists the modules and writes the choice, clearing the mappings that belonged to the old one', async () => {
    await open(call())
    const select = await within(panel()).findByLabelText('Module')
    await waitFor(() => expect(within(select).queryByRole('option', { name: 'Legal check' })).toBeInTheDocument())
    fireEvent.change(select, { target: { value: 'Legal_check' } })
    expect(last()).toEqual(['Call_1', { calledProcessId: 'Legal_check', versionTag: null, depts: null, assignees: null }])
  })

  it('maps each open lane of the module onto a lane of this process, and keeps the others', async () => {
    await open(call({ called: { processId: 'Legal_check', depts: {}, assignees: {} } }))
    const select = await within(panel()).findByLabelText('Checker')
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual(['Choose…', 'Finance', 'Procurement'])
    expect(within(panel()).queryByLabelText('Fixed')).not.toBeInTheDocument()
    fireEvent.change(select, { target: { value: 'Finance' } })
    expect(last()).toEqual(['Call_1', { depts: { Checker: 'Finance' } }])
  })

  it('asks for a person per open step, from the department that step runs in, at its level', async () => {
    await open(call({ called: { processId: 'Legal_check', depts: { Checker: 'Finance' }, assignees: {} } }))
    const review = await within(panel()).findByLabelText('Legal review')
    await waitFor(() => expect(within(review).queryByRole('option', { name: 'Ada Lovelace' })).toBeInTheDocument())
    expect(within(review).queryByRole('option', { name: 'Bob Stone' })).not.toBeInTheDocument()
    fireEvent.change(review, { target: { value: ADA } })
    expect(last()).toEqual(['Call_1', { assignees: { Legal_review: ADA } }])
    // The second step runs in a lane the module fixed to Legal: Bob is the approver there.
    const sign = within(panel()).getByLabelText('Legal sign-off')
    await waitFor(() => expect(within(sign).queryByRole('option', { name: 'Bob Stone' })).toBeInTheDocument())
    fireEvent.change(sign, { target: { value: BOB } })
    expect(last()).toEqual(['Call_1', { assignees: { Legal_sign: BOB } }])
  })

  it('cannot pick a person for a step whose lane is not mapped yet', async () => {
    await open(call({ lane: { id: 'L', name: 'Untitled' }, lanes: [], called: { processId: 'Legal_check', depts: {}, assignees: {} } }))
    const review = await within(panel()).findByLabelText('Legal review')
    expect(review).toBeDisabled()
  })

  it('writes a version pin, and removes it when emptied', async () => {
    await open(call({ called: { processId: 'Legal_check', versionTag: '1', depts: {}, assignees: {} } }))
    const pin = within(panel()).getByLabelText('Pin to module version')
    expect(pin).toHaveValue('1')
    fireEvent.change(pin, { target: { value: '2' } })
    expect(last()).toEqual(['Call_1', { versionTag: '2' }])
    fireEvent.change(pin, { target: { value: '' } })
    expect(last()).toEqual(['Call_1', { versionTag: null }])
  })

  it('warns about a module the library does not have', async () => {
    await open(call({ called: { processId: 'Gone_module', depts: {}, assignees: {} } }))
    expect(await within(panel()).findByRole('option', { name: 'Gone_module (unavailable)' })).toBeInTheDocument()
    expect(within(panel()).getByText('Check the module this step calls')).toBeInTheDocument()
  })
})

describe('properties panel: flows, gateways and boundaries', () => {
  it('writes a condition on a flow out of an exclusive gateway, and says which flow is the default', async () => {
    await open(view({ id: 'Flow_1', type: 'bpmn:SequenceFlow', name: '', fromExclusiveGateway: true, isDefaultFlow: true }))
    expect(within(panel()).getByText('This is the default path: it is taken when no condition matches.')).toBeInTheDocument()
    fireEvent.change(within(panel()).getByLabelText('Condition'), { target: { value: '= decision = "approved"' } })
    expect(last()).toEqual(['Flow_1', { condition: '= decision = "approved"' }])
    cleanup()
    await open(view({ id: 'Flow_3', type: 'bpmn:SequenceFlow', name: '', fromExclusiveGateway: true, isDefaultFlow: false, condition: '= decision = "reject"' }))
    expect(within(panel()).getByLabelText('Condition')).toHaveValue('= decision = "reject"')
    fireEvent.change(within(panel()).getByLabelText('Condition'), { target: { value: '' } })
    expect(last()).toEqual(['Flow_3', { condition: null }])
  })

  it('offers no condition on a flow that does not leave an exclusive gateway, and no name field for a flow', async () => {
    await open(view({ id: 'Flow_2', type: 'bpmn:SequenceFlow', name: '', fromExclusiveGateway: false }))
    expect(within(panel()).queryByLabelText('Condition')).not.toBeInTheDocument()
    expect(within(panel()).queryByLabelText('Name')).not.toBeInTheDocument()
  })

  it('reminds what a gateway needs', async () => {
    await open(view({ id: 'G1', type: 'bpmn:ExclusiveGateway', name: 'Accepted?' }))
    expect(within(panel()).getByText('Put a condition on every outgoing path but one.')).toBeInTheDocument()
    cleanup()
    await open(view({ id: 'G2', type: 'bpmn:InclusiveGateway', name: '' }))
    expect(within(panel()).getByText('Outgoing paths of an inclusive gateway carry no conditions.')).toBeInTheDocument()
  })

  it('writes a timer\'s deadline only when it is a positive duration, and whether it interrupts', async () => {
    await open(view({ id: 'B1', type: 'bpmn:BoundaryEvent', name: '', boundary: { kind: 'timer', duration: 'PT48H', interrupting: false } }))
    const duration = within(panel()).getByLabelText('Deadline')
    fireEvent.change(duration, { target: { value: '48 hours' } })
    expect(canvasCalls.updated).toHaveLength(0)
    expect(within(panel()).getByText('Use a duration like PT48H')).toBeInTheDocument()
    fireEvent.change(duration, { target: { value: 'P5D' } })
    expect(last()).toEqual(['B1', { timerDuration: 'P5D' }])
    fireEvent.click(within(panel()).getByLabelText('Interrupts the step'))
    expect(last()).toEqual(['B1', { interrupting: true }])
  })

  it('names the message of a message boundary', async () => {
    await open(view({ id: 'B2', type: 'bpmn:BoundaryEvent', name: '', boundary: { kind: 'message', interrupting: true } }))
    fireEvent.change(within(panel()).getByLabelText('Message name'), { target: { value: 'request-withdrawn' } })
    expect(last()).toEqual(['B2', { messageName: 'request-withdrawn' }])
  })

  it('has nothing to set on an error boundary but says what it catches', async () => {
    await open(view({ id: 'B3', type: 'bpmn:BoundaryEvent', name: '', boundary: { kind: 'error', interrupting: true } }))
    expect(within(panel()).getByText('Catches an error from the sub-process or module it is attached to.')).toBeInTheDocument()
    expect(within(panel()).queryByLabelText('Interrupts the step')).not.toBeInTheDocument()
  })
})
