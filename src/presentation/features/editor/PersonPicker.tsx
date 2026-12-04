// One person of a department at a level (IAM P-9 filtered to the level, names from the user batch). Used for a user task's
// default person and for each step a module call leaves open. It writes an ID and shows a name; it never guesses an ID.
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { APP_ID } from '../../../shared/constants/app'
import { usePeople } from '../detail/queries'
import { Select } from './fields'
import { useMembers } from './queries'

export default function PersonPicker({ label, departmentId, level, value, disabled, onPick }: { label: string; departmentId: string | undefined; level: string | undefined; value: string | undefined; disabled?: boolean; onPick: (userId: string | null) => void }) {
  const t = useT(APP_ID)
  const members = useMembers(departmentId)
  const eligible = (members.data ?? []).filter((m) => m.level === level)
  const ids = [...eligible.map((m) => m.userId), ...(value ? [value] : [])]
  const names = usePeople(ids)

  const reason = !departmentId ? t('editor.props.personNeedsDept') : !level ? t('editor.props.personNeedsLevel') : members.isError ? t('editor.props.personFailed') : eligible.length === 0 && members.data ? t('editor.props.personNobody') : undefined
  const known = eligible.some((m) => m.userId === value)
  const options = [
    ...eligible.map((m) => ({ value: m.userId, label: names.data?.get(m.userId) ?? t('editor.props.unknownPerson') })),
    // A person who is not (or no longer) eligible stays visible so the author can see and replace them.
    ...(value && !known ? [{ value, label: names.data?.get(value) ? t('editor.props.notEligible', { name: names.data.get(value) ?? '' }) : t('editor.props.notEligibleUnknown') }] : []),
  ]
  return <Select label={label} value={value ?? ''} options={options} placeholder={t('editor.props.nobody')} disabled={disabled || !departmentId || !level} hint={reason} onChange={(v) => onPick(v === '' ? null : v)} />
}
