# mfe-workflow-designer

Design, version, validate, and publish BPMN workflows with visual modeling, reusable modules, starters, assignment rules, and secure connector credentials.

The workflow studio remote for the BCBP shell, backed by the Workflow Definition Service. Module Federation name **`workflows`**. The shell loads `remoteEntry.js` and mounts `./App`. Sign-in stays in the shell. The platform SDK is a peer: the remote build does not bundle it. bpmn-js stays in this bundle.

**Repository:** `github.com/BCBP-SOLUTIONS-FZC-LLC/mfe-workflow-designer`
**Runtime:** Node.js 22 (CI) · Node 26 (image builder) · Rsbuild 2 · React 19 · `@bcbp-solutions-fzc-llc/frontend-sdk` `1.0.0-alpha.10` · private package (`"private": true`) · nginx on port **8080**
**Contract:** Remote `workflows`, expose `./App`, container `__platform_mfe_workflows`. Versioning is in [VERSIONING.md](./VERSIONING.md).
**Design:** [ARCHITECTURE.md](./ARCHITECTURE.md), [docs/adr](./docs/adr/README.md). How to work in the repo: [CONTRIBUTING.md](./CONTRIBUTING.md).
**Status:** Unreleased (`0.0.0`). No Git tag and no published image yet.

---

## Mental model

| This remote owns | Lives elsewhere |
|---|---|
| Screens D1–D6 under `/t/:slug/workflows/*` | Sign-in, the session, and mounting the remote (`web-shell`) |
| BPMN editing (bpmn-js, lazy chunks), the properties panel, live validation, autosave | The Workflow Definition Service: every workflow, version, module, starter and credential is stored there |
| Connector secrets: write-only, one call, never kept | The vault behind the service. No secret reaches a diagram, the query cache, storage, logs or metric labels |
| `workflow_workflows_actions_total` | OTLP export and Core Web Vitals (the shell) |

Local development runs the studio at `http://localhost:5005`. There is no fixture catalogue: standalone mode needs a Definition Service URL (see `config/definition.local.json`, never committed, and [CONTRIBUTING.md](CONTRIBUTING.md)).

---

## Routes

Mounted under `/t/:slug/workflows/*`. Standalone `npm run dev` also serves `/workflows` and redirects `/` there.

| Screen | Path |
|---|---|
| D1 Workflow list, new workflow | `/t/:slug/workflows`, `…/new` |
| D2 Detail: Overview, Versions, Diff, Nodes | `…/:workflowId`, `…/versions`, `…/diff`, `…/nodes` (`…/usage` redirects) |
| D3 BPMN editor | `…/:workflowId/edit` (`…/editor` redirects) |
| D4 Module library, detail, editor | `…/modules`, `…/modules/:moduleId`, `…/modules/:moduleId/edit` |
| D5 Starter gallery | `…/starters` |
| D6 Connector credentials | `…/connectors` (only with `manage:connector-credentials`) |

## What the screens do

- **List.** Server-paged workflows with search and filters; create blank, from a starter or by upload; clone and archive from the row.
- **Detail.** Overview, version history, structural diff, human-step assignments. Start a draft, publish, promote, export BPMN, save a version as a starter.
- **Editor.** Allowed-element palette, properties panel (each edit is one undoable command), problems panel with issues pinned to elements, 2 s autosave guarded by `If-Match`, 1.5 s live validation, publish with the service's answers (structural divergence, validation failure, ineligible assignee), discard. A diagram the model cannot read without loss opens read-only and is never saved. A keyboard "Add element" bar replaces drag-only palette use.
- **Modules.** Library, versions, contract, usage. The service has no route to save a module draft, so module edits are saved all at once as a new draft; there is no autosave.
- **Starters.** Gallery, preview, use, upload, delete.
- **Connectors.** Write and revoke credentials. The value is typed into an uncontrolled field, sent once, then cleared.

Reads need `read:workflows`. Writes need `manage:workflows` and a workspace that is not read-only. D6 needs `manage:connector-credentials`.

## Federation

| Item | Value |
|---|---|
| Name | `workflows` |
| Expose | `./App` |
| Container | `__platform_mfe_workflows` |
| Dev entry | `http://localhost:5005/remoteEntry.js` |
| Manifest | `ownerDomain: workflow` |
| Shared from the shell | `react`, `react-dom`, `@opentelemetry/api`, `frontend-sdk` |

`rsbuild.config.ts` builds a `remote` environment and a `standalone` environment into `dist/`. The remote build does not bundle the SDK. The standalone build loads `/config/runtime.json` before rendering.

## Local setup

Node **22** or newer. `@bcbp-solutions-fzc-llc/*` comes from GitHub Packages, so `NODE_AUTH_TOKEN` must be a token with `read:packages`.

```bash
gh auth refresh -s read:packages
export NODE_AUTH_TOKEN=$(gh auth token)
npm ci
npm run hooks:install
npm run dev
```

Open `http://localhost:5005`. Logout without an `onLogout` prop uses the platform SDK: the shell's sign-out when the shell provides it, otherwise `auth.signInUrl` from `/config/runtime.json`.

| Command | What it does |
|---|---|
| `npm run dev` | Rsbuild on port 5005 (HMR off) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint, including the platform SDK rules |
| `npm test` | Rstest (screens, units, contract tests). Details in [test/README.md](test/README.md) |
| `npm run test:ci` | Tests with coverage and the CI gate (80% overall, 95% per domain file) |
| `npm run arch-lint` | dependency-cruiser layer rules |
| `npm run contracts:check` | The pinned Definition Swagger still matches the contract tests |
| `npm run test:browser` | Build, then Playwright (Chromium, Firefox, WebKit) with axe and the image's CSP |
| `npm run budget` | Bundle size budget |
| `npm run seed:definition` | Fills the local Definition Service (`docker compose up -d`) with sample workflows, starters and a module. Safe to run again; refuses a non-local URL |
| `npm run test:smoke` | GET-only smoke suite against a running image or deployment (`SMOKE_BASE_URL`, [test/smoke/README.md](test/smoke/README.md)) |
| `npm run build` | `tsc`, both bundles, and `dist/remote-manifest-entry.json` |
| `npm run preview` | Preview the production build |
| `npm run hooks:install` | Install `.githooks/pre-commit` |

The image listens on **8080**. `GET /healthz` returns `ok`.

## Observability

Studio actions are the Tier 3 counter `workflow_workflows_actions_total`, recorded through the platform SDK. The inventory is [docs/observability/metrics.md](docs/observability/metrics.md). Autosave is not counted. Connector secrets are not labels.

## Further reading

| Document | What it covers |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | Layers, ports and adapters, secrets, nginx |
| [docs/lld/mfe-workflow-designer-lld.md](docs/lld/mfe-workflow-designer-lld.md) | The low-level design and gap register |
| [docs/lld/handoff.md](docs/lld/handoff.md) | Open items and owners |
| [docs/bpmn-designer-guide.md](docs/bpmn-designer-guide.md) | BPMN authoring reference and open questions |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to add a screen, a rule, or a metric |
| [VERSIONING.md](VERSIONING.md) | The runtime contract and how a tag will be cut |
| [CHANGELOG.md](CHANGELOG.md) | Unreleased changes and known gaps |
| [docs/README.md](docs/README.md) | ADRs, pipeline, metrics |
