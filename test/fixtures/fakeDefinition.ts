// A fake Definition Service for the screen tests: the shared handler (definitionServer.ts) behind a stubbed `fetch`.
import { rs } from '@rstest/core'
import { createDefinitionServer, type STARTER, type WireWorkflow } from './definitionServer'

export * from './definitionServer'

export function fakeDefinition(initial: WireWorkflow[], seedStarters?: (typeof STARTER)[]) {
  const server = createDefinitionServer(initial, seedStarters)
  rs.stubGlobal('fetch', server.handle)
  return server
}
