// The properties panel (LLD §6.3, §7.3, spec D3): what the selected element needs, by kind, as the guide says it is written.
// It produces patches (`ElementPatch`) and nothing else: the canvas turns each into one undoable command. Pickers write IDs
// and show names; a value the rules refuse is shown as an error and not written; nothing here has a field for a secret.
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import type { ElementPatch, ElementView } from '../../../domain/entities/element'
import { laneNameAllowed } from '../../../domain/rules/definition'
import { LEVELS, STEP_TYPES } from '../../../domain/vocabulary'
import { APP_ID } from '../../../shared/constants/app'
import { useLevelLabels } from '../detail/queries'
import ConnectorSection from './ConnectorSection'
import { Check, DateField, DurationField, PlainText, Select, TextInput } from './fields'
import ModuleSection from './ModuleSection'
import PersonPicker from './PersonPicker'
import { useDepartments } from './queries'

/** `module`: the diagram is a module, whose lanes may stay open for the calling workflow to choose (spec D4). */
type Props = { view: ElementView | null; readOnly: boolean; listBase: string; mode?: 'workflow' | 'module'; onPatch: (id: string, patch: ElementPatch) => void }

export default function PropertiesPanel({ view, readOnly, listBase, mode = 'workflow', onPatch }: Props) {
  const t = useT(APP_ID)
  return (
    <section aria-label={t('editor.selection.title')} className="rounded-[18px] border border-white/70 bg-aura-surface shadow-dash p-3 text-sm">
      <h2 className="m-0 mb-2 text-sm font-semibold">{t('editor.selection.title')}</h2>
      {view ? <Body key={view.id} view={view} readOnly={readOnly} listBase={listBase} mode={mode} onPatch={(patch) => onPatch(view.id, patch)} /> : <p className="m-0 text-aura-muted">{t('editor.selection.none')}</p>}
    </section>
  )
}

function Body({ view, readOnly, listBase, mode, onPatch }: { view: ElementView; readOnly: boolean; listBase: string; mode: 'workflow' | 'module'; onPatch: (patch: ElementPatch) => void }) {
  const t = useT(APP_ID)
  const isTask = view.type === 'bpmn:UserTask' || view.type === 'bpmn:Task'
  return (
    <>
      <p className="m-0 mb-2 text-xs text-aura-muted">{`${view.type.replace('bpmn:', '')} · ${view.id}`}</p>
      {view.type !== 'bpmn:SequenceFlow' ? <TextInput label={t('editor.selection.name')} value={view.name} onChange={(name) => onPatch({ name })} /> : null}
      <div className="mt-3">
        {view.type === 'bpmn:Lane' ? <LaneFields view={view} readOnly={readOnly} mode={mode} onPatch={onPatch} /> : null}
        {view.type === 'bpmn:Participant' ? <Check label={t('editor.props.outsideParty')} checked={view.ignore === true} disabled={readOnly} onChange={(ignore) => onPatch({ ignore })} /> : null}
        {isTask ? <UserTaskFields view={view} readOnly={readOnly} onPatch={onPatch} /> : null}
        {view.type === 'bpmn:ServiceTask' ? <ConnectorSection view={view} readOnly={readOnly} listBase={listBase} onPatch={onPatch} /> : null}
        {view.type === 'bpmn:CallActivity' ? <ModuleSection view={view} readOnly={readOnly} onPatch={onPatch} /> : null}
        {view.type === 'bpmn:SequenceFlow' && view.fromExclusiveGateway ? <ConditionField view={view} readOnly={readOnly} onPatch={onPatch} /> : null}
        {view.type === 'bpmn:BoundaryEvent' && view.boundary ? <BoundaryFields view={view} readOnly={readOnly} onPatch={onPatch} /> : null}
        {view.type === 'bpmn:ExclusiveGateway' ? <p className="m-0 text-xs text-aura-muted">{t('editor.props.gatewayHint')}</p> : null}
        {view.type === 'bpmn:InclusiveGateway' ? <p className="m-0 text-xs text-aura-muted">{t('editor.props.inclusiveHint')}</p> : null}
      </div>
    </>
  )
}

function LaneFields({ view, readOnly, mode, onPatch }: { view: ElementView; readOnly: boolean; mode: 'workflow' | 'module'; onPatch: (patch: ElementPatch) => void }) {
  const t = useT(APP_ID)
  const departments = useDepartments()
  const active = (departments.data ?? []).filter((d) => d.isActive)
  const current = (departments.data ?? []).find((d) => d.departmentId === view.deptId)
  const pick = (id: string) => {
    if (!id) return onPatch({ deptId: null })
    const dept = active.find((d) => d.departmentId === id)
    // The lane name should match the department, and may not hold `/`, `::` or `~`: if it cannot, the name stays as it is.
    onPatch({ deptId: id, ...(dept && laneNameAllowed(dept.name) ? { name: dept.name } : {}) })
  }
  return (
    <>
      <Select
        label={t('editor.props.department')}
        value={view.deptId ?? ''}
        options={[...active.map((d) => ({ value: d.departmentId, label: d.name })), ...(current && !current.isActive ? [{ value: current.departmentId, label: t('editor.props.deptRetired', { name: current.name }) }] : [])]}
        placeholder={mode === 'module' ? t('editor.props.laneOpenOption') : t('editor.props.choose')}
        disabled={readOnly}
        hint={departments.isError ? t('editor.props.deptFailed') : !view.deptId ? (mode === 'module' ? t('editor.props.laneOpenHint') : t('editor.issue.DEPARTMENT')) : current && !current.isActive ? t('editor.props.deptRetiredHint') : undefined}
        onChange={pick}
      />
      {!laneNameAllowed(view.name) ? <p role="alert" className="mt-0 text-xs text-aura-danger">{t('editor.props.laneName')}</p> : null}
      <Check label={t('editor.props.outsideParty')} checked={view.ignore === true} disabled={readOnly} onChange={(ignore) => onPatch({ ignore })} />
    </>
  )
}

function UserTaskFields({ view, readOnly, onPatch }: { view: ElementView; readOnly: boolean; onPatch: (patch: ElementPatch) => void }) {
  const t = useT(APP_ID)
  const labels = useLevelLabels()
  const stepTypes: string[] = [...STEP_TYPES]
  const levels: string[] = [...LEVELS]
  const stepLabel: Record<string, string> = { prep: t('editor.props.step.prep'), review: t('editor.props.step.review'), approve: t('editor.props.step.approve') }
  return (
    <>
      {!view.lane ? <p role="alert" className="mt-0 text-xs text-aura-danger">{t('editor.issue.TASK_NOT_IN_LANE')}</p> : null}
      <Select
        label={t('editor.props.stepType')}
        value={view.stepType ?? ''}
        options={[...stepTypes, ...(view.stepType && !stepTypes.includes(view.stepType) ? [view.stepType] : [])].map((v) => ({ value: v, label: stepLabel[v] ?? v }))}
        placeholder={t('editor.props.choose')}
        disabled={readOnly}
        onChange={(v) => onPatch({ stepType: v || null })}
      />
      <Select
        label={t('editor.props.level')}
        value={view.level ?? ''}
        options={[...levels, ...(view.level && !levels.includes(view.level) ? [view.level] : [])].map((v) => ({ value: v, label: labels.data?.get(v) ?? v }))}
        placeholder={t('editor.props.choose')}
        disabled={readOnly}
        hint={t('editor.props.levelHint')}
        onChange={(v) => onPatch({ level: v || null })}
      />
      <PersonPicker label={t('editor.props.person')} departmentId={view.lane?.deptId} level={view.level} value={view.person} disabled={readOnly} onPick={(person) => onPatch({ person })} />
      <DateField label={t('editor.props.dueDate')} value={view.dueDate ?? ''} disabled={readOnly} onWrite={(dueDate) => onPatch({ dueDate })} />
      <DateField label={t('editor.props.followUpDate')} value={view.followUpDate ?? ''} disabled={readOnly} onWrite={(followUpDate) => onPatch({ followUpDate })} />
    </>
  )
}

function ConditionField({ view, readOnly, onPatch }: { view: ElementView; readOnly: boolean; onPatch: (patch: ElementPatch) => void }) {
  const t = useT(APP_ID)
  return (
    <>
      {view.isDefaultFlow ? <p className="mt-0 text-xs text-aura-muted">{t('editor.props.defaultFlow')}</p> : null}
      <PlainText label={t('editor.props.condition')} value={view.condition ?? ''} disabled={readOnly} hint={t('editor.props.conditionHint')} onWrite={(condition) => onPatch({ condition })} />
    </>
  )
}

function BoundaryFields({ view, readOnly, onPatch }: { view: ElementView; readOnly: boolean; onPatch: (patch: ElementPatch) => void }) {
  const t = useT(APP_ID)
  const boundary = view.boundary!
  return (
    <>
      {boundary.kind === 'timer' ? <DurationField label={t('editor.props.duration')} value={boundary.duration ?? ''} disabled={readOnly} onWrite={(timerDuration) => onPatch({ timerDuration })} /> : null}
      {boundary.kind === 'message' ? <PlainText label={t('editor.props.messageName')} value={boundary.messageName ?? ''} disabled={readOnly} hint={t('editor.props.messageHint')} onWrite={(messageName) => onPatch({ messageName })} /> : null}
      {boundary.kind === 'error' ? <p className="mt-0 text-xs text-aura-muted">{t('editor.props.errorBoundaryHint')}</p> : null}
      {boundary.kind !== 'error' ? <Check label={t('editor.props.interrupting')} checked={boundary.interrupting} disabled={readOnly} onChange={(interrupting) => onPatch({ interrupting })} /> : null}
    </>
  )
}
