// Stands in for the modeler in screen tests (bpmn-js needs a layout engine; the browser suite covers the real one). It shows
// the diagram as editable text, reports what the page handed it (the allow-list, the issues to badge), and records the
// calls the page makes through the handle.
import { forwardRef, useEffect, useImperativeHandle } from 'react'

export const canvasCalls = { selected: [] as string[], updated: [] as [string, Record<string, unknown>][], added: [] as string[] }

/** What the next "pick" button press reports as the selection: a test sets this to the element it is about. */
export const pick: { view: Record<string, unknown> | null } = { view: null }

type Props = {
  xml: string
  issues: { nodeId: string; severity: string }[] | null
  allowed: readonly string[]
  readOnly: boolean
  onXml: (xml: string) => void
  onSelect: (view: never) => void
  onReady: (error?: string) => void
}

const StubCanvas = forwardRef<{ select: (id: string) => void; update: (id: string, patch: Record<string, unknown>) => void; add: (paletteId: string) => void }, Props>(function StubCanvas(props, ref) {
  useImperativeHandle(ref, () => ({
    select: (id) => canvasCalls.selected.push(id),
    update: (id, patch) => canvasCalls.updated.push([id, patch]),
    add: (paletteId) => canvasCalls.added.push(paletteId),
  }))
  // The real canvas reports once, when it has loaded; the stub does the same on mount.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => props.onReady(), [])
  return (
    <div>
      <textarea aria-label="Diagram XML" readOnly={props.readOnly} defaultValue={props.xml} onChange={(event) => props.onXml(event.target.value)} />
      <output data-testid="canvas-allowed">{props.allowed.join(',')}</output>
      <output data-testid="canvas-badges">{(props.issues ?? []).filter((i) => i.nodeId).map((i) => `${i.nodeId}:${i.severity}`).join(',')}</output>
      <button type="button" onClick={() => props.onSelect((pick.view ?? { id: 'Task_1', type: 'bpmn:UserTask', name: 'Review', lanes: [], inputs: [], outputs: [] }) as never)}>pick element</button>
      <button type="button" onClick={() => props.onSelect(null as never)}>pick nothing</button>
    </div>
  )
})

export default StubCanvas
