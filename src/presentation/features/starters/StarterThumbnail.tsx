// A card's picture of the starter: the read-only viewer, loaded only when the card is on screen (a gallery of twelve
// diagrams must not build twelve viewers up front) and as its own chunk. It is decoration: the card says everything in text.
import { lazy, Suspense, useEffect, useRef, useState } from 'react'

const BpmnViewer = lazy(() => import('../viewer/BpmnViewer'))

export default function StarterThumbnail({ xml }: { xml: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(typeof IntersectionObserver === 'undefined')
  useEffect(() => {
    const node = ref.current
    if (visible || !node) return
    const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setVisible(true), { rootMargin: '120px' })
    observer.observe(node)
    return () => observer.disconnect()
  }, [visible])
  return (
    <div ref={ref} aria-hidden className="h-40 w-full">
      {visible ? (
        <Suspense fallback={<div className="h-40 w-full rounded-lg bg-aura-hover" />}>
          <BpmnViewer xml={xml} compact />
        </Suspense>
      ) : (
        <div className="h-40 w-full rounded-lg bg-aura-hover" />
      )}
    </div>
  )
}
