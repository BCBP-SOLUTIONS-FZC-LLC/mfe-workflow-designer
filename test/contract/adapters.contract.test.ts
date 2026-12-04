// Each adapter against the pinned Swagger (test/contract/swagger/PIN.json): the request it sends exists in the Swagger
// (method, path, declared query and headers, a body that validates and carries no unknown field), the fixture it is given
// is a valid answer for that status, and what it returns is the domain value the screens expect (LLD §14).
import { createTestPlatform } from '@bcbp-solutions-fzc-llc/frontend-sdk/testing'
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core'
import {
  createBpmnCatalogAdapter,
  createCredentialAdapter,
  createDraftAdapter,
  createModuleAdapter,
  createStarterAdapter,
  createValidationAdapter,
  createVersionAdapter,
  createWorkflowAdapter,
} from '../../src/infrastructure/api/definitionAdapters'
import { createPeopleAdapter, createRunsAdapter } from '../../src/infrastructure/api/peopleAdapters'
import { parseIdempotencyKey, parseRecordVersion, type IdempotencyKey, type RecordVersion } from '../../src/domain/value-objects/ids'
import { client, conformance, stubServer, TENANT } from './harness'
import * as f from './fixtures'

const key = parseIdempotencyKey('0b6f1c2a-9e3b-4d5e-8f7a-1b2c3d4e5f60') as IdempotencyKey
const rv = parseRecordVersion(3) as RecordVersion
const scope = () => ({ client: client(), tenantId: () => TENANT })

beforeEach(() => {
  createTestPlatform()
})
afterEach(() => {
  rs.unstubAllGlobals()
})

interface Case {
  name: string
  status: number
  answer?: unknown
  /** The request that must have been sent: method, path, and what the adapter returned. */
  run: () => Promise<unknown>
  sent: { method: string; path: string; headers?: string[] }
  returns?: unknown
}

const workflows = () => createWorkflowAdapter(client())
const versions = () => createVersionAdapter(client())
const drafts = () => createDraftAdapter(client())
const modules = () => createModuleAdapter(client())
const starters = () => createStarterAdapter(client())

const CASES: Case[] = [
  {
    name: 'WorkflowPort.list sends every filter the Swagger declares',
    status: 200,
    answer: f.workflowList,
    run: () => workflows().list({ page: 2, limit: 50, search: 'ten', key: 'k', status: 'active', isValid: false, hasDraft: true }),
    sent: { method: 'GET', path: '/api/v1/workflows' },
    returns: { pagination: { totalCount: 2, page: 1, limit: 20 }, items: [{ id: f.WF, key: 'tender-review', activeVersionNumber: 3, hasDraft: true }, { key: 'never-published', hasDraft: true }] },
  },
  { name: 'WorkflowPort.get', status: 200, answer: f.workflowDetail, run: () => workflows().get(f.WF), sent: { method: 'GET', path: `/api/v1/workflows/${f.WF}` }, returns: { id: f.WF, description: 'Standard review', versions: [{ status: 'PUBLISHED' }, { status: 'DRAFT' }] } },
  { name: 'WorkflowPort.create', status: 201, answer: f.written, run: () => workflows().create({ key: 'k', name: 'n', description: 'd', bpmnXml: f.XML }, key), sent: { method: 'POST', path: '/api/v1/workflows', headers: ['idempotency-key'] }, returns: { workflowId: f.WF, status: 'DRAFT' } },
  { name: 'WorkflowPort.archive', status: 200, answer: f.archived, run: () => workflows().archive(f.WF, key), sent: { method: 'POST', path: `/api/v1/workflows/${f.WF}/archive`, headers: ['idempotency-key'] } },

  { name: 'VersionPort.list', status: 200, answer: f.versionList, run: () => versions().list(f.WF, { page: 1, limit: 10 }), sent: { method: 'GET', path: `/api/v1/workflows/${f.WF}/versions` }, returns: { items: [{ versionNumber: 3, status: 'PUBLISHED' }] } },
  { name: 'VersionPort.get', status: 200, answer: f.versionDetail, run: () => versions().get(f.WF, f.V2), sent: { method: 'GET', path: `/api/v1/workflows/${f.WF}/versions/${f.V2}` }, returns: { recordVersion: 3, validationErrors: [{ nodeId: 'Task_review' }], moduleRefs: [{ processId: 'Legal_check', versionNumber: 2 }] } },
  { name: 'VersionPort.nodes', status: 200, answer: f.nodes, run: () => versions().nodes(f.WF, f.V1), sent: { method: 'GET', path: `/api/v1/workflows/${f.WF}/versions/${f.V1}/nodes` }, returns: { versionNumber: 3, nodes: [{ stageType: 'review', roleLevel: 'reviewer', department: { label: 'Finance' } }], waits: [{ kind: 'receive_task' }] } },
  { name: 'VersionPort.validation', status: 200, answer: f.versionValidation, run: () => versions().validation(f.WF, f.V1), sent: { method: 'GET', path: `/api/v1/workflows/${f.WF}/versions/${f.V1}/validation` }, returns: { isValid: true, issues: [] } },
  { name: 'VersionPort.diff', status: 200, answer: f.diff, run: () => versions().diff(f.WF, f.V1, f.V2), sent: { method: 'GET', path: `/api/v1/workflows/${f.WF}/versions/${f.V1}/diff/${f.V2}` }, returns: { changeType: 'STRUCTURAL', addedDepartments: ['Legal'], metadataOnly: false } },
  { name: 'VersionPort.exportBpmn returns the XML as text', status: 200, answer: f.XML, run: () => versions().exportBpmn(f.WF, f.V1), sent: { method: 'GET', path: `/api/v1/workflows/${f.WF}/versions/${f.V1}/export` }, returns: f.XML },
  { name: 'VersionPort.publish', status: 200, answer: f.published, run: () => versions().publish(f.WF, f.V2, {}, key), sent: { method: 'POST', path: `/api/v1/workflows/${f.WF}/versions/${f.V2}/publish`, headers: ['idempotency-key'] }, returns: { versionNumber: 4 } },
  { name: 'VersionPort.publish with the structural confirm', status: 200, answer: f.published, run: () => versions().publish(f.WF, f.V2, { forcePublishStructural: true }, key), sent: { method: 'POST', path: `/api/v1/workflows/${f.WF}/versions/${f.V2}/publish`, headers: ['idempotency-key'] } },
  { name: 'VersionPort.promote', status: 200, answer: f.promoted, run: () => versions().promote(f.WF, f.V1, key), sent: { method: 'POST', path: `/api/v1/workflows/${f.WF}/versions/${f.V1}/promote`, headers: ['idempotency-key'] } },
  { name: 'VersionPort.clone', status: 201, answer: f.written, run: () => versions().clone(f.WF, f.V1, { newKey: 'k2', newName: 'n2', newDescription: 'd' }, key), sent: { method: 'POST', path: `/api/v1/workflows/${f.WF}/versions/${f.V1}/clone`, headers: ['idempotency-key'] } },

  { name: 'DraftPort.get', status: 200, answer: f.versionDetail, run: () => drafts().get(f.WF), sent: { method: 'GET', path: `/api/v1/workflows/${f.WF}/draft` }, returns: { recordVersion: 3 } },
  { name: 'DraftPort.init', status: 201, answer: f.written, run: () => drafts().init(f.WF, key), sent: { method: 'POST', path: `/api/v1/workflows/${f.WF}/draft`, headers: ['idempotency-key'] } },
  { name: 'DraftPort.save sends the lock token as If-Match and returns the next one', status: 200, answer: f.draftSaved, run: () => drafts().save(f.WF, { name: 'n', description: 'd', bpmnXml: f.XML }, rv), sent: { method: 'PUT', path: `/api/v1/workflows/${f.WF}/draft`, headers: ['if-match'] }, returns: { recordVersion: 4 } },
  { name: 'DraftPort.discard', status: 204, run: () => drafts().discard(f.WF), sent: { method: 'DELETE', path: `/api/v1/workflows/${f.WF}/draft` } },

  { name: 'ValidationPort.validate', status: 200, answer: f.validation, run: () => createValidationAdapter(client()).validate(f.XML), sent: { method: 'POST', path: '/api/v1/workflows/validate' }, returns: { isValid: false, issues: [{ code: 'TASK_NOT_IN_LANE', severity: 'error', nodeId: 'Task_1' }, { severity: 'warning', nodeId: '' }] } },

  { name: 'ModulePort.list', status: 200, answer: f.moduleList, run: () => modules().list({ page: 1, limit: 20, scope: 'tenant', q: 'leg' }), sent: { method: 'GET', path: '/api/v1/modules' }, returns: { items: [{ processId: 'Legal_check', description: 'Legal sign-off' }] } },
  { name: 'ModulePort.get', status: 200, answer: f.moduleDetail, run: () => modules().get(f.M1), sent: { method: 'GET', path: `/api/v1/modules/${f.M1}` }, returns: { activeVersion: { versionNumber: 2 } } },
  { name: 'ModulePort.create', status: 201, answer: f.moduleCreated, run: () => modules().create({ name: 'n', description: 'd', bpmnXml: f.XML }, key), sent: { method: 'POST', path: '/api/v1/modules', headers: ['idempotency-key'] }, returns: { moduleId: f.M1, versionId: f.MV1, status: 'DRAFT' } },
  { name: 'ModulePort.archive', status: 200, answer: f.moduleArchived, run: () => modules().archive(f.M1), sent: { method: 'DELETE', path: `/api/v1/modules/${f.M1}` } },
  { name: 'ModulePort.usages', status: 200, answer: f.usages, run: () => modules().usages(f.M1), sent: { method: 'GET', path: `/api/v1/modules/${f.M1}/usages` }, returns: [{ behind: true, moduleVersionNumber: 2 }] },
  { name: 'ModulePort.versions', status: 200, answer: f.moduleVersions, run: () => modules().versions(f.M1, { page: 1 }), sent: { method: 'GET', path: `/api/v1/modules/${f.M1}/versions` }, returns: { items: [{ status: 'PUBLISHED' }] } },
  { name: 'ModulePort.version', status: 200, answer: f.moduleVersion, run: () => modules().version(f.M1, f.MV1), sent: { method: 'GET', path: `/api/v1/modules/${f.M1}/versions/${f.MV1}` }, returns: { processId: 'Legal_check' } },
  { name: 'ModulePort.addVersion with no BPMN copies the active one', status: 201, answer: f.moduleVersionAdded, run: () => modules().addVersion(f.M1, {}, key), sent: { method: 'POST', path: `/api/v1/modules/${f.M1}/versions`, headers: ['idempotency-key'] }, returns: { versionId: f.MV1, status: 'DRAFT' } },
  { name: 'ModulePort.addVersion with BPMN', status: 201, answer: f.moduleVersionAdded, run: () => modules().addVersion(f.M1, { bpmnXml: f.XML }, key), sent: { method: 'POST', path: `/api/v1/modules/${f.M1}/versions`, headers: ['idempotency-key'] } },
  { name: 'ModulePort.contract', status: 200, answer: f.contract, run: () => modules().contract(f.M1, f.MV1), sent: { method: 'GET', path: `/api/v1/modules/${f.M1}/versions/${f.MV1}/contract` }, returns: { slots: [{ open: true }, { open: false, iamDepartmentId: f.D1 }], tasks: [{ assigneeKey: 'Task_legal' }], namesUsers: false } },
  { name: 'ModulePort.publishVersion', status: 200, answer: f.modulePublished, run: () => modules().publishVersion(f.M1, f.MV1, key), sent: { method: 'POST', path: `/api/v1/modules/${f.M1}/versions/${f.MV1}/publish`, headers: ['idempotency-key'] }, returns: { versionNumber: 3 } },

  { name: 'StarterPort.list', status: 200, answer: f.starterList, run: () => starters().list({ page: 1, scope: 'tenant', category: 'procurement', q: 'p' }), sent: { method: 'GET', path: '/api/v1/starters' }, returns: { items: [{ category: 'procurement', description: 'A purchase request' }] } },
  { name: 'StarterPort.get', status: 200, answer: f.starter, run: () => starters().get(f.ST1), sent: { method: 'GET', path: `/api/v1/starters/${f.ST1}` } },
  { name: 'StarterPort.create', status: 201, answer: f.starter, run: () => starters().create({ name: 'n', description: 'd', category: 'c', bpmnXml: f.XML }, key), sent: { method: 'POST', path: '/api/v1/starters', headers: ['idempotency-key'] } },
  { name: 'StarterPort.fromVersion', status: 201, answer: f.starter, run: () => starters().fromVersion(f.V1, { name: 'n', description: 'd', category: 'c' }, key), sent: { method: 'POST', path: `/api/v1/starters/from-workflow-version/${f.V1}`, headers: ['idempotency-key'] } },
  { name: 'StarterPort.delete', status: 200, answer: f.starterDeleted, run: () => starters().delete(f.ST1), sent: { method: 'DELETE', path: `/api/v1/starters/${f.ST1}` } },

  { name: 'BpmnCatalogPort.allowedElements', status: 200, answer: f.allowedElements, run: () => createBpmnCatalogAdapter(client()).allowedElements(), sent: { method: 'GET', path: '/api/v1/bpmn/allowed-elements' }, returns: expect.arrayContaining(['userTask']) },
  {
    name: 'BpmnCatalogPort.connectorRegistry keeps secret_ref fields as fields (the editor drops them, D6 shows them)',
    status: 200,
    answer: f.registry,
    run: () => createBpmnCatalogAdapter(client()).connectorRegistry(),
    sent: { method: 'GET', path: '/api/v1/connectors/registry' },
    returns: [
      { type: 'storage', displayName: 'Store a document', description: 'Stores a document in the tenant bucket', retry: 'safe', inputs: [{ name: 'provider', description: 'Where the document goes', enumValues: ['aws-s3', 'azure-blob'] }, { name: 'key' }, { name: 'accessKey', kind: 'secret_ref', condition: 'required for aws-s3' }] },
      { type: 'rest-call', outputs: [] },
    ],
  },

  { name: 'CredentialPort.write', status: 201, answer: f.credentialWritten, run: () => createCredentialAdapter(client()).write({ connectorType: 'storage', fieldName: 'accessKey', value: 'hunter2' }), sent: { method: 'POST', path: '/api/v1/connectors/credentials' } },
  { name: 'CredentialPort.revoke', status: 204, run: () => createCredentialAdapter(client()).revoke('storage', 'accessKey'), sent: { method: 'DELETE', path: '/api/v1/connectors/credentials/storage/accessKey' } },

  { name: 'PeoplePort.tenantDepartments (P-3)', status: 200, answer: f.tenantDepartments, run: () => createPeopleAdapter(scope()).tenantDepartments(), sent: { method: 'GET', path: `/api/v1/tenants/${TENANT}/departments` }, returns: [{ departmentId: f.D1, name: 'Finance', isActive: true }] },
  { name: 'PeoplePort.catalogue', status: 200, answer: f.catalogue, run: () => createPeopleAdapter(scope()).catalogue(), sent: { method: 'GET', path: '/api/v1/departments' }, returns: [{ departmentId: f.D1, code: 'FIN' }] },
  { name: 'PeoplePort.departmentMembers (P-9)', status: 200, answer: f.departmentMembers, run: () => createPeopleAdapter(scope()).departmentMembers(f.D1), sent: { method: 'GET', path: `/api/v1/tenants/${TENANT}/departments/${f.D1}/members` }, returns: [{ userId: f.U1, level: 'reviewer' }, { userId: f.U2, level: 'approver' }] },
  { name: 'PeoplePort.levelLabels (P-12)', status: 200, answer: f.levelLabels, run: () => createPeopleAdapter(scope()).levelLabels(), sent: { method: 'GET', path: `/api/v1/tenants/${TENANT}/roles` }, returns: [{ roleCode: 'reviewer', displayName: 'Checker' }] },
  { name: 'PeoplePort.users', status: 200, answer: f.userBatch, run: () => createPeopleAdapter(scope()).users([f.U1, f.U2]), sent: { method: 'POST', path: '/api/v1/users:batch' }, returns: { users: [{ userId: f.U1, displayName: 'Ada Lovelace' }], missing: [f.U2] } },

  { name: 'RunsLinkPort.runs', status: 200, answer: f.runs, run: () => createRunsAdapter(scope()).runs(f.V1, { status: 'RUNNING', limit: 25 }), sent: { method: 'GET', path: '/api/v1/instances' }, returns: { items: [{ status: 'RUNNING', businessKey: 'stage-1' }], nextCursor: 'abc' } },
]

describe('adapters against the pinned Swagger', () => {
  it.each(CASES.map((c) => [c.name, c] as const))('%s', async (_name, c) => {
    const server = stubServer()
    server.reply(c.status, c.answer)
    const result = await c.run()
    expect(server.calls).toHaveLength(1)
    const call = server.calls[0]!
    expect(call.method).toBe(c.sent.method)
    expect(call.pathname).toBe(c.sent.path)
    for (const h of c.sent.headers ?? []) expect(call.headers[h], h).toBeTruthy()
    expect(conformance(call, { status: c.status, body: c.answer }).problems).toEqual([])
    if (c.returns !== undefined) expect(result).toMatchObject(Array.isArray(c.returns) ? c.returns : (c.returns as object))
  })

  it('sends only what the Swagger declares for each filter, and nothing the caller left out', async () => {
    const server = stubServer()
    server.reply(200, f.workflowList)
    await workflows().list({})
    expect(server.calls[0]!.query).toEqual([])
    server.reply(200, f.workflowList)
    await workflows().list({ status: 'archived', isValid: true })
    expect(server.calls[1]!.query).toEqual([['status', 'archived'], ['is_valid', 'true']])
  })

  it('puts the draft lock token in If-Match only, never in the body', async () => {
    const server = stubServer()
    server.reply(200, f.draftSaved)
    await drafts().save(f.WF, { bpmnXml: f.XML }, rv)
    expect(server.calls[0]!.headers['if-match']).toBe('3')
    expect(server.calls[0]!.body).toEqual({ bpmn_xml: f.XML })
  })

  it('sends the same Idempotency-Key the caller gave', async () => {
    const server = stubServer()
    server.reply(200, f.published)
    await versions().publish(f.WF, f.V2, {}, key)
    expect(server.calls[0]!.headers['idempotency-key']).toBe(key)
  })

  it('never keeps the credential answer: write resolves to nothing', async () => {
    const server = stubServer()
    server.reply(201, f.credentialWritten)
    await expect(createCredentialAdapter(client()).write({ connectorType: 'storage', fieldName: 'accessKey', value: 'v' })).resolves.toBeUndefined()
  })

  it('refuses an IAM call before the session context has a workspace', async () => {
    stubServer()
    await expect(createPeopleAdapter({ client: client(), tenantId: () => undefined }).tenantDepartments()).rejects.toThrow('no tenant ID')
  })
})
