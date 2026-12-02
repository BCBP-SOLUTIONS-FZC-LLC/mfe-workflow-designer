import { BrowserRouter, Navigate, Route, Routes, useInRouterContext } from 'react-router-dom'
import { slugFromPath } from '@bcbp-solutions-fzc-llc/frontend-sdk/auth'
import { tryGetConfig } from '@bcbp-solutions-fzc-llc/frontend-sdk/config'
import { useCurrentUser, useRouteTemplate } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import AppShellLayout from '../layouts/AppShellLayout'
import ConnectorCredentialsPage from '../../presentation/pages/ConnectorCredentialsPage'
import EditorPage from '../../presentation/pages/EditorPage'
import ModuleDetailPage from '../../presentation/pages/ModuleDetailPage'
import ModuleEditorPage from '../../presentation/pages/ModuleEditorPage'
import ModuleLibraryPage from '../../presentation/pages/ModuleLibraryPage'
import StarterGalleryPage from '../../presentation/pages/StarterGalleryPage'
import WorkflowDetailLayout, {
  DiffTab,
  NodesTab,
  OverviewTab,
  UsageRedirect,
  VersionsTab,
} from '../../presentation/pages/WorkflowDetailPage'
import WorkflowListPage from '../../presentation/pages/WorkflowListPage'
import DefinitionProviders from '../providers/DefinitionProviders'
import '../configuration/i18n'
import '../../index.css'

export type WorkflowAppProps = {
  userLabel?: string
  onLogout?: () => void
}

/** The shell's router basename for `pathname`: '<workspacePathPrefix><slug>', or '' outside a workspace. */
export function workspaceBasename(pathname: string): string {
  const auth = tryGetConfig()?.auth
  const slug = auth && slugFromPath(pathname, auth)
  return slug ? `${auth.workspacePathPrefix}${slug}` : ''
}

function WorkflowRoutes({ userLabel, onLogout }: WorkflowAppProps) {
  useRouteTemplate('/t/:slug/workflows')
  return (
    <DefinitionProviders>
      <Routes>
        <Route element={<AppShellLayout userLabel={userLabel} onLogout={onLogout} />}>
          <Route index element={<WorkflowListPage />} />
          <Route path="new" element={<WorkflowListPage creating />} />
          <Route path="modules" element={<ModuleLibraryPage />} />
          <Route path="modules/:moduleId" element={<ModuleDetailPage />} />
          <Route path="modules/:moduleId/edit" element={<ModuleEditorPage />} />
          <Route path="starters" element={<StarterGalleryPage />} />
          <Route path="connectors" element={<ConnectorCredentialsPage />} />
          <Route path=":workflowId" element={<WorkflowDetailLayout />}>
            <Route index element={<OverviewTab />} />
            <Route path="versions" element={<VersionsTab />} />
            <Route path="diff" element={<DiffTab />} />
            <Route path="nodes" element={<NodesTab />} />
            <Route path="usage" element={<UsageRedirect />} />
          </Route>
          <Route path=":workflowId/edit" element={<EditorPage />} />
          <Route path=":workflowId/editor" element={<Navigate to="../edit" relative="path" replace />} />
          <Route path="*" element={<Navigate to=".." relative="route" replace />} />
        </Route>
      </Routes>
    </DefinitionProviders>
  )
}

export default function App(props: WorkflowAppProps) {
  const user = useCurrentUser()
  const resolved = {
    userLabel: props.userLabel ?? user?.email ?? user?.name,
    onLogout: props.onLogout,
  }

  if (useInRouterContext()) return <WorkflowRoutes {...resolved} />

  // The shell does not share react-router. Under /t/<slug>/ this remote uses the same basename the
  // shell does, and routes at /workflows/*. With no workspace in the URL, standalone serves
  // /workflows and still accepts a full /t/<slug>/workflows path.
  const basename = workspaceBasename(window.location.pathname)
  if (basename) {
    return (
      <BrowserRouter basename={basename}>
        <Routes>
          <Route path="/workflows/*" element={<WorkflowRoutes {...resolved} />} />
          <Route path="*" element={<Navigate to="/workflows" replace />} />
        </Routes>
      </BrowserRouter>
    )
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/t/:slug/workflows/*" element={<WorkflowRoutes {...resolved} />} />
        <Route path="/workflows/*" element={<WorkflowRoutes {...resolved} />} />
        <Route path="/" element={<Navigate to="/workflows" replace />} />
        <Route path="*" element={<Navigate to="/workflows" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
