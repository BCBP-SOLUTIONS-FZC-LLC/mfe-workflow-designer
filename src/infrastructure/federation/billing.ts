// The hand-off to the billing remote (commercial spec §4.3, §9.4): the plan and limits page of this workspace. The path is
// built from the session slug, never hardcoded; nothing is offered until the slug and the workspace prefix are known.
import { tryGetConfig } from '@bcbp-solutions-fzc-llc/frontend-sdk/config'
import { navigate } from '@bcbp-solutions-fzc-llc/frontend-sdk/nav'

export const BILLING_REMOTE = 'billing'

export function billingOpener(slug: string | undefined): (() => void) | undefined {
  const prefix = tryGetConfig()?.auth.workspacePathPrefix
  if (!slug || !prefix) return undefined
  return () => navigate(BILLING_REMOTE, `${prefix}${slug}/billing`)
}
