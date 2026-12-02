import type { WorkflowDetail } from '../../domain/entities/definition'
import type { AppShellOutletContext } from './outletContext'

/** What D2's layout gives its tabs: the workflow, where it lives in the URL, and a way to say what an action did. */
export type DetailContext = AppShellOutletContext & {
  workflow: WorkflowDetail
  workflowId: string
  /** `/t/<slug>/workflows`, and `/t/<slug>/workflows/<id>`. */
  listBase: string
  base: string
  report: (message: string) => void
}
