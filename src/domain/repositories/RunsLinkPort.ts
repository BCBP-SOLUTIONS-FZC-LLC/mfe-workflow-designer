export type RunSummary = { id: string; status: string; subjectId: string; businessKey: string; startedAt: string }
export type RunsPage = { items: RunSummary[]; nextCursor?: string }

/** D2 "View runs" only: Execution's `GET /instances?workflow_version_id=`. Read-only; there is no count. */
export interface RunsLinkPort {
  runs(versionId: string, filter: { status?: string; cursor?: string; limit?: number }, signal?: AbortSignal): Promise<RunsPage>
}
