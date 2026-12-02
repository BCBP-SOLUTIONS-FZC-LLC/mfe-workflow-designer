import type { ValidationResult } from '../entities/definition'

export interface ValidationPort {
  /** `POST /workflows/validate`: the whole document, compiled. A newer call aborts an older one through `signal`. */
  validate(bpmnXml: string, signal?: AbortSignal): Promise<ValidationResult>
}
