// D5's list state (page, search, category) in the URL, and how cards are grouped, pure (spec D5, LLD §7.7).
import type { Starter } from '../../domain/entities/definition'

export const GALLERY_PAGE_SIZE = 12

export type GalleryState = { page: number; q: string; category: string }

export function parseGalleryState(params: URLSearchParams): GalleryState {
  const page = Number(params.get('page'))
  return { page: Number.isInteger(page) && page >= 1 ? page : 1, q: params.get('q') ?? '', category: params.get('category') ?? '' }
}

export function toGalleryParams(state: GalleryState): URLSearchParams {
  const params = new URLSearchParams()
  if (state.page > 1) params.set('page', String(state.page))
  if (state.q) params.set('q', state.q)
  if (state.category) params.set('category', state.category)
  return params
}

/** Cards by category, categories in name order, a starter with none last; order within a category is kept. */
export function groupByCategory(starters: readonly Starter[]): { category: string; starters: Starter[] }[] {
  const groups = new Map<string, Starter[]>()
  for (const starter of starters) groups.set(starter.category, [...(groups.get(starter.category) ?? []), starter])
  return [...groups.entries()]
    .map(([category, list]) => ({ category, starters: list }))
    .sort((a, b) => (a.category === '' ? 1 : b.category === '' ? -1 : a.category.localeCompare(b.category)))
}

/** Only a workspace's own starters can be deleted: the platform's are read only here. */
export function canDeleteStarter(starter: Pick<Starter, 'scope'>): boolean {
  return starter.scope === 'tenant'
}
