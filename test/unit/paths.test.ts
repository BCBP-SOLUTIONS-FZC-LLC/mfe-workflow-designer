import { describe, expect, it } from '@rstest/core'
import { workflowBase } from '../../src/application/queries/paths'

describe('workflowBase', () => {
  it('keeps the shell basename and cuts everything after /workflows', () => {
    expect(workflowBase('/t/acme/workflows/wf-1/versions')).toBe('/t/acme/workflows')
    expect(workflowBase('/workflows')).toBe('/workflows')
  })
  it('falls back to /workflows outside the studio', () => {
    expect(workflowBase('/somewhere/else')).toBe('/workflows')
  })
})
