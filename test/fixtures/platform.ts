import { createTestPlatform } from '@bcbp-solutions-fzc-llc/frontend-sdk/testing'
import { registerMessages } from '../../src/app/configuration/i18n'

export const TENANT_ID = '6f1c2a9e-3b4d-4e5f-8a7b-9c0d1e2f3a4b'
const STUDIO_GRANTS = ['read:workflows', 'manage:workflows', 'manage:connector-credentials'] as const

let current: ReturnType<typeof createTestPlatform> | undefined

/** The platform the last `startPlatform` made: its `Wrapper` gives a rendered tree the session context (the workspace's tenant). */
export function currentPlatform() {
  if (!current) throw new Error('startPlatform has not run')
  return current
}

/** A fresh SDK runtime with this remote's identity, the English catalog, and the grants passed in. */
export function startPlatform(permissions: readonly (`${string}:${string}`)[] = STUDIO_GRANTS) {
  const platform = createTestPlatform({
    identity: { serviceName: 'mfe-workflow-designer', domain: 'workflow', environment: 'test', buildVersion: '0.0.0-test' },
    permissions,
    // A workspace, so the IAM reads (departments, members, level words) have a tenant to ask about.
    context: { slug: 'demo', tenantId: TENANT_ID },
  })
  registerMessages()
  current = platform
  return platform
}
