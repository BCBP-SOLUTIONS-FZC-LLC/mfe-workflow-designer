// The palette and context pad are built from `GET /bpmn/allowed-elements` (WF-UX-12, guide §9 step 2): an element the service
// does not list is never offered, and one this editor has no drawing for is skipped rather than guessed. Pure: the bpmn-js
// side (canvas.ts) turns these entries into palette and context-pad entries. The service's compiler stays the boundary.

export type BoundaryKind = 'timer' | 'message' | 'error'

export type PaletteEntry = {
  id: string
  /** Catalogue key of the label. */
  label: string
  /** The element's local name in the allow-list. */
  element: string
  bpmnType: string
  /** A bpmn-font icon class. */
  icon: string
  group: 'event' | 'activity' | 'gateway' | 'container'
  boundary?: BoundaryKind
}

const BASE: readonly PaletteEntry[] = [
  { id: 'startEvent', label: 'editor.palette.startEvent', element: 'startEvent', bpmnType: 'bpmn:StartEvent', icon: 'bpmn-icon-start-event-none', group: 'event' },
  { id: 'endEvent', label: 'editor.palette.endEvent', element: 'endEvent', bpmnType: 'bpmn:EndEvent', icon: 'bpmn-icon-end-event-none', group: 'event' },
  { id: 'userTask', label: 'editor.palette.userTask', element: 'userTask', bpmnType: 'bpmn:UserTask', icon: 'bpmn-icon-user-task', group: 'activity' },
  { id: 'sendTask', label: 'editor.palette.sendTask', element: 'sendTask', bpmnType: 'bpmn:SendTask', icon: 'bpmn-icon-send-task', group: 'activity' },
  { id: 'receiveTask', label: 'editor.palette.receiveTask', element: 'receiveTask', bpmnType: 'bpmn:ReceiveTask', icon: 'bpmn-icon-receive-task', group: 'activity' },
  { id: 'connectorTask', label: 'editor.palette.connectorTask', element: 'serviceTask', bpmnType: 'bpmn:ServiceTask', icon: 'bpmn-icon-service-task', group: 'activity' },
  { id: 'callActivity', label: 'editor.palette.callActivity', element: 'callActivity', bpmnType: 'bpmn:CallActivity', icon: 'bpmn-icon-call-activity', group: 'activity' },
  { id: 'subProcess', label: 'editor.palette.subProcess', element: 'subProcess', bpmnType: 'bpmn:SubProcess', icon: 'bpmn-icon-subprocess-expanded', group: 'activity' },
  { id: 'exclusiveGateway', label: 'editor.palette.exclusiveGateway', element: 'exclusiveGateway', bpmnType: 'bpmn:ExclusiveGateway', icon: 'bpmn-icon-gateway-xor', group: 'gateway' },
  { id: 'parallelGateway', label: 'editor.palette.parallelGateway', element: 'parallelGateway', bpmnType: 'bpmn:ParallelGateway', icon: 'bpmn-icon-gateway-parallel', group: 'gateway' },
  { id: 'inclusiveGateway', label: 'editor.palette.inclusiveGateway', element: 'inclusiveGateway', bpmnType: 'bpmn:InclusiveGateway', icon: 'bpmn-icon-gateway-or', group: 'gateway' },
  { id: 'participant', label: 'editor.palette.participant', element: 'participant', bpmnType: 'bpmn:Participant', icon: 'bpmn-icon-participant', group: 'container' },
]

// A boundary event is one allow-list name with three kinds (timer, message, error).
const BOUNDARIES: readonly PaletteEntry[] = [
  { id: 'timerBoundary', label: 'editor.palette.timerBoundary', element: 'boundaryEvent', bpmnType: 'bpmn:BoundaryEvent', icon: 'bpmn-icon-intermediate-event-catch-non-interrupting-timer', group: 'event', boundary: 'timer' },
  { id: 'messageBoundary', label: 'editor.palette.messageBoundary', element: 'boundaryEvent', bpmnType: 'bpmn:BoundaryEvent', icon: 'bpmn-icon-intermediate-event-catch-message', group: 'event', boundary: 'message' },
  { id: 'errorBoundary', label: 'editor.palette.errorBoundary', element: 'boundaryEvent', bpmnType: 'bpmn:BoundaryEvent', icon: 'bpmn-icon-intermediate-event-catch-error', group: 'event', boundary: 'error' },
]

/** What to offer for the service's allow-list, in a stable order. Names the editor cannot draw are left out. */
export function paletteFor(allowed: readonly string[]): PaletteEntry[] {
  const names = new Set(allowed)
  return [...BASE, ...BOUNDARIES].filter((entry) => names.has(entry.element))
}

/** The bpmn types an entry of the context pad's "append" menu may create: those on the allow-list. */
export function allowedBpmnTypes(allowed: readonly string[]): ReadonlySet<string> {
  return new Set(paletteFor(allowed).map((entry) => entry.bpmnType))
}

/** Whether an element the service lists can be shown as text in the Nodes view (everything the palette offers). */
export function isDrawable(element: string): boolean {
  return [...BASE, ...BOUNDARIES].some((entry) => entry.element === element)
}
