/**
 * Connector credentials are write-only (D6). The value goes in one call and nowhere else: the answer carries only a
 * secret path, which is dropped, and nothing here reads back what is set (WF-FE-Q12).
 */
export interface CredentialPort {
  write(input: { connectorType: string; fieldName: string; value: string }, signal?: AbortSignal): Promise<void>
  /** `DELETE`, also for a field that was never set. */
  revoke(connectorType: string, fieldName: string, signal?: AbortSignal): Promise<void>
}
