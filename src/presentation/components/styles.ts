// The look of a card and its table, as mfe-tender and mfe-admin draw them (copied from mfe-tender's
// src/presentation/components/styles.ts), so the workflow screens match the others inside web-shell: a rounded card with a soft, indigo-tinted
// shadow, a header with a faint rule, the title on the start side and the card's controls on the end side.
export const card = 'rounded-[18px] border border-white/70 bg-aura-surface shadow-dash'
export const cardHeader = 'flex flex-wrap items-center justify-between gap-2 border-b border-aura-border px-5 py-4'
export const cardTitle = 'm-0 text-base font-bold text-aura-text'
/** The room inside a card under its header. */
export const cardBody = 'p-5'
export const th = 'px-3 py-3 text-start text-xs font-semibold uppercase tracking-wide text-aura-muted'
export const tr = 'border-t border-aura-border hover:bg-aura-hover'
// Fields as in the admin screens: white, a thin border, a 6px radius, the border turns to the brand colour on focus.
export const input =
  'w-full rounded-md border border-aura-border bg-aura-surface px-3 py-2 text-sm font-normal text-aura-text outline-none ring-1 ring-transparent placeholder:font-normal placeholder:opacity-100 focus:border-aura-primary focus:ring-aura-primary/20'
// The pill buttons: solid brand fill with its soft shadow, and the outline one.
export const btnPrimary =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-aura-primary px-4 py-2 text-sm font-semibold text-white shadow-login-btn hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none'
export const btnOutline =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-aura-border bg-aura-surface px-3 py-1.5 text-sm font-medium text-aura-text hover:bg-aura-hover disabled:cursor-not-allowed disabled:opacity-50'
