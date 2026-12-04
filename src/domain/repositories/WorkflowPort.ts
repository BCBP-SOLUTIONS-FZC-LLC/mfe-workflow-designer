import type { Page, WorkflowDetail, WorkflowSummary, WriteResult } from '../entities/definition'
import type { IdempotencyKey } from '../value-objects/ids'

export type WorkflowFilter = { page?: number; limit?: number; search?: string; key?: string; status?: 'active' | 'archived'; isValid?: boolean; hasDraft?: boolean }

export type NewWorkflow = { key: string; name: string; description?: string; bpmnXml: string }

export interface WorkflowPort {
  list(filter: WorkflowFilter, signal?: AbortSignal): Promise<Page<WorkflowSummary>>
  get(id: string, signal?: AbortSignal): Promise<WorkflowDetail>
  create(input: NewWorkflow, key: IdempotencyKey, signal?: AbortSignal): Promise<WriteResult>
  archive(id: string, key: IdempotencyKey, signal?: AbortSignal): Promise<void>
}
