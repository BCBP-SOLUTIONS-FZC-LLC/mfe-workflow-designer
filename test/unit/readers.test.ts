import { describe, expect, it } from '@rstest/core'
import { MappingError, object } from '../../src/infrastructure/api/readers'

describe('readers', () => {
  it('reads an object and names the path of anything else', () => {
    const o = { a: 1 }
    expect(object(o, 'root')).toBe(o)
    for (const bad of [null, [], 'x', 3, undefined]) {
      expect(() => object(bad, 'workflow.versions')).toThrow(MappingError)
    }
    try {
      object([], 'workflow.versions')
    } catch (e) {
      expect((e as MappingError).path).toBe('workflow.versions')
      expect((e as MappingError).name).toBe('MappingError')
      expect((e as Error).message).toBe('unexpected answer from the service: workflow.versions should be an object')
    }
  })
})
