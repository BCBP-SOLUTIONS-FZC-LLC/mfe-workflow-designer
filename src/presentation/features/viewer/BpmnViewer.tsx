// The read-only diagram (D2 "View", D5 thumbnails, C7 progress): bpmn-js's viewer, never the modeler (guide §9 step 9). It is
// its own chunk: the page that shows it loads it with React.lazy, and the library and its styles load only here. The
// bpmn.io watermark stays visible (bpmn-js's licence). The diagram is also listed as text in the Nodes tab.
import { useEffect, useRef, useState } from 'react'
import { getLogger } from '@bcbp-solutions-fzc-llc/frontend-sdk/logging'
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { APP_ID } from '../../../shared/constants/app'

type ViewerLike = { importXML: (xml: string) => Promise<unknown>; get: (name: string) => unknown; destroy: () => void }

export default function BpmnViewer({ xml, compact = false }: { xml: string; compact?: boolean }) {
  const t = useT(APP_ID)
  const ref = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    // The test runner has no layout engine for SVG; the viewer is checked in the browser suite (build step 9).
    if (import.meta.env.RSTEST === 'true') return
    const container = ref.current
    if (!container) return
    let disposed = false
    let viewer: ViewerLike | undefined
    void (async () => {
      try {
        await import('bpmn-js/dist/assets/diagram-js.css')
        await import('bpmn-js/dist/assets/bpmn-font/css/bpmn.css')
        await import('bpmn-js/dist/assets/bpmn-js.css')
        const { default: NavigatedViewer } = await import('bpmn-js/lib/NavigatedViewer')
        if (disposed) return
        viewer = new (NavigatedViewer as unknown as new (options: { container: HTMLElement }) => ViewerLike)({ container })
        await viewer.importXML(xml)
        ;(viewer.get('canvas') as { zoom: (mode: string) => void }).zoom('fit-viewport')
      } catch (cause) {
        getLogger({ mfe: APP_ID }).warn('diagram could not be shown', { error: cause })
        if (!disposed) setFailed(true)
      }
    })()
    return () => {
      disposed = true
      viewer?.destroy()
    }
  }, [xml])

  if (failed) return <p role="alert" className="text-sm text-aura-danger">{t('viewer.failed')}</p>
  return <div ref={ref} role="img" aria-label={t('viewer.label')} className={`${compact ? 'h-40' : 'h-[60dvh]'} w-full overflow-hidden rounded-lg border border-aura-border bg-white`} />
}
