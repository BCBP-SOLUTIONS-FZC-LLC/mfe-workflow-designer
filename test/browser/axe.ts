// axe-core in the page, limited to WCAG 2.1 A and AA plus best practice (the constitution's accessibility standard).
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'

const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')

export type Violation = { id: string; impact: string | null; help: string; targets: string[] }

/**
 * WCAG 2.1 A/AA violations on the page as it is now, one entry per rule with the failing nodes. The modeler's own SVG
 * internals (`.djs-container`) are not ours to fix: its text alternative is the Nodes view and its keyboard path is the
 * "Add an element" bar, both checked by the specs; the wrapper around it is checked like everything else.
 */
export async function wcagViolations(page: Page): Promise<Violation[]> {
  // Evaluated through the protocol, not as a script tag: the page's CSP (script-src 'self') rightly refuses an inline script.
  await page.evaluate(`${axeSource}\n;undefined`)
  return page.evaluate(async () => {
    type Result = { violations: { id: string; impact: string | null; help: string; nodes: { target: string[] }[] }[] }
    const axe = (window as unknown as { axe: { run: (ctx: unknown, o: unknown) => Promise<Result> } }).axe
    const result = await axe.run(
      { exclude: [['.djs-container']] },
      { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] } },
    )
    return result.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, targets: v.nodes.map((n) => n.target.join(' ')) }))
  })
}
