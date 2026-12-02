// What the properties panel reads from a diagram element and writes back to it (guide §7 and §8, LLD §6.3). Two pure
// functions over moddle elements: `describeElement` turns a business object into a plain `ElementView` for the panel, and
// `patchFor` turns an `ElementPatch` into the properties to give bpmn-js's `modeling.updateProperties`. Every extension
// instance is created fresh, never changed in place, so each edit is one undoable command. Nothing here knows React or
// bpmn-js; it is tested against the real moddle and reference.bpmn.
import type { ElementPatch, ElementView, IoRow, LaneView, PatchResult } from '../../domain/entities/element'
import type { ModdleElement } from './moddle'
import { extensionValues, zeebeProperty } from './moddle'

/** The factory half of a BpmnModdle: enough to build elements. */
export type ModdleFactory = { create: (type: string, attrs?: Record<string, unknown>) => unknown }

const el = (v: unknown) => v as ModdleElement
const list = (v: unknown): ModdleElement[] => (Array.isArray(v) ? (v as ModdleElement[]) : [])
const text = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined)

function lanesOf(process: ModdleElement | undefined): LaneView[] {
  const out: LaneView[] = []
  for (const set of list(process?.['laneSets'])) {
    for (const lane of list(set['lanes'])) {
      const deptId = zeebeProperty(lane, 'dept_id')
      out.push({ id: lane.id ?? '', name: lane.name ?? '', ...(deptId ? { deptId } : {}) })
    }
  }
  return out
}

function laneFor(bo: ModdleElement, process: ModdleElement | undefined): LaneView | undefined {
  for (const set of list(process?.['laneSets'])) {
    for (const lane of list(set['lanes'])) {
      if (list(lane['flowNodeRef']).some((ref) => ref === bo || ref.id === bo.id)) {
        const deptId = zeebeProperty(lane, 'dept_id')
        return { id: lane.id ?? '', name: lane.name ?? '', ...(deptId ? { deptId } : {}) }
      }
    }
  }
  return undefined
}

/** The process (or sub-process) container an element lives in. */
function containerOf(bo: ModdleElement): ModdleElement | undefined {
  let node = bo.$parent
  while (node && node.$type !== 'bpmn:Process') node = node.$parent
  return node
}

function ioRows(mapping: ModdleElement | undefined, key: 'inputParameters' | 'outputParameters'): IoRow[] {
  return list(mapping?.[key]).map((row) => ({ source: text(row['source']) ?? '', target: text(row['target']) ?? '' }))
}

function jsonObject(value: string | undefined): Record<string, string> {
  if (!value) return {}
  try {
    const parsed: unknown = JSON.parse(value)
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
      ? Object.fromEntries(Object.entries(parsed as Record<string, unknown>).filter(([, v]) => typeof v === 'string') as [string, string][])
      : {}
  } catch {
    return {}
  }
}

export function describeElement(bo: ModdleElement): ElementView {
  const process = containerOf(bo) ?? (bo.$type === 'bpmn:Participant' ? el(bo['processRef']) : undefined)
  const view: ElementView = { id: bo.id ?? '', type: bo.$type, name: bo.name ?? '', lanes: lanesOf(process), inputs: [], outputs: [] }
  const lane = bo.$type === 'bpmn:Lane' || bo.$type === 'bpmn:Participant' ? undefined : laneFor(bo, process)
  if (lane) view.lane = lane

  if (bo.$type === 'bpmn:Lane') {
    const deptId = zeebeProperty(bo, 'dept_id')
    if (deptId) view.deptId = deptId
    view.ignore = zeebeProperty(bo, 'ignore') === 'true'
  }
  if (bo.$type === 'bpmn:Participant') view.ignore = zeebeProperty(el(bo['processRef'] ?? {}), 'ignore') === 'true'

  const definition = extensionValues(bo, 'zeebe:TaskDefinition')[0]
  const taskType = text(definition?.['type'])
  if (bo.$type === 'bpmn:UserTask' || bo.$type === 'bpmn:Task') {
    if (taskType) view.stepType = taskType
    const assignment = extensionValues(bo, 'zeebe:AssignmentDefinition')[0]
    const level = text(assignment?.['candidateGroups'])
    const person = text(assignment?.['candidateUsers'])
    if (level) view.level = level
    if (person) view.person = person
    const schedule = extensionValues(bo, 'zeebe:TaskSchedule')[0]
    const due = text(schedule?.['dueDate'])
    const follow = text(schedule?.['followUpDate'])
    if (due) view.dueDate = due
    if (follow) view.followUpDate = follow
  }
  if (bo.$type === 'bpmn:ServiceTask') {
    if (taskType?.startsWith('connector:')) view.connectorType = taskType.slice('connector:'.length)
    const mapping = extensionValues(bo, 'zeebe:IoMapping')[0]
    view.inputs = ioRows(mapping, 'inputParameters')
    view.outputs = ioRows(mapping, 'outputParameters')
  }
  if (bo.$type === 'bpmn:CallActivity') {
    const called = extensionValues(bo, 'zeebe:CalledElement')[0]
    const mapping = extensionValues(bo, 'zeebe:IoMapping')[0]
    const inputs = ioRows(mapping, 'inputParameters')
    const versionTag = text(called?.['versionTag'])
    view.called = {
      processId: text(called?.['processId']) ?? '',
      ...(versionTag ? { versionTag } : {}),
      depts: jsonObject(inputs.find((i) => i.target === 'Depts')?.source),
      assignees: jsonObject(inputs.find((i) => i.target === 'Assignees')?.source),
    }
  }
  if (bo.$type === 'bpmn:SequenceFlow') {
    const source = el(bo['sourceRef'] ?? {})
    view.fromExclusiveGateway = source.$type === 'bpmn:ExclusiveGateway'
    const condition = text(el(bo['conditionExpression'] ?? {})['body'])
    if (condition) view.condition = condition
    // The service's rule: on an exclusive gateway the flow with no condition is the default (guide §2 step 4).
    view.isDefaultFlow = view.fromExclusiveGateway === true && !condition
  }
  if (bo.$type === 'bpmn:BoundaryEvent') {
    const definition0 = list(bo['eventDefinitions'])[0]
    const kind = definition0?.$type === 'bpmn:TimerEventDefinition' ? 'timer' : definition0?.$type === 'bpmn:MessageEventDefinition' ? 'message' : definition0?.$type === 'bpmn:ErrorEventDefinition' ? 'error' : 'other'
    const duration = text(el(definition0?.['timeDuration'] ?? {})['body'])
    const messageName = text(el(definition0?.['messageRef'] ?? {})['name'])
    view.boundary = { kind, ...(duration ? { duration } : {}), ...(messageName ? { messageName } : {}), interrupting: bo['cancelActivity'] !== false }
  }
  return view
}

// ── Writing ────────────────────────────────────────────────────────────────────────────────────────

type Attrs = Record<string, string | boolean | undefined>

/** A copy of an extension element's attributes (fresh instances: an edit never changes one in place). */
function attrsOf(element: ModdleElement | undefined, keys: readonly string[]): Attrs {
  const out: Attrs = {}
  for (const key of keys) {
    const v = element?.[key]
    if (typeof v === 'string' || typeof v === 'boolean') out[key] = v
  }
  return out
}

function compact(attrs: Attrs): Attrs {
  return Object.fromEntries(Object.entries(attrs).filter(([, v]) => v !== undefined && v !== ''))
}

function ioMapping(moddle: ModdleFactory, inputs: IoRow[], outputs: IoRow[]): unknown | null {
  if (inputs.length === 0 && outputs.length === 0) return null
  return moddle.create('zeebe:IoMapping', {
    inputParameters: inputs.map((i) => moddle.create('zeebe:Input', { source: i.source, target: i.target })),
    outputParameters: outputs.map((o) => moddle.create('zeebe:Output', { source: o.source, target: o.target })),
  })
}

export function patchFor(moddle: ModdleFactory, bo: ModdleElement, patch: ElementPatch, definitions?: ModdleElement): PatchResult {
  const props: Record<string, unknown> = {}
  const processProps: Record<string, unknown> = {}
  if (patch.name !== undefined) props['name'] = patch.name

  // The extension children, as they are now. Each section below replaces its own and leaves the rest.
  let values = [...extensionValues(bo)]
  let touched = false
  const replace = (type: string, next: unknown | null) => {
    values = values.filter((v) => v.$type !== type)
    if (next !== null) values.push(next as ModdleElement)
    touched = true
  }
  const current = (type: string) => extensionValues(bo, type)[0]

  // Lane and pool properties (`dept_id`, `ignore`), written as a fresh zeebe:Properties.
  const propertyPatch = (target: ModdleElement, out: PatchResult['props'] | null, set: Record<string, string | null>) => {
    const old = extensionValues(target, 'zeebe:Properties')[0]
    const kept = list(old?.['properties']).filter((p) => !(String(p['name']) in set))
    const added = Object.entries(set).filter(([, v]) => v !== null).map(([name, value]) => moddle.create('zeebe:Property', { name, value }))
    const properties = [...kept, ...(added as ModdleElement[])]
    const others = extensionValues(target).filter((v) => v.$type !== 'zeebe:Properties')
    const next = properties.length > 0 ? [...others, moddle.create('zeebe:Properties', { properties })] : others
    const ee = next.length > 0 ? moddle.create('bpmn:ExtensionElements', { values: next }) : undefined
    return out ? ((out['extensionElements'] = ee), out) : ee
  }
  if (bo.$type === 'bpmn:Lane') {
    const set: Record<string, string | null> = {}
    if (patch.deptId !== undefined) set['dept_id'] = patch.deptId
    if (patch.ignore !== undefined) set['ignore'] = patch.ignore ? 'true' : null
    if (Object.keys(set).length > 0) propertyPatch(bo, props, set)
  }
  if (bo.$type === 'bpmn:Participant' && patch.ignore !== undefined) {
    const process = el(bo['processRef'])
    if (process) propertyPatch(process, processProps, { ignore: patch.ignore ? 'true' : null })
  }

  if (patch.stepType !== undefined) replace('zeebe:TaskDefinition', patch.stepType ? moddle.create('zeebe:TaskDefinition', { type: patch.stepType }) : null)

  if (patch.level !== undefined || patch.person !== undefined) {
    const old = attrsOf(current('zeebe:AssignmentDefinition'), ['candidateGroups', 'candidateUsers'])
    const next: Attrs = { ...old }
    if (patch.level !== undefined) {
      next['candidateGroups'] = patch.level ?? undefined
      // A different level means the person picked for the old one may not hold it: choose again.
      if (patch.level !== old['candidateGroups']) next['candidateUsers'] = undefined
    }
    if (patch.person !== undefined) next['candidateUsers'] = patch.person ?? undefined
    const clean = compact(next)
    replace('zeebe:AssignmentDefinition', Object.keys(clean).length > 0 ? moddle.create('zeebe:AssignmentDefinition', clean) : null)
  }

  if (patch.dueDate !== undefined || patch.followUpDate !== undefined) {
    const next: Attrs = { ...attrsOf(current('zeebe:TaskSchedule'), ['dueDate', 'followUpDate']) }
    if (patch.dueDate !== undefined) next['dueDate'] = patch.dueDate ?? undefined
    if (patch.followUpDate !== undefined) next['followUpDate'] = patch.followUpDate ?? undefined
    const clean = compact(next)
    replace('zeebe:TaskSchedule', Object.keys(clean).length > 0 ? moddle.create('zeebe:TaskSchedule', clean) : null)
  }

  if (patch.connectorType !== undefined) {
    replace('zeebe:TaskDefinition', patch.connectorType ? moddle.create('zeebe:TaskDefinition', { type: `connector:${patch.connectorType}` }) : null)
    if (patch.inputs === undefined && patch.outputs === undefined) replace('zeebe:IoMapping', null)
  }
  if (patch.inputs !== undefined || patch.outputs !== undefined) {
    const mapping = current('zeebe:IoMapping')
    replace('zeebe:IoMapping', ioMapping(moddle, patch.inputs ?? ioRows(mapping, 'inputParameters'), patch.outputs ?? ioRows(mapping, 'outputParameters')))
  }

  if (bo.$type === 'bpmn:CallActivity') {
    if (patch.calledProcessId !== undefined || patch.versionTag !== undefined) {
      const old = attrsOf(current('zeebe:CalledElement'), ['processId', 'propagateAllChildVariables', 'bindingType', 'versionTag'])
      const next: Attrs = { propagateAllChildVariables: false, ...old }
      if (patch.calledProcessId !== undefined) next['processId'] = patch.calledProcessId ?? undefined
      if (patch.versionTag !== undefined) {
        next['versionTag'] = patch.versionTag ?? undefined
        next['bindingType'] = patch.versionTag ? 'versionTag' : undefined
      }
      const clean = compact(next)
      replace('zeebe:CalledElement', clean['processId'] ? moddle.create('zeebe:CalledElement', { ...clean, ...(next['propagateAllChildVariables'] === false ? { propagateAllChildVariables: false } : {}) }) : null)
    }
    if (patch.depts !== undefined || patch.assignees !== undefined) {
      const mapping = current('zeebe:IoMapping')
      const rows = ioRows(mapping, 'inputParameters')
      const set = (target: string, value: Record<string, string> | null | undefined) => {
        if (value === undefined) return
        const without = rows.filter((r) => r.target !== target)
        rows.length = 0
        rows.push(...without)
        if (value !== null && Object.keys(value).length > 0) rows.push({ source: JSON.stringify(value), target })
      }
      set('Depts', patch.depts)
      set('Assignees', patch.assignees)
      replace('zeebe:IoMapping', ioMapping(moddle, rows, ioRows(mapping, 'outputParameters')))
    }
  }

  if (touched) props['extensionElements'] = values.length > 0 ? moddle.create('bpmn:ExtensionElements', { values }) : undefined

  if (patch.condition !== undefined && bo.$type === 'bpmn:SequenceFlow') {
    props['conditionExpression'] = patch.condition ? moddle.create('bpmn:FormalExpression', { body: patch.condition }) : undefined
  }

  if (bo.$type === 'bpmn:BoundaryEvent') {
    if (patch.interrupting !== undefined) props['cancelActivity'] = patch.interrupting
    const first = list(bo['eventDefinitions'])[0]
    if (patch.timerDuration !== undefined && (!first || first.$type === 'bpmn:TimerEventDefinition')) {
      props['eventDefinitions'] = [moddle.create('bpmn:TimerEventDefinition', patch.timerDuration ? { timeDuration: moddle.create('bpmn:FormalExpression', { body: patch.timerDuration }) } : {})]
    }
    if (patch.messageName !== undefined && first?.$type === 'bpmn:MessageEventDefinition') {
      const message = patch.messageName ? ensureMessage(moddle, definitions, patch.messageName) : undefined
      props['eventDefinitions'] = [moddle.create('bpmn:MessageEventDefinition', message ? { messageRef: message } : {})]
    }
  }

  return { props, ...(Object.keys(processProps).length > 0 ? { processProps } : {}) }
}

/** The `bpmn:message` of that name (the engine matches on the name), created in the document when there is none. */
function ensureMessage(moddle: ModdleFactory, definitions: ModdleElement | undefined, name: string): unknown {
  const roots = list(definitions?.['rootElements'])
  const found = roots.find((r) => r.$type === 'bpmn:Message' && r['name'] === name)
  if (found) return found
  const used = new Set(roots.map((r) => r.id))
  let n = roots.filter((r) => r.$type === 'bpmn:Message').length + 1
  while (used.has(`Message_${n}`)) n += 1
  const message = moddle.create('bpmn:Message', { id: `Message_${n}`, name })
  if (definitions) (definitions['rootElements'] as unknown[]).push(message)
  return message
}
