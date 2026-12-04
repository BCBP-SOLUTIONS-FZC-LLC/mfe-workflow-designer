// What the properties panel reads from a diagram element and writes back (guide §7 and §8, LLD §6.3), as plain data. The
// infrastructure turns a business object into an `ElementView` and an `ElementPatch` into bpmn-js properties; the panel only
// sees these types.

export type LaneView = { id: string; name: string; deptId?: string }
export type IoRow = { source: string; target: string }

export type ElementView = {
  id: string
  /** `bpmn:UserTask`, `bpmn:Lane`, … */
  type: string
  name: string
  /** The lane a task, event or gateway sits in. */
  lane?: LaneView
  /** Every lane of the process the element is in (a module call maps the module's open lanes onto these). */
  lanes: LaneView[]
  /** Lane, participant: an outside party's work is drawn but never run. */
  ignore?: boolean
  /** Lane: the IAM department. */
  deptId?: string
  /** User task: `prep` / `review` / `approve`. */
  stepType?: string
  /** User task: the level (`candidateGroups`). */
  level?: string
  /** User task: one default person (`candidateUsers`). */
  person?: string
  dueDate?: string
  followUpDate?: string
  /** Service task: the connector type, from `connector:<type>`. */
  connectorType?: string
  inputs: IoRow[]
  outputs: IoRow[]
  /** Call activity. */
  called?: { processId: string; versionTag?: string; depts: Record<string, string>; assignees: Record<string, string> }
  /** Sequence flow out of an exclusive gateway. */
  condition?: string
  fromExclusiveGateway?: boolean
  /** Sequence flow out of an exclusive gateway with no condition: the one taken when no condition matches. */
  isDefaultFlow?: boolean
  boundary?: { kind: 'timer' | 'message' | 'error' | 'other'; duration?: string; messageName?: string; interrupting: boolean }
}

export type ElementPatch = Partial<{
  name: string
  /** Lane. `null` removes it. */
  deptId: string | null
  ignore: boolean
  stepType: string | null
  /** Setting a level clears the default person: the person was picked for the old level. */
  level: string | null
  person: string | null
  dueDate: string | null
  followUpDate: string | null
  /** Setting a connector type clears its mapping: the fields belong to the old type. */
  connectorType: string | null
  inputs: IoRow[]
  outputs: IoRow[]
  calledProcessId: string | null
  versionTag: string | null
  depts: Record<string, string> | null
  assignees: Record<string, string> | null
  condition: string | null
  timerDuration: string | null
  messageName: string | null
  interrupting: boolean
}>

/** What `modeling.updateProperties` is given for the element, and for its process when the patch is about a pool. */
export type PatchResult = { props: Record<string, unknown>; processProps?: Record<string, unknown> }
