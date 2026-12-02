// IAM reads the editor needs (P-3, P-9, P-12, the catalogue and the user batch). The adapters reuse mfe-admin's findings.
export type TenantDepartment = { departmentId: string; code: string; name: string; isActive: boolean }
export type CatalogueDepartment = { departmentId: string; code: string; name: string }
export type DepartmentMember = { userId: string; level: string }
export type LevelLabel = { roleCode: string; displayName: string }
export type PersonSummary = { userId: string; displayName: string; email: string }
export type PersonBatch = { users: PersonSummary[]; missing: string[] }

export interface PeoplePort {
  /** P-3: the tenant's departments. Lanes take the active ones. */
  tenantDepartments(signal?: AbortSignal): Promise<TenantDepartment[]>
  /** `GET /departments`: names for department IDs. */
  catalogue(signal?: AbortSignal): Promise<CatalogueDepartment[]>
  /** P-9: a department's members and their level. The picker filters to the step's level. */
  departmentMembers(departmentId: string, signal?: AbortSignal): Promise<DepartmentMember[]>
  /** P-12: the tenant's label for each level. */
  levelLabels(signal?: AbortSignal): Promise<LevelLabel[]>
  /** `POST /users:batch` (at most 200 IDs). */
  users(ids: readonly string[], signal?: AbortSignal): Promise<PersonBatch>
}
