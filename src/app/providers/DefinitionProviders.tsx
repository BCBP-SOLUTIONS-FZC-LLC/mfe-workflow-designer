// The mount's providers for the screens that talk to the Definition Service: one QueryClient (cleared on unmount) and the
// adapters for the mount's workspace, unless a test supplies its own dependencies.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useApiClient, useSessionContext } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { blankBpmn } from '../../infrastructure/bpmn/blank'
import { describeElement, patchFor, type ModdleFactory } from '../../infrastructure/bpmn/elementModel'
import { lossyContent, type ModdleElement } from '../../infrastructure/bpmn/moddle'
import { zeebeDescriptor } from '../../infrastructure/bpmn/zeebeDescriptor'
import { createBpmnCatalogAdapter, createCredentialAdapter, createDraftAdapter, createModuleAdapter, createStarterAdapter, createValidationAdapter, createVersionAdapter, createWorkflowAdapter } from '../../infrastructure/api/definitionAdapters'
import { createPeopleAdapter, createRunsAdapter } from '../../infrastructure/api/peopleAdapters'
import { isAbort, readProblem } from '../../infrastructure/api/problem'
import { billingOpener } from '../../infrastructure/federation/billing'
import { recordWorkflowAction } from '../../infrastructure/telemetry/metrics'
import { outcomeOfFailure } from '../../domain/rules/definition'
import { DependenciesContext, type Dependencies } from '../../presentation/state/dependencies'

function createQueryClient(): QueryClient {
  // The SDK client already retries reads and keyed writes (LLD §7.10), so the query layer does not retry on top of it.
  return new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false, staleTime: 30_000 }, mutations: { retry: false } } })
}

export default function DefinitionProviders({ children, dependencies }: { children: ReactNode; dependencies?: Dependencies }) {
  const client = useApiClient()
  const session = useSessionContext()
  const tenantId = session?.tenantId
  const slug = session?.slug
  const own = useMemo<Dependencies>(
    () => ({
      workspace: tenantId ?? 'standalone',
      workflows: createWorkflowAdapter(client),
      versions: createVersionAdapter(client),
      drafts: createDraftAdapter(client),
      starters: createStarterAdapter(client),
      modules: createModuleAdapter(client),
      credentials: createCredentialAdapter(client),
      people: createPeopleAdapter({ client, tenantId: () => tenantId }),
      runs: createRunsAdapter({ client, tenantId: () => tenantId }),
      readProblem,
      openBilling: billingOpener(slug),
      validation: createValidationAdapter(client),
      catalog: createBpmnCatalogAdapter(client),
      isAbort,
      telemetry: {
        done: (action) => recordWorkflowAction(action, 'success'),
        failed: (action, error) => {
          if (!isAbort(error)) recordWorkflowAction(action, outcomeOfFailure(readProblem(error)))
        },
      },
      blankBpmn,
      lossyContent,
      elements: {
        describe: (bo) => describeElement(bo as ModdleElement),
        patch: (moddle, bo, patch, definitions) => patchFor(moddle as ModdleFactory, bo as ModdleElement, patch, definitions as ModdleElement | undefined),
      },
      moddleExtensions: { zeebe: zeebeDescriptor },
    }),
    [client, tenantId, slug],
  )
  const [queries] = useState(createQueryClient)
  useEffect(() => () => queries.clear(), [queries])
  return (
    <QueryClientProvider client={queries}>
      <DependenciesContext.Provider value={dependencies ?? own}>{children}</DependenciesContext.Provider>
    </QueryClientProvider>
  )
}
