// The New workflow dialog's checks (LLD §7.1): the limits the service states, so the user hears about them before the
// round trip. The service stays the authority: a 422 BPMN_VALIDATION_FAILED is shown in the dialog as it comes.
import type { NewWorkflow } from '../../domain/repositories/WorkflowPort'
import { parseWorkflowKey } from '../../domain/value-objects/ids'

export const NAME_MAX = 255
export const DESCRIPTION_MAX = 2000
/** A BPMN document is at most 10 MiB (`413 PAYLOAD_TOO_LARGE`). */
export const BPMN_MAX_BYTES = 10 * 1024 * 1024

export type NewWorkflowInput = { key: string; name: string; description: string; bpmnXml: string; bpmnBytes: number }
export type NewWorkflowField = 'key' | 'name' | 'description' | 'file'
export type NewWorkflowErrors = Partial<Record<NewWorkflowField, 'required' | 'tooLong' | 'tooLarge' | 'invalidKey'>>

export type NewWorkflowCheck = { ok: true; value: NewWorkflow } | { ok: false; errors: NewWorkflowErrors }

export function checkNewWorkflow(input: NewWorkflowInput): NewWorkflowCheck {
  const errors: NewWorkflowErrors = {}
  const key = input.key
  if (key.length === 0) errors.key = 'required'
  else if (parseWorkflowKey(key) === null) errors.key = key.length > 255 ? 'tooLong' : 'invalidKey'
  const name = input.name.trim()
  if (name.length === 0) errors.name = 'required'
  else if (name.length > NAME_MAX) errors.name = 'tooLong'
  if (input.description.length > DESCRIPTION_MAX) errors.description = 'tooLong'
  if (input.bpmnXml.trim().length === 0) errors.file = 'required'
  else if (input.bpmnBytes > BPMN_MAX_BYTES) errors.file = 'tooLarge'
  if (Object.keys(errors).length > 0) return { ok: false, errors }
  const description = input.description.trim()
  return { ok: true, value: { key, name, ...(description ? { description } : {}), bpmnXml: input.bpmnXml } }
}

/** A workflow key suggested from its name: lower case, hyphens, never empty. The user may change it before creating. */
export function suggestKey(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug.slice(0, 255)
}
