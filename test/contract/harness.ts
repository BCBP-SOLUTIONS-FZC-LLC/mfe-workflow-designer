// Contract harness: runs an adapter through the real SDK ApiClient with a stubbed fetch, then checks what it sent and
// what it was given against the vendored Swagger files (test/contract/swagger, pinned by SHA-256 in PIN.json): the
// operation exists for the method and path, every query name and the body are declared, the body validates and has no
// field the schema does not know, and the answer a fixture stands in for validates against the status' schema.
// The Workflow files are OpenAPI 3; the IAM files are Swagger 2. Both are read here.
import { createApiClient } from '@bcbp-solutions-fzc-llc/frontend-sdk/http'
import Ajv, { type ValidateFunction } from 'ajv'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { rs } from '@rstest/core'
import { parse } from 'yaml'

const DIR = join(__dirname, 'swagger')

type Schema = Record<string, unknown>
interface Parameter {
  $ref?: string
  in: string
  name: string
  required?: boolean
  schema?: Schema
}
interface Operation {
  parameters?: Parameter[]
  requestBody?: { required?: boolean; content?: Record<string, { schema?: Schema }> }
  responses?: Record<string, { schema?: Schema; content?: Record<string, { schema?: Schema }> }>
}
interface Doc {
  openapi?: string
  basePath?: string
  paths: Record<string, Record<string, Operation>>
  definitions?: Record<string, Schema>
  components?: { schemas?: Record<string, Schema>; parameters?: Record<string, Parameter> }
}

export const SERVICES = ['definition', 'execution', 'org-membership', 'catalog-admin', 'user-profile'] as const
export type Service = (typeof SERVICES)[number]

const FILE: Record<Service, string> = {
  definition: 'workflow-definition-service.yaml',
  execution: 'workflow-execution-service.yaml',
  'org-membership': 'iam-org-membership.yaml',
  'catalog-admin': 'iam-catalog-admin.yaml',
  'user-profile': 'iam-user-profile.yaml',
}

const docs = new Map<Service, Doc>(SERVICES.map((s) => [s, parse(readFileSync(join(DIR, FILE[s]), 'utf8')) as Doc]))
const REF_ROOT: Record<'v2' | 'v3', string> = { v2: '#/definitions/', v3: '#/components/schemas/' }
const isV3 = (doc: Doc) => doc.openapi !== undefined

const METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const

interface Indexed {
  service: Service
  path: string
  full: string
  method: string
  op: Operation
  regex: RegExp
}

const index: Indexed[] = []
for (const [service, doc] of docs) {
  const base = doc.basePath && doc.basePath !== '/' ? doc.basePath.replace(/\/$/, '') : ''
  for (const [path, item] of Object.entries(doc.paths)) {
    for (const method of METHODS) {
      const op = item[method]
      if (!op) continue
      const full = `${base}${path}`
      const regex = new RegExp(`^${full.split(/(\{[^}]+\})/).map((p) => (p.startsWith('{') ? '[^/]+' : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('')}$`)
      index.push({ service, path, full, method: method.toUpperCase(), op, regex })
    }
  }
}

/** The operation a concrete call matches, preferring the path with the most literal segments. */
export function findOperation(method: string, pathname: string): Indexed {
  const hits = index.filter((o) => o.method === method && o.regex.test(pathname))
  if (hits.length === 0) throw new Error(`no Swagger operation for ${method} ${pathname}`)
  hits.sort((a, b) => b.full.replace(/\{[^}]+\}/g, '').length - a.full.replace(/\{[^}]+\}/g, '').length)
  return hits[0]!
}

const ajv = new Ajv({ strict: false, allErrors: true, validateFormats: false })
const validators = new Map<string, ValidateFunction>()

/** Ajv wants `type` beside `nullable`; a schema that has none (a `$ref` or `allOf`) becomes "this, or null". */
function nullables<T>(node: T): T {
  if (Array.isArray(node)) return node.map(nullables) as T
  if (node === null || typeof node !== 'object') return node
  const o = node as Record<string, unknown>
  const copy = Object.fromEntries(Object.entries(o).map(([k, v]) => [k, nullables(v)]))
  if (copy['nullable'] === true && copy['type'] === undefined) {
    const { nullable: _n, ...rest } = copy
    void _n
    return { anyOf: [rest, { type: 'null' }] } as T
  }
  return copy as T
}

function named(doc: Doc): Record<string, Schema> {
  return (isV3(doc) ? doc.components?.schemas : doc.definitions) ?? {}
}

function resolve(doc: Doc, schema: Schema | undefined): Schema | undefined {
  const ref = schema?.['$ref']
  if (typeof ref === 'string') return resolve(doc, named(doc)[ref.replace(REF_ROOT[isV3(doc) ? 'v3' : 'v2'], '')])
  return schema
}

function validator(service: Service, schema: Schema): ValidateFunction {
  const key = `${service}:${JSON.stringify(schema)}`
  let v = validators.get(key)
  if (!v) {
    const doc = docs.get(service)!
    v = ajv.compile(isV3(doc) ? nullables({ ...schema, components: { schemas: doc.components?.schemas } }) : { ...schema, definitions: doc.definitions })
    validators.set(key, v)
  }
  return v
}

/** Keys in `value` the schema does not declare (an object with `properties` and no `additionalProperties`). */
function unknownKeys(doc: Doc, schema: Schema | undefined, value: unknown, path: string): string[] {
  const s = resolve(doc, schema)
  if (!s || value === null || typeof value !== 'object') return []
  if (Array.isArray(value)) return value.flatMap((v, i) => unknownKeys(doc, s['items'] as Schema | undefined, v, `${path}[${i}]`))
  const all = s['allOf'] as Schema[] | undefined
  if (all) return all.flatMap((part) => unknownKeys(doc, part, value, path)).filter((k) => !all.some((part) => declares(doc, part, k.split('.').pop()!)))
  const props = s['properties'] as Record<string, Schema> | undefined
  if (!props) return []
  const open = s['additionalProperties'] !== undefined && s['additionalProperties'] !== false
  return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => (k in props ? unknownKeys(doc, props[k], v, `${path}.${k}`) : open ? [] : [`${path}.${k}`]))
}

function declares(doc: Doc, schema: Schema, key: string): boolean {
  const s = resolve(doc, schema)
  return !!s && !!(s['properties'] as Record<string, unknown> | undefined) && key in (s['properties'] as Record<string, unknown>)
}

export interface Captured {
  method: string
  /** The path as the server would route it: percent-decoded, with the `/api` prefix. */
  pathname: string
  rawPath: string
  query: [string, string][]
  headers: Record<string, string>
  body: unknown
}

function problems(service: Service, schema: Schema | undefined, value: unknown, what: string): string[] {
  const doc = docs.get(service)!
  const s = resolve(doc, schema)
  if (!s) return []
  const validate = validator(service, schema!)
  const out: string[] = []
  if (!validate(value)) out.push(...(validate.errors ?? []).map((e) => `${what}${e.instancePath} ${e.message}`))
  out.push(...unknownKeys(doc, schema, value, what).map((k) => `${k} is not in the Swagger`))
  return out
}

function params(doc: Doc, op: Operation): Parameter[] {
  return (op.parameters ?? []).map((p) => (p.$ref ? doc.components?.parameters?.[p.$ref.split('/').pop()!] ?? p : p))
}

export interface Conformance {
  service: Service
  swaggerPath: string
  problems: string[]
}

const jsonSchema = (content?: Record<string, { schema?: Schema }>): Schema | undefined => (content ? (content['application/json'] ?? Object.values(content)[0])?.schema : undefined)

/** Whether a captured call, and the answer it was given, conform to the Swagger. */
export function conformance(call: Captured, answer: { status: number; body?: unknown }): Conformance {
  const hit = findOperation(call.method, call.pathname)
  const doc = docs.get(hit.service)!
  const declared = params(doc, hit.op)
  const out: string[] = []

  const declaredQuery = new Set(declared.filter((p) => p.in === 'query').map((p) => p.name))
  for (const [name] of call.query) if (!declaredQuery.has(name)) out.push(`query ${name} is not declared by ${hit.method} ${hit.path}`)

  const declaredHeaders = new Set(declared.filter((p) => p.in === 'header').map((p) => p.name.toLowerCase()))
  // The SDK puts an Idempotency-Key on every POST (a new one when the caller gave none); that is not a contract error.
  for (const name of Object.keys(call.headers)) if (!declaredHeaders.has(name) && !(name === 'idempotency-key' && hit.method === 'POST')) out.push(`header ${name} is not declared by ${hit.method} ${hit.path}`)

  const bodySchema = isV3(doc) ? jsonSchema(hit.op.requestBody?.content) : declared.find((p) => p.in === 'body')?.schema
  const bodyRequired = isV3(doc) ? hit.op.requestBody?.required : declared.find((p) => p.in === 'body')?.required
  if (bodySchema) {
    if (call.body === undefined) {
      if (bodyRequired) out.push(`${hit.method} ${hit.path} needs a body`)
    } else out.push(...problems(hit.service, bodySchema, call.body, 'request'))
  } else if (call.body !== undefined) out.push(`${hit.method} ${hit.path} takes no body`)

  const response = hit.op.responses?.[String(answer.status)]
  if (!response) out.push(`${hit.method} ${hit.path} declares no ${answer.status} answer`)
  else {
    const schema = isV3(doc) ? jsonSchema(response.content) : response.schema
    if (schema && answer.body !== undefined) out.push(...problems(hit.service, schema, answer.body, `answer ${answer.status}`))
    else if (schema && answer.status !== 204) out.push(`${answer.status} should carry a body`)
  }
  return { service: hit.service, swaggerPath: hit.path, problems: out }
}

/** Replaces fetch: records each request and answers with what `reply` queued. A string body is sent as XML. */
export function stubServer() {
  const calls: Captured[] = []
  const answers: { status: number; body?: unknown }[] = []
  rs.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(input instanceof Request ? input : new URL(String(input), 'http://localhost/'), init)
    const url = new URL(req.url)
    const text = await req.text()
    // The SDK passes its headers in `init`; a Request rebuilt from them in this environment can drop them.
    const headers = new Headers(input instanceof Request ? input.headers : init?.headers)
    const sent: Record<string, string> = {}
    for (const name of ['if-match', 'idempotency-key']) {
      const v = headers.get(name)
      if (v !== null) sent[name] = v
    }
    calls.push({ method: req.method, pathname: decodeURIComponent(url.pathname), rawPath: url.pathname, query: [...url.searchParams.entries()], headers: sent, body: text ? JSON.parse(text) : undefined })
    const a = answers.shift() ?? { status: 200, body: {} }
    if (a.status === 204 || a.body === undefined) return new Response(null, { status: a.status })
    if (typeof a.body === 'string') return new Response(a.body, { status: a.status, headers: { 'content-type': 'application/xml' } })
    return new Response(JSON.stringify(a.body), { status: a.status, headers: { 'content-type': a.status >= 400 ? 'application/problem+json' : 'application/json' } })
  })
  return {
    calls,
    /** Queues the answer to the next request. */
    reply(status: number, body?: unknown) {
      answers.push({ status, ...(body !== undefined ? { body } : {}) })
    },
  }
}

export const client = () => createApiClient({ mfe: 'workflows' })
export const TENANT = '6f1c2a9e-3b4d-4e5f-8a7b-9c0d1e2f3a4b'

/** Whether a problem body validates against the Definition service's `ProblemDetails`. */
export function problemProblems(body: Record<string, unknown>): string[] {
  return problems('definition', { $ref: '#/components/schemas/ProblemDetails' }, body, 'problem')
}
