// A connector task (spec D3, guide §7.6): the type from the registry, one input per field that is not a secret, and the
// outputs. A `secret_ref` field is never an input: the step uses the stored credential, with a link to where it is set.
import { Link } from 'react-router-dom'
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import type { ConnectorField } from '../../../domain/entities/definition'
import type { ElementPatch, ElementView, IoRow } from '../../../domain/entities/element'
import { authorableFields, secretFields } from '../../../domain/rules/definition'
import { APP_ID } from '../../../shared/constants/app'
import { Field, PlainText, Select } from './fields'
import { useConnectorRegistry } from './queries'

/** The rows with `target`'s value set (or removed when empty): an input is literal text or `=variable`. */
const withRow = (rows: IoRow[], target: string, source: string | null): IoRow[] => [...rows.filter((r) => r.target !== target), ...(source ? [{ source, target }] : [])]

export default function ConnectorSection({ view, readOnly, listBase, onPatch }: { view: ElementView; readOnly: boolean; listBase: string; onPatch: (patch: ElementPatch) => void }) {
  const t = useT(APP_ID)
  const registry = useConnectorRegistry()
  const types = registry.data ?? []
  const chosen = types.find((c) => c.type === view.connectorType)
  const unknown = view.connectorType !== undefined && !chosen && registry.data !== undefined

  if (registry.isError) return <p role="alert" className="text-sm text-aura-warning">{t('editor.props.registryFailed')}</p>

  const valueOf = (name: string) => view.inputs.find((r) => r.target === name)?.source ?? ''
  const input = (field: ConnectorField) => {
    const label = field.required ? t('editor.props.requiredField', { name: field.name }) : field.name
    const hint = [field.description, field.condition].filter(Boolean).join(' · ') || undefined
    if (field.kind === 'enum' && field.enumValues) {
      return <Select key={field.name} label={label} value={valueOf(field.name)} options={field.enumValues.map((v) => ({ value: v, label: v }))} placeholder={t('editor.props.choose')} disabled={readOnly} hint={hint} onChange={(v) => onPatch({ inputs: withRow(view.inputs, field.name, v || null) })} />
    }
    if (field.kind === 'bool') {
      return <Select key={field.name} label={label} value={valueOf(field.name)} options={[{ value: 'true', label: t('editor.props.yes') }, { value: 'false', label: t('editor.props.no') }]} placeholder={t('editor.props.choose')} disabled={readOnly} hint={hint} onChange={(v) => onPatch({ inputs: withRow(view.inputs, field.name, v || null) })} />
    }
    return <PlainText key={field.name} label={label} value={valueOf(field.name)} disabled={readOnly} hint={hint ?? t('editor.props.valueHint')} onWrite={(v) => onPatch({ inputs: withRow(view.inputs, field.name, v) })} />
  }

  return (
    <>
      <Select
        label={t('editor.props.connectorType')}
        value={view.connectorType ?? ''}
        options={[...types.map((c) => ({ value: c.type, label: c.displayName })), ...(unknown && view.connectorType ? [{ value: view.connectorType, label: t('editor.props.connectorUnavailable', { type: view.connectorType }) }] : [])]}
        placeholder={t('editor.props.choose')}
        disabled={readOnly}
        hint={unknown ? t('editor.issue.UNKNOWN_CONNECTOR_TYPE') : chosen?.retry ? t('editor.props.retry', { retry: chosen.retry }) : undefined}
        onChange={(v) => onPatch({ connectorType: v || null })}
      />
      {chosen ? (
        <>
          {authorableFields(chosen.inputs).map(input)}
          {secretFields(chosen.inputs).length > 0 ? (
            <Field label={t('editor.props.credentials')}>
              <ul className="m-0 list-none p-0 text-sm">
                {secretFields(chosen.inputs).map((field) => (
                  <li key={field.name}>
                    {t('editor.props.usesStored', { field: field.name })} <Link to={`${listBase}/connectors`} className="text-aura-ink underline">{t('editor.props.credentialsLink')}</Link>
                  </li>
                ))}
              </ul>
            </Field>
          ) : null}
          {chosen.outputs.length > 0 ? (
            <Field label={t('editor.props.outputs')} hint={t('editor.props.outputsHint')}>
              {chosen.outputs.map((out) => (
                <PlainText key={out.name} label={out.name} value={view.outputs.find((r) => r.source === out.name)?.target ?? ''} disabled={readOnly} onWrite={(v) => onPatch({ outputs: [...view.outputs.filter((r) => r.source !== out.name), ...(v ? [{ source: out.name, target: v }] : [])] })} />
              ))}
            </Field>
          ) : null}
        </>
      ) : null}
    </>
  )
}
