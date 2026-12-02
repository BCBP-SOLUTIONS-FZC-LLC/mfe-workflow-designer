// Design-time types from the Definition Service (workflow spec §2.1, LLD §6.1), shaped by Swagger 1.0.0.
// Camel case; the adapters map the snake_case wire shape in. Optional fields are omitted by the service, never null.
import type { ChangeType, ConnectorFieldKind, IssueSeverity, Level, Scope, VersionStatus, WaitKind } from '../vocabulary'
import type { RecordVersion } from '../value-objects/ids'

export type Pagination = { totalCount: number; page: number; limit: number }
export type Page<T> = { items: T[]; pagination: Pagination }

export type WorkflowSummary = {
  id: string
  key: string
  name: string
  description: string
  activeVersionId?: string
  activeVersionNumber?: number
  hasDraft: boolean
  createdAt: string
  updatedAt: string
}

export type ValidationError = { nodeId: string; error: string }

export type VersionSummary = {
  id: string
  versionNumber?: number
  status: VersionStatus
  isValid: boolean
  createdByUserId: string
  publishedAt?: string
  createdAt: string
}

/** What `GET /workflows/:id` answers: the root record and its latest versions. */
export type WorkflowDetail = WorkflowSummary & { versions: VersionSummary[] }

export type ModuleRef = { moduleId: string; versionId: string; processId: string; versionNumber: number }

export type Version = VersionSummary & {
  workflowId: string
  validationErrors: ValidationError[]
  bpmnXml: string
  moduleRefs: ModuleRef[]
  recordVersion: RecordVersion
  updatedAt: string
}

/** What a create, clone or draft start answers: the workflow and version written. */
export type WriteResult = { workflowId: string; versionId: string; status: VersionStatus; versionNumber?: number; message: string }

/** What `PUT /draft` answers: the new lock token to send with the next save. */
export type DraftSaved = WriteResult & { recordVersion: RecordVersion }

export type Department = { id: string; label: string; iamDepartmentId?: string }

export type PlanNode = {
  nodeKey: string
  nodeId: string
  name?: string
  /** A registered step type; `prep`, `review`, `approve` today. */
  stageType: string
  roleLevel: Level | string
  department: Department
  defaultUserIds: string[]
}

export type PlanWait = { key: string; kind: WaitKind | string; message: string }

export type VersionNodes = { workflowId: string; versionId: string; versionNumber: number; nodes: PlanNode[]; waits: PlanWait[] }

/** A change between two versions. A step's before and after are the service's execution steps, passed through as sent. */
export type VersionDiff = {
  baseVersionId: string
  targetVersionId: string
  changeType: ChangeType
  addedDepartments: string[]
  removedDepartments: string[]
  stepChanges: { before?: unknown; after?: unknown }[]
  stageChanges: { nodeKey?: string }[]
  metadataChanges: { nodeKey?: string }[]
  metadataOnly: boolean
}

export type BpmnIssue = {
  /** The BPMN element id; empty when the issue is about the whole document. */
  nodeId: string
  /** `BpmnErrorCode`; extensible, so an unknown code is a generic issue. */
  code: string
  severity: IssueSeverity
  message: string
}

export type ValidationResult = { isValid: boolean; issues: BpmnIssue[] }
export type VersionValidation = ValidationResult & { versionId: string; status: string }

export type ConnectorField = {
  name: string
  kind: ConnectorFieldKind | string
  required: boolean
  enumValues?: string[]
  condition?: string
  description?: string
}

export type ConnectorRetry = 'safe' | 'unsafe' | 'conditional' | 'not-delivered'

export type ConnectorType = {
  type: string
  displayName: string
  description?: string
  inputs: ConnectorField[]
  outputs: ConnectorField[]
  retry?: ConnectorRetry | string
}

export type ModuleSlot = { id: string; label: string; open: boolean; iamDepartmentId?: string }

export type ModuleTask = {
  assigneeKey: string
  nodeId: string
  name?: string
  slot?: string
  iamDepartmentId?: string
  stageType: string
  roleLevel: Level | string
  defaultUserIds: string[]
}

export type ModuleContract = {
  moduleId: string
  versionId: string
  processId: string
  versionNumber?: number
  slots: ModuleSlot[]
  tasks: ModuleTask[]
  messages: string[]
  errorCodes: string[]
  namesUsers: boolean
}

export type ModuleSummary = {
  id: string
  scope: Scope
  name: string
  description: string
  processId: string
  activeVersionId?: string
  createdAt: string
  updatedAt: string
}

export type ModuleVersion = {
  id: string
  moduleId: string
  scope: Scope
  status: VersionStatus
  bpmnXml: string
  processId: string
  versionNumber?: number
  isValid: boolean
  publishedAt?: string
  createdAt: string
}

export type ModuleDetail = ModuleSummary & { activeVersion?: ModuleVersion }

export type ModuleUsage = {
  workflowId: string
  workflowKey: string
  workflowName: string
  versionId: string
  versionNumber?: number
  status: VersionStatus
  moduleVersionNumber: number
  /** The workflow uses an older module version than the current one. */
  behind: boolean
}

export type Starter = {
  id: string
  scope: Scope
  name: string
  description: string
  category: string
  bpmnXml: string
  sourceWorkflowVersionId?: string
  createdAt: string
  updatedAt: string
}

/** An element local name the editor may offer (`GET /bpmn/allowed-elements`). */
export type AllowedElement = string
