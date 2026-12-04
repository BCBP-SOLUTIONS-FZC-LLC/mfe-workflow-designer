import type { Page, Version, VersionDiff, VersionNodes, VersionSummary, VersionValidation, WriteResult } from '../entities/definition'
import type { IdempotencyKey } from '../value-objects/ids'

export type CloneInput = { newKey: string; newName: string; newDescription?: string }

export interface VersionPort {
  list(workflowId: string, paging: { page?: number; limit?: number }, signal?: AbortSignal): Promise<Page<VersionSummary>>
  get(workflowId: string, versionId: string, signal?: AbortSignal): Promise<Version>
  nodes(workflowId: string, versionId: string, signal?: AbortSignal): Promise<VersionNodes>
  validation(workflowId: string, versionId: string, signal?: AbortSignal): Promise<VersionValidation>
  diff(workflowId: string, versionId: string, targetVersionId: string, signal?: AbortSignal): Promise<VersionDiff>
  /** The stored BPMN XML, as a string. */
  exportBpmn(workflowId: string, versionId: string, signal?: AbortSignal): Promise<string>
  publish(workflowId: string, versionId: string, input: { forcePublishStructural?: boolean }, key: IdempotencyKey, signal?: AbortSignal): Promise<{ versionId: string; versionNumber: number }>
  promote(workflowId: string, versionId: string, key: IdempotencyKey, signal?: AbortSignal): Promise<void>
  clone(workflowId: string, versionId: string, input: CloneInput, key: IdempotencyKey, signal?: AbortSignal): Promise<WriteResult>
}
