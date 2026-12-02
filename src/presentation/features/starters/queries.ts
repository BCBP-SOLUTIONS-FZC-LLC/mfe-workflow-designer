// D5's server state: the gallery page, and upload and delete with their Idempotency-Keys (upload is a POST, so it carries
// one per intent; a DELETE takes none from the SDK).
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '../../../application/queries/keys'
import { GALLERY_PAGE_SIZE, type GalleryState } from '../../../application/queries/starterGallery'
import { useIntent } from '../detail/queries'
import { useDependencies } from '../../state/dependencies'

export function useGallery(state: GalleryState) {
  const { workspace, starters } = useDependencies()
  return useQuery({
    queryKey: queryKeys.starterGallery(workspace, state),
    queryFn: ({ signal }) => starters.list({ page: state.page, limit: GALLERY_PAGE_SIZE, ...(state.q ? { q: state.q } : {}), ...(state.category ? { category: state.category } : {}) }, signal),
    placeholderData: keepPreviousData,
  })
}

export function useUploadStarter() {
  const { workspace, starters } = useDependencies()
  const queries = useQueryClient()
  const intent = useIntent()
  const mutation = useMutation({
    mutationFn: (input: { name: string; description?: string; category?: string; bpmnXml: string }) => starters.create(input, intent.current()),
    onSuccess: async () => {
      intent.renew()
      await queries.invalidateQueries({ queryKey: queryKeys.starters(workspace) })
    },
  })
  return { ...mutation, renewIntent: intent.renew }
}

export function useDeleteStarter() {
  const { workspace, starters } = useDependencies()
  const queries = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => starters.delete(id),
    onSuccess: () => queries.invalidateQueries({ queryKey: queryKeys.starters(workspace) }),
  })
}
