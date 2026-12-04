// The vendored Swagger files are what the contract tests trust: they must be exactly what PIN.json says, so a hand edit or
// a partial copy cannot make a wrong adapter pass. To follow a service, read the diff (`npm run contracts:check`), update
// the adapters and fixtures, then `npm run contracts:pin`.
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from '@rstest/core'
import { parse } from 'yaml'

const DIR = join(__dirname, 'swagger')
const pin = JSON.parse(readFileSync(join(DIR, 'PIN.json'), 'utf8')) as { pinnedOn: string; files: Record<string, string> }
const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex')

describe('pinned Swagger', () => {
  it('has exactly the five services this remote calls', () => {
    expect(Object.keys(pin.files).sort()).toEqual(['iam-catalog-admin.yaml', 'iam-org-membership.yaml', 'iam-user-profile.yaml', 'workflow-definition-service.yaml', 'workflow-execution-service.yaml'])
    expect(readdirSync(DIR).filter((f) => f.endsWith('.yaml')).sort()).toEqual(Object.keys(pin.files).sort())
  })

  it.each(Object.entries(pin.files))('%s matches its pinned SHA-256', (file, expected) => {
    expect(sha(join(DIR, file))).toBe(expected)
  })

  it('records when it was pinned', () => {
    expect(pin.pinnedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('keeps docs/definition-service/openapi.yaml byte-identical to the pinned Definition file (LLD §2.3)', () => {
    expect(sha(resolve(__dirname, '../../docs/definition-service/openapi.yaml'))).toBe(pin.files['workflow-definition-service.yaml'])
  })
})

describe('known features of the Definition Swagger the adapters rely on (a failure here means the service changed: update the adapters and these notes)', () => {
  type Op = { operationId: string; requestBody?: { content: { 'application/json': { schema: { properties?: Record<string, unknown> } } } }; responses: Record<string, { content?: { 'application/json': { schema: { properties?: Record<string, unknown> } } } }> }
  const doc = parse(readFileSync(join(DIR, 'workflow-definition-service.yaml'), 'utf8')) as { paths: Record<string, Record<string, Op>> }
  const ops = Object.values(doc.paths).flatMap((item) => Object.values(item)).filter((o): o is Op => typeof o === 'object' && o !== null && 'operationId' in o)
  const op = (id: string) => ops.find((o) => o.operationId === id)!

  it('the credential answer carries a secret path, which the adapter drops', () => {
    expect(Object.keys(op('writeConnectorCredential').responses['201']!.content!['application/json'].schema.properties!)).toEqual(['secret_path'])
  })
})
