#!/usr/bin/env node
// Seeds the local Definition Service (docker-compose.yml, gateway on :8090) with sample workflows, starters and
// modules, through its real API, so the screens have something to show. Safe to run again: a workflow, module or starter
// that already exists (same key or name) is skipped. Local only: it sends the dev gateway headers that web-shell's dev
// server sends (config/dev-platform.mjs), so never point it at a shared environment.
//
//   npm run seed:definition                       # http://127.0.0.1:8090
//   DEFINITION_URL=http://127.0.0.1:8190 npm run seed:definition
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const base = (process.env.DEFINITION_URL ?? 'http://127.0.0.1:8090').replace(/\/$/, '')
if (!/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(base) && process.env.SEED_ALLOW_REMOTE !== '1') {
  console.error(`seed: ${base} is not a local address. This script sends dev identity headers; set SEED_ALLOW_REMOTE=1 only if you mean it.`)
  process.exit(1)
}
const identity = {
  'x-tenant-id': process.env.DEV_DEFINITION_TENANT_ID ?? '7ca648b2-b432-4744-884c-35fd556a310c',
  'x-user-id': process.env.DEV_DEFINITION_USER_ID ?? '4da18bde-7244-47ac-986c-665cd42caaaa',
  'x-tenant-roles': process.env.DEV_DEFINITION_ROLES ?? 'tenant_admin',
  'x-plan': process.env.DEV_DEFINITION_PLAN ?? 'pro',
}

async function call(method, path, body) {
  const res = await fetch(`${base}/api/v1${path}`, {
    method,
    headers: { ...identity, accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}), ...(method === 'POST' ? { 'idempotency-key': randomUUID() } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  const text = await res.text()
  const json = text ? JSON.parse(text) : null
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${json?.code ?? ''} ${json?.detail ?? text.slice(0, 200)}`)
  return json
}

const escape = (v) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const processId = (key) => `Process_${key.replace(/[^A-Za-z0-9_]+/g, '_')}`

/** A start and an end event: the smallest diagram the service accepts (same shape as the studio's blank canvas). */
function blank(name, key) {
  const id = processId(key)
  return `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" xmlns:zeebe="http://camunda.org/schema/zeebe/1.0" id="Definitions_1" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="${id}" name="${escape(name)}" isExecutable="true">
    <bpmn:startEvent id="Start_1" name="Start"><bpmn:outgoing>Flow_1</bpmn:outgoing></bpmn:startEvent>
    <bpmn:endEvent id="End_1" name="End"><bpmn:incoming>Flow_1</bpmn:incoming></bpmn:endEvent>
    <bpmn:sequenceFlow id="Flow_1" sourceRef="Start_1" targetRef="End_1" />
  </bpmn:process>
  <bpmndi:BPMNDiagram id="Diagram_1"><bpmndi:BPMNPlane id="Plane_1" bpmnElement="${id}">
    <bpmndi:BPMNShape id="Start_1_di" bpmnElement="Start_1"><dc:Bounds x="152" y="102" width="36" height="36" /></bpmndi:BPMNShape>
    <bpmndi:BPMNShape id="End_1_di" bpmnElement="End_1"><dc:Bounds x="272" y="102" width="36" height="36" /></bpmndi:BPMNShape>
    <bpmndi:BPMNEdge id="Flow_1_di" bpmnElement="Flow_1"><di:waypoint x="188" y="120" /><di:waypoint x="272" y="120" /></bpmndi:BPMNEdge>
  </bpmndi:BPMNPlane></bpmndi:BPMNDiagram>
</bpmn:definitions>
`
}

const WORKFLOWS = [
  { key: 'vendor-review', name: 'Vendor review', description: 'Annual review of an approved supplier.', publish: true },
  { key: 'onboarding-approval', name: 'Onboarding approval', description: 'Sign-off before a new supplier is added.', publish: false },
  { key: 'contract-renewal', name: 'Contract renewal', description: 'Renewal checks 60 days before expiry.', publish: true },
]
const STARTERS = [
  { name: 'Simple approval', description: 'One start, one end: add your own steps.', category: 'approvals' },
  { name: 'Document check', description: 'A starting point for review flows.', category: 'review' },
]
const MODULES = [{ name: 'Credit check', description: 'Reusable credit check sub-process.', publish: true }]

const log = (what, detail = '') => console.log(`  ${what.padEnd(9)} ${detail}`)

async function existing(path, listKey) {
  const out = []
  for (let page = 1; ; page += 1) {
    const res = await call('GET', `${path}${path.includes('?') ? '&' : '?'}page=${page}&limit=100`)
    const items = res?.[listKey] ?? []
    out.push(...items)
    if (items.length < 100) return out
  }
}

async function publishDraft(workflowId, versionId) {
  await call('POST', `/workflows/${workflowId}/versions/${versionId}/publish`, {})
}

async function main() {
  console.log(`Seeding ${base}`)
  await call('GET', '/workflows?limit=1').catch((e) => {
    throw new Error(`the Definition Service does not answer at ${base} (docker compose up -d first): ${e.message}`)
  })

  console.log('Workflows')
  const have = new Set((await existing('/workflows', 'workflows')).map((w) => w.key))
  const reference = fileURLToPath(new URL('../docs/definition-service/reference.bpmn', import.meta.url))
  const all = [{ key: 'purchase-request', name: 'Purchase request', description: 'The reference diagram from the service docs.', publish: true, xml: readFileSync(reference, 'utf8') }, ...WORKFLOWS]
  for (const w of all) {
    if (have.has(w.key)) {
      log('skipped', w.key)
      continue
    }
    try {
      const created = await call('POST', '/workflows', { key: w.key, name: w.name, description: w.description, bpmn_xml: w.xml ?? blank(w.name, w.key) })
      const id = created.workflow_id ?? created.id
      const versionId = created.version_id
      if (w.publish && id && versionId) await publishDraft(id, versionId)
      log(w.publish ? 'published' : 'created', w.key)
    } catch (e) {
      log('FAILED', `${w.key}: ${e.message}`)
    }
  }

  console.log('Starters')
  const haveStarters = new Set((await existing('/starters', 'starters')).map((s) => s.name))
  for (const s of STARTERS) {
    if (haveStarters.has(s.name)) {
      log('skipped', s.name)
      continue
    }
    try {
      await call('POST', '/starters', { name: s.name, description: s.description, category: s.category, bpmn_xml: blank(s.name, s.name.toLowerCase().replace(/\s+/g, '_')) })
      log('created', s.name)
    } catch (e) {
      log('FAILED', `${s.name}: ${e.message}`)
    }
  }

  console.log('Modules')
  const haveModules = new Set((await existing('/modules', 'modules')).map((m) => m.name))
  for (const m of MODULES) {
    if (haveModules.has(m.name)) {
      log('skipped', m.name)
      continue
    }
    try {
      const created = await call('POST', '/modules', { name: m.name, description: m.description, bpmn_xml: blank(m.name, m.name.toLowerCase().replace(/\s+/g, '_')) })
      const id = created.module_id ?? created.id
      const versionId = created.version_id
      if (m.publish && id && versionId) await call('POST', `/modules/${id}/versions/${versionId}/publish`, {})
      log(m.publish ? 'published' : 'created', m.name)
    } catch (e) {
      log('FAILED', `${m.name}: ${e.message}`)
    }
  }
}

main().catch((e) => {
  console.error(`seed: ${e.message}`)
  process.exit(1)
})
