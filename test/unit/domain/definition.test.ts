import { describe, expect, it } from '@rstest/core'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { BpmnIssue } from '../../../src/domain/entities/definition'
import {
  authorableFields,
  canCopyVersion,
  canPromote,
  credentialFieldNameValid,
  defaultPersonRule,
  derivedStatus,
  ISSUE_CATALOGUE_KEYS,
  isKnownFieldKind,
  isSecretField,
  issueTextKey,
  laneNameAllowed,
  mayRetry,
  needsAttention,
  planConflict,
  publishEnabled,
  secretFields,
  slaDurationValid,
  taskDateValid,
} from '../../../src/domain/rules/definition'
import { isOneOf, LEVELS } from '../../../src/domain/vocabulary'
import { isUuid, parseIdempotencyKey, parseRecordVersion, parseWorkflowKey, WORKFLOW_KEY_MAX } from '../../../src/domain/value-objects/ids'

const issue = (severity: 'error' | 'warning'): BpmnIssue => ({ nodeId: 'Task_1', code: 'X', severity, message: 'm' })

describe('derivedStatus', () => {
  it('is published with the version number, and flags a draft in progress', () => {
    expect(derivedStatus({ activeVersionId: 'v', activeVersionNumber: 3, hasDraft: false })).toEqual({ kind: 'published', versionNumber: 3, draftInProgress: false })
    expect(derivedStatus({ activeVersionId: 'v', activeVersionNumber: 3, hasDraft: true })).toEqual({ kind: 'published', versionNumber: 3, draftInProgress: true })
    expect(derivedStatus({ activeVersionId: 'v', hasDraft: false })).toEqual({ kind: 'published', versionNumber: 0, draftInProgress: false })
  })
  it('is draft with no active version and a draft, archived with neither', () => {
    expect(derivedStatus({ hasDraft: true })).toEqual({ kind: 'draft' })
    expect(derivedStatus({ hasDraft: false })).toEqual({ kind: 'archived' })
  })
})

describe('publishEnabled', () => {
  it('needs a finished validation with no error, and no save or validation pending', () => {
    expect(publishEnabled({ issues: [], savePending: false, validating: false })).toBe(true)
    expect(publishEnabled({ issues: [issue('warning')], savePending: false, validating: false })).toBe(true)
    expect(publishEnabled({ issues: [issue('error')], savePending: false, validating: false })).toBe(false)
    expect(publishEnabled({ issues: null, savePending: false, validating: false })).toBe(false)
    expect(publishEnabled({ issues: [], savePending: true, validating: false })).toBe(false)
    expect(publishEnabled({ issues: [], savePending: false, validating: true })).toBe(false)
  })
})

describe('version actions', () => {
  it('promotes only a published, valid version', () => {
    expect(canPromote({ status: 'PUBLISHED', isValid: true })).toBe(true)
    expect(canPromote({ status: 'PUBLISHED', isValid: false })).toBe(false)
    expect(canPromote({ status: 'ARCHIVED', isValid: true })).toBe(false)
    expect(canPromote({ status: 'DRAFT', isValid: true })).toBe(false)
  })
  it('copies a published or archived version, not a draft', () => {
    expect(canCopyVersion({ status: 'PUBLISHED' })).toBe(true)
    expect(canCopyVersion({ status: 'ARCHIVED' })).toBe(true)
    expect(canCopyVersion({ status: 'DRAFT' })).toBe(false)
  })
  it('needs attention only when a version exists and is invalid', () => {
    expect(needsAttention(undefined)).toBe(false)
    expect(needsAttention({ isValid: true })).toBe(false)
    expect(needsAttention({ isValid: false })).toBe(true)
  })
})

describe('issueTextKey', () => {
  it('maps a known code to a catalogue key and an unknown one to null (the server message is shown)', () => {
    expect(issueTextKey('TASK_NOT_IN_LANE')).toBe('editor.issue.TASK_NOT_IN_LANE')
    expect(issueTextKey('MISSING_DEPT_ID')).toBe(issueTextKey('INVALID_DEPT_ID'))
    expect(issueTextKey('SOMETHING_NEW')).toBeNull()
    expect(issueTextKey('toString')).toBeNull()
  })
  it('only names keys the English catalogue has', () => {
    const catalogue = JSON.parse(readFileSync(resolve(__dirname, '../../../src/app/configuration/locales/en/editor.json'), 'utf8')) as Record<string, string>
    expect(ISSUE_CATALOGUE_KEYS.filter((key) => !(key in catalogue))).toEqual([])
    expect(Object.keys(catalogue).filter((key) => key.startsWith('editor.issue.') && !ISSUE_CATALOGUE_KEYS.includes(key))).toEqual([])
  })
})

describe('authoring rules', () => {
  it('refuses lane names with /, :: or ~, and empty ones', () => {
    expect(laneNameAllowed('Legal')).toBe(true)
    for (const bad of ['', 'a/b', 'a::b', 'a~b']) expect(laneNameAllowed(bad)).toBe(false)
  })
  it('wants exactly one default person', () => {
    expect(defaultPersonRule([])).toBe('none')
    expect(defaultPersonRule(['u1'])).toBe('one')
    expect(defaultPersonRule(['u1', 'u2'])).toBe('many')
  })
  it('accepts positive ISO 8601 durations only', () => {
    for (const ok of ['PT48H', 'P5D', 'P1W', 'PT0.5S', 'P1DT2H', 'PT30M']) expect(slaDurationValid(ok), ok).toBe(true)
    for (const bad of ['', 'P', 'PT', 'P0D', 'PT0H', '48H', 'P-1D', 'PT48', 'P1DT']) expect(slaDurationValid(bad), bad).toBe(false)
  })
  it('accepts RFC 3339 date-times only', () => {
    for (const ok of ['2026-12-01T09:00:00Z', '2026-12-01T09:00:00.250+04:00', '2026-12-01T23:59:59-05:30']) expect(taskDateValid(ok), ok).toBe(true)
    for (const bad of ['2026-12-01', 'PT48H', '2026-13-01T00:00:00Z', '2026-12-01T25:00:00Z', '2026-12-01T09:00:00', 'not a date', '2026-02-31T00:00:00Z']) expect(taskDateValid(bad), bad).toBe(false)
  })
  it('keeps secret_ref fields out of the editor', () => {
    const fields = [{ kind: 'string' }, { kind: 'secret_ref' }, { kind: 'enum' }]
    expect(isSecretField('secret_ref')).toBe(true)
    expect(isSecretField('string')).toBe(false)
    expect(authorableFields(fields)).toEqual([{ kind: 'string' }, { kind: 'enum' }])
    expect(secretFields(fields)).toEqual([{ kind: 'secret_ref' }])
  })
  it('knows the field kinds and checks credential field names', () => {
    expect(isKnownFieldKind('timestamp')).toBe(true)
    expect(isKnownFieldKind('mystery')).toBe(false)
    expect(credentialFieldNameValid('api_key-2')).toBe(true)
    for (const bad of ['', 'has space', 'a'.repeat(129), 'a.b']) expect(credentialFieldNameValid(bad)).toBe(false)
    expect(credentialFieldNameValid('a'.repeat(128))).toBe(true)
  })
})

describe('draft conflicts and retries', () => {
  it('asks when the service names the current version, and retries once when it does not', () => {
    expect(planConflict({ currentRecordVersion: 7 })).toEqual({ kind: 'dialog', currentRecordVersion: 7 })
    expect(planConflict({})).toEqual({ kind: 'retry-once' })
  })
  it('retries only 429 and 503, and only reads or keyed calls', () => {
    expect(mayRetry({ status: 503, keyed: false, read: true })).toBe(true)
    expect(mayRetry({ status: 429, keyed: true, read: false })).toBe(true)
    expect(mayRetry({ status: 503, keyed: false, read: false })).toBe(false)
    for (const status of [400, 409, 422, 500]) expect(mayRetry({ status, keyed: true, read: true }), String(status)).toBe(false)
  })
})

describe('value objects', () => {
  it('checks record versions, keys, uuids and idempotency keys', () => {
    expect(parseRecordVersion(1)).toBe(1)
    for (const bad of [0, -1, 1.5, '1', NaN, null]) expect(parseRecordVersion(bad)).toBeNull()
    expect(parseWorkflowKey('Tender-Review')).toBe('Tender-Review')
    expect(parseWorkflowKey('a'.repeat(WORKFLOW_KEY_MAX))).not.toBeNull()
    for (const bad of ['', ' lead', 'trail ', 'a'.repeat(WORKFLOW_KEY_MAX + 1), 3]) expect(parseWorkflowKey(bad)).toBeNull()
    const id = '7ca648b2-b432-4744-884c-35fd556a310c'
    expect(isUuid(id)).toBe(true)
    expect(isUuid('nope')).toBe(false)
    expect(parseIdempotencyKey(id)).toBe(id)
    expect(parseIdempotencyKey('nope')).toBeNull()
  })
  it('recognises vocabulary codes', () => {
    expect(isOneOf(LEVELS, 'reviewer')).toBe(true)
    expect(isOneOf(LEVELS, 'boss')).toBe(false)
    expect(isOneOf(LEVELS, 3)).toBe(false)
  })
})
