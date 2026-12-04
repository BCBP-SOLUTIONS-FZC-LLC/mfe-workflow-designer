// The zeebe moddle extension against docs/definition-service/reference.bpmn, the Workflow team's file that publishes as is
// (guide §11): it opens with no warning, every zeebe element survives a round trip, the editor-field values read back
// where the guide says they live, and an unknown zeebe element is kept. The service's own validate answers are pinned in
// test/contract; this proves the model side of the same file.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from '@rstest/core'
import { allElements, authoredSecretInputs, extensionValues, readBpmn, writeBpmn, zeebeProperty, type ModdleElement } from '../../../src/infrastructure/bpmn/moddle'

const REFERENCE = readFileSync(resolve(__dirname, '../../../docs/definition-service/reference.bpmn'), 'utf8')
const zeebeTags = (xml: string) => (xml.match(/<zeebe:[A-Za-z]+/g) ?? []).sort()
const byId = (definitions: ModdleElement, id: string) => allElements(definitions).find((e) => e.id === id)!
const ofType = (definitions: ModdleElement, type: string) => allElements(definitions).filter((e) => e.$type === type)

describe('reading reference.bpmn with the zeebe extension', () => {
  it('opens with no warning', async () => {
    expect((await readBpmn(REFERENCE)).warnings).toEqual([])
  })

  it('keeps every zeebe element through a read and a write', async () => {
    const { definitions } = await readBpmn(REFERENCE)
    expect(zeebeTags(await writeBpmn(definitions))).toEqual(zeebeTags(REFERENCE))
  })

  it('writes a file that reads back to the same values (a second round changes nothing)', async () => {
    const once = await writeBpmn((await readBpmn(REFERENCE)).definitions)
    const twice = await writeBpmn((await readBpmn(once)).definitions)
    expect(twice).toBe(once)
  })

  it('reads the editor fields where the guide says they live', async () => {
    const { definitions } = await readBpmn(REFERENCE)
    const lanes = ofType(definitions, 'bpmn:Lane')
    expect(lanes.length).toBeGreaterThan(0)
    for (const lane of lanes.filter((l) => zeebeProperty(l, 'dept_id'))) expect(zeebeProperty(lane, 'dept_id')).toMatch(/^[0-9a-f-]{36}$/)

    const review = byId(definitions, 'Task_review')
    expect(extensionValues(review, 'zeebe:TaskDefinition')[0]).toMatchObject({ type: 'review' })
    expect(extensionValues(review, 'zeebe:AssignmentDefinition')[0]).toMatchObject({ candidateGroups: 'reviewer' })
    expect(extensionValues(review, 'zeebe:AssignmentDefinition')[0]!['candidateUsers']).toMatch(/^[0-9a-f-]{36}$/)

    const store = byId(definitions, 'Task_store')
    expect(extensionValues(store, 'zeebe:TaskDefinition')[0]).toMatchObject({ type: 'connector:storage' })
    const io = extensionValues(store, 'zeebe:IoMapping')[0]!
    expect((io['inputParameters'] as ModdleElement[]).map((i) => [i['source'], i['target']])).toContainEqual(['=request_id', 'key'])
    expect((io['outputParameters'] as ModdleElement[]).map((o) => [o['source'], o['target']])).toContainEqual(['contentRef', 'stored_document'])

    const call = byId(definitions, 'Call_legal')
    expect(extensionValues(call, 'zeebe:CalledElement')[0]).toMatchObject({ processId: 'Legal_check' })
  })

  it('reads the outside-party mark on the supplier pool', async () => {
    const { definitions } = await readBpmn(REFERENCE)
    expect(zeebeProperty(byId(definitions, 'Supplier_party'), 'ignore')).toBe('true')
  })

  it('warns about a zeebe element it has no type for, because writing the model back would drop it', async () => {
    // bpmn-moddle drops unknown content in a registered namespace and says so. The editor must show that warning and
    // refuse to autosave over it (build step 6), or a file from the service would silently lose the element.
    const withUnknown = REFERENCE.replace('<zeebe:taskDefinition type="review"/>', '<zeebe:taskDefinition type="review"/><zeebe:futureThing flavour="x"/>')
    expect(withUnknown).not.toBe(REFERENCE)
    const { definitions, warnings } = await readBpmn(withUnknown)
    expect(warnings.join('\n')).toContain('futureThing')
    expect(await writeBpmn(definitions)).not.toContain('futureThing')
  })

  it('writes an edit: a default person set on the model comes out in the XML and reads back', async () => {
    const { definitions } = await readBpmn(REFERENCE)
    const person = '019a7c3e-0000-7000-8000-0000000000ff'
    extensionValues(byId(definitions, 'Task_review'), 'zeebe:AssignmentDefinition')[0]!['candidateUsers'] = person
    const xml = await writeBpmn(definitions)
    expect(xml).toContain(`candidateUsers="${person}"`)
    expect(extensionValues(byId((await readBpmn(xml)).definitions, 'Task_review'), 'zeebe:AssignmentDefinition')[0]).toMatchObject({ candidateUsers: person })
  })

  it('rejects text that is not well-formed XML', async () => {
    await expect(readBpmn('<bpmn:definitions')).rejects.toThrow()
  })
})

describe('connector secrets are never authored in a diagram (WF-UX-11)', () => {
  const secrets = new Map([['storage', new Set(['accessKey', 'secretKey'])], ['rest-call', new Set<string>()]])

  it('finds none in reference.bpmn', async () => {
    expect(authoredSecretInputs((await readBpmn(REFERENCE)).definitions, secrets)).toEqual([])
  })

  it('finds a secret_ref field written as a connector input, and where', async () => {
    const tainted = REFERENCE.replace('<zeebe:input source="=request_id" target="key"/>', '<zeebe:input source="=request_id" target="key"/><zeebe:input source="hunter2" target="accessKey"/>')
    expect(tainted).not.toBe(REFERENCE)
    expect(authoredSecretInputs((await readBpmn(tainted)).definitions, secrets)).toEqual([{ elementId: 'Task_store', field: 'accessKey' }])
  })

  it('exports no secret: a workflow with connector steps written from the model carries none of the registry\'s secret fields', async () => {
    const { definitions } = await readBpmn(REFERENCE)
    const xml = await writeBpmn(definitions)
    for (const field of ['accessKey', 'secretKey']) expect(xml).not.toContain(`target="${field}"`)
    expect(authoredSecretInputs((await readBpmn(xml)).definitions, secrets)).toEqual([])
  })
})
