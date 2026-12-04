# Architecture

This document describes the internal structure, dependency direction, catalogue, federation contract, and deployment of `mfe-workflow-designer`.

`mfe-workflow-designer` is a **private Rsbuild remote** (`github.com/BCBP-SOLUTIONS-FZC-LLC/mfe-workflow-designer`, Node.js 22 in CI, Node 26 in the image builder, React 19). The npm package name is `mfe-workflow-designer` and `"private": true`. Nothing installs it. What ships is a Module Federation remote named **`workflows`** that exposes `./App`. The shell owns sign-in and mounts that module at `/t/:slug/workflows/*`. `@bcbp-solutions-fzc-llc/frontend-sdk` is a peer: the remote build takes the shell's copy, and the standalone page initializes it from `/config/runtime.json`. bpmn-js stays inside this bundle.

`package.json` `version` is `0.0.0`. No release tag exists yet. Image tags and the SemVer contract are in [VERSIONING.md](./VERSIONING.md). Decisions that depart from the constitution are in [docs/adr](./docs/adr/README.md).

| This remote owns | Lives elsewhere |
|---|---|
| Workflow list, detail, BPMN editor, module library, starter gallery, connector credentials | Sign-in, tokens, and the shell routes (`web-shell`) |
| The editor engine (autosave, validation, publish), the properties panel, the lossy-read guard | Persistence and business rules: the Workflow Definition Service |
| Write-only handling of connector secrets | The vault behind the service |
| Tier 3 metric `workflow_workflows_actions_total` | Platform metrics and the OTLP export (the shell) |

---

## Layer model

`src/` follows the Frontend Architecture Constitution, enforced by dependency-cruiser (`npm run arch-lint`) and `test/unit/architecture`.

| Layer | May import | Holds |
|---|---|---|
| `domain/` | nothing | Entities, value objects, rules (`derivedStatus`, `publishEnabled`, `planConflict`, …), ten ports (`WorkflowPort`, `VersionPort`, `DraftPort`, `ValidationPort`, `ModulePort`, `StarterPort`, `BpmnCatalogPort`, `CredentialPort`, `PeoplePort`, `RunsLinkPort`) |
| `application/` | domain, shared | Query keys, list and gallery queries, use cases |
| `infrastructure/` | domain, application, shared | `api/` (SDK `ApiClient` adapters, mappers, problem reader), `bpmn/` (moddle, zeebe descriptor, element model), `telemetry/`, `storage/theme`, standalone configuration |
| `presentation/` | domain, application, shared | Pages and features. It receives infrastructure through the `Dependencies` context (`presentation/state/dependencies.ts`) |
| `app/` | everything | Composition root: routes, layout, `DefinitionProviders` builds `Dependencies` from `useApiClient` and the session tenant |

bpmn-js, bpmn-moddle and diagram-js are imported only in `presentation/features/{editor,viewer}` and `infrastructure/bpmn`. The modeler and viewer are lazy chunks.

```
src/app/                    bootstrap, routes, layout, providers, styles, locales
src/presentation/pages      D1 to D6 pages
src/presentation/features   workflows, detail, editor, viewer, modules, starters, connectors, common
src/application             queries, use cases
src/domain                  entities, rules, ports, vocabulary
src/infrastructure/api      Definition Service adapters and mappers
src/infrastructure/bpmn     moddle, element model, blank diagram
src/infrastructure/telemetry workflow_workflows_actions_total
src/shared                  hooks, download, app id
```

## Server state and the editor

TanStack Query holds server state ([ADR 0006](docs/adr/0006-definition-service-only.md)); there is no client store. The editor (`useDraftEditor`) keeps the current XML and the draft's lock token in refs: it saves with `If-Match` after 2 s, validates the whole diagram after 1.5 s (a newer call aborts the older), and flushes on leaving. `DRAFT_CONCURRENCY` with the current version opens a dialog (never a silent overwrite); without it, one retry. Publish handles `STRUCTURAL_DIVERGENCE` (force flag, new idempotency key), `BPMN_VALIDATION_FAILED`, `ASSIGNEE_INELIGIBLE` and `INVALID_VERSION_STATUS`.

The SDK's `ApiClient` adds `Idempotency-Key` to POST only and retries GET, PUT and DELETE itself; POSTs retry only with the adapters' `keyed(key)` option.

## Secrets

A connector secret is typed into an uncontrolled input, read once, sent through the adapter in a single call (not a TanStack mutation, whose variables the cache would keep) and cleared in `finally`. It is never in a diagram, an editor field, the query cache, storage, logs, a metric label or exported BPMN.

## Federation

| Item | Value |
|---|---|
| Remote name | `workflows` |
| Exposed module | `./App` from `src/App.tsx` |
| Container | `window.__platform_mfe_workflows` |
| Dev origin | `http://localhost:5005` |
| Shell route | `/t/:slug/workflows/*` |
| `ownerDomain` | `workflow` |
| Shared singletons | `react`, `react-dom`, `@opentelemetry/api`, `frontend-sdk` (`import: false` on the remote build) |
| Bundled here | `bpmn-js`, the studio UI |

`rsbuild.config.ts` builds two environments into `dist/`. `remote` is the federated container. `standalone` bundles the SDK for `npm run dev`. HMR and live reload are off so `remoteEntry.js` stays a synchronous container.

## nginx paths

The production process is nginx on port **8080**, uid **101**.

| Path | Behavior |
|---|---|
| `GET /healthz` | `200` and the text `ok` |
| `GET /remoteEntry.js` | `no-cache`, readable cross-origin |
| Hashed `*.js` and `*.css` | `Cache-Control: public, max-age=31536000, immutable` |
| `GET /config/runtime.json` | `no-cache` |
| Extension-less paths | The standalone document |

## Observability

Finished studio actions increment `workflow_workflows_actions_total` with labels `action` and `outcome` (success, failure for a 4xx, error for a 5xx or no answer; aborted calls are not counted). Autosave, validation and credential keystrokes are not actions. The inventory is [docs/observability/metrics.md](docs/observability/metrics.md). The shell exports the series. Standalone logs once when no manifest meter is available.
