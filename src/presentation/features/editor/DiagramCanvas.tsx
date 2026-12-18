// The modeler (LLD §7.3): bpmn-js with the zeebe extension registered, a palette and context pad limited to the service's
// allow-list, and a small badge on each element the validation names. It is its own chunk, loaded by React.lazy, and the
// only place the modeler is imported. It hands the page the whole diagram after every change and the current selection;
// everything else (saving, validating, publishing) is the page's. It cannot run without a layout engine, so the browser
// suite (build step 9) covers it; the pieces it is made of that are not bpmn-js are tested on their own (palette.ts).
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { getLogger } from '@bcbp-solutions-fzc-llc/frontend-sdk/logging'
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import type { BpmnIssue } from '../../../domain/entities/definition'
import type { ElementPatch, ElementView } from '../../../domain/entities/element'
import { APP_ID } from '../../../shared/constants/app'
import { useDependencies } from '../../state/dependencies'
import { paletteFor, type PaletteEntry } from './palette'

export type CanvasHandle = {
  select: (id: string) => void
  update: (id: string, patch: ElementPatch) => void
  /** Adds an element by its palette id (the keyboard way to what the palette does with the mouse). */
  add: (paletteId: string) => void
}

type Props = {
  xml: string
  issues: BpmnIssue[] | null
  allowed: readonly string[]
  readOnly: boolean
  /** Fill the space its parent gives it (full screen) instead of the usual fixed height. */
  fill?: boolean
  onXml: (xml: string) => void
  onSelect: (view: ElementView | null) => void
  /** Called once the diagram is on screen, or with the reason it could not be shown. */
  onReady: (error?: string) => void
}

type Shape = { id: string; type: string; businessObject: { name?: string; eventDefinitions?: unknown[] } }
type Modeler = {
  importXML: (xml: string) => Promise<unknown>
  saveXML: (options?: { format?: boolean }) => Promise<{ xml?: string }>
  get: <T = unknown>(name: string) => T
  on: (event: string, callback: (event: unknown) => void) => void
  destroy: () => void
}
type Factory = { createShape: (options: { type: string }) => Shape }
type BpmnFactory = { create: (type: string) => unknown }
type Registry = { get: (id: string) => Shape | undefined }

const BOUNDARY_DEFINITION = { timer: 'bpmn:TimerEventDefinition', message: 'bpmn:MessageEventDefinition', error: 'bpmn:ErrorEventDefinition' } as const

/** A diagram-js module: the palette and the context pad offer exactly `entries`, and nothing bpmn-js adds by default. */
function allowedModule(entries: readonly PaletteEntry[], label: (entry: PaletteEntry) => string) {
  const shapeFor = (entry: PaletteEntry, elementFactory: Factory, bpmnFactory: BpmnFactory): Shape => {
    const shape = elementFactory.createShape({ type: entry.bpmnType })
    if (entry.boundary) shape.businessObject.eventDefinitions = [bpmnFactory.create(BOUNDARY_DEFINITION[entry.boundary])]
    return shape
  }
  const TOOLS = new Set(['hand-tool', 'lasso-tool', 'space-tool', 'global-connect-tool', 'tool-separator'])
  const KEEP_PAD = /^(delete|connect|append\.text-annotation|lane-)/

  class Palette {
    static $inject = ['palette', 'create', 'elementFactory', 'bpmnFactory']
    private readonly create: { start: (event: unknown, shape: Shape) => void }
    private readonly elementFactory: Factory
    private readonly bpmnFactory: BpmnFactory
    constructor(palette: { registerProvider: (priority: number, provider: unknown) => void }, create: { start: (event: unknown, shape: Shape) => void }, elementFactory: Factory, bpmnFactory: BpmnFactory) {
      this.create = create
      this.elementFactory = elementFactory
      this.bpmnFactory = bpmnFactory
      // Lower than bpmn-js's own provider (1000): providers run highest first, and this one filters what the earlier ones added.
      palette.registerProvider(500, this)
    }
    getPaletteEntries() {
      return (defaults: Record<string, unknown>) => {
        // Keep the tools; drop every default `create.*`; add the allow-listed ones.
        const out: Record<string, unknown> = Object.fromEntries(Object.entries(defaults).filter(([key]) => TOOLS.has(key)))
        for (const entry of entries) {
          const start = (event: unknown) => this.create.start(event, shapeFor(entry, this.elementFactory, this.bpmnFactory))
          out[`create.${entry.id}`] = { group: entry.group, className: entry.icon, title: label(entry), action: { dragstart: start, click: start } }
        }
        return out
      }
    }
  }

  class ContextPad {
    static $inject = ['contextPad', 'autoPlace', 'create', 'elementFactory', 'bpmnFactory']
    private readonly autoPlace: { append: (source: Shape, shape: Shape) => void }
    private readonly create: { start: (event: unknown, shape: Shape, context?: unknown) => void }
    private readonly elementFactory: Factory
    private readonly bpmnFactory: BpmnFactory
    constructor(
      pad: { registerProvider: (priority: number, provider: unknown) => void },
      autoPlace: { append: (source: Shape, shape: Shape) => void },
      create: { start: (event: unknown, shape: Shape, context?: unknown) => void },
      elementFactory: Factory,
      bpmnFactory: BpmnFactory,
    ) {
      this.autoPlace = autoPlace
      this.create = create
      this.elementFactory = elementFactory
      this.bpmnFactory = bpmnFactory
      // Lower than bpmn-js's own provider (1000), so it filters what the earlier ones added.
      pad.registerProvider(500, this)
    }
    getContextPadEntries(element: Shape) {
      return (defaults: Record<string, unknown>) => {
        // Drop "replace" and the default "append" entries (they offer blocked elements); keep delete, connect and lanes.
        const out: Record<string, unknown> = Object.fromEntries(Object.entries(defaults).filter(([key]) => KEEP_PAD.test(key)))
        if (/Event$|Participant|Lane|Association|SequenceFlow|MessageFlow/.test(element.type) && !/StartEvent|BoundaryEvent|IntermediateCatchEvent/.test(element.type)) return out
        for (const entry of entries) {
          if (entry.boundary || entry.group === 'container' || entry.id === 'startEvent') continue
          const make = () => shapeFor(entry, this.elementFactory, this.bpmnFactory)
          out[`append.${entry.id}`] = {
            group: 'model',
            className: entry.icon,
            title: label(entry),
            action: { click: () => this.autoPlace.append(element, make()), dragstart: (event: unknown) => this.create.start(event, make(), { source: element }) },
          }
        }
        return out
      }
    }
  }

  return { __init__: ['allowedPalette', 'allowedContextPad'], allowedPalette: ['type', Palette], allowedContextPad: ['type', ContextPad] }
}

const DiagramCanvas = forwardRef<CanvasHandle, Props>(function DiagramCanvas({ xml, issues, allowed, readOnly, fill, onXml, onSelect, onReady }, ref) {
  const t = useT(APP_ID)
  const { moddleExtensions, elements } = useDependencies()
  const container = useRef<HTMLDivElement>(null)
  const modeler = useRef<Modeler | null>(null)
  const [live, setLive] = useState(false)
  const callbacks = useRef({ onXml, onSelect, onReady })
  callbacks.current = { onXml, onSelect, onReady }
  const labelRef = useRef((entry: PaletteEntry) => entry.label)
  labelRef.current = (entry) => t(entry.label)

  useImperativeHandle(ref, () => ({
    select: (id) => {
      const m = modeler.current
      const element = m?.get<Registry>('elementRegistry').get(id)
      if (m && element) m.get<{ select: (e: Shape) => void }>('selection').select(element)
    },
    add: (paletteId) => {
      const m = modeler.current
      const entry = paletteFor(allowed).find((e) => e.id === paletteId)
      if (!m || !entry) return
      const elementFactory = m.get<Factory>('elementFactory')
      const bpmnFactory = m.get<BpmnFactory>('bpmnFactory')
      const shape = elementFactory.createShape({ type: entry.bpmnType })
      if (entry.boundary) shape.businessObject.eventDefinitions = [bpmnFactory.create(BOUNDARY_DEFINITION[entry.boundary])]
      const selected = m.get<{ get: () => Shape[] }>('selection').get()[0]
      const canvas = m.get<{ viewbox: () => { x: number; y: number; width: number; height: number }; getRootElement: () => Shape }>('canvas')
      const modeling = m.get<{ createShape: (s: Shape, position: { x: number; y: number }, target: Shape, hints?: unknown) => Shape }>('modeling')
      let created: Shape
      if (entry.boundary && selected) {
        // A boundary is attached to the selected step.
        created = modeling.createShape(shape, { x: 0, y: 0 }, selected, { attach: true })
      } else if (selected && !entry.boundary && entry.group !== 'container' && entry.id !== 'startEvent' && !/Lane|Participant|SequenceFlow|MessageFlow/.test(selected.type)) {
        // Placed after the selected element and connected to it, as the context pad's append does.
        m.get<{ append: (source: Shape, shape: Shape) => void }>('autoPlace').append(selected, shape)
        created = shape
      } else {
        const box = canvas.viewbox()
        created = modeling.createShape(shape, { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) }, canvas.getRootElement())
      }
      m.get<{ select: (e: Shape) => void }>('selection').select(created)
    },
    update: (id, patch) => {
      const m = modeler.current
      const element = m?.get<Registry>('elementRegistry').get(id)
      if (!m || !element) return
      const definitions = m.get<{ getRootElement: () => { businessObject: { $parent?: unknown } } }>('canvas').getRootElement().businessObject.$parent
      const result = elements.patch(m.get('moddle'), element.businessObject, patch, definitions)
      const modeling = m.get<{ updateProperties: (e: Shape, p: Record<string, unknown>) => void; updateModdleProperties: (e: Shape, target: unknown, p: Record<string, unknown>) => void }>('modeling')
      // One command per edit, so one undo step and one change event.
      if (Object.keys(result.props).length > 0) modeling.updateProperties(element, result.props)
      const process = (element.businessObject as { processRef?: unknown }).processRef
      if (result.processProps && process) modeling.updateModdleProperties(element, process, result.processProps)
      callbacks.current.onSelect(elements.describe(element.businessObject))
    },
  }))

  useEffect(() => {
    // The test runner has no layout engine for SVG; the modeler is checked in the browser suite (build step 9).
    if (import.meta.env.RSTEST === 'true') return
    const host = container.current
    if (!host) return
    let disposed = false
    let importing = true
    void (async () => {
      try {
        await import('bpmn-js/dist/assets/diagram-js.css')
        await import('bpmn-js/dist/assets/bpmn-font/css/bpmn.css')
        await import('bpmn-js/dist/assets/bpmn-js.css')
        const { default: Modeler } = await import('bpmn-js/lib/Modeler')
        if (disposed) return
        const m = new (Modeler as unknown as new (options: Record<string, unknown>) => Modeler)({
          container: host,
          moddleExtensions,
          additionalModules: [allowedModule(paletteFor(allowed), (entry) => labelRef.current(entry))],
        })
        modeler.current = m
        m.on('selection.changed', (event) => {
          const first = (event as { newSelection?: Shape[] }).newSelection?.[0]
          callbacks.current.onSelect(first ? elements.describe(first.businessObject) : null)
        })
        m.on('commandStack.changed', () => {
          if (importing) return
          void m.saveXML({ format: true }).then((result) => result.xml && callbacks.current.onXml(result.xml))
          // An undo, a redo or a move can change what the selected element reads as (its lane, say): show it again.
          const selected = m.get<{ get: () => Shape[] }>('selection').get()[0]
          if (selected) callbacks.current.onSelect(elements.describe(selected.businessObject))
        })
        await m.importXML(xml)
        m.get<{ zoom: (mode: string) => void }>('canvas').zoom('fit-viewport')
        if (!disposed) {
          setLive(true)
          callbacks.current.onReady()
        }
      } catch (cause) {
        getLogger({ mfe: APP_ID }).warn('diagram could not be opened', { error: cause })
        if (!disposed) callbacks.current.onReady(cause instanceof Error ? cause.message : String(cause))
      } finally {
        importing = false
      }
    })()
    return () => {
      disposed = true
      modeler.current?.destroy()
      modeler.current = null
    }
    // The diagram is loaded once per mount; a reload remounts the canvas (the page changes its key).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // A badge on each element the validation names; whole-document issues have no element and show in the problems panel only.
  useEffect(() => {
    const m = modeler.current
    if (!live || !m) return
    const overlays = m.get<{ add: (id: string, type: string, o: unknown) => void; remove: (filter: { type: string }) => void }>('overlays')
    const registry = m.get<Registry>('elementRegistry')
    overlays.remove({ type: 'issue-badge' })
    const worst = new Map<string, BpmnIssue>()
    for (const issue of issues ?? []) {
      if (!issue.nodeId || !registry.get(issue.nodeId)) continue
      const seen = worst.get(issue.nodeId)
      if (!seen || (seen.severity === 'warning' && issue.severity === 'error')) worst.set(issue.nodeId, issue)
    }
    for (const [id, issue] of worst) {
      const badge = document.createElement('span')
      badge.textContent = '!'
      badge.title = issue.message
      badge.setAttribute('data-issue', issue.severity)
      badge.style.cssText = `display:inline-flex;width:18px;height:18px;align-items:center;justify-content:center;border-radius:9999px;font:600 12px sans-serif;color:#fff;background:${issue.severity === 'error' ? '#b91c1c' : '#b45309'}`
      overlays.add(id, 'issue-badge', { position: { top: -10, right: 10 }, html: badge })
    }
  }, [issues, live])

  return <div ref={container} role="group" aria-label={t('editor.canvas.label')} className={`${fill ? 'min-h-0 flex-1' : 'h-[62dvh] min-h-[420px]'} w-full overflow-hidden rounded-xl border border-aura-border bg-white ${readOnly ? 'pointer-events-none opacity-80' : ''}`} />
})

export default DiagramCanvas
