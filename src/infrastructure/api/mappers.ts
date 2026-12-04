// Definition Service answers (snake_case JSON) to domain types, and domain values to request bodies. Pure: no HTTP
// here, so the contract tests can feed Swagger-shaped fixtures straight in. A list the service leaves out or sends as
// null is an empty list; a field the screens depend on that is missing is a MappingError (never `undefined` in the UI).
import type {
  AllowedElement,
  BpmnIssue,
  ConnectorField,
  ConnectorType,
  DraftSaved,
  ModuleContract,
  ModuleDetail,
  ModuleRef,
  ModuleSlot,
  ModuleSummary,
  ModuleTask,
  ModuleUsage,
  ModuleVersion,
  Page,
  Pagination,
  PlanNode,
  PlanWait,
  Starter,
  ValidationError,
  ValidationResult,
  Version,
  VersionDiff,
  VersionNodes,
  VersionSummary,
  VersionValidation,
  WorkflowDetail,
  WorkflowSummary,
  WriteResult,
} from '../../domain/entities/definition'
import type { CatalogueDepartment, DepartmentMember, LevelLabel, PersonBatch, TenantDepartment } from '../../domain/repositories/PeoplePort'
import type { RunsPage } from '../../domain/repositories/RunsLinkPort'
import { parseRecordVersion } from '../../domain/value-objects/ids'
import { CHANGE_TYPES, ISSUE_SEVERITIES, SCOPES, VERSION_STATUSES } from '../../domain/vocabulary'
import { MappingError, arrayOrEmpty, boolean, integer, object, oneOf, optBoolean, optInteger, optString, string, type Json } from './readers'

const strings = (v: unknown, path: string): string[] =>
  arrayOrEmpty(v, path).map((s, i) => {
    if (typeof s !== 'string') throw new MappingError(`${path}[${i}]`, 'a string')
    return s
  })

/** Adds `key: value` only when the service sent a value (it omits, and never sends null). */
const maybe = <K extends string, V>(key: K, value: V | undefined): { [P in K]?: V } => (value === undefined ? {} : ({ [key]: value } as { [P in K]?: V }))

export function toPagination(body: unknown, path = 'pagination'): Pagination {
  const o = object(body, path)
  return { totalCount: integer(o, 'total_count', path), page: integer(o, 'page', path), limit: integer(o, 'limit', path) }
}

const pageOf = <T>(body: unknown, listKey: string, map: (v: unknown, path: string) => T): Page<T> => {
  const o = object(body, listKey)
  return { items: arrayOrEmpty(o[listKey], listKey).map((v, i) => map(v, `${listKey}[${i}]`)), pagination: toPagination(o['pagination']) }
}

// ── Workflows and versions ────────────────────────────────────────────────────────────────────

export function toWorkflowSummary(v: unknown, path = 'workflow'): WorkflowSummary {
  const o = object(v, path)
  return {
    id: string(o, 'id', path),
    key: string(o, 'key', path),
    name: string(o, 'name', path),
    description: typeof o['description'] === 'string' ? o['description'] : '',
    ...maybe('activeVersionId', optString(o, 'active_version_id')),
    ...maybe('activeVersionNumber', optInteger(o, 'active_version_number')),
    hasDraft: optBoolean(o, 'has_draft') ?? false,
    createdAt: string(o, 'created_at', path),
    updatedAt: string(o, 'updated_at', path),
  }
}

export const toWorkflowPage = (body: unknown): Page<WorkflowSummary> => pageOf(body, 'workflows', toWorkflowSummary)

export function toVersionSummary(v: unknown, path = 'version'): VersionSummary {
  const o = object(v, path)
  return {
    id: string(o, 'id', path),
    ...maybe('versionNumber', optInteger(o, 'version_number')),
    status: oneOf(o, 'status', VERSION_STATUSES, path),
    isValid: boolean(o, 'is_valid', path),
    createdByUserId: string(o, 'created_by_user_id', path),
    ...maybe('publishedAt', optString(o, 'published_at')),
    createdAt: string(o, 'created_at', path),
  }
}

export function toWorkflowDetail(body: unknown): WorkflowDetail {
  const o = object(body, 'workflow')
  return {
    ...toWorkflowSummary(o, 'workflow'),
    versions: arrayOrEmpty(o['versions'], 'workflow.versions').map((v, i) => toVersionSummary(v, `workflow.versions[${i}]`)),
  }
}

export const toVersionPage = (body: unknown): Page<VersionSummary> => pageOf(body, 'versions', toVersionSummary)

const validationErrors = (v: unknown, path: string): ValidationError[] =>
  arrayOrEmpty(v, path).map((e, i) => {
    const o = object(e, `${path}[${i}]`)
    return { nodeId: string(o, 'node_id', `${path}[${i}]`), error: string(o, 'error', `${path}[${i}]`) }
  })

const moduleRefs = (v: unknown, path: string): ModuleRef[] =>
  arrayOrEmpty(v, path).map((r, i) => {
    const o = object(r, `${path}[${i}]`)
    const p = `${path}[${i}]`
    return { moduleId: string(o, 'module_id', p), versionId: string(o, 'version_id', p), processId: string(o, 'process_id', p), versionNumber: integer(o, 'version_number', p) }
  })

export function toVersion(body: unknown): Version {
  const o = object(body, 'version')
  const record = parseRecordVersion(o['record_version'])
  if (record === null) throw new MappingError('version.record_version', 'an integer of at least 1')
  return {
    ...toVersionSummary(o, 'version'),
    workflowId: string(o, 'workflow_id', 'version'),
    validationErrors: validationErrors(o['validation_errors'], 'version.validation_errors'),
    bpmnXml: string(o, 'bpmn_xml', 'version'),
    moduleRefs: moduleRefs(o['module_refs'], 'version.module_refs'),
    recordVersion: record,
    updatedAt: string(o, 'updated_at', 'version'),
  }
}

export function toWriteResult(body: unknown): WriteResult {
  const o = object(body, 'result')
  return {
    workflowId: string(o, 'workflow_id', 'result'),
    versionId: string(o, 'version_id', 'result'),
    status: oneOf(o, 'status', VERSION_STATUSES, 'result'),
    ...maybe('versionNumber', optInteger(o, 'version_number')),
    message: typeof o['message'] === 'string' ? o['message'] : '',
  }
}

export function toDraftSaved(body: unknown): DraftSaved {
  const o = object(body, 'draft')
  const record = parseRecordVersion(o['record_version'])
  if (record === null) throw new MappingError('draft.record_version', 'an integer of at least 1')
  return { ...toWriteResult(o), recordVersion: record }
}

export function toPublished(body: unknown): { versionId: string; versionNumber: number } {
  const o = object(body, 'published')
  return { versionId: string(o, 'version_id', 'published'), versionNumber: integer(o, 'version_number', 'published') }
}

const plan = (v: unknown, path: string): PlanNode => {
  const o = object(v, path)
  const d = object(o['department'], `${path}.department`)
  return {
    nodeKey: string(o, 'node_key', path),
    nodeId: string(o, 'node_id', path),
    ...maybe('name', optString(o, 'name')),
    stageType: string(o, 'stage_type', path),
    roleLevel: string(o, 'role_level', path),
    department: { id: string(d, 'id', `${path}.department`), label: string(d, 'label', `${path}.department`), ...maybe('iamDepartmentId', optString(d, 'iam_department_id')) },
    defaultUserIds: strings(o['default_user_ids'], `${path}.default_user_ids`),
  }
}

const wait = (v: unknown, path: string): PlanWait => {
  const o = object(v, path)
  return { key: string(o, 'key', path), kind: string(o, 'kind', path), message: string(o, 'message', path) }
}

export function toVersionNodes(body: unknown): VersionNodes {
  const o = object(body, 'nodes')
  return {
    workflowId: string(o, 'workflow_id', 'nodes'),
    versionId: string(o, 'version_id', 'nodes'),
    versionNumber: integer(o, 'version_number', 'nodes'),
    nodes: arrayOrEmpty(o['nodes'], 'nodes.nodes').map((n, i) => plan(n, `nodes.nodes[${i}]`)),
    waits: arrayOrEmpty(o['waits'], 'nodes.waits').map((w, i) => wait(w, `nodes.waits[${i}]`)),
  }
}

export function toDiff(body: unknown): VersionDiff {
  const o = object(body, 'diff')
  const c = object(o['changes'] ?? {}, 'diff.changes')
  const nodeKeys = (v: unknown, path: string) => arrayOrEmpty(v, path).map((x, i) => ({ ...maybe('nodeKey', optString(object(x, `${path}[${i}]`), 'node_key')) }))
  return {
    baseVersionId: string(o, 'base_version_id', 'diff'),
    targetVersionId: string(o, 'target_version_id', 'diff'),
    changeType: oneOf(o, 'change_type', CHANGE_TYPES, 'diff'),
    addedDepartments: strings(c['added_departments'], 'diff.changes.added_departments'),
    removedDepartments: strings(c['removed_departments'], 'diff.changes.removed_departments'),
    stepChanges: arrayOrEmpty(c['step_changes'], 'diff.changes.step_changes').map((x, i) => {
      const s = object(x, `diff.changes.step_changes[${i}]`)
      return { ...(s['before'] !== undefined ? { before: s['before'] } : {}), ...(s['after'] !== undefined ? { after: s['after'] } : {}) }
    }),
    stageChanges: nodeKeys(c['stage_changes'], 'diff.changes.stage_changes'),
    metadataChanges: nodeKeys(c['metadata_changes'], 'diff.changes.metadata_changes'),
    metadataOnly: optBoolean(c, 'metadata_only') ?? false,
  }
}

const issues = (v: unknown, path: string): BpmnIssue[] =>
  arrayOrEmpty(v, path).map((x, i) => {
    const o = object(x, `${path}[${i}]`)
    const p = `${path}[${i}]`
    return { nodeId: typeof o['node_id'] === 'string' ? o['node_id'] : '', code: string(o, 'code', p), severity: oneOf(o, 'severity', ISSUE_SEVERITIES, p), message: string(o, 'message', p) }
  })

export function toValidation(body: unknown): ValidationResult {
  const o = object(body, 'validation')
  return { isValid: boolean(o, 'is_valid', 'validation'), issues: issues(o['issues'], 'validation.issues') }
}

export function toVersionValidation(body: unknown): VersionValidation {
  const o = object(body, 'validation')
  return { ...toValidation(o), versionId: string(o, 'version_id', 'validation'), status: string(o, 'status', 'validation') }
}

// ── Catalogue: elements and connectors ─────────────────────────────────────────────────────────────

export function toAllowedElements(body: unknown): AllowedElement[] {
  return strings(object(body, 'allowed')['elements'], 'allowed.elements')
}

const field = (v: unknown, path: string): ConnectorField => {
  const o = object(v, path)
  const values = arrayOrEmpty(o['enum_values'], `${path}.enum_values`)
  return {
    name: string(o, 'name', path),
    kind: string(o, 'kind', path),
    required: optBoolean(o, 'required') ?? false,
    ...(values.length > 0 ? { enumValues: strings(values, `${path}.enum_values`) } : {}),
    ...maybe('condition', optString(o, 'condition')),
    ...maybe('description', optString(o, 'description')),
  }
}

export function toConnectorRegistry(body: unknown): ConnectorType[] {
  const registry = object(object(body, 'registry')['connectors'], 'registry.connectors')
  return Object.entries(registry).map(([key, value]) => {
    const path = `registry.connectors.${key}`
    const o = object(value, path)
    return {
      type: optString(o, 'type') ?? key,
      displayName: optString(o, 'display_name') ?? key,
      ...maybe('description', optString(o, 'description')),
      inputs: arrayOrEmpty(o['inputs'], `${path}.inputs`).map((f, i) => field(f, `${path}.inputs[${i}]`)),
      outputs: arrayOrEmpty(o['outputs'], `${path}.outputs`).map((f, i) => field(f, `${path}.outputs[${i}]`)),
      ...maybe('retry', optString(o, 'retry')),
    }
  })
}

// ── Modules and starters ────────────────────────────────────────────────────────────────────────────

export function toModuleSummary(v: unknown, path = 'module'): ModuleSummary {
  const o = object(v, path)
  return {
    id: string(o, 'id', path),
    scope: oneOf(o, 'scope', SCOPES, path),
    name: string(o, 'name', path),
    description: typeof o['description'] === 'string' ? o['description'] : '',
    processId: string(o, 'process_id', path),
    ...maybe('activeVersionId', optString(o, 'active_version_id')),
    createdAt: string(o, 'created_at', path),
    updatedAt: string(o, 'updated_at', path),
  }
}

export const toModulePage = (body: unknown): Page<ModuleSummary> => pageOf(body, 'modules', toModuleSummary)

export function toModuleVersion(v: unknown, path = 'moduleVersion'): ModuleVersion {
  const o = object(v, path)
  return {
    id: string(o, 'id', path),
    moduleId: string(o, 'module_id', path),
    scope: oneOf(o, 'scope', SCOPES, path),
    status: oneOf(o, 'status', VERSION_STATUSES, path),
    bpmnXml: string(o, 'bpmn_xml', path),
    processId: string(o, 'process_id', path),
    ...maybe('versionNumber', optInteger(o, 'version_number')),
    isValid: optBoolean(o, 'is_valid') ?? true,
    ...maybe('publishedAt', optString(o, 'published_at')),
    createdAt: string(o, 'created_at', path),
  }
}

export const toModuleVersionPage = (body: unknown): Page<ModuleVersion> => pageOf(body, 'versions', toModuleVersion)

export function toModuleDetail(body: unknown): ModuleDetail {
  const o = object(body, 'module')
  return { ...toModuleSummary(o, 'module'), ...(o['active_version'] ? { activeVersion: toModuleVersion(o['active_version'], 'module.active_version') } : {}) }
}

export function toModuleUsages(body: unknown): ModuleUsage[] {
  return arrayOrEmpty(object(body, 'usages')['usages'], 'usages.usages').map((v, i) => {
    const path = `usages.usages[${i}]`
    const o = object(v, path)
    return {
      workflowId: string(o, 'workflow_id', path),
      workflowKey: string(o, 'workflow_key', path),
      workflowName: string(o, 'workflow_name', path),
      versionId: string(o, 'version_id', path),
      ...maybe('versionNumber', optInteger(o, 'version_number')),
      status: oneOf(o, 'status', VERSION_STATUSES, path),
      moduleVersionNumber: integer(o, 'module_version_number', path),
      behind: optBoolean(o, 'behind') ?? false,
    }
  })
}

const slot = (v: unknown, path: string): ModuleSlot => {
  const o = object(v, path)
  return { id: string(o, 'id', path), label: string(o, 'label', path), open: boolean(o, 'open', path), ...maybe('iamDepartmentId', optString(o, 'iam_department_id')) }
}

const moduleTask = (v: unknown, path: string): ModuleTask => {
  const o = object(v, path)
  return {
    assigneeKey: string(o, 'assignee_key', path),
    nodeId: string(o, 'node_id', path),
    ...maybe('name', optString(o, 'name')),
    ...maybe('slot', optString(o, 'slot')),
    ...maybe('iamDepartmentId', optString(o, 'iam_department_id')),
    stageType: string(o, 'stage_type', path),
    roleLevel: string(o, 'role_level', path),
    defaultUserIds: strings(o['default_user_ids'], `${path}.default_user_ids`),
  }
}

export function toModuleContract(body: unknown): ModuleContract {
  const o = object(body, 'contract')
  return {
    moduleId: string(o, 'module_id', 'contract'),
    versionId: string(o, 'version_id', 'contract'),
    processId: string(o, 'process_id', 'contract'),
    ...maybe('versionNumber', optInteger(o, 'version_number')),
    slots: arrayOrEmpty(o['slots'], 'contract.slots').map((s, i) => slot(s, `contract.slots[${i}]`)),
    tasks: arrayOrEmpty(o['tasks'], 'contract.tasks').map((t, i) => moduleTask(t, `contract.tasks[${i}]`)),
    messages: strings(o['messages'], 'contract.messages'),
    errorCodes: strings(o['error_codes'], 'contract.error_codes'),
    namesUsers: boolean(o, 'names_users', 'contract'),
  }
}

export function toStarter(v: unknown, path = 'starter'): Starter {
  const o = object(v, path)
  return {
    id: string(o, 'id', path),
    scope: oneOf(o, 'scope', SCOPES, path),
    name: string(o, 'name', path),
    description: typeof o['description'] === 'string' ? o['description'] : '',
    category: typeof o['category'] === 'string' ? o['category'] : '',
    bpmnXml: string(o, 'bpmn_xml', path),
    ...maybe('sourceWorkflowVersionId', optString(o, 'source_workflow_version_id')),
    createdAt: string(o, 'created_at', path),
    updatedAt: string(o, 'updated_at', path),
  }
}

export const toStarterPage = (body: unknown): Page<Starter> => pageOf(body, 'starters', toStarter)

export type { Json }

// ── IAM reads (as mfe-admin maps them) ──────────────────────────────────────────────────────────────

export function toTenantDepartments(body: unknown): TenantDepartment[] {
  return arrayOrEmpty(object(body, 'departments')['items'], 'departments.items').map((v, i) => {
    const path = `departments.items[${i}]`
    const o = object(v, path)
    return { departmentId: string(o, 'department_id', path), code: string(o, 'code', path), name: string(o, 'name', path), isActive: boolean(o, 'is_active', path) }
  })
}

export function toCatalogue(body: unknown): CatalogueDepartment[] {
  return arrayOrEmpty(object(body, 'catalogue')['items'], 'catalogue.items').map((v, i) => {
    const path = `catalogue.items[${i}]`
    const o = object(v, path)
    // The catalogue names its ID `id`, where the tenant's department list says `department_id`.
    return { departmentId: string(o, 'id', path), code: string(o, 'code', path), name: string(o, 'name', path) }
  })
}

export function toDepartmentMembers(body: unknown): DepartmentMember[] {
  return arrayOrEmpty(object(body, 'members')['items'], 'members.items').map((v, i) => {
    const path = `members.items[${i}]`
    const o = object(v, path)
    return { userId: string(o, 'user_id', path), level: string(o, 'level', path) }
  })
}

export function toLevelLabels(body: unknown): LevelLabel[] {
  return arrayOrEmpty(object(body, 'roleLabels')['items'], 'roleLabels.items').map((v, i) => {
    const path = `roleLabels.items[${i}]`
    const o = object(v, path)
    return { roleCode: string(o, 'role_code', path), displayName: string(o, 'display_name', path) }
  })
}

export function toPersonBatch(body: unknown): PersonBatch {
  const o = object(body, 'batch')
  return {
    users: arrayOrEmpty(o['users'], 'batch.users').map((u, i) => {
      const path = `batch.users[${i}]`
      const x = object(u, path)
      return { userId: string(x, 'id', path), displayName: string(x, 'display_name', path), email: string(x, 'email', path) }
    }),
    missing: strings(o['missing'], 'batch.missing'),
  }
}

// ── Execution: D2 "View runs" ────────────────────────────────────────────────────────────────────────

export function toRunsPage(body: unknown): RunsPage {
  const o = object(body, 'runs')
  const next = optString(o, 'next_cursor')
  return {
    items: arrayOrEmpty(o['items'], 'runs.items').map((v, i) => {
      const path = `runs.items[${i}]`
      const x = object(v, path)
      return { id: string(x, 'id', path), status: string(x, 'status', path), subjectId: string(x, 'subject_id', path), businessKey: string(x, 'business_key', path), startedAt: string(x, 'started_at', path) }
    }),
    ...(next ? { nextCursor: next } : {}),
  }
}
