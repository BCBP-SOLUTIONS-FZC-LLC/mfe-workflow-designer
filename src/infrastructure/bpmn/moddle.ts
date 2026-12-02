// Reads and writes BPMN with the zeebe extension as a model, never as text (guide §9 step 1): values live on the business
// objects, `toXML` writes them back, and a file opened from the service shows its own values. Used by the editor, by the
// export check, and by the contract test that opens reference.bpmn and saves it unchanged.
import { BpmnModdle } from 'bpmn-moddle'
import { ZEEBE_NAMESPACE, zeebeDescriptor } from './zeebeDescriptor'

/** A moddle element, as much of it as the helpers here read. */
export type ModdleElement = {
  $type: string
  id?: string
  name?: string
  $parent?: ModdleElement
  extensionElements?: { values?: ModdleElement[] }
  [key: string]: unknown
}

export type ReadResult = { definitions: ModdleElement; warnings: string[] }

export function createModdle(): BpmnModdle {
  return new BpmnModdle({ zeebe: zeebeDescriptor as never })
}

/** Parses BPMN XML with the zeebe extension registered. Throws on XML that is not well-formed. */
export async function readBpmn(xml: string): Promise<ReadResult> {
  const { rootElement, warnings } = await createModdle().fromXML(xml, 'bpmn:Definitions')
  return { definitions: rootElement as unknown as ModdleElement, warnings: warnings.map((w) => String(w.message ?? w)) }
}

/** Writes a model back to BPMN XML. */
export async function writeBpmn(definitions: ModdleElement): Promise<string> {
  const { xml } = await createModdle().toXML(definitions as never, { format: true })
  return xml
}

/** The children of an element's `extensionElements`, of one zeebe type (`zeebe:TaskDefinition`) or all. */
export function extensionValues(element: ModdleElement, type?: string): ModdleElement[] {
  const values = element.extensionElements?.values ?? []
  return type ? values.filter((v) => v.$type === type) : values
}

/** A `zeebe:property` of an element (`dept_id`, `ignore`), or undefined when it has none by that name. */
export function zeebeProperty(element: ModdleElement, name: string): string | undefined {
  for (const group of extensionValues(element, 'zeebe:Properties')) {
    for (const p of (group['properties'] as ModdleElement[] | undefined) ?? []) if (p['name'] === name) return p['value'] as string | undefined
  }
  return undefined
}

/** Every element in the document, depth first (processes, lanes, tasks, events, gateways, flows, participants). */
export function allElements(definitions: ModdleElement): ModdleElement[] {
  const out: ModdleElement[] = []
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(visit)
    if (node === null || typeof node !== 'object' || !('$type' in node)) return
    const element = node as ModdleElement
    out.push(element)
    for (const [key, value] of Object.entries(element)) if (!key.startsWith('$') && key !== 'extensionElements') visit(value)
  }
  visit(definitions)
  return out
}

export { ZEEBE_NAMESPACE }

/**
 * Connector inputs that name a `secret_ref` field of their connector type: the secret must never be authored in a
 * diagram (WF-UX-11, `CONNECTOR_SECRET_AUTHORED`). `secretFieldsByType` maps `connector:<type>` to its secret field names,
 * as the registry lists them. Returns the element id and field of each offender.
 */
export function authoredSecretInputs(definitions: ModdleElement, secretFieldsByType: ReadonlyMap<string, ReadonlySet<string>>): { elementId: string; field: string }[] {
  const found: { elementId: string; field: string }[] = []
  for (const element of allElements(definitions)) {
    const type = (extensionValues(element, 'zeebe:TaskDefinition')[0]?.['type'] as string | undefined) ?? ''
    if (!type.startsWith('connector:')) continue
    const secrets = secretFieldsByType.get(type.slice('connector:'.length))
    if (!secrets) continue
    for (const mapping of extensionValues(element, 'zeebe:IoMapping')) {
      for (const input of (mapping['inputParameters'] as ModdleElement[] | undefined) ?? []) {
        if (secrets.has(input['target'] as string)) found.push({ elementId: element.id ?? '', field: input['target'] as string })
      }
    }
  }
  return found
}

/**
 * What reading `xml` into the model would drop: moddle drops any element in a registered namespace it has no type for, and
 * says so. The editor must not autosave over such a document (it would write the file back without that element). An XML
 * that is not well-formed is reported as one finding, so the editor can show it instead of a blank canvas.
 */
export async function lossyContent(xml: string): Promise<string[]> {
  try {
    const { warnings } = await readBpmn(xml)
    return warnings.filter((w) => /unparsable content|unknown type/.test(w)).map((w) => w.split('\n')[0] ?? w)
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)]
  }
}
