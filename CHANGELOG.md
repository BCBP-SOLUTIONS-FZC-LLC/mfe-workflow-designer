# Changelog

All notable changes to this remote are documented here. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versioning is [SemVer](https://semver.org/) and is described in [VERSIONING.md](./VERSIONING.md).

`package.json` `version` is `0.0.0`. No Git tag has been cut. `[Unreleased]` is everything on this branch. Cutting a release, once a release workflow exists, moves this section to `## [X.Y.Z] - YYYY-MM-DD`.

## [Unreleased]

### Added (editor)

- A full-screen button (icon, with a tooltip) on the editor: the canvas, the add-element bar and the problems and properties panels fill the screen through the browser's Fullscreen API. Esc or the same button exits.

### Fixed (accessibility, after the move to the shell's master CSS)

- The primary and danger button fallbacks (used when the shell does not set `--shell-accent-bg` and `--shell-danger-bg`) and the Filters button fallback now meet WCAG AA contrast.
- The browser suite stands in for the shell's tokens with `test/browser/shell-tokens.css`, since the standalone build has no shell around it.

### Added (supply chain)

- **OWASP Dependency-Check.** New `Validate / Dependencies` workflow (`validate-dependencies.yml`), as in commercial-billing-service: Dependency-Check 12.1.3 (pinned, SHA-256 checked) scans `package-lock.json` production dependencies and blocks at CVSS 7 or higher. Runs in CI and release, gates push and the release build, and needs the `NVD_API_KEY` secret. Suppressions only in `config/dependency-check-suppressions.xml` with reason, owner and expiry.
- **Trivy dependency scan.** CI and release scan `package-lock.json` (production dependencies) with Trivy, since the nginx image scan cannot see the bundled npm packages. Same gate and `.trivyignore` as the image scan; results go to the Security tab under `trivy-deps`. The CI image results now upload under `trivy-image`.

### Changed (local stack, following mfe-operator)

- `docker-compose.yml` at the repository root runs the same Definition Service stack as `deploy/definition/docker-compose.yml`, which stays for running that service alone. It adds the built remote behind the image's nginx config on 5005 (`WORKFLOWS_PORT`) and an Envoy gateway (`envoyproxy/envoy:v1.34.1`, `dev/envoy/envoy.yaml`) in front of the Definition Service on 8090 (`DEFINITION_PORT`; the service itself is no longer published; only `/api/v1/`, `/swagger/` and `/readyz` are forwarded), and carries a usage header like mfe-operator's. Keycloak and web-shell stay on the host.

### Added (local seed data)

- `npm run seed:definition` (`scripts/seed-definition.mjs`): creates sample workflows (the service's `reference.bpmn` as `purchase-request`, plus `vendor-review`, `contract-renewal` published and `onboarding-approval` as a draft), two starters and a published module through the real API on the gateway. A second run skips what exists; a non-local `DEFINITION_URL` is refused unless `SEED_ALLOW_REMOTE=1`.

### Added (tests, following mfe-operator)

- `test/integration/remote-entry.test.tsx`: builds the `remote` environment and loads the real `remoteEntry.js` as web-shell does (container global, share scope, missing-SDK failure, integrity pins, assets path, no compiled-in environment), then renders `./App`.
- `test/smoke` (`deployment.test.ts`, `env.ts`, README) and `rstest.smoke.config.ts`: a GET-only suite for the image or a deployment. `smoke-tests.sh` runs it after the bash checks, and CI's smoke job installs dependencies for it.
- `test:unit`, `test:integration`, `test:e2e` and `test:contract` scripts. `npm run test:smoke` now runs the suite and needs `SMOKE_BASE_URL`; CI still runs the bash gate directly. `npm test` no longer picks up `test/smoke`.

### Changed (dependencies)

- Refreshed the pinned `node:26-bookworm` builder image digest in the Dockerfile (`fa52d16` to `a267362`).

### Changed (alignment with the commercial spec, 2026-12-14)

- A plan-limit refusal (`PLAN_QUOTA_EXCEEDED`) on create and on clone now offers the next step (commercial spec §9.4, WS-COM-12): a billing reader gets "View plans and billing" (SDK `navigate('billing', '/t/<slug>/billing')`), anyone else is told to ask a workspace admin. The link waits for the slug and workspace prefix.
- `DENY_TENANT_READ_ONLY` reads as a read-only workspace, not "only administrators can...". Problem codes are compared case-insensitively (§9.1).
- Not done: the billing remote itself (`mfe-billing`) and the web-shell items (WS-COM-*) belong to other repositories.

### Changed (alignment with the updated workflow spec, 2026-12-06)

- D2's needs-attention banner offers "Fix in a draft" beside "Promote an earlier valid version" (spec D2).
- D4's "Used by" says which module version is current for a workflow that is behind ("uses module v1 · Behind · v2 is current").
- Dates show in the viewer's time zone and locale (WF-UX-14): the full timestamp goes to the SDK's `formatDate`, not its UTC day.
- `IDEMPOTENCY_KEY_REPLAY` and `IDEMPOTENCY_REQUEST_IN_PROGRESS` read "already being processed, wait and refresh" on D1's create dialog and on D2's actions (WF-UX-6); the request is never sent again with a new key.

### Changed (shell navigation and theme)

- The remote no longer draws its tab strip. Workflows, Modules, Starters and Connectors are the Workflows sub-menu in web-shell's sidebar, as Tenders and Admin are. Standalone `npm run dev` therefore has no navigation between sections: use the URLs.
- Every screen takes its card, field, button and table-row looks from `src/presentation/components/styles.ts` (copied from mfe-tender): 18px cards with the indigo shadow, white fields with a brand-colour focus ring, the brand button's glow, row hover. The font is Inter as in the other remotes (the Geist package is removed). Dialogs keep a visible border for contrast.
- Cards, the primary button and the detail pill tabs follow mfe-tender and mfe-admin (18px card with the indigo shadow, brand button glow, rounded pill tabs). The pill tabs have no colour transition, which axe reads mid-way after a theme switch.

### Added (hardening)

- **Browser suite.** Playwright on Chromium, Firefox and WebKit against `rsbuild preview` with the image's CSP applied. Covers the designer journeys with the real bpmn-js modeler and viewer, keyboard use, and axe-core on every screen.
- **Keyboard "Add element" bar** in the editor, so the palette is usable without dragging.
- **CI and release.** Workflows and scripts aligned with `mfe-dashboard`: coverage gate (80% overall, 95% per domain file), arch-lint, contract check, bundle budget (`.github/scripts/bundle-budget.mjs`), browser job, image build with smoke tests, Trivy, and a release workflow.
- Docs rewritten for the Definition Service design: README, ARCHITECTURE, CONTRIBUTING, test/README.

### Changed (hardening)

- Accessible colour tokens (ink, on-soft, danger, warning); dialogs are modal (portal, `inert` on the rest of the page, focus trap that holds in WebKit); an `h1` on the editor; diff headings fixed; links underlined; the canvas wrapper has a role.
- Palette and context-pad providers register at priority 500 so the allow-list holds in a real browser.
- The module editor navigates after save (`mutateAsync`).

### Fixed (hardening)

- `npm run build` broke with SDK `alpha.10`; `webpack` is now a dev dependency.
- bpmn-js needs no inline styles or eval under the CSP: verified in the browser suite.

### Added

- **Workflow studio remote.** List, detail, BPMN editor, module library, and starter gallery. Module Federation name `workflows`, expose `./App`, dev server port 5005. The shell mounts it at `/t/:slug/workflows/*`.
- **Rsbuild production build.** The platform SDK is a peer. React, React DOM, the OTel API, and the SDK are shell singletons. bpmn-js stays in this bundle. HMR is off so `remoteEntry.js` stays a container.
- **Rstest.** Unit and screen tests live in `test/`. The project does not depend on Vite.
- **Tier 3 metric** `portal_workflows_actions_total`. The inventory is [docs/observability/metrics.md](docs/observability/metrics.md). No platform-shared or domain-shared metric was added.
- **Workspace persistence.** The catalogue is saved with SDK `storage('workflows')`. Connector secrets are omitted from storage and from BPMN. An upload that is not a BPMN process is rejected. New elements are placed on the diagram.
- **Authorization.** Writes require `update:tender` and a workspace that is not read-only. A member with only `read:tender` can look. Create stays disabled.
- **Layered source.** `app`, `presentation`, `application`, `domain`, `infrastructure`, and `shared`. Storage goes through `StudioRepository`. Palette edits, review, upload, and export go through application use cases. Validation rules return catalog codes.
- **Catalogue cache and client UI.** TanStack Query holds the catalogue over the repository. Zustand holds list filters, search, gallery selection, the open diagram, and the version diff. Banner notices are catalog keys translated in the layout.
- **Local commit hook.** `.githooks/pre-commit`, installed with `npm run hooks:install`, refuses secret files, checks workflow hygiene and the Dockerfile digest pin, then typechecks.
- **Project docs and repo hygiene.** [README.md](README.md), [ARCHITECTURE.md](ARCHITECTURE.md), [CONTRIBUTING.md](CONTRIBUTING.md), [VERSIONING.md](VERSIONING.md), and [docs/](docs/README.md), following `web-shell`. Also `.gitattributes`, `CODEOWNERS`, Dependabot, issue and pull request templates, a security policy, and a changelog check on pull requests.
- **Definition Service client.** With `flags.definition_service` on, the catalogue is Definition Service 0.2.0 (`/api/v1`) instead of SDK storage. The dev server proxies that prefix and adds the gateway headers. Local dependencies are in [deploy/definition](deploy/definition). The contract is in [docs/definition-service](docs/definition-service/README.md). The flag stays off until that stack is running.

### Added (engineering baseline)

- **Architecture lint.** `npm run arch-lint` with `.dependency-cruiser.cjs`, and `test/unit/architecture/layers.test.ts`.
- **SDK rules and catalogue tests.** `test/unit/sdk/dependency-rules.test.ts` (two named exemptions for the prototype's raw `fetch`) and `test/unit/i18n/catalogue.test.ts`.
- **Coverage gate.** `npm run test:ci` runs Rstest with Istanbul coverage and `.github/scripts/coverage-gate.mjs`. CI runs it at temporary floors (70% overall, 55% per `src/domain` file) because the prototype is below the 95% target.
- **Domain layer for the Definition Service** (LLD §6): `src/domain/vocabulary.ts` (engine codes), `entities/definition.ts` (types), `value-objects/ids.ts` (record version, workflow key, idempotency key) and `rules/definition.ts` (derived status, publish gate from validation, promote and copy rules, issue code to catalogue key, authoring rules for lanes, default person, SLA duration, task dates and secret fields, draft-conflict plan, retry rule), each tested on both paths. `locales/en/editor.json` holds the friendly issue text. The prototype's own domain types stay until the screens that use them move to the service.
- **D4, the module library, and the editor in module mode** (LLD §7.7, spec D4). The library is server-paged with search and scope in the URL; a module with no active version is marked (the list gives no "archived" flag). One module shows its versions (with publish for a draft, behind a confirm, listing the service's problems if it no longer validates), the contract of the chosen version (open lanes, lanes fixed to a department, steps with the tenant's level words, messages, error codes, whether it names people), and where it is used with a "Behind" mark. A workspace's own module can be created (blank or from a file, with a taken process id and a refused diagram shown), given a new version (a copy of the active one, or a file) and archived (a `MODULE_IN_USE` refusal lists the workflows to change first). Platform modules are read only. **Module mode** (`modules/:moduleId/edit`) reuses the canvas and properties panel with lanes allowed to stay open; because the service has no route to save edits to a module draft, there is no autosave: edits are saved all at once as a new draft version, and while a draft exists it is shown read only. **Closes G1.**
- **D6, connector credentials, and D5, the starter gallery, on the Definition Service** (LLD §7.7, §7.8). D6 (`/connectors`, a tab only for those with `manage:connector-credentials`): one card per connector type from the registry with its `secret_ref` fields, "Replace" and "Remove" on every field (the service cannot say which are set), removal behind the exact confirm text, "nothing was saved" on a 503. The value is write-only: the input is uncontrolled, read once on send, passed to the adapter in one call (not a mutation, whose variables the query cache would keep) and emptied whatever the answer; tests prove the DOM, storage, caches and logs hold no copy. D5 (`/starters`): paged cards by category with a lazy viewer thumbnail and a scope badge, search and category filters in the URL, "Use this starter" into New workflow, upload with the service's refusals listed, delete for a workspace's own starters only. **Closes G8 and G13.**
- **Metrics for every finished action** (`create`, `clone`, `archive`, `start_draft`, `publish`, `promote`, `discard`, `validate`, `export`, `save_starter`, `upload_starter`, `delete_starter`, `write_credential`, `revoke_credential`, and the module actions), counted once with how the Definition Service answered (`failure` for a 4xx, `error` for a 5xx or no answer; an aborted call is not counted) through a `telemetry` port. Only `action` and `outcome` are labels: never an ID, a key, a connector or a value. `docs/observability/metrics.md` and `test/unit/metrics` are updated.
- **D3 properties panel and pickers** (LLD §6.3, §7.3, guide §7 and §8). The panel offers, by element: a **lane** (an active IAM department, which also sets the lane's name when the department's name is allowed, and the outside-party mark; a retired department is shown as retired), a **pool** (outside party), a **user task** (step type, level in the tenant's own words, one default person from the lane's department filtered to the level, due and follow-up dates, each checked against the rules before it is written), a **connector task** (type, one input per field that is not a secret, outputs, and for a secret field "Uses the stored credential" with a link, never an input), a **module call** (module, version pin, the module's open lanes mapped onto this process's lanes, and a person per open step), a **flow out of an exclusive gateway** (condition, default path noted) and a **boundary** (timer deadline, interrupts or not, message name). Changing a level clears the default person; changing a connector type clears its mapping. Every edit is one undoable bpmn-js command built from fresh extension elements (`infrastructure/bpmn/elementModel.ts`, tested against `reference.bpmn` with the real moddle). **Closes G7.**
- **D3, the editor (first half), on the Definition Service** (LLD §7.3 to §7.6). `:workflowId/edit` loads the draft and builds the palette and context pad from `GET /bpmn/allowed-elements` (an element the service does not list is never offered; if the list cannot be loaded the diagram is read only, with no fallback). The modeler registers the `zeebe` extension and is its own lazy chunk (373 kB, 104 kB gzipped). Live validation posts the whole diagram about 1.5 s after the last change, aborts the call in flight when a newer one starts, and fills a problems panel (errors first, friendly text for known codes, the service's words otherwise, click to select) and a badge on each named element. Autosave sends the draft's lock token as `If-Match` about 2 s after the last change, only for what changed, and handles `DRAFT_CONCURRENCY` both ways: with `current_record_version` a dialog (reload theirs, or download mine then reload; saving stops until the user chooses), without it one retry. Publish is enabled only after a validation with no error and no save pending; it handles `STRUCTURAL_DIVERGENCE` (comparison, confirm, `force_publish_structural`, new key), `BPMN_VALIDATION_FAILED`, `ASSIGNEE_INELIGIBLE`, `DRAFT_CONCURRENCY`, `INVALID_VERSION_STATUS` and failures. Discard confirms first. A diagram holding content the model would drop (an unknown zeebe element) opens read only and is never saved. Closing the tab with unsaved changes warns; leaving the editor saves what is left. 
- **D2, the workflow detail, on the Definition Service** (LLD §7.2). The header shows the derived status and "Start a draft" or "Edit draft" (a 409 `DRAFT_ALREADY_EXISTS` opens the existing draft); a needs-attention banner lists the affected steps by name. Tabs: Overview (active version, archive with its 409 and 503 answers, "View runs" as a cursor-paged list from Execution instead of a count), Versions (paged, with View, Export as `<key>-v<n>.bpmn`, Compare, Promote, Clone, Save as starter and Re-check, each hidden for a reader and for a version it does not apply to), Nodes (steps with names, the tenant's level words, default people and outside waits) and Diff (two versions, links from the Versions tab). The Usage tab is gone and its address redirects. The read-only viewer (`presentation/features/viewer`) is its own lazy chunk; bpmn-js is not in the main chunk (main 140 kB, viewer 213 kB, modeler 373 kB before gzip).
- **D1, the workflow list, on the Definition Service** (LLD §7.1). Server-paged by `page` and `limit`; search, status, draft and "Needs attention" filters held in the URL; a derived status chip; columns limited to what the list returns. The New workflow dialog creates from a blank canvas, a starter or an uploaded BPMN file (10 MB limit checked first), mints one Idempotency-Key per intent and renews it when the form changes, and shows a taken key on the key field, a refused diagram as a list (friendly text for known codes), the plan limit as a prompt, and a failure as "nothing was saved". `/workflows/new?starter=<id>` opens it with that starter chosen. `Dialog` now traps focus, closes on Escape and returns focus. Clone and archive left the list (they belong to D2).
- **Definition Service ports and adapters** (LLD §3, §5; not wired into the screens yet): ten ports under `src/domain/repositories` (workflow, version, draft, validation, module, starter, BPMN catalogue, credential, people, runs link) and their adapters under `src/infrastructure/api` on the SDK `ApiClient`, with readers and mappers (a missing field is a `MappingError`) and the Workflow problem adapter (`code ?? errorCode`, `invalid_params ?? validationErrors`, `trace_id ?? traceId`). Keyed POSTs retry on 429/502/503/504 with the same `Idempotency-Key`; the SDK sets that header on POST only, so PUT and DELETE carry none. The credential write is never retried and drops the secret path from the answer.
- **Contract tests.** `test/contract` runs every adapter through the real SDK client with a stubbed `fetch` against pinned copies of the Definition, Execution and three IAM Swagger files (`npm run contracts:check`, `contracts:pin`). `docs/definition-service/openapi.yaml` is checked byte-identical to the pinned Definition file.
- **zeebe moddle extension** (`src/infrastructure/bpmn`), written from the BPMN Designer Guide §7, not from Camunda's packages. `test/unit/bpmn` opens `reference.bpmn`, round-trips it, reads every editor field, and flags a connector input that names a `secret_ref` field. A zeebe element the descriptor lacks is dropped with a warning on read; the editor must refuse to autosave over that warning.
- **ADR 0006** supersedes ADR 0005: the Definition Service is the only source.

### Changed

- **Workflow routes.** `:workflowId/edit` is the editor; `:workflowId/editor` redirects to it. `new` is reserved.
- **Removed from the editor:** the prototype modeler, the properties panel, the hard-coded palette, the lock notice, the client-side publish gate's use in the editor, and every secret field (G5, G6, G8, G9). The editor's draft store and the shell search store are gone.
- **Writes are gated by `manage:workflows`**, not `update:tender`. web-shell does not hold the key yet, so no write control shows until it does ([docs/lld/web-shell-change-draft.md](docs/lld/web-shell-change-draft.md)). The layout's own search box is gone (D1 has its own, in the URL).
- **Fixture catalogue.** The `flags.definition_service` branch, the eager catalogue loader, `infrastructure/definition/*`, the raw `fetch` client and then the whole prototype engine (reducer, seed, storage, diagram and validation rules, the editor draft and the in-memory credentials) are deleted. No fixture remains in the remote: the module library moved to the service with D4. `zustand` is removed (nothing needed client UI state any more). The coverage floors rise to 80% overall and 95% for every domain file.

- **Platform packages.** `frontend-sdk`, `webpack-preset` and `eslint-plugin` move from `1.0.0-alpha.6` to `1.0.0-alpha.10`, together, matching web-shell and mfe-admin.
- **Metric scope.** `ownerDomain` moves from `portal` to `workflow` (a registry domain in the SDK). `portal_workflows_actions_total` becomes `workflow_workflows_actions_total`. web-shell's `config/remotes.local.json` still lists `portal` for this remote.
- **Removed.** The remote's own theme picker, brand logo and sign-out (`ThemePicker`, `BrandLogo`, `goToSignIn`, the theme storage in `presentation/`) and their catalogue keys. Standalone still reads the stored theme from `infrastructure/storage/theme.ts`.
- **Layout.** The remote no longer draws its own header, brand, theme picker or sidebar. The shell owns them. The remote keeps a tab strip (Workflows, Modules, Starters) and the search box.

### Known gaps

- **The Definition Service is off by default.** Turning `flags.definition_service` on replaces the fixture catalogue. Generated diagrams declare the Zeebe namespace and still omit `dept_id` and task definitions, so the service can refuse a palette diagram. Gateways, conditions, and Org & Membership pickers are not in the editor yet ([ADR 0005](docs/adr/0005-definition-service.md)).
- **Signed-out storage.** With the flag off, a standalone reload drops created workflows because SDK storage no-ops for the anonymous namespace.
- **No credential vault.** Secrets exist only in the open page's memory.
- **No release workflow.** Nothing in this repo tags an image, signs it, or opens a GitHub Release. `package.json` stays `0.0.0` until the first tag.
- **CI is typecheck, lint, arch-lint and tests with a coverage gate at temporary floors.** There is no image scan or Playwright job ([ADR 0003](docs/adr/0003-test-runner.md)).
- **`platform-design-system` is not in this registry.** Buttons stay in `presentation/components/ui.tsx` ([ADR 0002](docs/adr/0002-platform-sdk.md)).
- **CI Node is 22. The image builder is Node 26.**

### Current architecture notes

- A static remote. The production process is nginx on 8080 (uid 101). No API server in this repository.
- The shell owns sign-in. This remote reads the SDK for the user, permissions, storage, copy, and metrics.
- Writes use `update:tender` and `useReadOnly()`, the same permission family as drafting. There is no `update:workflow` permission.
- Connector secrets are never labels on a metric and never fields in stored JSON or BPMN.
