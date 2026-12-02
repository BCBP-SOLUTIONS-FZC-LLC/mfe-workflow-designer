import type { Page, Starter } from '../entities/definition'
import type { IdempotencyKey } from '../value-objects/ids'
import type { Scope } from '../vocabulary'

export interface StarterPort {
  list(filter: { page?: number; limit?: number; scope?: Scope; category?: string; q?: string }, signal?: AbortSignal): Promise<Page<Starter>>
  get(id: string, signal?: AbortSignal): Promise<Starter>
  create(input: { name: string; description?: string; category?: string; bpmnXml: string }, key: IdempotencyKey, signal?: AbortSignal): Promise<Starter>
  fromVersion(versionId: string, input: { name: string; description?: string; category?: string }, key: IdempotencyKey, signal?: AbortSignal): Promise<Starter>
  delete(id: string, signal?: AbortSignal): Promise<void>
}
