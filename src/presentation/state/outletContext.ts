export type AppShellOutletContext = {
  userLabel: string
  /** SessionContext.readOnly from the SDK, or a read-only answer seen on this page. */
  readOnly: boolean
  /** `manage:connector-credentials` and not a read-only workspace (D6). */
  canManageCredentials: boolean
}
