// Adding an element without a mouse (LLD §14: the palette works by keyboard). bpmn-js's own palette is mouse only, so this bar
// offers the same allow-listed elements as buttons: each adds the element after the selected one (connected to it), or in the
// middle of the diagram, and selects it so the properties panel can finish it. Built from the same list as the palette.
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { APP_ID } from '../../../shared/constants/app'
import { paletteFor } from './palette'

export default function AddElementBar({ allowed, disabled, onAdd }: { allowed: readonly string[]; disabled: boolean; onAdd: (paletteId: string) => void }) {
  const t = useT(APP_ID)
  const entries = paletteFor(allowed)
  if (entries.length === 0) return null
  return (
    <div role="toolbar" aria-label={t('editor.add.title')} className="mb-2 flex flex-wrap items-center gap-1.5">
      <span className="text-xs text-aura-muted">{t('editor.add.title')}</span>
      {entries.map((entry) => (
        <button
          key={entry.id}
          type="button"
          disabled={disabled}
          aria-label={t('editor.add.named', { name: t(entry.label) })}
          onClick={() => onAdd(entry.id)}
          className="rounded-md border border-aura-border bg-aura-surface px-2 py-1 text-xs hover:bg-aura-hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t(entry.label)}
        </button>
      ))}
      <span className="w-full text-xs text-aura-muted">{t('editor.add.hint')}</span>
    </div>
  )
}
