// What D2 derives from versions, pure: the file an export is saved as, how a version is named in a picker, and which
// version a page should open on.
import type { VersionSummary } from '../../domain/entities/definition'

/** `<key>-v<n>.bpmn` for a numbered version; a draft has no number. */
export function exportFileName(workflowKey: string, version: Pick<VersionSummary, 'versionNumber' | 'status'>): string {
  const safeKey = workflowKey.replace(/[^A-Za-z0-9._-]+/g, '_')
  return version.versionNumber !== undefined ? `${safeKey}-v${version.versionNumber}.bpmn` : `${safeKey}-draft.bpmn`
}

/** Versions that have a plan to read: published or archived (a draft has none until it is published). */
export function planned(versions: readonly VersionSummary[]): VersionSummary[] {
  return versions.filter((v) => v.status !== 'DRAFT')
}

/** The version a tab opens on when the URL names none: the active one, else the newest numbered one. */
export function defaultVersionId(versions: readonly VersionSummary[], activeVersionId: string | undefined): string | undefined {
  if (activeVersionId && versions.some((v) => v.id === activeVersionId)) return activeVersionId
  return [...planned(versions)].sort((a, b) => (b.versionNumber ?? 0) - (a.versionNumber ?? 0))[0]?.id
}
