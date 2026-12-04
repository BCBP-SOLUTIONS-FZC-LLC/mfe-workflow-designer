// The editor's dialogs: the save conflict (LLD §7.5), the structural-publish confirm with its comparison (§7.6), and discard.
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import type { VersionDiff } from '../../../domain/entities/definition'
import { APP_ID } from '../../../shared/constants/app'
import { Dialog, PrimaryButton, SecondaryButton } from '../../components/ui'

export function ConflictDialog({ onReload, onDownload }: { onReload: () => void; onDownload: () => void }) {
  const t = useT(APP_ID)
  // There is no way to dismiss this without choosing: nothing is saved over someone else's work.
  return (
    <Dialog title={t('editor.conflict.title')} onClose={() => undefined}>
      <p className="m-0 text-sm">{t('editor.conflict.body')}</p>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <SecondaryButton onClick={onDownload}>{t('editor.conflict.download')}</SecondaryButton>
        <PrimaryButton onClick={onReload}>{t('editor.conflict.reload')}</PrimaryButton>
      </div>
    </Dialog>
  )
}

export function DivergenceDialog({ diff, busy, onConfirm, onCancel }: { diff: VersionDiff | null; busy: boolean; onConfirm: () => void; onCancel: () => void }) {
  const t = useT(APP_ID)
  const list = (title: string, items: string[]) =>
    items.length === 0 ? null : (
      <div className="mt-2">
        <h3 className="m-0 text-xs font-semibold uppercase tracking-wide text-aura-muted">{title}</h3>
        <ul className="m-0 list-disc pl-5 text-sm">{items.map((item, i) => <li key={`${item}-${i}`}>{item}</li>)}</ul>
      </div>
    )
  return (
    <Dialog title={t('editor.divergence.title')} onClose={onCancel}>
      <p className="m-0 text-sm">{t('editor.divergence.body')}</p>
      {diff ? (
        <>
          {list(t('editor.divergence.added'), diff.addedDepartments)}
          {list(t('editor.divergence.removed'), diff.removedDepartments)}
          {list(t('editor.divergence.stages'), diff.stageChanges.map((c) => c.nodeKey ?? ''))}
          {diff.stepChanges.length > 0 ? <p className="mb-0 mt-2 text-sm">{t('editor.divergence.steps', { count: diff.stepChanges.length })}</p> : null}
        </>
      ) : (
        <p className="mb-0 mt-2 text-xs text-aura-muted">{t('editor.divergence.noDiff')}</p>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <SecondaryButton onClick={onCancel}>{t('editor.cancel')}</SecondaryButton>
        <PrimaryButton disabled={busy} onClick={onConfirm}>{t('editor.divergence.confirm')}</PrimaryButton>
      </div>
    </Dialog>
  )
}

export function DiscardDialog({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  const t = useT(APP_ID)
  return (
    <Dialog title={t('editor.discard.title')} onClose={onCancel}>
      <p className="m-0 text-sm">{t('editor.discard.body')}</p>
      <div className="mt-4 flex justify-end gap-2">
        <SecondaryButton onClick={onCancel}>{t('editor.cancel')}</SecondaryButton>
        <PrimaryButton onClick={onConfirm}>{t('editor.discard.confirm')}</PrimaryButton>
      </div>
    </Dialog>
  )
}
