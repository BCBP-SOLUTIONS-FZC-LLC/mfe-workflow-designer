// One adapter per Definition Service resource, on the SDK ApiClient with route templates from /v1/... (the client adds /api).
// Every write carries the caller's Idempotency-Key (one per user intent, reused on automatic retry). Nothing here retries a
// 409 or 422, and no adapter sends identity.
import type { BpmnCatalogPort } from '../../domain/repositories/BpmnCatalogPort'
import type { CredentialPort } from '../../domain/repositories/CredentialPort'
import type { DraftPort } from '../../domain/repositories/DraftPort'
import type { ModulePort } from '../../domain/repositories/ModulePort'
import type { StarterPort } from '../../domain/repositories/StarterPort'
import type { ValidationPort } from '../../domain/repositories/ValidationPort'
import type { VersionPort } from '../../domain/repositories/VersionPort'
import type { WorkflowPort } from '../../domain/repositories/WorkflowPort'
import {
  toAllowedElements,
  toConnectorRegistry,
  toDiff,
  toDraftSaved,
  toModuleContract,
  toModuleDetail,
  toModulePage,
  toModuleUsages,
  toModuleVersion,
  toModuleVersionPage,
  toPublished,
  toStarter,
  toStarterPage,
  toValidation,
  toVersion,
  toVersionNodes,
  toVersionPage,
  toVersionValidation,
  toWorkflowDetail,
  toWorkflowPage,
  toWriteResult,
} from './mappers'
import { VERSION_STATUSES } from '../../domain/vocabulary'
import { MappingError, integer, object, oneOf } from './readers'
import { withSignal } from './scope'
import type { ApiClient } from '@bcbp-solutions-fzc-llc/frontend-sdk/http'

/**
 * A POST that carries the caller's Idempotency-Key (one per user intent). The SDK sets that header on POST only, and
 * retries a POST only when told it is safe: with the key it is, so a 429, 502, 503 or 504 is tried again with the same key.
 * PUT and DELETE take no key from the SDK; it already retries them, and a draft save is guarded by If-Match.
 */
const keyed = (key: string) => ({ idempotencyKey: key, retry: { unsafe: true as const } })

export function createWorkflowAdapter(client: ApiClient): WorkflowPort {
  return {
    async list(f, signal) {
      const res = await client.get('/v1/workflows', {
        query: { page: f.page, limit: f.limit, search: f.search, key: f.key, status: f.status, is_valid: f.isValid, has_draft: f.hasDraft },
        ...withSignal(signal),
      })
      return toWorkflowPage(res.data)
    },
    async get(id, signal) {
      return toWorkflowDetail((await client.get('/v1/workflows/:id', { params: { id }, ...withSignal(signal) })).data)
    },
    async create(input, key, signal) {
      const res = await client.post('/v1/workflows', { body: { key: input.key, name: input.name, ...(input.description !== undefined ? { description: input.description } : {}), bpmn_xml: input.bpmnXml }, ...keyed(key), ...withSignal(signal) })
      return toWriteResult(res.data)
    },
    async archive(id, key, signal) {
      await client.post('/v1/workflows/:id/archive', { params: { id }, ...keyed(key), ...withSignal(signal) })
    },
  }
}

export function createVersionAdapter(client: ApiClient): VersionPort {
  const at = (workflowId: string, versionId: string) => ({ id: workflowId, version_id: versionId })
  return {
    async list(workflowId, paging, signal) {
      const res = await client.get('/v1/workflows/:id/versions', { params: { id: workflowId }, query: { page: paging.page, limit: paging.limit }, ...withSignal(signal) })
      return toVersionPage(res.data)
    },
    async get(workflowId, versionId, signal) {
      return toVersion((await client.get('/v1/workflows/:id/versions/:version_id', { params: at(workflowId, versionId), ...withSignal(signal) })).data)
    },
    async nodes(workflowId, versionId, signal) {
      return toVersionNodes((await client.get('/v1/workflows/:id/versions/:version_id/nodes', { params: at(workflowId, versionId), ...withSignal(signal) })).data)
    },
    async validation(workflowId, versionId, signal) {
      return toVersionValidation((await client.get('/v1/workflows/:id/versions/:version_id/validation', { params: at(workflowId, versionId), ...withSignal(signal) })).data)
    },
    async diff(workflowId, versionId, targetVersionId, signal) {
      const res = await client.get('/v1/workflows/:id/versions/:version_id/diff/:target_version_id', { params: { ...at(workflowId, versionId), target_version_id: targetVersionId }, ...withSignal(signal) })
      return toDiff(res.data)
    },
    async exportBpmn(workflowId, versionId, signal) {
      const res = await client.get<unknown>('/v1/workflows/:id/versions/:version_id/export', { params: at(workflowId, versionId), ...withSignal(signal) })
      if (typeof res.data !== 'string') throw new MappingError('export', 'the BPMN document as text')
      return res.data
    },
    async publish(workflowId, versionId, input, key, signal) {
      const res = await client.post('/v1/workflows/:id/versions/:version_id/publish', {
        params: at(workflowId, versionId),
        body: input.forcePublishStructural ? { force_publish_structural: true } : {},
        ...keyed(key),
        ...withSignal(signal),
      })
      return toPublished(res.data)
    },
    async promote(workflowId, versionId, key, signal) {
      await client.post('/v1/workflows/:id/versions/:version_id/promote', { params: at(workflowId, versionId), ...keyed(key), ...withSignal(signal) })
    },
    async clone(workflowId, versionId, input, key, signal) {
      const body = { new_key: input.newKey, new_name: input.newName, ...(input.newDescription !== undefined ? { new_description: input.newDescription } : {}) }
      return toWriteResult((await client.post('/v1/workflows/:id/versions/:version_id/clone', { params: at(workflowId, versionId), body, ...keyed(key), ...withSignal(signal) })).data)
    },
  }
}

export function createDraftAdapter(client: ApiClient): DraftPort {
  return {
    async get(workflowId, signal) {
      return toVersion((await client.get('/v1/workflows/:id/draft', { params: { id: workflowId }, ...withSignal(signal) })).data)
    },
    async init(workflowId, key, signal) {
      return toWriteResult((await client.post('/v1/workflows/:id/draft', { params: { id: workflowId }, ...keyed(key), ...withSignal(signal) })).data)
    },
    async save(workflowId, edit, recordVersion, signal) {
      // The lock token travels as If-Match (preferred over the body field).
      const body = { ...(edit.name !== undefined ? { name: edit.name } : {}), ...(edit.description !== undefined ? { description: edit.description } : {}), ...(edit.bpmnXml !== undefined ? { bpmn_xml: edit.bpmnXml } : {}) }
      const res = await client.put('/v1/workflows/:id/draft', { params: { id: workflowId }, body, headers: { 'If-Match': String(recordVersion) }, ...withSignal(signal) })
      return toDraftSaved(res.data)
    },
    async discard(workflowId, signal) {
      await client.delete('/v1/workflows/:id/draft', { params: { id: workflowId }, ...withSignal(signal) })
    },
  }
}

export function createValidationAdapter(client: ApiClient): ValidationPort {
  return {
    async validate(bpmnXml, signal) {
      // A validation is a read in effect: it changes nothing, so a transient 503 or 429 may be tried again.
      const res = await client.post('/v1/workflows/validate', { body: { bpmn_xml: bpmnXml }, retry: { unsafe: true }, ...withSignal(signal) })
      return toValidation(res.data)
    },
  }
}

export function createModuleAdapter(client: ApiClient): ModulePort {
  return {
    async list(f, signal) {
      return toModulePage((await client.get('/v1/modules', { query: { page: f.page, limit: f.limit, scope: f.scope, q: f.q }, ...withSignal(signal) })).data)
    },
    async get(id, signal) {
      return toModuleDetail((await client.get('/v1/modules/:id', { params: { id }, ...withSignal(signal) })).data)
    },
    async create(input, key, signal) {
      const o = object((await client.post('/v1/modules', { body: { name: input.name, ...(input.description !== undefined ? { description: input.description } : {}), bpmn_xml: input.bpmnXml }, ...keyed(key), ...withSignal(signal) })).data, 'created')
      return { moduleId: str(o, 'module_id'), versionId: str(o, 'version_id'), status: oneOf(o, 'status', VERSION_STATUSES, 'created') }
    },
    async archive(id, signal) {
      await client.delete('/v1/modules/:id', { params: { id }, ...withSignal(signal) })
    },
    async usages(id, signal) {
      return toModuleUsages((await client.get('/v1/modules/:id/usages', { params: { id }, ...withSignal(signal) })).data)
    },
    async versions(id, paging, signal) {
      return toModuleVersionPage((await client.get('/v1/modules/:id/versions', { params: { id }, query: { page: paging.page, limit: paging.limit }, ...withSignal(signal) })).data)
    },
    async version(id, versionId, signal) {
      return toModuleVersion((await client.get('/v1/modules/:id/versions/:version_id', { params: { id, version_id: versionId }, ...withSignal(signal) })).data)
    },
    async addVersion(id, input, key, signal) {
      const o = object((await client.post('/v1/modules/:id/versions', { params: { id }, body: input.bpmnXml !== undefined ? { bpmn_xml: input.bpmnXml } : {}, ...keyed(key), ...withSignal(signal) })).data, 'created')
      return { versionId: str(o, 'version_id'), status: oneOf(o, 'status', VERSION_STATUSES, 'created') }
    },
    async contract(id, versionId, signal) {
      return toModuleContract((await client.get('/v1/modules/:id/versions/:version_id/contract', { params: { id, version_id: versionId }, ...withSignal(signal) })).data)
    },
    async publishVersion(id, versionId, key, signal) {
      const o = object((await client.post('/v1/modules/:id/versions/:version_id/publish', { params: { id, version_id: versionId }, ...keyed(key), ...withSignal(signal) })).data, 'published')
      return { versionNumber: integer(o, 'version_number', 'published') }
    },
  }
}

const str = (o: Record<string, unknown>, key: string): string => {
  const v = o[key]
  if (typeof v !== 'string') throw new MappingError(key, 'a string')
  return v
}

export function createStarterAdapter(client: ApiClient): StarterPort {
  return {
    async list(f, signal) {
      return toStarterPage((await client.get('/v1/starters', { query: { page: f.page, limit: f.limit, scope: f.scope, category: f.category, q: f.q }, ...withSignal(signal) })).data)
    },
    async get(id, signal) {
      return toStarter((await client.get('/v1/starters/:id', { params: { id }, ...withSignal(signal) })).data)
    },
    async create(input, key, signal) {
      const body = { name: input.name, bpmn_xml: input.bpmnXml, ...(input.description !== undefined ? { description: input.description } : {}), ...(input.category !== undefined ? { category: input.category } : {}) }
      return toStarter((await client.post('/v1/starters', { body, ...keyed(key), ...withSignal(signal) })).data)
    },
    async fromVersion(versionId, input, key, signal) {
      const body = { name: input.name, ...(input.description !== undefined ? { description: input.description } : {}), ...(input.category !== undefined ? { category: input.category } : {}) }
      return toStarter((await client.post('/v1/starters/from-workflow-version/:version_id', { params: { version_id: versionId }, body, ...keyed(key), ...withSignal(signal) })).data)
    },
    async delete(id, signal) {
      await client.delete('/v1/starters/:id', { params: { id }, ...withSignal(signal) })
    },
  }
}

export function createBpmnCatalogAdapter(client: ApiClient): BpmnCatalogPort {
  return {
    async allowedElements(signal) {
      return toAllowedElements((await client.get('/v1/bpmn/allowed-elements', withSignal(signal))).data)
    },
    async connectorRegistry(signal) {
      return toConnectorRegistry((await client.get('/v1/connectors/registry', withSignal(signal))).data)
    },
  }
}

export function createCredentialAdapter(client: ApiClient): CredentialPort {
  return {
    async write(input, signal) {
      // No retry: a credential is written once. The answer carries only a secret path, which is dropped here.
      await client.post('/v1/connectors/credentials', {
        body: { connector_type: input.connectorType, field_name: input.fieldName, value: input.value },
        retry: false,
        ...withSignal(signal),
      })
    },
    async revoke(connectorType, fieldName, signal) {
      await client.delete('/v1/connectors/credentials/:connector_type/:field_name', { params: { connector_type: connectorType, field_name: fieldName }, ...withSignal(signal) })
    },
  }
}
