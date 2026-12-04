// A fake Definition Service, as a request handler with no test runner in it, so the screen tests (which stub `fetch` with it) and
// the browser suite (which fulfils Playwright routes with it) serve the same answers. It is: an in-memory workflow list that honours paging and the filters the real
// list takes, creates a workflow (a taken key is 409, a diagram containing "BAD" is 422), serves starters, and can be told
// to answer the next call with a given problem. It records every request, with the Idempotency-Key it carried.

export type WireWorkflow = {
  id: string
  key: string
  name: string
  description: string
  active_version_id?: string
  active_version_number?: number
  has_draft: boolean
  created_at: string
  updated_at: string
  /** Not on the wire: lets the fake answer `is_valid=false`. */
  invalid?: boolean
}

export type FakeCall = { method: string; path: string; query: URLSearchParams; body: unknown; idempotencyKey: string | null }

const AT = '2026-11-20T09:00:00Z'

export function wire(n: number, over: Partial<WireWorkflow> = {}): WireWorkflow {
  return { id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, key: `workflow-${n}`, name: `Workflow ${n}`, description: '', has_draft: false, created_at: AT, updated_at: AT, ...over }
}

export function published(n: number, over: Partial<WireWorkflow> = {}): WireWorkflow {
  return wire(n, { active_version_id: `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`, active_version_number: 1, ...over })
}

export const STARTER = { id: '9d2e4f60-1b3a-4c58-a7d9-2e4f60813b5c', tenant_id: AT, scope: 'tenant', name: 'Purchase request', description: '', category: 'procurement', bpmn_xml: '<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"/>', created_at: AT, updated_at: AT }

export function problem(status: number, code: string, extra: Record<string, unknown> = {}) {
  return { type: 'https://errors.company.com/definition/x', title: code, status, detail: `${code} detail`, instance: '/api/v1/workflows', code, trace_id: 'trace-1', request_id: 'req-1', ...extra }
}

export const ALLOWED = ['startEvent', 'endEvent', 'userTask', 'sendTask', 'receiveTask', 'serviceTask', 'callActivity', 'subProcess', 'exclusiveGateway', 'parallelGateway', 'inclusiveGateway', 'boundaryEvent', 'participant']
export const DEPT_FIN = '019a7c3e-0000-7000-8000-0000000d0001'
export const DEPT_LEGAL = '019a7c3e-0000-7000-8000-0000000d0002'
export const DEPT_OLD = '019a7c3e-0000-7000-8000-0000000d0003'
export const DEPT_SLASH = '019a7c3e-0000-7000-8000-0000000d0004'
export const BOB = '019a7c3e-0000-7000-8000-00000000b0b0'
export const CY = '019a7c3e-0000-7000-8000-00000000c0c0'
export const MODULE = { id: '3b9f6b1e-0d5a-4f43-9e86-7f1c8a2b4d10', tenant_id: AT, scope: 'tenant', name: 'Legal check', description: '', process_id: 'Legal_check', active_version_id: '5c1d0a62-9a4b-4d77-8f2e-0a6b3c9d7e21', created_at: AT, updated_at: AT }
export const MODULE_VERSION = '5c1d0a62-9a4b-4d77-8f2e-0a6b3c9d7e21'
const CONTRACT = {
  module_id: MODULE.id,
  version_id: MODULE_VERSION,
  process_id: 'Legal_check',
  version_number: 2,
  slots: [{ id: 'Lane_checker', label: 'Checker', open: true }, { id: 'Lane_fixed', label: 'Fixed', open: false, iam_department_id: DEPT_LEGAL }],
  tasks: [
    { assignee_key: 'Legal_review', node_id: 'Legal_review', name: 'Legal review', slot: 'Checker', stage_type: 'review', role_level: 'reviewer', default_user_ids: [] },
    { assignee_key: 'Legal_sign', node_id: 'Legal_sign', name: 'Legal sign-off', slot: 'Fixed', stage_type: 'approve', role_level: 'approver', default_user_ids: [] },
  ],
  messages: [],
  error_codes: [],
  names_users: false,
}
const REGISTRY = {
  connectors: {
    storage: {
      type: 'storage',
      display_name: 'Store a document',
      inputs: [
        { name: 'provider', kind: 'enum', required: true, enum_values: ['aws-s3', 'azure-blob'] },
        { name: 'key', kind: 'string', required: true, description: 'Where it is kept' },
        { name: 'overwrite', kind: 'bool', required: false },
        { name: 'accessKey', kind: 'secret_ref', required: false, condition: 'required for aws-s3' },
      ],
      outputs: [{ name: 'contentRef', kind: 'document_ref' }],
      retry: 'safe',
    },
    'rest-call': { type: 'rest-call', display_name: 'Call a web service', inputs: [{ name: 'url', kind: 'string', required: true }], outputs: [], retry: 'conditional' },
  },
}
export const ADA = '019a7c3e-0000-7000-8000-00000000ada0'
export const UNKNOWN_USER = '019a7c3e-0000-7000-8000-0000000000ff'
export const DIAGRAM = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" xmlns:zeebe="http://camunda.org/schema/zeebe/1.0" id="D" targetNamespace="http://bpmn.io/schema/bpmn"><bpmn:process id="P" isExecutable="true"><bpmn:startEvent id="Start_1" name="Start"><bpmn:outgoing>Flow_1</bpmn:outgoing></bpmn:startEvent><bpmn:endEvent id="End_1" name="End"><bpmn:incoming>Flow_1</bpmn:incoming></bpmn:endEvent><bpmn:sequenceFlow id="Flow_1" sourceRef="Start_1" targetRef="End_1" /></bpmn:process><bpmndi:BPMNDiagram id="Diagram_1"><bpmndi:BPMNPlane id="Plane_1" bpmnElement="P"><bpmndi:BPMNShape id="Start_1_di" bpmnElement="Start_1"><dc:Bounds x="152" y="102" width="36" height="36" /></bpmndi:BPMNShape><bpmndi:BPMNShape id="End_1_di" bpmnElement="End_1"><dc:Bounds x="272" y="102" width="36" height="36" /></bpmndi:BPMNShape><bpmndi:BPMNEdge id="Flow_1_di" bpmnElement="Flow_1"><di:waypoint x="188" y="120" /><di:waypoint x="272" y="120" /></bpmndi:BPMNEdge></bpmndi:BPMNPlane></bpmndi:BPMNDiagram></bpmn:definitions>`
const NODES = [
  { node_key: 'dept/Task_review', node_id: 'Task_review', name: 'Review request', stage_type: 'review', role_level: 'reviewer', department: { id: 'dept', label: 'Finance' }, default_user_ids: [ADA, UNKNOWN_USER] },
  { node_key: 'dept/Task_approve', node_id: 'Task_approve', stage_type: 'approve', role_level: 'approver', department: { id: 'dept', label: 'Legal' }, default_user_ids: [] },
]

type FakeModVersion = { id: string; status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'; version_number?: number }
type FakeVersion = { id: string; status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'; version_number?: number }
const summary = (v: FakeVersion, w: WireWorkflow) => ({ id: v.id, ...(v.version_number !== undefined ? { version_number: v.version_number } : {}), status: v.status, is_valid: !(w.invalid && v.id === w.active_version_id), created_by_user_id: ADA, ...(v.status !== 'DRAFT' ? { published_at: AT } : {}), created_at: AT })

/** A workflow's versions as the fake serves them: its draft, its active version and the numbered ones before it. */
function versionsFor(w: WireWorkflow): FakeVersion[] {
  const out: FakeVersion[] = []
  if (w.has_draft) out.push({ id: `d-${w.id}`, status: 'DRAFT' })
  if (w.active_version_id) {
    out.push({ id: w.active_version_id, status: 'PUBLISHED', version_number: w.active_version_number })
    for (let n = (w.active_version_number ?? 1) - 1; n >= 1; n -= 1) out.push({ id: `${w.active_version_id.slice(0, -2)}e${n}`, status: 'PUBLISHED', version_number: n })
  }
  return out
}

export function createDefinitionServer(initial: WireWorkflow[], seedStarters?: (typeof STARTER)[]) {
  const workflows = initial.map((w) => ({ ...w }))
  const calls: FakeCall[] = []
  const failures: { status: number; body: unknown }[] = []
  const seen = new Map<string, unknown>()
  let created = 0
  const draft = { xml: DIAGRAM, record: 3, structural: false }
  const flags = { allowedFails: false, moduleInUse: false, publishInvalid: false }
  const mods = [
    { ...MODULE },
    { ...MODULE, id: 'mod-global', scope: 'global', name: 'Platform notify', process_id: 'Platform_notify', active_version_id: 'mod-global-v1' },
    { ...MODULE, id: 'mod-idle', name: 'Idle module', process_id: 'Idle_module', active_version_id: undefined as unknown as string },
  ]
  const modVersions: Record<string, FakeModVersion[]> = {
    [MODULE.id]: [{ id: MODULE_VERSION, status: 'PUBLISHED', version_number: 2 }, { id: 'mod-v1', status: 'PUBLISHED', version_number: 1 }],
    'mod-global': [{ id: 'mod-global-v1', status: 'PUBLISHED', version_number: 1 }],
    'mod-idle': [{ id: 'mod-idle-v1', status: 'DRAFT' }],
  }
  /** The BPMN each "add a version" call carried (undefined when the service was asked to copy the active one). */
  const addedBodies: (string | undefined)[] = []
  const starters = [...(seedStarters ?? [STARTER])].map((x) => ({ ...x }))
  const stored: { type: string; field: string; value: string }[] = []
  const revoked: { type: string; field: string }[] = []

  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json' } })

  const handle = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(input instanceof Request ? input.url : String(input), 'http://localhost/')
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
    const headers = new Headers(input instanceof Request ? input.headers : init?.headers)
    const raw = init?.body ?? (input instanceof Request ? await input.text() : undefined)
    const body = typeof raw === 'string' && raw ? JSON.parse(raw) : undefined
    const idempotencyKey = headers.get('idempotency-key')
    calls.push({ method, path: url.pathname, query: url.searchParams, body, idempotencyKey })

    const failure = failures.shift()
    if (failure) return json(failure.status, failure.body)

    if (method === 'GET' && url.pathname === '/api/v1/workflows') {
      const q = url.searchParams
      const search = (q.get('search') ?? '').toLowerCase()
      let rows = workflows.filter((w) => !search || w.name.toLowerCase().includes(search))
      const status = q.get('status')
      if (status === 'active') rows = rows.filter((w) => w.active_version_id)
      if (status === 'archived') rows = rows.filter((w) => !w.active_version_id)
      if (q.has('has_draft')) rows = rows.filter((w) => w.has_draft === (q.get('has_draft') === 'true'))
      if (q.get('is_valid') === 'false') rows = rows.filter((w) => w.invalid)
      const limit = Number(q.get('limit') ?? 20)
      const page = Number(q.get('page') ?? 1)
      const items = rows.slice((page - 1) * limit, page * limit).map(({ invalid, ...rest }) => (void invalid, rest))
      return json(200, { workflows: items, pagination: { total_count: rows.length, page, limit } })
    }
    if (method === 'GET' && url.pathname === '/api/v1/starters') {
      const q = url.searchParams
      const text = (q.get('q') ?? '').toLowerCase()
      let rows = starters.filter((x) => !text || x.name.toLowerCase().includes(text))
      if (q.get('category')) rows = rows.filter((x) => x.category === q.get('category'))
      if (q.get('scope')) rows = rows.filter((x) => x.scope === q.get('scope'))
      const limit = Number(q.get('limit') ?? 20)
      const page = Number(q.get('page') ?? 1)
      return json(200, { starters: rows.slice((page - 1) * limit, page * limit), pagination: { total_count: rows.length, page, limit } })
    }
    if (method === 'POST' && url.pathname === '/api/v1/starters') {
      const input = body as { name: string; category?: string; description?: string; bpmn_xml: string }
      if (input.bpmn_xml.includes('BAD')) return json(422, problem(422, 'BPMN_VALIDATION_FAILED', { invalid_params: [{ name: 'Task_1', reason: 'task is not in a lane', code: 'TASK_NOT_IN_LANE' }] }))
      if (input.bpmn_xml.includes('DAMAGED')) return json(400, problem(400, 'INVALID_BPMN_XML'))
      const row = { ...STARTER, id: `starter-${starters.length + 1}`, name: input.name, category: input.category ?? '', description: input.description ?? '', bpmn_xml: input.bpmn_xml }
      starters.push(row)
      return json(201, row)
    }
    const starterOne = url.pathname.match(/^\/api\/v1\/starters\/([^/]+)$/)
    if (method === 'DELETE' && starterOne) {
      const at = starters.findIndex((x) => x.id === starterOne[1])
      if (at < 0) return json(404, problem(404, 'NOT_FOUND'))
      starters.splice(at, 1)
      return json(200, { starter_id: starterOne[1], message: 'deleted' })
    }
    if (method === 'POST' && url.pathname === '/api/v1/workflows') {
      const replay = idempotencyKey ? seen.get(idempotencyKey) : undefined
      if (replay) return json(201, replay)
      const input = body as { key: string; name: string; bpmn_xml: string }
      if (workflows.some((w) => w.key === input.key)) return json(409, problem(409, 'DUPLICATE_TEMPLATE_KEY'))
      if (input.bpmn_xml.includes('BAD')) {
        return json(422, problem(422, 'BPMN_VALIDATION_FAILED', { invalid_params: [{ name: 'Task_1', reason: 'task is not in a lane', code: 'TASK_NOT_IN_LANE' }, { name: '', reason: 'something the service says', code: 'FUTURE_CODE' }] }))
      }
      created += 1
      const row = wire(1000 + created, { key: input.key, name: input.name, has_draft: true })
      workflows.unshift(row)
      const result = { workflow_id: row.id, version_id: `00000000-0000-4000-a000-${String(created).padStart(12, '0')}`, status: 'DRAFT', message: 'created' }
      if (idempotencyKey) seen.set(idempotencyKey, result)
      return json(201, result)
    }




    // ── D6: connector credentials (write-only) ───────────────────────────────────────────────────────────
    if (method === 'POST' && url.pathname === '/api/v1/connectors/credentials') {
      const input = body as { connector_type: string; field_name: string; value: string }
      stored.push({ type: input.connector_type, field: input.field_name, value: input.value })
      return json(201, { secret_path: `connectors/t/${input.connector_type}/${input.field_name}` })
    }
    const revoke = url.pathname.match(/^\/api\/v1\/connectors\/credentials\/([^/]+)\/([^/]+)$/)
    if (method === 'DELETE' && revoke) {
      revoked.push({ type: revoke[1]!, field: revoke[2]! })
      return new Response(null, { status: 204 })
    }

    // ── The pickers: IAM, the connector registry and the module library ─────────────────────────────────
    if (method === 'GET' && /^\/api\/v1\/tenants\/[^/]+\/departments$/.test(url.pathname)) return json(200, { items: [{ department_id: DEPT_FIN, code: 'FIN', name: 'Finance', is_active: true, is_system: false, record_version: 1 }, { department_id: DEPT_LEGAL, code: 'LEG', name: 'Legal', is_active: true, is_system: false, record_version: 1 }, { department_id: DEPT_OLD, code: 'OLD', name: 'Old Dept', is_active: false, is_system: false, record_version: 1 }, { department_id: DEPT_SLASH, code: 'SL', name: 'Ops/Field', is_active: true, is_system: false, record_version: 1 }] })
    const members = url.pathname.match(/^\/api\/v1\/tenants\/[^/]+\/departments\/([^/]+)\/members$/)
    if (method === 'GET' && members) return json(200, { items: members[1] === DEPT_LEGAL ? [{ user_id: BOB, level: 'approver' }] : [{ user_id: ADA, level: 'reviewer' }, { user_id: BOB, level: 'approver' }, { user_id: CY, level: 'reviewer' }] })
    if (method === 'GET' && /^\/api\/v1\/tenants\/[^/]+\/roles$/.test(url.pathname)) return json(200, { items: [{ role_code: 'reviewer', display_name: 'Checker', record_version: 1 }] })
    if (method === 'GET' && url.pathname === '/api/v1/connectors/registry') return json(200, REGISTRY)
    // ── D4: the module library ───────────────────────────────────────────────────────────────────────────
    if (method === 'GET' && url.pathname === '/api/v1/modules') {
      const q = url.searchParams
      const text = (q.get('q') ?? '').toLowerCase()
      let rows = mods.filter((m) => !text || m.name.toLowerCase().includes(text))
      if (q.get('scope')) rows = rows.filter((m) => m.scope === q.get('scope'))
      const limit = Number(q.get('limit') ?? 20)
      const page = Number(q.get('page') ?? 1)
      return json(200, { modules: rows.slice((page - 1) * limit, page * limit), pagination: { total_count: rows.length, page, limit } })
    }
    if (method === 'POST' && url.pathname === '/api/v1/modules') {
      const input = body as { name: string; description?: string; bpmn_xml: string }
      if (input.bpmn_xml.includes('TAKEN')) return json(409, problem(409, 'MODULE_PROCESS_ID_CONFLICT'))
      if (input.bpmn_xml.includes('BAD')) return json(422, problem(422, 'BPMN_VALIDATION_FAILED', { invalid_params: [{ name: 'Lane_1', reason: 'lane has no department', code: 'MISSING_DEPT_ID' }] }))
      const id = `mod-${mods.length + 1}`
      mods.unshift({ ...MODULE, id, name: input.name, description: input.description ?? '', process_id: `Process_${id}`, active_version_id: undefined as unknown as string })
      modVersions[id] = [{ id: `${id}-v1`, status: 'DRAFT' }]
      return json(201, { module_id: id, version_id: `${id}-v1`, status: 'DRAFT', message: 'created' })
    }
    const moduleRoute = url.pathname.match(/^\/api\/v1\/modules\/([^/]+)(?:\/(.*))?$/)
    if (moduleRoute) {
      const m = mods.find((x) => x.id === moduleRoute[1])
      if (!m) return json(404, problem(404, 'NOT_FOUND'))
      const rest = moduleRoute[2] ?? ''
      const vs = modVersions[m.id] ?? []
      const wireVersion = (v: FakeModVersion) => ({ id: v.id, module_id: m.id, scope: m.scope, status: v.status, bpmn_xml: DIAGRAM, process_id: m.process_id, ...(v.version_number !== undefined ? { version_number: v.version_number } : {}), is_valid: true, ...(v.status === 'PUBLISHED' ? { published_at: AT } : {}), created_at: AT })
      if (method === 'GET' && rest === '') {
        const active = vs.find((v) => v.id === m.active_version_id)
        return json(200, { ...m, ...(active ? { active_version: wireVersion(active) } : {}) })
      }
      if (method === 'DELETE' && rest === '') {
        if (flags.moduleInUse) return json(409, problem(409, 'MODULE_IN_USE', { uses: [{ workflow_id: ADA, workflow_key: 'tender-review', status: 'PUBLISHED', version_number: 3 }, { workflow_id: BOB, workflow_key: 'drafty', status: 'DRAFT' }] }))
        mods.splice(mods.indexOf(m), 1)
        return json(200, { module_id: m.id, status: 'ARCHIVED', message: 'archived' })
      }
      if (method === 'GET' && rest === 'usages') return json(200, { usages: m.id === MODULE.id ? [{ workflow_id: ADA, workflow_key: 'tender-review', workflow_name: 'Tender review', version_id: BOB, version_number: 3, status: 'PUBLISHED', module_version_number: 1, behind: true }, { workflow_id: BOB, workflow_key: 'current', workflow_name: 'Up to date', version_id: CY, version_number: 1, status: 'PUBLISHED', module_version_number: 2, behind: false }] : [] })
      if (rest === 'versions') {
        if (method === 'GET') return json(200, { versions: vs.map(wireVersion), pagination: { total_count: vs.length, page: 1, limit: 20 } })
        if (method === 'POST') {
          if (vs.some((v) => v.status === 'DRAFT')) return json(409, problem(409, 'DRAFT_ALREADY_EXISTS'))
          const given = (body as { bpmn_xml?: string } | undefined)?.bpmn_xml
          if (given?.includes('BAD')) return json(422, problem(422, 'BPMN_VALIDATION_FAILED', { invalid_params: [{ name: 'Lane_1', reason: 'lane has no department', code: 'MISSING_DEPT_ID' }] }))
          const id = `${m.id}-v${vs.length + 1}`
          vs.unshift({ id, status: 'DRAFT' })
          modVersions[m.id] = vs
          addedBodies.push(given)
          return json(201, { module_id: m.id, version_id: id, status: 'DRAFT', message: 'added' })
        }
      }
      const versionRoute = rest.match(/^versions\/([^/]+)(?:\/(.*))?$/)
      if (versionRoute) {
        const v = vs.find((x) => x.id === versionRoute[1])
        if (!v) return json(404, problem(404, 'NOT_FOUND'))
        const tail = versionRoute[2] ?? ''
        if (method === 'GET' && tail === '') return json(200, wireVersion(v))
        if (method === 'GET' && tail === 'contract') return json(200, { ...CONTRACT, module_id: m.id, version_id: v.id })
        if (method === 'POST' && tail === 'publish') {
          if (flags.publishInvalid) return json(422, problem(422, 'BPMN_VALIDATION_FAILED', { invalid_params: [{ name: 'Task_1', reason: 'no level', code: 'MISSING_ASSIGNMENT_DEFINITION' }] }))
          if (v.status !== 'DRAFT') return json(409, problem(409, 'INVALID_VERSION_STATUS'))
          v.status = 'PUBLISHED'
          v.version_number = Math.max(0, ...vs.map((x) => x.version_number ?? 0)) + 1
          m.active_version_id = v.id
          return json(200, { module_id: m.id, version_id: v.id, status: 'PUBLISHED', version_number: v.version_number, message: 'published' })
        }
      }
    }

    // ── D3: the draft, validation, publish and the allow-list ─────────────────────────────────────────────
    if (method === 'GET' && url.pathname === '/api/v1/bpmn/allowed-elements') return flags.allowedFails ? json(500, problem(500, 'INTERNAL_ERROR')) : json(200, { elements: ALLOWED })
    if (method === 'POST' && url.pathname === '/api/v1/workflows/validate') {
      const xmlText = (body as { bpmn_xml: string }).bpmn_xml
      const issues = [
        ...(xmlText.includes('LANELESS') ? [{ node_id: 'Task_1', code: 'TASK_NOT_IN_LANE', severity: 'error', message: 'task is not in a lane' }] : []),
        ...(xmlText.includes('WARNING') ? [{ node_id: 'Gateway_1', code: 'GATEWAY_BRANCH_WITHOUT_CONDITION', severity: 'warning', message: 'two default flows' }] : []),
        ...(xmlText.includes('FUTURE') ? [{ node_id: '', code: 'FUTURE_CODE', severity: 'error', message: 'the service says no' }] : []),
      ]
      return json(200, { is_valid: !issues.some((i) => i.severity === 'error'), issues })
    }
    const draftRoute = url.pathname.match(/^\/api\/v1\/workflows\/([^/]+)\/draft$/)
    if (draftRoute) {
      const w = workflows.find((x) => x.id === draftRoute[1])
      if (!w) return json(404, problem(404, 'NOT_FOUND'))
      if (method === 'GET') {
        if (!w.has_draft) return json(404, problem(404, 'DRAFT_NOT_FOUND'))
        return json(200, { id: `d-${w.id}`, workflow_id: w.id, status: 'DRAFT', is_valid: true, bpmn_xml: draft.xml, module_refs: [], created_by_user_id: ADA, created_at: AT, updated_at: AT, record_version: draft.record })
      }
      if (method === 'PUT') {
        if (Number(headers.get('if-match')) !== draft.record) return json(409, problem(409, 'DRAFT_CONCURRENCY', { current_record_version: draft.record }))
        const edit = body as { bpmn_xml?: string; name?: string; description?: string }
        if (edit.bpmn_xml?.includes('DAMAGED')) return json(400, problem(400, 'INVALID_BPMN_XML'))
        if (edit.bpmn_xml !== undefined) draft.xml = edit.bpmn_xml
        if (edit.name !== undefined) w.name = edit.name
        if (edit.description !== undefined) w.description = edit.description
        draft.record += 1
        return json(200, { workflow_id: w.id, version_id: `d-${w.id}`, status: 'DRAFT', version_number: null, record_version: draft.record, message: 'saved' })
      }
      if (method === 'DELETE') {
        w.has_draft = false
        return new Response(null, { status: 204 })
      }
    }
    const publishRoute = url.pathname.match(/^\/api\/v1\/workflows\/([^/]+)\/versions\/(d-[^/]+)\/publish$/)
    if (method === 'POST' && publishRoute) {
      const w = workflows.find((x) => x.id === publishRoute[1])!
      if (draft.structural && !(body as { force_publish_structural?: boolean }).force_publish_structural) return json(409, problem(409, 'STRUCTURAL_DIVERGENCE'))
      const number = (w.active_version_number ?? 0) + 1
      w.active_version_number = number
      w.active_version_id = `00000000-0000-4000-9000-${String(number).padStart(12, '1')}`
      w.has_draft = false
      return json(200, { workflow_id: w.id, version_id: w.active_version_id, status: 'PUBLISHED', version_number: number, message: 'published' })
    }

    // ── D2: one workflow, its versions and the actions on them ─────────────────────────────────────────────
    const detail = url.pathname.match(/^\/api\/v1\/workflows\/([^/]+)(?:\/(.*))?$/)
    if (detail && detail[1] !== 'validate') {
      const w = workflows.find((x) => x.id === detail[1])
      if (!w) return json(404, problem(404, 'NOT_FOUND'))
      const rest = detail[2] ?? ''
      const versions = versionsFor(w)
      const find = (id: string) => versions.find((v) => v.id === id)
      if (method === 'GET' && rest === '') {
        const { invalid, ...root } = w
        void invalid
        return json(200, { ...root, versions: versions.map((v) => summary(v, w)) })
      }
      if (method === 'GET' && rest === 'versions') {
        const q = url.searchParams
        const limit = Number(q.get('limit') ?? 20)
        const page = Number(q.get('page') ?? 1)
        return json(200, { versions: versions.slice((page - 1) * limit, page * limit).map((v) => summary(v, w)), pagination: { total_count: versions.length, page, limit } })
      }
      const one = rest.match(/^versions\/([^/]+)(?:\/(.*))?$/)
      if (one) {
        const v = find(one[1]!)
        if (!v) return json(404, problem(404, 'NOT_FOUND'))
        const tail = one[2] ?? ''
        if (method === 'GET' && tail === '') {
          const attention = w.invalid && v.id === w.active_version_id
          return json(200, { ...summary(v, w), workflow_id: w.id, validation_errors: attention ? [{ node_id: 'Task_review', error: 'default person left the department' }] : undefined, bpmn_xml: DIAGRAM, module_refs: [], updated_at: AT, record_version: 3 })
        }
        if (method === 'GET' && tail === 'nodes') return json(200, { workflow_id: w.id, version_id: v.id, version_number: v.version_number ?? 0, nodes: NODES, waits: [{ key: 'Task_quote', kind: 'receive_task', message: 'supplier-quote' }] })
        if (method === 'GET' && tail === 'validation') return json(200, { version_id: v.id, status: v.status, is_valid: false, issues: [{ node_id: 'Task_1', code: 'TASK_NOT_IN_LANE', severity: 'error', message: 'task is not in a lane' }, { node_id: '', code: 'FUTURE_CODE', severity: 'warning', message: 'a new rule says so' }] })
        if (method === 'GET' && tail === 'export') return new Response(DIAGRAM, { status: 200, headers: { 'content-type': 'application/xml' } })
        const cmp = tail.match(/^diff\/([^/]+)$/)
        if (method === 'GET' && cmp) return json(200, { workflow_id: w.id, base_version_id: v.id, target_version_id: cmp[1], change_type: 'STRUCTURAL', changes: { added_departments: ['Legal'], removed_departments: [], step_changes: [{ before: { sequential: ['a'] }, after: { sequential: ['a', 'b'] } }], stage_changes: [{ node_key: 'dept/Task_review' }], metadata_changes: [], metadata_only: false } })
        if (method === 'POST' && tail === 'promote') {
          w.active_version_id = v.id
          w.active_version_number = v.version_number
          w.invalid = false
          return json(200, { workflow_id: w.id, active_version_id: v.id, version_number: v.version_number, message: 'promoted' })
        }
        if (method === 'POST' && tail === 'clone') {
          const input = body as { new_key: string; new_name: string }
          if (workflows.some((x) => x.key === input.new_key)) return json(409, problem(409, 'DUPLICATE_TEMPLATE_KEY'))
          created += 1
          const row = wire(2000 + created, { key: input.new_key, name: input.new_name, has_draft: true })
          workflows.unshift(row)
          return json(201, { workflow_id: row.id, version_id: `00000000-0000-4000-a000-${String(created).padStart(12, '0')}`, status: 'DRAFT', message: 'cloned' })
        }
      }
      if (method === 'POST' && rest === 'archive') {
        delete w.active_version_id
        delete w.active_version_number
        return json(200, { workflow_id: w.id, status: 'ARCHIVED', message: 'archived' })
      }
      if (method === 'POST' && rest === 'draft') {
        if (w.has_draft) return json(409, problem(409, 'DRAFT_ALREADY_EXISTS'))
        w.has_draft = true
        return json(201, { workflow_id: w.id, version_id: `d-${w.id}`, status: 'DRAFT', message: 'draft started' })
      }
    }
    const fromVersion = url.pathname.match(/^\/api\/v1\/starters\/from-workflow-version\/([^/]+)$/)
    if (method === 'POST' && fromVersion) {
      const input = body as { name: string; category?: string }
      return json(201, { ...STARTER, name: input.name, category: input.category ?? '' })
    }
    if (method === 'POST' && decodeURIComponent(url.pathname) === '/api/v1/users:batch') {
      const ids = (body as { ids: string[] }).ids
      return json(200, { users: ids.filter((id) => id !== UNKNOWN_USER).map((id) => ({ id, display_name: id === ADA ? 'Ada Lovelace' : id === BOB ? 'Bob Stone' : id === CY ? 'Cy Reed' : `User ${id.slice(-4)}`, email: 'x@example.com' })), missing: ids.filter((id) => id === UNKNOWN_USER) })
    }
    if (method === 'GET' && url.pathname === '/api/v1/instances') {
      const cursor = url.searchParams.get('cursor')
      const item = (n: number) => ({ id: `run-${n}`, tenant_id: AT, workflow_id: AT, workflow_version_id: url.searchParams.get('workflow_version_id'), subject_id: `tender-${n}`, business_key: `stage-${n}`, status: 'RUNNING', started_by_user_id: ADA, started_at: AT, record_version: 1, created_at: AT, updated_at: AT })
      return json(200, cursor ? { items: [item(3)] } : { items: [item(1), item(2)], next_cursor: 'page2' })
    }
    return json(404, problem(404, 'NOT_FOUND'))
  }

  return {
    /** Answers one request the way the service would. */
    handle,
    calls,
    workflows,
    /** The draft the fake serves: its diagram, its lock token, and whether publishing it is a structural change. */
    draft,
    /** Make the allow-list (the palette's source) answer with an error. */
    flags,
    /** What the fake's secret store was given, and told to remove. */
    stored,
    revoked,
    /** The module library the fake serves, and the BPMN each added version carried. */
    mods,
    modVersions,
    addedBodies,
    /** The starters the fake serves. */
    starters,
    /** The next request, whatever it is, is answered with this problem. */
    failNext(status: number, code: string, extra: Record<string, unknown> = {}) {
      failures.push({ status, body: problem(status, code, extra) })
    },
    callsTo(method: string, path: string) {
      return calls.filter((c) => c.method === method && c.path === path)
    },
  }
}

