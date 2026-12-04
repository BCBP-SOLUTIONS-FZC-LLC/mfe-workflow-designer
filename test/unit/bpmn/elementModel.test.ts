// The properties panel's model edits against the real moddle and reference.bpmn (guide §7, §8): what each element reads as,
// what each patch writes, and that a written file reads back to what was set.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from '@rstest/core'
import type { ElementPatch } from '../../../src/domain/entities/element'
import { describeElement, patchFor } from '../../../src/infrastructure/bpmn/elementModel'
import { allElements, createModdle, extensionValues, readBpmn, writeBpmn, type ModdleElement } from '../../../src/infrastructure/bpmn/moddle'

const REFERENCE = readFileSync(resolve(__dirname, '../../../docs/definition-service/reference.bpmn'), 'utf8')
const moddle = createModdle() as unknown as { create: (t: string, a?: Record<string, unknown>) => unknown }

async function load() {
  const { definitions } = await readBpmn(REFERENCE)
  const byId = (id: string) => allElements(definitions).find((e) => e.id === id)!
  return { definitions, byId }
}

/** What bpmn-js's `modeling.updateProperties` does with the result, here on the model alone. */
function apply(bo: ModdleElement, props: Record<string, unknown>) {
  for (const [key, value] of Object.entries(props)) (bo as Record<string, unknown>)[key] = value
}

async function roundTrip(definitions: ModdleElement) {
  const again = (await readBpmn(await writeBpmn(definitions))).definitions
  return (id: string) => allElements(again).find((e) => e.id === id)!
}

describe('describeElement on reference.bpmn', () => {
  it('reads a user task: step type, level, person, and the lane it sits in', async () => {
    const { byId } = await load()
    const view = describeElement(byId('Task_review'))
    expect(view).toMatchObject({ type: 'bpmn:UserTask', name: 'Review request', stepType: 'review', level: 'reviewer' })
    expect(view.person).toMatch(/^[0-9a-f-]{36}$/)
    expect(view.lane).toMatchObject({ id: 'Lane_finance', name: 'Finance' })
    expect(view.lane?.deptId).toMatch(/^[0-9a-f-]{36}$/)
    expect(view.lanes.map((l) => l.id)).toEqual(['Lane_procurement', 'Lane_finance'])
  })

  it('reads a lane, and a pool marked as an outside party', async () => {
    const { byId } = await load()
    expect(describeElement(byId('Lane_procurement'))).toMatchObject({ type: 'bpmn:Lane', name: 'Procurement', ignore: false })
    expect(describeElement(byId('Lane_procurement')).deptId).toMatch(/^[0-9a-f-]{36}$/)
    expect(describeElement(byId('P_supplier')).ignore).toBe(true)
    expect(describeElement(byId('P_purchase')).ignore).toBe(false)
  })

  it('reads a connector task with its inputs and outputs', async () => {
    const { byId } = await load()
    const view = describeElement(byId('Task_store'))
    expect(view.connectorType).toBe('storage')
    expect(view.inputs).toContainEqual({ source: '=request_id', target: 'key' })
    expect(view.outputs).toContainEqual({ source: 'contentRef', target: 'stored_document' })
  })

  it('reads a module call: the module, its version pin, and the Depts and Assignees mappings', async () => {
    const { byId } = await load()
    const view = describeElement(byId('Call_legal'))
    expect(view.called?.processId).toBe('Legal_check')
    expect(typeof view.called?.depts).toBe('object')
    expect(typeof view.called?.assignees).toBe('object')
  })

  it('reads a condition, and whether a flow leaves an exclusive gateway', async () => {
    const { byId } = await load()
    const reject = describeElement(byId('Flow_reject'))
    expect(reject).toMatchObject({ fromExclusiveGateway: true, condition: '= decision = "reject"', isDefaultFlow: false })
    expect(describeElement(byId('Flow_accept')).isDefaultFlow).toBe(true)
    expect(describeElement(byId('Flow_start')).fromExclusiveGateway).toBe(false)
  })

  it('reads the three boundary kinds', async () => {
    const { byId } = await load()
    expect(describeElement(byId('Boundary_chase')).boundary).toEqual({ kind: 'timer', duration: 'PT48H', interrupting: false })
    expect(describeElement(byId('Boundary_withdrawn')).boundary).toMatchObject({ kind: 'message', interrupting: true })
    expect(describeElement(byId('Boundary_rejected')).boundary).toMatchObject({ kind: 'error', interrupting: true })
  })
})

describe('patchFor', () => {
  async function edit(id: string, patch: ElementPatch) {
    const { definitions, byId } = await load()
    const bo = byId(id)
    const result = patchFor(moddle, bo, patch, definitions)
    apply(bo, result.props)
    if (result.processProps) apply((bo as Record<string, ModdleElement>)['processRef']!, result.processProps)
    return { before: describeElement(byId(id)), after: async () => describeElement((await roundTrip(definitions))(id)), definitions, bo }
  }

  it('sets a lane\'s department and name, and keeps its other properties', async () => {
    const r = await edit('Lane_procurement', { deptId: '019a7c3e-0000-7000-8000-0000000d00aa', name: 'Legal' })
    expect(r.before).toMatchObject({ name: 'Legal', deptId: '019a7c3e-0000-7000-8000-0000000d00aa' })
    expect(await r.after()).toMatchObject({ name: 'Legal', deptId: '019a7c3e-0000-7000-8000-0000000d00aa', ignore: false })
  })

  it('marks a lane and a pool as an outside party, and unmarks them', async () => {
    const lane = await edit('Lane_finance', { ignore: true })
    expect((await lane.after()).ignore).toBe(true)
    expect((await lane.after()).deptId).toBeDefined()
    const pool = await edit('P_purchase', { ignore: true })
    expect((await pool.after()).ignore).toBe(true)
    const unmark = await edit('P_supplier', { ignore: false })
    expect((await unmark.after()).ignore).toBe(false)
  })

  it('removes a lane\'s department with null', async () => {
    const r = await edit('Lane_finance', { deptId: null })
    expect((await r.after()).deptId).toBeUndefined()
  })

  it('sets a step type and a default person on a user task, writing one AssignmentDefinition', async () => {
    const person = '019a7c3e-0000-7000-8000-0000000000aa'
    const r = await edit('Task_review', { stepType: 'approve', person })
    expect(await r.after()).toMatchObject({ stepType: 'approve', level: 'reviewer', person })
    expect(extensionValues(r.bo, 'zeebe:AssignmentDefinition')).toHaveLength(1)
  })

  it('writes a level and clears the person chosen for the old one', async () => {
    const r = await edit('Task_review', { level: 'approver' })
    const after = await r.after()
    expect(after.level).toBe('approver')
    expect(after.person).toBeUndefined()
  })

  it('keeps the person when the same level is set again', async () => {
    const { byId } = await load()
    const person = describeElement(byId('Task_review')).person
    const r = await edit('Task_review', { level: 'reviewer' })
    expect((await r.after()).person).toBe(person)
  })

  it('writes and removes due and follow-up dates', async () => {
    const r = await edit('Task_review', { dueDate: '2026-12-01T09:00:00Z', followUpDate: '2026-11-28T09:00:00Z' })
    expect(await r.after()).toMatchObject({ dueDate: '2026-12-01T09:00:00Z', followUpDate: '2026-11-28T09:00:00Z' })
    const cleared = await edit('Task_review', { dueDate: null, followUpDate: null })
    const view = await cleared.after()
    expect(view.dueDate).toBeUndefined()
    expect(extensionValues(cleared.bo, 'zeebe:TaskSchedule')).toHaveLength(0)
  })

  it('changes a connector type and clears the mapping of the old one; a new mapping can be written with it', async () => {
    const r = await edit('Task_store', { connectorType: 'rest-call' })
    expect(await r.after()).toMatchObject({ connectorType: 'rest-call', inputs: [], outputs: [] })
    const both = await edit('Task_store', { connectorType: 'rest-call', inputs: [{ source: 'https://example.com', target: 'url' }] })
    expect(await both.after()).toMatchObject({ connectorType: 'rest-call', inputs: [{ source: 'https://example.com', target: 'url' }] })
  })

  it('writes a connector\'s inputs and outputs, and keeps the type', async () => {
    const r = await edit('Task_store', { inputs: [{ source: 'aws-s3', target: 'provider' }], outputs: [{ source: 'contentRef', target: 'doc' }] })
    expect(await r.after()).toMatchObject({ connectorType: 'storage', inputs: [{ source: 'aws-s3', target: 'provider' }], outputs: [{ source: 'contentRef', target: 'doc' }] })
  })

  it('writes a module call: process, version pin, Depts and Assignees as JSON, keeping other inputs', async () => {
    const person = '019a7c3e-0000-7000-8000-0000000000bb'
    const r = await edit('Call_legal', { calledProcessId: 'Docs_exchange', versionTag: '2', depts: { Sender: 'Procurement' }, assignees: { M_send: person } })
    const view = await r.after()
    expect(view.called).toMatchObject({ processId: 'Docs_exchange', versionTag: '2', depts: { Sender: 'Procurement' }, assignees: { M_send: person } })
    const without = await edit('Call_legal', { versionTag: null, depts: null })
    expect((await without.after()).called?.versionTag).toBeUndefined()
    expect((await without.after()).called?.depts).toEqual({})
  })

  it('sets and clears a condition on a flow', async () => {
    const r = await edit('Flow_reject', { condition: '= decision = "no"' })
    expect((await r.after()).condition).toBe('= decision = "no"')
    const cleared = await edit('Flow_reject', { condition: null })
    expect((await cleared.after()).condition).toBeUndefined()
  })

  it('sets a timer duration and whether the boundary interrupts', async () => {
    const r = await edit('Boundary_chase', { timerDuration: 'P5D', interrupting: true })
    expect((await r.after()).boundary).toEqual({ kind: 'timer', duration: 'P5D', interrupting: true })
  })

  it('names a message boundary\'s message, reusing a message that already has the name and creating one that has not', async () => {
    const { definitions, byId } = await load()
    const bo = byId('Boundary_withdrawn')
    const before = (definitions['rootElements'] as ModdleElement[]).filter((r) => r.$type === 'bpmn:Message').length
    apply(bo, patchFor(moddle, bo, { messageName: 'request-withdrawn' }, definitions).props)
    expect((definitions['rootElements'] as ModdleElement[]).filter((r) => r.$type === 'bpmn:Message')).toHaveLength(before)
    apply(bo, patchFor(moddle, bo, { messageName: 'client-cancelled' }, definitions).props)
    expect((definitions['rootElements'] as ModdleElement[]).filter((r) => r.$type === 'bpmn:Message')).toHaveLength(before + 1)
    expect(describeElement(bo).boundary).toMatchObject({ kind: 'message', messageName: 'client-cancelled' })
    const again = (await roundTrip(definitions))('Boundary_withdrawn')
    expect(describeElement(again).boundary?.messageName).toBe('client-cancelled')
  })

  it('does not turn a message boundary into a timer', async () => {
    const r = await edit('Boundary_withdrawn', { timerDuration: 'PT1H' })
    expect((await r.after()).boundary?.kind).toBe('message')
  })

  it('renames an element and leaves the rest alone', async () => {
    const before = (await load()).byId('Task_review')
    const person = describeElement(before).person
    const r = await edit('Task_review', { name: 'Check request' })
    expect(await r.after()).toMatchObject({ name: 'Check request', stepType: 'review', level: 'reviewer', person })
  })

  it('leaves a patch about nothing the element has as an empty change', async () => {
    const { definitions, byId } = await load()
    expect(patchFor(moddle, byId('Start_request'), { stepType: 'prep' }, definitions).props['extensionElements']).toBeDefined()
    expect(patchFor(moddle, byId('Start_request'), {}, definitions).props).toEqual({})
  })
})
