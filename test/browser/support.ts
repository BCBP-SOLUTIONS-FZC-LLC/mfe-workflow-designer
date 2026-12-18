// What every browser spec shares: the Definition Service answered by the screen tests' fake, the image's CSP applied to the
// document (read from nginx/document-headers.conf so it cannot drift), and a recorder of everything the browser itself reports
// as wrong (CSP violations, page errors, console errors, failed requests).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { createDefinitionServer, DIAGRAM, published, STARTER, wire, type WireWorkflow } from '../fixtures/definitionServer'

export { DIAGRAM, published, STARTER, wire }

const CSP = /add_header Content-Security-Policy "([^"]+)"/.exec(readFileSync(join(import.meta.dirname, '../../nginx/document-headers.conf'), 'utf8'))?.[1]
const TOKENS = join(import.meta.dirname, 'shell-tokens.css')
if (!CSP) throw new Error('nginx/document-headers.conf has no Content-Security-Policy')

export type Watch = { csp: string[]; errors: string[]; failed: string[] }

/** Collects what the browser reports as wrong; the specs assert it is empty. */
export async function watch(page: Page): Promise<Watch> {
  const seen: Watch = { csp: [], errors: [], failed: [] }
  await page.addInitScript(() => {
    ;(window as unknown as { __csp: string[] }).__csp = []
    document.addEventListener('securitypolicyviolation', (e) => (window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}`))
  })
  page.on('pageerror', (e) => seen.errors.push(String(e)))
  // The same WebKit behaviour as in `violations` below shows as a console error too: its text is the whole of it.
  const webkitSelect = /^Refused to apply a stylesheet because its hash, its nonce, or 'unsafe-inline' does not appear in the style-src directive/
  page.on('console', (m) => m.type() === 'error' && !(page.context().browser()?.browserType().name() === 'webkit' && webkitSelect.test(m.text())) && seen.errors.push(m.text()))
  page.on('requestfailed', (r) => seen.failed.push(r.url()))
  return seen
}

/**
 * What the browser refused under the CSP. One report is engine behaviour, not ours, and is left out: WebKit reports
 * `style-src-attr` when React's DOM code creates a `<select>` (the report's source is React's own chunk at the
 * `createElement('select')` call; nothing in this remote sets a style attribute, and Chromium reports nothing). Any other
 * report, or the same one from another chunk, still fails.
 */
export async function violations(page: Page): Promise<string[]> {
  const all = await page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? [])
  return all.filter((v) => !(page.context().browser()?.browserType().name() === 'webkit' && /^style-src-attr inline .*\/assets\/lib-react\.[a-z0-9]+\.js$/.test(v)))
}

/** Puts the Definition Service behind the page: every /api call is answered by the fake, and the document gets the CSP. */
export async function serve(page: Page, workflows: WireWorkflow[], starters?: Parameters<typeof createDefinitionServer>[1]) {
  const server = createDefinitionServer(workflows, starters)
  await page.route('**/api/**', async (route) => {
    const request = route.request()
    const response = await server.handle(request.url(), { method: request.method(), headers: request.headers(), ...(request.postData() ? { body: request.postData()! } : {}) })
    await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: Buffer.from(await response.arrayBuffer()) })
  })
  // The standalone page has no shell around it, so the shell's tokens are stood in by a same-origin stylesheet (the CSP allows 'self').
  await page.route('**/__shell-tokens.css', (route) => route.fulfill({ status: 200, contentType: 'text/css', body: readFileSync(TOKENS, 'utf8') }))
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const link = document.createElement('link')
      link.rel = 'stylesheet'
      link.href = '/__shell-tokens.css'
      document.head.appendChild(link)
    })
  })
  await page.route('**/*', async (route) => {
    if (route.request().resourceType() !== 'document') return route.fallback()
    const response = await route.fetch()
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': CSP! } })
  })
  return server
}

export const W = published(7, { name: 'Tender review', key: 'tender-review', active_version_number: 3, has_draft: true, description: 'Standard review' })

/** A diagram with a user task "Task_1" in no lane, and the marker the fake's validation turns into an error on it. */
export const WITH_TASK = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" xmlns:zeebe="http://camunda.org/schema/zeebe/1.0" id="D" targetNamespace="http://bpmn.io/schema/bpmn">
<!-- LANELESS -->
<bpmn:process id="P" isExecutable="true"><bpmn:startEvent id="Start_1" name="Start"><bpmn:outgoing>F1</bpmn:outgoing></bpmn:startEvent><bpmn:userTask id="Task_1" name="Review"><bpmn:incoming>F1</bpmn:incoming><bpmn:outgoing>F2</bpmn:outgoing></bpmn:userTask><bpmn:endEvent id="End_1" name="End"><bpmn:incoming>F2</bpmn:incoming></bpmn:endEvent><bpmn:sequenceFlow id="F1" sourceRef="Start_1" targetRef="Task_1"/><bpmn:sequenceFlow id="F2" sourceRef="Task_1" targetRef="End_1"/></bpmn:process>
<bpmndi:BPMNDiagram id="Dg"><bpmndi:BPMNPlane id="Pl" bpmnElement="P">
<bpmndi:BPMNShape id="Start_1_di" bpmnElement="Start_1"><dc:Bounds x="152" y="102" width="36" height="36"/></bpmndi:BPMNShape>
<bpmndi:BPMNShape id="Task_1_di" bpmnElement="Task_1"><dc:Bounds x="240" y="80" width="100" height="80"/></bpmndi:BPMNShape>
<bpmndi:BPMNShape id="End_1_di" bpmnElement="End_1"><dc:Bounds x="392" y="102" width="36" height="36"/></bpmndi:BPMNShape>
<bpmndi:BPMNEdge id="F1_di" bpmnElement="F1"><di:waypoint x="188" y="120"/><di:waypoint x="240" y="120"/></bpmndi:BPMNEdge>
<bpmndi:BPMNEdge id="F2_di" bpmnElement="F2"><di:waypoint x="340" y="120"/><di:waypoint x="392" y="120"/></bpmndi:BPMNEdge>
</bpmndi:BPMNPlane></bpmndi:BPMNDiagram></bpmn:definitions>`
