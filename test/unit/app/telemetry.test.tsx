// What the screens count (docs/observability/metrics.md): `telemetry.done` is a success, `telemetry.failed` is a failure for a
// 4xx answer and an error for a 5xx, a missing answer or a fault, and an aborted call is not counted at all.
import { AbortedError, parseProblemResponse } from '@bcbp-solutions-fzc-llc/frontend-sdk/problem'
import { render, screen, cleanup } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, describe, expect, it, rs } from '@rstest/core'
import { outcomeOfFailure } from '../../../src/domain/rules/definition'
import DefinitionProviders from '../../../src/app/providers/DefinitionProviders'
import { useDependencies, type Dependencies } from '../../../src/presentation/state/dependencies'
import { currentPlatform } from '../../fixtures/platform'

const recorded: [string, string][] = []
rs.mock('../../../src/infrastructure/telemetry/metrics', () => ({ recordWorkflowAction: (action: string, outcome: string) => recorded.push([action, outcome]) }))

let deps: Dependencies
function Probe() {
  const current = useDependencies()
  useEffect(() => {
    deps = current
  })
  return <p>ready</p>
}

async function problem(status: number) {
  return parseProblemResponse(new Response(JSON.stringify({ type: 'x', title: 'x', status, detail: 'x', code: 'X' }), { status, headers: { 'content-type': 'application/problem+json' } }))
}

async function ready() {
  const { Wrapper } = currentPlatform()
  render(
    <Wrapper>
      <DefinitionProviders>
        <Probe />
      </DefinitionProviders>
    </Wrapper>,
  )
  await screen.findByText('ready')
  recorded.length = 0
}

afterEach(() => cleanup())

describe('outcomeOfFailure', () => {
  it('is a failure for a refusal (4xx) and an error for a fault, a gateway failure or no answer', () => {
    for (const status of [400, 403, 404, 409, 422, 429]) expect(outcomeOfFailure({ status }), String(status)).toBe('failure')
    for (const status of [0, 500, 502, 503, 504]) expect(outcomeOfFailure({ status }), String(status)).toBe('error')
    expect(outcomeOfFailure(null)).toBe('error')
  })
})

describe('the telemetry the screens are given', () => {
  it('counts a success', async () => {
    await ready()
    deps.telemetry.done('publish')
    expect(recorded).toEqual([['publish', 'success']])
  })

  it('counts a refusal as a failure, a fault as an error, and no answer as an error', async () => {
    await ready()
    deps.telemetry.failed('promote', await problem(409))
    deps.telemetry.failed('promote', await problem(503))
    deps.telemetry.failed('promote', new TypeError('failed to fetch'))
    expect(recorded).toEqual([['promote', 'failure'], ['promote', 'error'], ['promote', 'error']])
  })

  it('does not count a call the user gave up on', async () => {
    await ready()
    deps.telemetry.failed('create', new AbortedError())
    deps.telemetry.failed('create', new DOMException('x', 'AbortError'))
    expect(recorded).toEqual([])
  })

  it('records only the action and the outcome', async () => {
    await ready()
    deps.telemetry.done('write_credential')
    deps.telemetry.failed('write_credential', await problem(400))
    for (const point of recorded) expect(point).toHaveLength(2)
  })
})
