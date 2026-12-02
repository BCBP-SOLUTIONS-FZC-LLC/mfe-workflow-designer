import type { ModuleContract, ModuleDetail, ModuleSummary, ModuleUsage, ModuleVersion, Page } from '../entities/definition'
import type { IdempotencyKey } from '../value-objects/ids'
import type { Scope, VersionStatus } from '../vocabulary'

export interface ModulePort {
  list(filter: { page?: number; limit?: number; scope?: Scope; q?: string }, signal?: AbortSignal): Promise<Page<ModuleSummary>>
  get(id: string, signal?: AbortSignal): Promise<ModuleDetail>
  create(input: { name: string; description?: string; bpmnXml: string }, key: IdempotencyKey, signal?: AbortSignal): Promise<{ moduleId: string; versionId: string; status: VersionStatus }>
  archive(id: string, signal?: AbortSignal): Promise<void>
  usages(id: string, signal?: AbortSignal): Promise<ModuleUsage[]>
  versions(id: string, paging: { page?: number; limit?: number }, signal?: AbortSignal): Promise<Page<ModuleVersion>>
  version(id: string, versionId: string, signal?: AbortSignal): Promise<ModuleVersion>
  /** A new draft version: a copy of the active one, or the given BPMN. */
  addVersion(id: string, input: { bpmnXml?: string }, key: IdempotencyKey, signal?: AbortSignal): Promise<{ versionId: string; status: VersionStatus }>
  contract(id: string, versionId: string, signal?: AbortSignal): Promise<ModuleContract>
  publishVersion(id: string, versionId: string, key: IdempotencyKey, signal?: AbortSignal): Promise<{ versionNumber: number }>
}
