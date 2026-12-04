// The editor's engine (LLD §7.4 to §7.6): autosave with the draft's lock token, live validation, the two ways a save can
// conflict, publish with its answers, and discard. It owns no pixels: the canvas hands it XML, the page shows what it
// returns. Timings are exported so a test can shorten them; the figures here are the spec's.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { BpmnIssue, Version, VersionDiff } from '../../../domain/entities/definition'
import type { WorkflowProblem } from '../../../domain/entities/problem'
import { planConflict, publishEnabled } from '../../../domain/rules/definition'
import type { RecordVersion } from '../../../domain/value-objects/ids'
import { downloadText } from '../../../shared/download'
import { useDependencies } from '../../state/dependencies'
import { useIntent } from '../detail/queries'

export const editorDelays = { save: 2000, validate: 1500, busyRetry: 1500 }

export type SaveState = 'saved' | 'dirty' | 'saving' | 'failed' | 'conflict' | 'invalid' | 'blocked'

export type EditorHandlers = {
  onPublished: (result: { versionNumber: number }) => void
  onDiscarded: () => void
  /** The draft was published by someone else already (409 INVALID_VERSION_STATUS). */
  onVersionTaken: () => void
  /** Drop what is on screen and read the draft again. */
  onReload: () => void
}

export type EditorInput = {
  workflowId: string
  draft: Version
  name: string
  description: string
  activeVersionId: string | undefined
  /** The diagram cannot be read into the model without loss: never save it. */
  blocked: boolean
  fileName: string
  handlers: EditorHandlers
}

const NO_ANSWER: WorkflowProblem = { status: 0, code: '', message: '', fields: [], extras: {} }

export function useDraftEditor(input: EditorInput) {
  const { drafts, validation, versions, readProblem, isAbort, telemetry } = useDependencies()
  const intent = useIntent()
  const latest = useRef(input)
  useEffect(() => {
    latest.current = input
  })

  const xml = useRef(input.draft.bpmnXml)
  const savedXml = useRef(input.draft.bpmnXml)
  const meta = useRef({ name: input.name, description: input.description })
  const savedMeta = useRef({ name: input.name, description: input.description })
  const lock = useRef<RecordVersion>(input.draft.recordVersion)
  const inFlight = useRef<Promise<void> | null>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const busyRetries = useRef(0)
  const conflicted = useRef(false)
  /** Whether the last save went through: `flush` stops on a failure instead of trying again at once. */
  const outcome = useRef(true)

  const [saveState, setSaveState] = useState<SaveState>(input.blocked ? 'blocked' : 'saved')
  const saveStateRef = useRef(saveState)
  useEffect(() => {
    saveStateRef.current = saveState
  }, [saveState])
  const [saveError, setSaveError] = useState<WorkflowProblem | null>(null)
  const [conflict, setConflict] = useState<{ currentRecordVersion?: number } | null>(null)
  const [changes, setChanges] = useState(0)
  const [issues, setIssues] = useState<BpmnIssue[] | null>(null)
  const [publishIssues, setPublishIssues] = useState<BpmnIssue[]>([])
  const [validating, setValidating] = useState(false)
  const [validateFailed, setValidateFailed] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [publishError, setPublishError] = useState<WorkflowProblem | null>(null)
  const [divergence, setDivergence] = useState<{ diff: VersionDiff | null } | null>(null)

  const isDirty = () => xml.current !== savedXml.current || meta.current.name !== savedMeta.current.name || meta.current.description !== savedMeta.current.description

  // `schedule` and `save` call each other (a save that finds more to do schedules the next); this breaks the loop.
  const saveRef = useRef<() => Promise<void>>(() => Promise.resolve())
  const schedule = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => void saveRef.current(), editorDelays.save)
  }, [])

  const save = useCallback((): Promise<void> => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    if (inFlight.current) return inFlight.current
    if (latest.current.blocked || conflicted.current || !isDirty()) return Promise.resolve()
    const snapshot = { xml: xml.current, name: meta.current.name, description: meta.current.description }
    const edit = {
      ...(snapshot.xml !== savedXml.current ? { bpmnXml: snapshot.xml } : {}),
      ...(snapshot.name !== savedMeta.current.name ? { name: snapshot.name } : {}),
      ...(snapshot.description !== savedMeta.current.description ? { description: snapshot.description } : {}),
    }
    setSaveState('saving')
    const run = drafts
      .save(latest.current.workflowId, edit, lock.current)
      .then((result) => {
        lock.current = result.recordVersion
        savedXml.current = snapshot.xml
        savedMeta.current = { name: snapshot.name, description: snapshot.description }
        busyRetries.current = 0
        outcome.current = true
        setSaveError(null)
        if (isDirty()) {
          setSaveState('dirty')
          schedule()
        } else setSaveState('saved')
      })
      .catch((error: unknown) => {
        outcome.current = false
        if (isAbort(error)) return setSaveState('dirty')
        const problem = readProblem(error) ?? NO_ANSWER
        if (problem.code === 'DRAFT_CONCURRENCY') {
          const plan = planConflict(problem.extras)
          if (plan.kind === 'dialog') {
            // Someone else saved. Never overwrite silently: stop saving and ask.
            conflicted.current = true
            setConflict({ currentRecordVersion: plan.currentRecordVersion })
            return setSaveState('conflict')
          }
          // Another save of ours is still being applied: try once more after a moment.
          if (busyRetries.current < 1) {
            busyRetries.current += 1
            setSaveState('dirty')
            if (saveTimer.current) clearTimeout(saveTimer.current)
            saveTimer.current = setTimeout(() => void saveRef.current(), editorDelays.busyRetry)
            return
          }
        }
        setSaveError(problem)
        setSaveState(problem.code === 'INVALID_BPMN_XML' ? 'invalid' : 'failed')
      })
      .finally(() => {
        inFlight.current = null
      })
    inFlight.current = run
    return run
  }, [drafts, isAbort, readProblem, schedule])
  useEffect(() => {
    saveRef.current = save
  }, [save])

  // The canvas calls this with the whole diagram after each change.
  const onXml = useCallback(
    (next: string) => {
      if (next === xml.current) return
      xml.current = next
      setChanges((n) => n + 1)
      setPublishIssues([])
      if (latest.current.blocked || conflicted.current) return
      setSaveState('dirty')
      schedule()
    },
    [schedule],
  )

  const setMeta = useCallback(
    (next: { name?: string; description?: string }) => {
      meta.current = { ...meta.current, ...next }
      if (latest.current.blocked || conflicted.current) return
      setSaveState(isDirty() ? 'dirty' : 'saved')
      schedule()
    },
    [schedule],
  )

  const flush = useCallback(async () => {
    // Saves one after another until nothing is left to save or a save fails (a failure leaves the draft dirty).
    for (let round = 0; round < 5 && isDirty() && !conflicted.current && !latest.current.blocked; round += 1) {
      await save()
      if (!outcome.current) break
    }
  }, [save])

  // Live validation: the whole diagram, about 1.5 s after the last change; a newer call aborts the one in flight.
  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(
      () => {
        setValidating(true)
        validation
          .validate(xml.current, controller.signal)
          .then((result) => {
            setIssues(result.issues)
            setValidateFailed(false)
          })
          .catch((error: unknown) => {
            if (!isAbort(error)) setValidateFailed(true)
          })
          .finally(() => {
            if (!controller.signal.aborted) setValidating(false)
          })
      },
      changes === 0 ? 0 : editorDelays.validate,
    )
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [changes, validation, isAbort])

  // Leaving: try to save what is left, and warn on closing the tab while something is unsaved.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (saveStateRef.current === 'saved' || saveStateRef.current === 'blocked') return
      event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
      if (saveTimer.current) clearTimeout(saveTimer.current)
      void save()
    }
  }, [save])

  const publish = useCallback(
    async (force = false) => {
      setPublishError(null)
      setPublishIssues([])
      setPublishing(true)
      try {
        await flush()
        if (isDirty() || conflicted.current) {
          setPublishError({ ...NO_ANSWER, code: 'NOT_SAVED' })
          return
        }
        const result = await versions.publish(latest.current.workflowId, latest.current.draft.id, force ? { forcePublishStructural: true } : {}, intent.current())
        intent.renew()
        telemetry.done('publish')
        latest.current.handlers.onPublished(result)
      } catch (error) {
        telemetry.failed('publish', error)
        const problem = readProblem(error) ?? NO_ANSWER
        switch (problem.code) {
          case 'STRUCTURAL_DIVERGENCE': {
            const active = latest.current.activeVersionId
            const diff = active ? await versions.diff(latest.current.workflowId, active, latest.current.draft.id).catch(() => null) : null
            setDivergence({ diff })
            break
          }
          case 'BPMN_VALIDATION_FAILED':
          case 'ASSIGNEE_INELIGIBLE':
            setPublishIssues(problem.fields.map((f) => ({ nodeId: f.name, code: f.code ?? problem.code, severity: 'error' as const, message: f.reason })))
            setPublishError(problem)
            break
          case 'DRAFT_CONCURRENCY':
            conflicted.current = true
            setConflict({ ...(problem.extras.currentRecordVersion !== undefined ? { currentRecordVersion: problem.extras.currentRecordVersion } : {}) })
            setSaveState('conflict')
            break
          case 'INVALID_VERSION_STATUS':
            latest.current.handlers.onVersionTaken()
            break
          default:
            setPublishError(problem)
        }
      } finally {
        setPublishing(false)
      }
    },
    [flush, intent, readProblem, telemetry, versions],
  )

  const confirmDivergence = useCallback(() => {
    // A different body (force) is a different intent: a new Idempotency-Key.
    intent.renew()
    setDivergence(null)
    return publish(true)
  }, [intent, publish])

  const discard = useCallback(async () => {
    setPublishError(null)
    try {
      await drafts.discard(latest.current.workflowId)
      // Nothing left to save: the draft is gone.
      savedXml.current = xml.current
      savedMeta.current = { ...meta.current }
      telemetry.done('discard')
      latest.current.handlers.onDiscarded()
    } catch (error) {
      telemetry.failed('discard', error)
      setPublishError(readProblem(error) ?? NO_ANSWER)
    }
  }, [drafts, readProblem, telemetry])

  const downloadMine = useCallback(() => {
    downloadText(latest.current.fileName, xml.current)
    latest.current.handlers.onReload()
  }, [])

  const merged: BpmnIssue[] | null = issues === null ? (publishIssues.length > 0 ? publishIssues : null) : [...issues, ...publishIssues]
  return {
    saveState,
    saveError,
    conflict,
    issues: merged,
    validating,
    validateFailed,
    canPublish: !input.blocked && saveState !== 'conflict' && publishEnabled({ issues, savePending: saveState === 'dirty' || saveState === 'saving', validating }),
    publishing,
    publishError,
    divergence,
    cancelDivergence: () => setDivergence(null),
    onXml,
    setMeta,
    retry: () => void save(),
    publish: () => publish(false),
    confirmDivergence,
    discard,
    reloadTheirs: () => latest.current.handlers.onReload(),
    downloadMine,
    flush,
  }
}
