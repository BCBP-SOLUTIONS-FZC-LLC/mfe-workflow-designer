// D6 against a fake Definition Service (LLD §7.8, spec D6): cards from the registry, every secret field offered as "Replace",
// write-only values that are gone after the call whatever its answer, removal behind the exact confirm text, and who may do
// any of it.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, rs } from '@rstest/core'
import App from '../../src/App'
import { currentPlatform, startPlatform } from '../fixtures/platform'
import { fakeDefinition, published } from '../fixtures/fakeDefinition'

const SECRET = 'hunter2-do-not-keep'

function renderConnectors() {
  const { Wrapper } = currentPlatform()
  render(
    <Wrapper>
      <MemoryRouter initialEntries={['/t/demo/workflows/connectors']}>
        <Routes>
          <Route path="/t/demo/workflows/*" element={<App />} />
        </Routes>
      </MemoryRouter>
    </Wrapper>,
  )
}
const card = (name: string) => screen.getByRole('region', { name })

afterEach(() => {
  rs.unstubAllGlobals()
  cleanup()
})

async function as(grants: readonly (`${string}:${string}`)[]) {
  startPlatform(grants)
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

describe('D6 connector credentials', () => {
  it('shows one card per connector type, with the secret fields the registry names and nothing else', async () => {
    fakeDefinition([published(1)])
    renderConnectors()
    const storage = await screen.findByRole('region', { name: 'Store a document' })
    expect(within(storage).getByText('accessKey')).toBeInTheDocument()
    // Fields that are not secrets are not credentials.
    for (const other of ['provider', 'key', 'overwrite']) expect(within(storage).queryByText(other)).not.toBeInTheDocument()
    expect(within(card('Call a web service')).getByText('This connector needs no stored credential.')).toBeInTheDocument()
  })

  it('offers "Replace" on every field and never claims to know which are set', async () => {
    fakeDefinition([published(1)])
    renderConnectors()
    await screen.findByRole('region', { name: 'Store a document' })
    expect(screen.getByRole('button', { name: 'Replace accessKey for Store a document' })).toBeInTheDocument()
    expect(screen.queryByText(/Set on|is set|not set/i)).not.toBeInTheDocument()
  })

  it('stores a value once, empties the box, and does not show it again', async () => {
    const server = fakeDefinition([published(1)])
    renderConnectors()
    fireEvent.click(await screen.findByRole('button', { name: 'Replace accessKey for Store a document' }))
    const box = screen.getByLabelText('New value for accessKey') as HTMLInputElement
    expect(box.type).toBe('password')
    box.value = SECRET
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Saved the accessKey credential for Store a document. The value is not shown again.')).toBeInTheDocument()
    expect(server.stored).toEqual([{ type: 'storage', field: 'accessKey', value: SECRET }])
    expect(screen.queryByLabelText('New value for accessKey')).not.toBeInTheDocument()
    expect(document.body.textContent).not.toContain(SECRET)
    expect(document.body.innerHTML).not.toContain(SECRET)
    expect(JSON.stringify({ ...localStorage })).not.toContain(SECRET)
    expect(JSON.stringify({ ...sessionStorage })).not.toContain(SECRET)
    // Sent once, in the body only: never in a path or a query.
    const sent = server.callsTo('POST', '/api/v1/connectors/credentials')
    expect(sent).toHaveLength(1)
    expect(sent[0]!.query.toString()).not.toContain(SECRET)
  })

  it('refuses an empty value without calling the service', async () => {
    const server = fakeDefinition([published(1)])
    renderConnectors()
    fireEvent.click(await screen.findByRole('button', { name: 'Replace accessKey for Store a document' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Enter a value.')).toBeInTheDocument()
    expect(server.stored).toHaveLength(0)
  })

  it('says "nothing was saved" after a failure, and still empties the box', async () => {
    const server = fakeDefinition([published(1)])
    renderConnectors()
    fireEvent.click(await screen.findByRole('button', { name: 'Replace accessKey for Store a document' }))
    const box = screen.getByLabelText('New value for accessKey') as HTMLInputElement
    box.value = SECRET
    server.failNext(503, 'UPSTREAM_UNAVAILABLE')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('The secure store is unavailable. Nothing was saved.')).toBeInTheDocument()
    expect(box.value).toBe('')
    expect(document.body.innerHTML).not.toContain(SECRET)
    expect(server.stored).toHaveLength(0)
    // The form stays open to try again; nothing was kept from the first try.
    box.value = SECRET
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Saved the accessKey credential for Store a document. The value is not shown again.')
    expect(server.stored).toHaveLength(1)
  })

  it('does not try a write twice by itself: a secret is sent once per press', async () => {
    const server = fakeDefinition([published(1)])
    renderConnectors()
    fireEvent.click(await screen.findByRole('button', { name: 'Replace accessKey for Store a document' }))
    ;(screen.getByLabelText('New value for accessKey') as HTMLInputElement).value = SECRET
    server.failNext(503, 'UPSTREAM_UNAVAILABLE')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('The secure store is unavailable. Nothing was saved.')
    expect(server.callsTo('POST', '/api/v1/connectors/credentials')).toHaveLength(1)
  })

  it('explains a refused value (400) and a refused person (403)', async () => {
    const server = fakeDefinition([published(1)])
    renderConnectors()
    fireEvent.click(await screen.findByRole('button', { name: 'Replace accessKey for Store a document' }))
    ;(screen.getByLabelText('New value for accessKey') as HTMLInputElement).value = SECRET
    server.failNext(400, 'INVALID_INPUT')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('The service did not accept this. Check the value and try again.')).toBeInTheDocument()
    ;(screen.getByLabelText('New value for accessKey') as HTMLInputElement).value = SECRET
    server.failNext(403, 'FORBIDDEN')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Only administrators can change credentials.')).toBeInTheDocument()
  })

  it('removes a credential only after the exact confirm text', async () => {
    const server = fakeDefinition([published(1)])
    renderConnectors()
    fireEvent.click(await screen.findByRole('button', { name: 'Remove accessKey for Store a document' }))
    const dialog = await screen.findByRole('dialog', { name: 'Remove accessKey?' })
    expect(within(dialog).getByText("Steps using this connector will fail until you set it again. This can't be undone.")).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(server.revoked).toHaveLength(0)
    fireEvent.click(await screen.findByRole('button', { name: 'Remove accessKey for Store a document' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remove' }))
    expect(await screen.findByText('Removed the accessKey credential for Store a document.')).toBeInTheDocument()
    expect(server.revoked).toEqual([{ type: 'storage', field: 'accessKey' }])
  })

  it('keeps the confirm open and says nothing changed when the store cannot be reached', async () => {
    const server = fakeDefinition([published(1)])
    renderConnectors()
    fireEvent.click(await screen.findByRole('button', { name: 'Remove accessKey for Store a document' }))
    const dialog = await screen.findByRole('dialog')
    // A DELETE is safe to repeat, so the SDK tries it again by itself: the store must stay down for every attempt.
    for (let attempt = 0; attempt < 3; attempt += 1) server.failNext(503, 'UPSTREAM_UNAVAILABLE')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }))
    expect(await within(dialog).findByText('The secure store is unavailable. Nothing was saved.')).toBeInTheDocument()
    expect(server.revoked).toHaveLength(0)
  })

  it('shows a load failure with Retry', async () => {
    const server = fakeDefinition([published(1)])
    server.failNext(500, 'INTERNAL_ERROR')
    renderConnectors()
    expect(await screen.findByText('The connectors could not be loaded.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByRole('region', { name: 'Store a document' })).toBeInTheDocument()
  })

  it('has its own grant: managing workflows is not enough to store a secret', async () => {
    await as(['read:workflows', 'manage:workflows'])
    fakeDefinition([published(1)])
    renderConnectors()
    await screen.findByRole('region', { name: 'Store a document' })
    expect(screen.getByText('Only administrators can store or remove credentials.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Replace accessKey/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Remove accessKey/ })).not.toBeInTheDocument()
  })
})
