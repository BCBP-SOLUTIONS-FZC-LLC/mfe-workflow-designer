// The page outlet. web-shell draws the one frame (sidebar, header, user menu, theme, sign-out), including the
// Workflows sub-menu (All workflows, Modules, Starters, Connectors), as it does for Tenders and Admin. So this remote
// draws no tabs, brand, theme picker, user menu or sign-out of its own. Each routed page sits in its own
// MFEErrorBoundary, so a throwing page is replaced while the shell's frame keeps working.
import { Outlet, useLocation } from 'react-router-dom'
import { MFEErrorBoundary, useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { useWorkflowAccess } from '../providers/useWorkflowAccess'
import { APP_ID } from '../../shared/constants/app'
import { dashShellClass } from '../../presentation/theme/classes'
import type { AppShellOutletContext } from '../../presentation/state/outletContext'

export default function AppShellLayout({ userLabel: userLabelProp }: { userLabel?: string; onLogout?: () => void }) {
  const t = useT(APP_ID)
  const { canWrite, canManageCredentials } = useWorkflowAccess()
  const userLabel = userLabelProp || t('user.default')
  const { pathname } = useLocation()
  const outlet: AppShellOutletContext = { userLabel, readOnly: !canWrite, canManageCredentials }

  return (
    <div className={`min-h-[calc(100dvh-var(--shell-header-height,0px))] p-4 md:p-6 ${dashShellClass}`}>
      <main className="min-w-0">
        <MFEErrorBoundary mfe={APP_ID} resetKeys={[pathname]}>
          <Outlet context={outlet} />
        </MFEErrorBoundary>
      </main>
    </div>
  )
}
