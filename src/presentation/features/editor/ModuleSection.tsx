// A module call (spec D3, guide §7.7): the module, an optional version pin, then from its contract the lanes it leaves open
// (mapped onto lanes of this process, by name) and a person for each step it leaves open (at that step's level, in the
// department of the lane the step runs in).
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import type { ElementPatch, ElementView } from '../../../domain/entities/element'
import { APP_ID } from '../../../shared/constants/app'
import { Field, PlainText, Select } from './fields'
import PersonPicker from './PersonPicker'
import { useModuleContract, useModuleLibrary } from './queries'

export default function ModuleSection({ view, readOnly, onPatch }: { view: ElementView; readOnly: boolean; onPatch: (patch: ElementPatch) => void }) {
  const t = useT(APP_ID)
  const library = useModuleLibrary()
  const modules = library.data?.items ?? []
  const called = view.called ?? { processId: '', depts: {}, assignees: {} }
  const contract = useModuleContract(called.processId || undefined, modules)
  const known = modules.some((m) => m.processId === called.processId)

  if (library.isError) return <p role="alert" className="text-sm text-aura-warning">{t('editor.props.modulesFailed')}</p>

  const openSlots = (contract.data?.slots ?? []).filter((s) => s.open)
  // The department a module step runs in: its lane, mapped to one of this process's lanes (or, with one open lane or none,
  // the call's own lane).
  const departmentFor = (slotLabel: string | undefined): string | undefined => {
    if (!slotLabel) return view.lane?.deptId
    const slot = contract.data?.slots.find((s) => s.id === slotLabel || s.label === slotLabel)
    if (slot && !slot.open) return slot.iamDepartmentId
    const mapped = called.depts[slot?.label ?? slotLabel]
    const lane = view.lanes.find((l) => l.name.toLowerCase() === mapped?.toLowerCase())
    return lane?.deptId ?? (openSlots.length <= 1 ? view.lane?.deptId : undefined)
  }

  return (
    <>
      <Select
        label={t('editor.props.module')}
        value={called.processId}
        options={[...modules.map((m) => ({ value: m.processId, label: m.name })), ...(called.processId && !known && library.data ? [{ value: called.processId, label: t('editor.props.moduleUnavailable', { id: called.processId }) }] : [])]}
        placeholder={t('editor.props.choose')}
        disabled={readOnly}
        hint={called.processId && !known && library.data ? t('editor.issue.MODULE') : undefined}
        onChange={(processId) => onPatch({ calledProcessId: processId || null, versionTag: null, depts: null, assignees: null })}
      />
      <PlainText label={t('editor.props.versionPin')} value={called.versionTag ?? ''} disabled={readOnly || !called.processId} hint={t('editor.props.versionPinHint')} onWrite={(v) => onPatch({ versionTag: v })} />
      {openSlots.length > 0 ? (
        <Field label={t('editor.props.depts')} hint={t('editor.props.deptsHint')}>
          {openSlots.map((slot) => (
            <Select
              key={slot.id}
              label={slot.label}
              value={called.depts[slot.label] ?? ''}
              options={view.lanes.map((l) => ({ value: l.name, label: l.name }))}
              placeholder={t('editor.props.choose')}
              disabled={readOnly}
              onChange={(lane) => {
                const next = { ...called.depts }
                if (lane) next[slot.label] = lane
                else delete next[slot.label]
                onPatch({ depts: next })
              }}
            />
          ))}
        </Field>
      ) : null}
      {(contract.data?.tasks ?? []).length > 0 ? (
        <Field label={t('editor.props.assignees')} hint={contract.data?.namesUsers ? undefined : t('editor.props.assigneesHint')}>
          {(contract.data?.tasks ?? []).map((task) => (
            <PersonPicker
              key={task.assigneeKey}
              label={task.name ?? task.nodeId}
              departmentId={task.iamDepartmentId ?? departmentFor(task.slot)}
              level={task.roleLevel}
              value={called.assignees[task.assigneeKey]}
              disabled={readOnly}
              onPick={(userId) => {
                const next = { ...called.assignees }
                if (userId) next[task.assigneeKey] = userId
                else delete next[task.assigneeKey]
                onPatch({ assignees: next })
              }}
            />
          ))}
        </Field>
      ) : null}
    </>
  )
}
