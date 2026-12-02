# ADR 0006 — The Definition Service is the only source in the remote

## Status

Accepted. Supersedes [ADR 0005](0005-definition-service.md).

## Decision

The remote reads and writes the Workflow Definition Service (Swagger 1.0.0) and nothing else. `flags.definition_service` is removed; no production path chooses a fixture catalogue. Fixtures live in `test/fixtures` and on the standalone page only.

Every call goes through the platform SDK `ApiClient` with route templates from `/v1/...`, one adapter per resource (workflows, versions, draft, validation, modules, starters, BPMN catalogue, credentials, people, runs link). The browser never sends `x-tenant-id`, `x-user-id`, `x-tenant-roles` or `x-plan`. The dev proxy in `rsbuild.config.ts` stays a dev-only tool.

Server state stays in TanStack Query ([ADR 0004](0004-server-state.md)) with per-resource keys, `['workflows', slug, resource, ...params]`. Lists are server-paged by `page` and `limit`; no screen loads every page. One `Idempotency-Key` is made per user intent and reused on automatic retry.

Refusals are read as `code ?? errorCode`, `invalid_params ?? validationErrors`, `trace_id ?? traceId`, so the planned error-format release needs no UI change. A `503` means nothing changed.

Connector secrets are typed only into the connector credentials screen (D6), sent once, and cleared from memory when the call returns. They never enter a diagram, an editor field, the query cache, storage, logs, metric labels or exported BPMN.

## Consequences

- The storage catalogue, the seed, the eager catalogue loader and the raw `fetch` client are removed screen by screen (build steps 3 to 8). Until each goes, `test/unit/sdk/dependency-rules.test.ts` lists it as a named exemption.
- Writes are gated by `manage:workflows` and `manage:connector-credentials`, not `update:tender`. web-shell does not hold these keys yet, so writes stay hidden until it does.
- Client UI state: ADR 0004 named Zustand for it. Nothing needs it any more (list filters live in the URL, the editor's state in its hook, dialogs in component state), so the dependency is removed.
- The metric scope moves with `ownerDomain` (`portal` to `workflow`): `portal_workflows_*` becomes `workflow_workflows_*`. web-shell's local manifest still says `portal` for this remote and has to change with it.
