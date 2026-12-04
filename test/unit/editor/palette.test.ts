// The palette is the service's allow-list, nothing more (WF-UX-12): an element it does not list is never offered, and one the
// editor cannot draw is skipped.
import { describe, expect, it } from '@rstest/core'
import { allowedBpmnTypes, isDrawable, paletteFor } from '../../../src/presentation/features/editor/palette'

const ALLOWED = ['startEvent', 'endEvent', 'userTask', 'serviceTask', 'exclusiveGateway', 'boundaryEvent']

describe('paletteFor', () => {
  it('offers exactly what the service lists', () => {
    expect(paletteFor(ALLOWED).map((e) => e.element)).toEqual(['startEvent', 'endEvent', 'userTask', 'serviceTask', 'exclusiveGateway', 'boundaryEvent', 'boundaryEvent', 'boundaryEvent'])
  })

  it('makes one boundary name into the three boundary kinds', () => {
    expect(paletteFor(['boundaryEvent']).map((e) => e.boundary)).toEqual(['timer', 'message', 'error'])
  })

  it('never offers an element the service does not list, however common', () => {
    const offered = paletteFor(['userTask']).map((e) => e.bpmnType)
    expect(offered).toEqual(['bpmn:UserTask'])
    for (const blocked of ['bpmn:ScriptTask', 'bpmn:BusinessRuleTask', 'bpmn:Transaction', 'bpmn:AdHocSubProcess', 'bpmn:ComplexGateway']) expect(offered).not.toContain(blocked)
  })

  it('skips a name the editor has no drawing for, and an empty list offers nothing', () => {
    expect(paletteFor(['userTask', 'scriptTask', 'somethingNew']).map((e) => e.element)).toEqual(['userTask'])
    expect(paletteFor([])).toEqual([])
  })

  it('gives every entry a catalogue key for its label', () => {
    for (const entry of paletteFor(ALLOWED)) expect(entry.label).toBe(`editor.palette.${entry.id}`)
  })
})

describe('allowedBpmnTypes and isDrawable', () => {
  it('lists the bpmn types the context pad may create', () => {
    expect([...allowedBpmnTypes(ALLOWED)].sort()).toEqual(['bpmn:BoundaryEvent', 'bpmn:EndEvent', 'bpmn:ExclusiveGateway', 'bpmn:ServiceTask', 'bpmn:StartEvent', 'bpmn:UserTask'])
  })

  it('knows which names the editor can draw', () => {
    expect(isDrawable('userTask')).toBe(true)
    expect(isDrawable('scriptTask')).toBe(false)
  })
})
