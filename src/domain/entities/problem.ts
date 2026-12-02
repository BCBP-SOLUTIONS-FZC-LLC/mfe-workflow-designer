// What a failed Definition Service call means to the rest of the app (LLD §11.1). The adapter reads the service's
// current names and the planned ones into this one shape, so the error-format release needs no UI change.
export type ProblemField = { name: string; reason: string; code?: string }

export type ProblemExtras = {
  /** DRAFT_CONCURRENCY: the lock token the draft has now. */
  currentRecordVersion?: number
  /** PLAN_QUOTA_EXCEEDED */
  planCode?: string
  limit?: number
  currentCount?: number
  /** MODULE_IN_USE: the workflows to change first. */
  uses?: { workflowId: string; workflowKey: string; status: string; versionNumber?: number }[]
}

export type WorkflowProblem = {
  status: number
  /** UPPER_SNAKE; empty when the answer carried none. An unknown code is shown as sent. */
  code: string
  message: string
  fields: ProblemField[]
  traceId?: string
  extras: ProblemExtras
}
