// IAM and Execution reads. IAM's tenant-scoped paths take the workspace's tenant ID, which must equal the token's.
import type { PeoplePort } from '../../domain/repositories/PeoplePort'
import type { RunsLinkPort } from '../../domain/repositories/RunsLinkPort'
import { toCatalogue, toDepartmentMembers, toLevelLabels, toPersonBatch, toRunsPage, toTenantDepartments } from './mappers'
import { requireTenant, withSignal, type ApiScope } from './scope'

/**
 * The SDK's route-template parser reads any `:name` as a path parameter, so `/users:batch` is parsed as `/users` plus a
 * parameter `:batch`. Passing the literal `:batch` as that parameter sends `/api/v1/users%3Abatch` (mfe-admin's finding).
 */
const BATCH_PARAMS = { batch: ':batch' } as const

export function createPeopleAdapter(scope: ApiScope): PeoplePort {
  const { client } = scope
  return {
    async tenantDepartments(signal) {
      return toTenantDepartments((await client.get('/v1/tenants/:id/departments', { params: { id: requireTenant(scope) }, ...withSignal(signal) })).data)
    },
    async catalogue(signal) {
      return toCatalogue((await client.get('/v1/departments', withSignal(signal))).data)
    },
    async departmentMembers(departmentId, signal) {
      return toDepartmentMembers((await client.get('/v1/tenants/:id/departments/:dept_id/members', { params: { id: requireTenant(scope), dept_id: departmentId }, ...withSignal(signal) })).data)
    },
    async levelLabels(signal) {
      return toLevelLabels((await client.get('/v1/tenants/:id/roles', { params: { id: requireTenant(scope) }, ...withSignal(signal) })).data)
    },
    async users(ids, signal) {
      return toPersonBatch((await client.post('/v1/users:batch', { params: BATCH_PARAMS, body: { ids: [...ids] }, ...withSignal(signal) })).data)
    },
  }
}

export function createRunsAdapter(scope: ApiScope): RunsLinkPort {
  return {
    async runs(versionId, filter, signal) {
      const res = await scope.client.get('/v1/instances', { query: { workflow_version_id: versionId, status: filter.status, cursor: filter.cursor, limit: filter.limit }, ...withSignal(signal) })
      return toRunsPage(res.data)
    },
  }
}
