// The problems of a refused diagram as a list (a 422 BPMN_VALIDATION_FAILED): the friendly text for a code the editor knows,
// the service's own reason for the rest, and the element it is about. Shared by every dialog that sends a diagram.
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import type { ProblemField } from '../../../domain/entities/problem'
import { issueTextKey } from '../../../domain/rules/definition'
import { APP_ID } from '../../../shared/constants/app'

export default function IssueList({ fields, heading }: { fields: ProblemField[]; heading: string }) {
  const t = useT(APP_ID)
  return (
    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
      <p className="m-0 font-medium">{heading}</p>
      <ul className="mb-0 mt-1 list-disc pl-5">
        {fields.map((field, index) => {
          const key = field.code ? issueTextKey(field.code) : null
          const text = key ? t(key) : field.reason
          return <li key={`${field.name}-${index}`}>{field.name ? `${field.name}: ${text}` : text}</li>
        })}
      </ul>
    </div>
  )
}
