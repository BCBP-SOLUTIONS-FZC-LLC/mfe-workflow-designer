// What the screens are given by the composition root (ADR 0004): the ports, and the few infrastructure functions a screen
// needs to read a failure or make a blank diagram. Presentation never imports infrastructure; `app/providers` supplies this.
import { createContext, useContext } from 'react'
import type { WorkflowAction } from '../../domain/vocabulary'
import type { ElementPatch, ElementView, PatchResult } from '../../domain/entities/element'
import type { WorkflowProblem } from '../../domain/entities/problem'
import type { BpmnCatalogPort } from '../../domain/repositories/BpmnCatalogPort'
import type { CredentialPort } from '../../domain/repositories/CredentialPort'
import type { DraftPort } from '../../domain/repositories/DraftPort'
import type { ModulePort } from '../../domain/repositories/ModulePort'
import type { PeoplePort } from '../../domain/repositories/PeoplePort'
import type { RunsLinkPort } from '../../domain/repositories/RunsLinkPort'
import type { StarterPort } from '../../domain/repositories/StarterPort'
import type { ValidationPort } from '../../domain/repositories/ValidationPort'
import type { VersionPort } from '../../domain/repositories/VersionPort'
import type { WorkflowPort } from '../../domain/repositories/WorkflowPort'

export type Dependencies = {
  /** The workspace the data belongs to: in every query key, so a switch never shows another workspace's data. */
  workspace: string
  workflows: WorkflowPort
  versions: VersionPort
  drafts: DraftPort
  starters: StarterPort
  people: PeoplePort
  modules: ModulePort
  credentials: CredentialPort
  validation: ValidationPort
  catalog: BpmnCatalogPort
  runs: RunsLinkPort
  readProblem: (error: unknown) => WorkflowProblem | null
  isAbort: (error: unknown) => boolean
  /** Opens this workspace's billing page; absent until the workspace is known (standalone page). */
  openBilling?: (() => void) | undefined
  /** Counts a finished action (docs/observability/metrics.md). `failed` takes the error the call ended with; an aborted call is not counted. */
  telemetry: { done: (action: WorkflowAction) => void; failed: (action: WorkflowAction, error: unknown) => void }
  blankBpmn: (name: string, key: string) => string
  /** What reading this diagram into the model would lose (an element the editor has no type for). Empty when nothing. */
  /** Reads an element into the properties panel's view, and turns a patch into the properties bpmn-js is given (infrastructure/bpmn). */
  elements: {
    describe: (businessObject: unknown) => ElementView
    patch: (moddle: unknown, businessObject: unknown, patch: ElementPatch, definitions?: unknown) => PatchResult
  }
  /** The `zeebe` moddle extension the modeler registers (built in infrastructure/bpmn). */
  moddleExtensions: Record<string, unknown>
  lossyContent: (xml: string) => Promise<string[]>
}

export const DependenciesContext = createContext<Dependencies | null>(null)

export function useDependencies(): Dependencies {
  const value = useContext(DependenciesContext)
  if (!value) throw new Error('DefinitionProviders is missing')
  return value
}
