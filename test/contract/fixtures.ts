// Answers shaped by the pinned Swagger (what the services send), used by the adapter contract tests. Optional fields are
// omitted, never null, as the service does.
export const WF = '7ca648b2-b432-4744-884c-35fd556a310c'
export const V1 = '8fa88cde-824c-47bc-836b-665cd42c2222'
export const V2 = '11abcc22-3844-42bc-938b-665cd42c1111'
export const U1 = '019a7c3e-0000-7000-8000-000000000001'
export const U2 = '019a7c3e-0000-7000-8000-000000000002'
export const D1 = '019a7c3e-0000-7000-8000-0000000d0001'
export const M1 = '3b9f6b1e-0d5a-4f43-9e86-7f1c8a2b4d10'
export const MV1 = '5c1d0a62-9a4b-4d77-8f2e-0a6b3c9d7e21'
export const ST1 = '9d2e4f60-1b3a-4c58-a7d9-2e4f60813b5c'
export const AT = '2026-12-01T09:00:00Z'
export const XML = '<?xml version="1.0"?><bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:zeebe="http://camunda.org/schema/zeebe/1.0"/>'

export const pagination = { total_count: 1, page: 1, limit: 20 }

export const workflowSummary = { id: WF, key: 'tender-review', name: 'Tender review', description: 'Standard review', active_version_id: V1, active_version_number: 3, has_draft: true, created_at: AT, updated_at: AT }
export const workflowList = { workflows: [workflowSummary, { ...workflowSummary, id: V2, key: 'never-published', active_version_id: undefined, active_version_number: undefined, has_draft: true }], pagination: { ...pagination, total_count: 2 } }

export const versionSummary = { id: V1, version_number: 3, status: 'PUBLISHED', is_valid: true, created_by_user_id: U1, published_at: AT, created_at: AT }
export const workflowDetail = { id: WF, key: 'tender-review', name: 'Tender review', description: 'Standard review', active_version_id: V1, active_version_number: 3, created_at: AT, updated_at: AT, has_draft: true, versions: [versionSummary, { id: V2, status: 'DRAFT', is_valid: true, created_by_user_id: U1, created_at: AT }] }
export const versionList = { versions: [versionSummary], pagination }

export const versionDetail = {
  id: V2,
  workflow_id: WF,
  status: 'DRAFT',
  is_valid: true,
  validation_errors: [{ node_id: 'Task_review', error: 'default person left the department' }],
  bpmn_xml: XML,
  module_refs: [{ module_id: M1, version_id: MV1, process_id: 'Legal_check', version_number: 2 }],
  created_by_user_id: U1,
  created_at: AT,
  updated_at: AT,
  record_version: 3,
}

export const written = { workflow_id: WF, version_id: V2, status: 'DRAFT', version_number: null, message: 'draft created' }
export const draftSaved = { workflow_id: WF, version_id: V2, status: 'DRAFT', version_number: null, record_version: 4, message: 'saved' }
export const archived = { workflow_id: WF, status: 'ARCHIVED', message: 'archived' }
export const published = { workflow_id: WF, version_id: V2, status: 'PUBLISHED', version_number: 4, message: 'published' }
export const promoted = { workflow_id: WF, active_version_id: V1, version_number: 3, message: 'promoted' }

export const nodes = {
  workflow_id: WF,
  version_id: V1,
  version_number: 3,
  nodes: [{ node_key: `${D1}/Task_review`, node_id: 'Task_review', name: 'Review request', stage_type: 'review', role_level: 'reviewer', department: { id: D1, label: 'Finance', iam_department_id: D1 }, default_user_ids: [U1] }],
  waits: [{ key: 'Task_receive_quote', kind: 'receive_task', message: 'supplier-quote' }],
}

export const validation = { is_valid: false, issues: [{ code: 'TASK_NOT_IN_LANE', severity: 'error', node_id: 'Task_1', message: 'task is not in a lane' }, { code: 'GATEWAY_BRANCH_WITHOUT_CONDITION', severity: 'warning', message: 'two default flows' }] }
export const versionValidation = { version_id: V1, status: 'PUBLISHED', is_valid: true, issues: [] }

export const diff = {
  workflow_id: WF,
  base_version_id: V1,
  target_version_id: V2,
  change_type: 'STRUCTURAL',
  changes: { added_departments: ['Legal'], removed_departments: [], step_changes: [{ before: { sequential: ['a'] }, after: { sequential: ['a', 'b'] } }], stage_changes: [{ node_key: `${D1}/Task_review` }], metadata_changes: [], metadata_only: false },
}

export const allowedElements = { elements: ['startEvent', 'endEvent', 'userTask', 'sendTask', 'receiveTask', 'serviceTask', 'callActivity', 'subProcess', 'exclusiveGateway', 'parallelGateway', 'inclusiveGateway', 'boundaryEvent', 'lane', 'participant'] }

export const registry = {
  connectors: {
    storage: {
      type: 'storage',
      display_name: 'Store a document',
      description: 'Stores a document in the tenant bucket',
      inputs: [
        { name: 'provider', kind: 'enum', required: true, enum_values: ['aws-s3', 'azure-blob'], description: 'Where the document goes' },
        { name: 'key', kind: 'string', required: true },
        { name: 'accessKey', kind: 'secret_ref', required: false, condition: 'required for aws-s3' },
      ],
      outputs: [{ name: 'contentRef', kind: 'document_ref' }],
      retry: 'safe',
    },
    'rest-call': { type: 'rest-call', display_name: 'Call a web service', inputs: [{ name: 'url', kind: 'string', required: true }], outputs: [], retry: 'conditional' },
  },
}

export const credentialWritten = { secret_path: 'tenants/x/connectors/storage/accessKey' }

export const moduleSummary = { id: M1, tenant_id: AT, scope: 'tenant', name: 'Legal check', description: 'Legal sign-off', process_id: 'Legal_check', active_version_id: MV1, created_at: AT, updated_at: AT }
export const moduleVersion = { id: MV1, module_id: M1, scope: 'tenant', status: 'PUBLISHED', bpmn_xml: XML, process_id: 'Legal_check', version_number: 2, is_valid: true, published_at: AT, created_at: AT }
export const moduleList = { modules: [moduleSummary], pagination }
export const moduleDetail = { ...moduleSummary, active_version: moduleVersion }
export const moduleVersions = { versions: [moduleVersion], pagination }
export const moduleCreated = { module_id: M1, version_id: MV1, status: 'DRAFT', message: 'created' }
export const moduleArchived = { module_id: M1, status: 'ARCHIVED', message: 'archived' }
export const moduleVersionAdded = { module_id: M1, version_id: MV1, status: 'DRAFT', message: 'added' }
export const modulePublished = { module_id: M1, version_id: MV1, status: 'PUBLISHED', version_number: 3, message: 'published' }
export const usages = { usages: [{ workflow_id: WF, workflow_key: 'tender-review', workflow_name: 'Tender review', version_id: V1, version_number: 3, status: 'PUBLISHED', module_version_number: 2, behind: true }] }
export const contract = {
  module_id: M1,
  version_id: MV1,
  process_id: 'Legal_check',
  version_number: 2,
  slots: [{ id: 'Lane_legal', label: 'Legal', open: true }, { id: 'Lane_fin', label: 'Finance', open: false, iam_department_id: D1 }],
  tasks: [{ assignee_key: 'Task_legal', node_id: 'Task_legal', name: 'Legal review', slot: 'Lane_legal', stage_type: 'review', role_level: 'reviewer', default_user_ids: [] }],
  messages: ['legal-done'],
  error_codes: ['legal-rejected'],
  names_users: false,
}

export const starter = { id: ST1, tenant_id: AT, scope: 'tenant', name: 'Purchase request', description: 'A purchase request', category: 'procurement', bpmn_xml: XML, source_workflow_version_id: V1, created_at: AT, updated_at: AT }
export const starterList = { starters: [starter], pagination }
export const starterDeleted = { starter_id: ST1, message: 'deleted' }

// IAM (Swagger 2)
export const tenantDepartments = { items: [{ department_id: D1, code: 'FIN', name: 'Finance', is_active: true, is_system: false, record_version: 1 }] }
export const catalogue = { items: [{ id: D1, code: 'FIN', name: 'Finance', is_active: true, is_system: false }] }
export const departmentMembers = { items: [{ user_id: U1, level: 'reviewer' }, { user_id: U2, level: 'approver' }] }
export const levelLabels = { items: [{ role_code: 'reviewer', display_name: 'Checker', record_version: 1 }] }
export const userBatch = { users: [{ id: U1, display_name: 'Ada Lovelace', email: 'ada@example.com' }], missing: [U2] }

// Execution
export const runs = { items: [{ id: V2, tenant_id: AT, workflow_id: WF, workflow_version_id: V1, subject_id: 'tender-1', business_key: 'stage-1', status: 'RUNNING', started_by_user_id: U1, started_at: AT, record_version: 1, created_at: AT, updated_at: AT }], next_cursor: 'abc' }
