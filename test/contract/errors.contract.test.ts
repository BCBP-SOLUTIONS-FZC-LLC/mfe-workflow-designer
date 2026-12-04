// Failed calls (LLD §11, spec §9.2): the problem adapter reads what the Definition Service sends today and what the
// planned error-format release will send, the fixtures are valid ProblemDetails, and the retry rules hold (retry only
// 429, 502, 503 and 504, keyed or read-only calls, with the same Idempotency-Key; never a 409 or 422).
import { createTestPlatform } from '@bcbp-solutions-fzc-llc/frontend-sdk/testing'
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core'
import { createDraftAdapter, createValidationAdapter, createVersionAdapter, createWorkflowAdapter, createModuleAdapter } from '../../src/infrastructure/api/definitionAdapters'
import { isAbort, isNoAnswer, readProblem } from '../../src/infrastructure/api/problem'
import { planConflict } from '../../src/domain/rules/definition'
import { parseIdempotencyKey, parseRecordVersion, type IdempotencyKey, type RecordVersion } from '../../src/domain/value-objects/ids'
import { client, problemProblems, stubServer } from './harness'
import * as f from './fixtures'

const key = parseIdempotencyKey('0b6f1c2a-9e3b-4d5e-8f7a-1b2c3d4e5f60') as IdempotencyKey
const rv = parseRecordVersion(3) as RecordVersion

const base = { type: 'https://errors.company.com/definition/x', title: 'Conflict', instance: '/api/v1/workflows/x', trace_id: 'trace-1', request_id: 'req-1' }
const problem = (status: number, code: string, extra: Record<string, unknown> = {}) => ({ ...base, status, detail: `${code} detail`, code, ...extra })

beforeEach(() => {
  createTestPlatform()
})
afterEach(() => {
  rs.unstubAllGlobals()
})

async function failure(run: () => Promise<unknown>) {
  try {
    await run()
  } catch (error) {
    return error
  }
  throw new Error('the call should have failed')
}

describe('the Workflow problem adapter', () => {
  it('reads DRAFT_CONCURRENCY with the current lock token as a conflict dialog', async () => {
    const server = stubServer()
    const body = problem(409, 'DRAFT_CONCURRENCY', { current_record_version: 7 })
    expect(problemProblems(body)).toEqual([])
    server.reply(409, body)
    const p = readProblem(await failure(() => createDraftAdapter(client()).save(f.WF, { bpmnXml: f.XML }, rv)))
    expect(p).toMatchObject({ status: 409, code: 'DRAFT_CONCURRENCY', traceId: 'trace-1', extras: { currentRecordVersion: 7 } })
    expect(planConflict(p!.extras)).toEqual({ kind: 'dialog', currentRecordVersion: 7 })
  })

  it('reads DRAFT_CONCURRENCY without it as "retry once"', async () => {
    const server = stubServer()
    server.reply(409, problem(409, 'DRAFT_CONCURRENCY'))
    const p = readProblem(await failure(() => createDraftAdapter(client()).save(f.WF, { bpmnXml: f.XML }, rv)))
    expect(planConflict(p!.extras)).toEqual({ kind: 'retry-once' })
  })

  it('reads BPMN_VALIDATION_FAILED into one field per element, with the issue code', async () => {
    const server = stubServer()
    const body = problem(422, 'BPMN_VALIDATION_FAILED', { invalid_params: [{ name: 'Lane_1', reason: 'lane has no department', code: 'MISSING_DEPT_ID' }, { name: 'Task_2', reason: 'no default person' }] })
    expect(problemProblems(body)).toEqual([])
    server.reply(422, body)
    const p = readProblem(await failure(() => versions().publish(f.WF, f.V2, {}, key)))
    expect(p?.fields).toEqual([{ name: 'Lane_1', reason: 'lane has no department', code: 'MISSING_DEPT_ID' }, { name: 'Task_2', reason: 'no default person' }])
    expect(server.calls).toHaveLength(1)
  })

  it('reads PLAN_QUOTA_EXCEEDED with its plan, limit and count', async () => {
    const server = stubServer()
    const body = problem(403, 'PLAN_QUOTA_EXCEEDED', { plan_code: 'starter', limit: 5, current_count: 5 })
    expect(problemProblems(body)).toEqual([])
    server.reply(403, body)
    const p = readProblem(await failure(() => createWorkflowAdapter(client()).create({ key: 'k', name: 'n', bpmnXml: f.XML }, key)))
    expect(p?.extras).toEqual({ planCode: 'starter', limit: 5, currentCount: 5 })
  })

  it('reads MODULE_IN_USE with the workflows that use it', async () => {
    const server = stubServer()
    const body = problem(409, 'MODULE_IN_USE', { uses: [{ workflow_id: f.WF, workflow_key: 'tender-review', status: 'PUBLISHED', version_number: 3 }, { workflow_id: f.V1, workflow_key: 'drafty', status: 'DRAFT' }] })
    expect(problemProblems(body)).toEqual([])
    server.reply(409, body)
    const p = readProblem(await failure(() => createModuleAdapter(client()).archive(f.M1)))
    expect(p?.extras.uses).toEqual([{ workflowId: f.WF, workflowKey: 'tender-review', status: 'PUBLISHED', versionNumber: 3 }, { workflowId: f.V1, workflowKey: 'drafty', status: 'DRAFT' }])
  })

  it('reads the platform names the planned release will send (errorCode, validationErrors, traceId)', async () => {
    const server = stubServer()
    server.reply(422, { type: base.type, title: 'Unprocessable', status: 422, detail: 'bad', errorCode: 'BPMN_VALIDATION_FAILED', traceId: 'trace-9', validationErrors: [{ field: 'Lane_1', message: 'no department', code: 'MISSING_DEPT_ID' }] })
    const p = readProblem(await failure(() => versions().publish(f.WF, f.V2, {}, key)))
    expect(p).toMatchObject({ status: 422, code: 'BPMN_VALIDATION_FAILED', traceId: 'trace-9', fields: [{ name: 'Lane_1', reason: 'no department', code: 'MISSING_DEPT_ID' }] })
  })

  it('reads a bare 503 as a problem with no code: nothing changed, show it as such', async () => {
    const server = stubServer()
    server.reply(503, { error: 'upstream unavailable', status: 503 })
    server.reply(503, { error: 'upstream unavailable', status: 503 })
    server.reply(503, { error: 'upstream unavailable', status: 503 })
    const p = readProblem(await failure(() => workflows().get(f.WF)))
    expect(p).toMatchObject({ status: 503, code: '' })
  })

  it('returns null for what is not an answer from the service, and tells a network failure from an abort', async () => {
    expect(readProblem(new Error('boom'))).toBeNull()
    rs.stubGlobal('fetch', async () => {
      throw new TypeError('failed to fetch')
    })
    const error = await failure(() => createValidationAdapter(client()).validate(f.XML))
    expect(isNoAnswer(error)).toBe(true)
    expect(isAbort(error)).toBe(false)
    expect(readProblem(error)).toBeNull()

    const controller = new AbortController()
    controller.abort()
    stubServer()
    const aborted = await failure(() => createValidationAdapter(client()).validate(f.XML, controller.signal))
    expect(isAbort(aborted)).toBe(true)
    expect(isAbort(new DOMException('x', 'AbortError'))).toBe(true)
    expect(isAbort(new Error('x'))).toBe(false)
  })
})

const versions = () => createVersionAdapter(client())
const workflows = () => createWorkflowAdapter(client())

describe('retries', () => {
  it('tries a keyed POST again after a 503 with the same Idempotency-Key', async () => {
    const server = stubServer()
    server.reply(503, problem(503, 'UPSTREAM_UNAVAILABLE'))
    server.reply(200, f.published)
    await versions().publish(f.WF, f.V2, {}, key)
    expect(server.calls).toHaveLength(2)
    expect(server.calls.map((c) => c.headers['idempotency-key'])).toEqual([key, key])
  })

  it('never retries a 409 or a 422', async () => {
    for (const [status, code] of [[409, 'INVALID_VERSION_STATUS'], [422, 'ASSIGNEE_INELIGIBLE']] as const) {
      const server = stubServer()
      server.reply(status, problem(status, code))
      server.reply(200, f.published)
      await failure(() => versions().publish(f.WF, f.V2, {}, key))
      expect(server.calls, code).toHaveLength(1)
    }
  })

  it('tries a read again after a 503', async () => {
    const server = stubServer()
    server.reply(503, problem(503, 'UPSTREAM_UNAVAILABLE'))
    server.reply(200, f.workflowDetail)
    await expect(workflows().get(f.WF)).resolves.toMatchObject({ id: f.WF })
    expect(server.calls).toHaveLength(2)
  })

  it('does not retry the credential write: a secret is sent once', async () => {
    const { createCredentialAdapter } = await import('../../src/infrastructure/api/definitionAdapters')
    const server = stubServer()
    server.reply(503, problem(503, 'UPSTREAM_UNAVAILABLE'))
    server.reply(201, f.credentialWritten)
    await failure(() => createCredentialAdapter(client()).write({ connectorType: 'storage', fieldName: 'accessKey', value: 'v' }))
    expect(server.calls).toHaveLength(1)
  })
})
