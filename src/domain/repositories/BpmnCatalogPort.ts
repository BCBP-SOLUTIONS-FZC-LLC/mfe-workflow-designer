import type { AllowedElement, ConnectorType } from '../entities/definition'

export interface BpmnCatalogPort {
  /** The palette: element local names. Changes only with a release, so callers keep it for the session. */
  allowedElements(signal?: AbortSignal): Promise<AllowedElement[]>
  /** Connector types and their fields. Never hard-coded (WF-UX-12). */
  connectorRegistry(signal?: AbortSignal): Promise<ConnectorType[]>
}
