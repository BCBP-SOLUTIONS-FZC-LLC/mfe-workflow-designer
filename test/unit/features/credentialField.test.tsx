// The secret never reaches anything that could keep it (WF-UX-11, LLD §13): after a write, whatever its answer, the page's
// query and mutation caches, the DOM and the input hold no copy. The field is rendered with its own QueryClient so the
// caches can be read back, and with a credential port that records what it was given.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, rs } from '@rstest/core'
import CredentialField from '../../../src/presentation/features/connectors/CredentialField'
import { DependenciesContext, type Dependencies } from '../../../src/presentation/state/dependencies'

const SECRET = 'sk_live_very_secret_value'

function harness(write: (v: { connectorType: string; fieldName: string; value: string }) => Promise<void>) {
  const client = new QueryClient()
  const calls: { connectorType: string; fieldName: string; value: string }[] = []
  const deps = {
    credentials: { write: async (input: { connectorType: string; fieldName: string; value: string }) => (calls.push(input), write(input)), revoke: async () => undefined },
    readProblem: (error: unknown) => ((error as { problem?: unknown }).problem as never) ?? null,
    telemetry: { done: () => undefined, failed: () => undefined },
  } as unknown as Dependencies
  const done = rs.fn()
  render(
    <QueryClientProvider client={client}>
      <DependenciesContext.Provider value={deps}>
        <ul>
          <CredentialField connectorType="send-email" connectorName="Email" fieldName="apiKey" canManage onDone={done} />
        </ul>
      </DependenciesContext.Provider>
    </QueryClientProvider>,
  )
  return { client, calls, done }
}

const everythingHeld = (client: QueryClient) =>
  JSON.stringify({ queries: client.getQueryCache().getAll().map((q) => q.state), mutations: client.getMutationCache().getAll().map((m) => m.state) }) + document.documentElement.outerHTML

afterEach(() => cleanup())

describe('CredentialField', () => {
  it('holds no copy of the secret after a successful write', async () => {
    const { client, calls, done } = harness(async () => undefined)
    fireEvent.click(screen.getByRole('button', { name: 'Replace apiKey for Email' }))
    const box = screen.getByLabelText('New value for apiKey') as HTMLInputElement
    box.value = SECRET
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(done).toHaveBeenCalled())
    expect(calls).toEqual([{ connectorType: 'send-email', fieldName: 'apiKey', value: SECRET }])
    expect(box.value).toBe('')
    expect(everythingHeld(client)).not.toContain(SECRET)
    expect(client.getMutationCache().getAll()).toHaveLength(0)
  })

  it('holds no copy of the secret after a failed write either', async () => {
    const { client, calls } = harness(async () => {
      throw Object.assign(new Error('unavailable'), { problem: { status: 503, code: 'UPSTREAM_UNAVAILABLE', message: '', fields: [], extras: {} } })
    })
    fireEvent.click(screen.getByRole('button', { name: 'Replace apiKey for Email' }))
    const box = screen.getByLabelText('New value for apiKey') as HTMLInputElement
    box.value = SECRET
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('The secure store is unavailable. Nothing was saved.')
    expect(calls).toHaveLength(1)
    expect(box.value).toBe('')
    expect(everythingHeld(client)).not.toContain(SECRET)
  })

  it('holds no copy when the call never answers (a network failure)', async () => {
    const { client } = harness(async () => {
      throw new TypeError('failed to fetch')
    })
    fireEvent.click(screen.getByRole('button', { name: 'Replace apiKey for Email' }))
    const box = screen.getByLabelText('New value for apiKey') as HTMLInputElement
    box.value = SECRET
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('The secure store is unavailable. Nothing was saved.')
    expect(box.value).toBe('')
    expect(everythingHeld(client)).not.toContain(SECRET)
  })

  it('never logs the secret', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) => rs.spyOn(console, level).mockImplementation(() => undefined))
    harness(async () => {
      throw new Error('boom')
    })
    fireEvent.click(screen.getByRole('button', { name: 'Replace apiKey for Email' }))
    ;(screen.getByLabelText('New value for apiKey') as HTMLInputElement).value = SECRET
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByRole('alert')
    for (const spy of spies) expect(JSON.stringify(spy.mock.calls)).not.toContain(SECRET)
    rs.restoreAllMocks()
  })
})
