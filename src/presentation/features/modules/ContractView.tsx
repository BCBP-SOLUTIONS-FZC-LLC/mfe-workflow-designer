// A module version's contract (spec D4): the lanes a call must map (open) or that are fixed to a department, the steps and
// who they are for, the messages and error codes, and whether the module names people. This is what a calling workflow's
// Depts and Assignees forms are built from.
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import type { ModuleContract } from '../../../domain/entities/definition'
import { APP_ID } from '../../../shared/constants/app'
import { useDepartments } from '../editor/queries'
import { useLevelLabels, usePeople } from '../detail/queries'

export default function ContractView({ contract }: { contract: ModuleContract }) {
  const t = useT(APP_ID)
  const departments = useDepartments()
  const levels = useLevelLabels()
  const people = usePeople(contract.tasks.flatMap((task) => task.defaultUserIds))
  const dept = (id: string | undefined) => (departments.data ?? []).find((d) => d.departmentId === id)?.name ?? t('modules.contract.unknownDept')
  const list = (items: string[]) => (items.length === 0 ? t('modules.contract.none') : items.join(', '))
  return (
    <div className="text-sm">
      <h3 className="mb-1 mt-0 text-xs font-semibold uppercase tracking-wide text-aura-muted">{t('modules.contract.slots')}</h3>
      {contract.slots.length === 0 ? <p className="m-0">{t('modules.contract.none')}</p> : (
        <ul className="m-0 list-none p-0">
          {contract.slots.map((slot) => (
            <li key={slot.id}>{slot.open ? t('modules.contract.slotOpen', { label: slot.label }) : t('modules.contract.slotFixed', { label: slot.label, department: dept(slot.iamDepartmentId) })}</li>
          ))}
        </ul>
      )}
      <h3 className="mb-1 mt-3 text-xs font-semibold uppercase tracking-wide text-aura-muted">{t('modules.contract.tasks')}</h3>
      {contract.tasks.length === 0 ? <p className="m-0">{t('modules.contract.none')}</p> : (
        <ul className="m-0 list-none p-0">
          {contract.tasks.map((task) => (
            <li key={task.assigneeKey}>
              {t('modules.contract.task', { name: task.name ?? task.nodeId, key: task.assigneeKey, level: levels.data?.get(task.roleLevel) ?? task.roleLevel })}
              {task.defaultUserIds.length > 0 ? ` — ${task.defaultUserIds.map((id) => people.data?.get(id) ?? t('detail.unknownUser')).join(', ')}` : ''}
            </li>
          ))}
        </ul>
      )}
      <h3 className="mb-1 mt-3 text-xs font-semibold uppercase tracking-wide text-aura-muted">{t('modules.contract.messages')}</h3>
      <p className="m-0">{list(contract.messages)}</p>
      <h3 className="mb-1 mt-3 text-xs font-semibold uppercase tracking-wide text-aura-muted">{t('modules.contract.errors')}</h3>
      <p className="m-0">{list(contract.errorCodes)}</p>
      <p className="mb-0 mt-3 text-xs text-aura-muted">{contract.namesUsers ? t('modules.contract.namesPeople') : t('modules.contract.namesNobody')}</p>
    </div>
  )
}
