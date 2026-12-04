// Workflow studio metrics, per the Enterprise Platform Observability Standard, through the SDK's
// /metrics (never a meter of our own). These are Tier 3 and service-specific: no platform_* or
// workflow_* (domain) metric in the registry describes a workflow publish, export, or library change,
// and services must not invent shared ones. The SDK names the scope: inside web-shell the domain is
// this remote's manifest ownerDomain ('workflow') and the service is its name ('workflows'), so the
// prefix is workflow_workflows_. It injects domain, service and environment on every point, checks
// suffixes, prohibited labels and the label cap, and the shell exports (consent-gated, OTLP).
//
// Every label has a closed value set here, enforced by the type of recordMetric's labels at compile
// time. At run time the SDK validates each point itself (declared labels, registry vocabularies such
// as outcome, non-negative values, the per-label value cap) and drops what fails: this module does
// not repeat those checks. test/unit/metrics/metrics.test.tsx checks these definitions against the
// SDK's rules and docs/observability/metrics.md, so the inventory cannot drift from the code.
import { getServiceMeter, type Counter, type Histogram } from '@bcbp-solutions-fzc-llc/frontend-sdk/metrics'
import { getLogger } from '@bcbp-solutions-fzc-llc/frontend-sdk/logging'
import { WORKFLOW_ACTIONS, type WorkflowAction, type WorkflowOutcome } from '../../domain/vocabulary'
import { APP_ID } from '../../shared/constants/app'

export const METRIC_PREFIX = 'workflow_workflows_'

export { WORKFLOW_ACTIONS }
export type { WorkflowAction, WorkflowOutcome }

type Definition = {
  readonly name: string
  readonly type: 'counter' | 'histogram'
  readonly help: string
  /** Label name → its closed set of values (bounded cardinality). */
  readonly labels: Readonly<Record<string, readonly string[]>>
}

export const METRICS = {
  actions: {
    name: 'workflow_workflows_actions_total',
    type: 'counter',
    help: 'Workflow studio actions the user finished, by action and outcome. success means the Definition Service accepted the change. failure means it refused the change for a reason (a rule, a conflict, a limit or a missing permission: a 4xx answer). error means it did not answer or faulted (a 5xx answer or no response). Autosave, live validation and typing are not counted.',
    labels: { action: WORKFLOW_ACTIONS, outcome: ['success', 'failure', 'error'] as const },
  },
} as const satisfies Record<string, Definition>

type Metrics = typeof METRICS
type Labels<K extends keyof Metrics> = { [L in keyof Metrics[K]['labels']]: Metrics[K]['labels'][L] extends readonly (infer V)[] ? V : never }

let warned = false

/**
 * The instrument for `def`, or undefined. Made on each use, not at import: the SDK defines an
 * instrument as soon as the page has an identity and needs this remote in the manifest for its
 * domain, which inside web-shell is true before ./App loads. The SDK keeps one instrument per name,
 * so a repeat call returns the same one. Standalone, with no manifest, it fails: that is logged once
 * and nothing is recorded (the standalone page exports no metrics anyway).
 */
function instrument(def: Definition): Counter | Histogram | undefined {
  try {
    const meter = getServiceMeter({ mfe: APP_ID })
    const labels = Object.keys(def.labels)
    return def.type === 'counter' ? meter.counter(def.name, def.help, labels) : meter.histogram(def.name, def.help, labels)
  } catch (error) {
    if (!warned) getLogger({ mfe: APP_ID }).warn('workflows metrics unavailable', { error, metric: def.name })
    warned = true
    return undefined
  }
}

/** Records one point of metric `key`; `labels` is typed to the metric's closed value sets. */
export function recordMetric<K extends keyof Metrics>(key: K, value: number, labels: Labels<K>): void {
  const def: Definition = METRICS[key]
  const inst = instrument(def)
  if (!inst) return
  if (def.type === 'counter') (inst as Counter).add(value, labels as Record<string, string>)
  else (inst as Histogram).record(value, labels as Record<string, string>)
}

/** One finished studio action, with how the Definition Service answered. Never a secret, an ID or a key: only these two labels. */
export function recordWorkflowAction(action: WorkflowAction, outcome: WorkflowOutcome): void {
  recordMetric('actions', 1, { action, outcome })
}
