// D6, connector credentials (LLD §7.8, spec D6): the secrets connector steps use, stored once per workspace and never shown
// again. One card per connector type from the registry, with each of its secret fields, read from the registry and never
// hard-coded. The diagram never holds a secret; the editor has no input for one.
import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { useRouteTemplate, useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { secretFields } from '../../domain/rules/definition'
import { APP_ID } from '../../shared/constants/app'
import { PageHeader, SecondaryButton } from '../components/ui'
import CredentialField from '../features/connectors/CredentialField'
import { useConnectorRegistry } from '../features/editor/queries'
import type { AppShellOutletContext } from '../state/outletContext'

export default function ConnectorCredentialsPage() {
  useRouteTemplate('/t/:slug/workflows/connectors')
  const t = useT(APP_ID)
  const { canManageCredentials } = useOutletContext<AppShellOutletContext>()
  const registry = useConnectorRegistry()
  const [message, setMessage] = useState<string | null>(null)

  return (
    <div>
      <PageHeader title={t('connectors.title')} subtitle={t('connectors.subtitle')} />
      {!canManageCredentials ? <p className="mb-3 text-sm text-aura-muted">{t('connectors.noAccess')}</p> : null}
      <p role="status" aria-live="polite" className={message ? 'mb-3 rounded-lg border border-aura-border bg-aura-surface px-3 py-2 text-sm' : 'sr-only'}>{message}</p>
      {registry.isError ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p className="m-0">{t('connectors.loadFailed')}</p>
          <div className="mt-2"><SecondaryButton onClick={() => void registry.refetch()}>{t('connectors.retry')}</SecondaryButton></div>
        </div>
      ) : registry.isPending ? (
        <p className="text-sm text-aura-muted" aria-busy>{t('connectors.loading')}</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {registry.data.map((connector) => {
            const fields = secretFields(connector.inputs)
            return (
              <section key={connector.type} aria-label={connector.displayName} className="rounded-[18px] border border-white/70 bg-aura-surface shadow-dash p-4">
                <h2 className="m-0 text-sm font-semibold">{connector.displayName}</h2>
                {connector.description ? <p className="mb-0 mt-1 text-xs text-aura-muted">{connector.description}</p> : null}
                {fields.length === 0 ? (
                  <p className="mb-0 mt-3 text-sm text-aura-muted">{t('connectors.none')}</p>
                ) : (
                  <ul className="m-0 mt-3 list-none p-0 text-sm">
                    {fields.map((field) => (
                      <CredentialField key={field.name} connectorType={connector.type} connectorName={connector.displayName} fieldName={field.name} canManage={canManageCredentials} onDone={setMessage} />
                    ))}
                  </ul>
                )}
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
