# mfe-workflow-designer — Low-Level Design

## Tender Management SaaS Platform — Workflow Designer Remote (`workflows`)

| | |
|---|---|
| Repository | `BCBP-SOLUTIONS-FZC-LLC/mfe-workflow-designer` (private) |
| Status | **Design baseline, draft for review.** This document is the target design for the remote. It was written from the Workflow Product and Screen Specification v0.1 and the Workflow Definition Service Swagger, and checked against the code on `main` (`1835d28`, 2026-11-30), `mfe-admin`'s LLD and web-shell `0.5.0`. The code today is a prototype that runs mostly on a fixture catalogue; §2.3 records each gap between it and this design. Once code meets a section, the code wins and this document is corrected |
| Deliverables | Container image `ghcr.io/bcbp-solutions-fzc-llc/mfe-workflow-designer` and the release `dist` tarball (proposed, as `mfe-dashboard`). `package.json` is private (`0.0.0`); nothing is published to npm |
| Version | LLD `0.1`, 2 December 2026. Code `0.0.0`, unreleased: no tag, no image |
| Host | `web-shell`, which mounts this remote at `/t/<slug>/workflows/*` (`RemoteBoundary remote="workflows"`, no props; `WORKFLOWS_REMOTE = 'workflows'`). Its sidebar has one "Workflows" link and no sub-menu. Local manifest: `ownerDomain: portal` (§4.1, §15 item 12) |
| Platform SDK | `@bcbp-solutions-fzc-llc/frontend-sdk` `1.0.0-alpha.6` today (peer `^1.0.0-alpha.6`); web-shell `0.5.0` and `mfe-admin` are on `1.0.0-alpha.10` (§15 item 1) |
| Runtime | React 19, React Router 7, Tailwind 4 + daisyUI 5, TanStack Query 5 (ADR 0004), Zustand 5 (client UI state), `bpmn-js` 18 (modeler and viewer); Rsbuild 2 (Rspack); Rstest (ADR 0003); nginx on port 8080 |
| Source of requirements | **Workflow Product and Screen Specification v0.1** (`workflow-product-screen-spec.md`, 1 Dec 2026, frontend workspace): §1, §2.1 (design-time model), §3 (WF-UX-1…15), §4 (routes and permissions), §5.1 (authoring lifecycle), §6 D1–D6 and O5, §7 (shared components), §9 (errors), §10 (plan gating), §11.1 (API map), §12, §13 (phase 2), §14. "§" below is that spec unless stated |
| Upstream contracts | Workflow Definition Service Swagger `1.0.0` (`docs/workflow-swagger/workflow-definition-service.yaml`; this repo's `docs/definition-service/openapi.yaml` is byte-identical, checked 2026-12-02); Execution Service Swagger `1.0.0` (D2 "View runs" only); `workflow-connectors` S-Appendix "BPMN Authoring Reference for UI Implementers"; this repo's [BPMN Designer Guide](../bpmn-designer-guide.md) (the element reference, built from the Swagger and the Workflow hand-over `docs/definition-service/integration.md`); `iam-product-screen-spec.md` (P-3, P-9, P-12, `GET /departments`, `POST /users:batch`); platform-reactcommon LLD and design doc |
| Siblings | `mfe-admin` (API adapters, contract tests, interim identity components), `mfe-dashboard` and `mfe-tender` (Workflow consumers; their LLDs 1.23 and 1.6 share open items with this one) |
| Not in this remote | B1/B2 (`mfe-dashboard`), C7/C7a/C7b (`mfe-tender`), E2a (`mfe-admin`), O5 global modules and starters (operator console), the Execution and Stream Gateway calls of other screens |

### Revision history

| Version | Date | Change |
|---|---|---|
| 0.1.10 | 2026-12-06 | Re-read against the updated workflow spec (6 Dec 2026). The only change is WF-UX-5: node override now answers `200` with the override record (stored, reassign signal accepted, assignment may not have moved: re-read the task). It is an Execution action on running tasks, outside D1–D6, so the designer is unchanged by it. A full pass of D1–D6, WF-UX-1…15 and §9.2 against the code found four gaps, now closed: the "Fix in a draft" action on the D2 banner, the "v{n} is current" text on D4's Used by, times shown in the viewer's time zone (WF-UX-14), and the two idempotency answers (WF-UX-6). |
| 0.1.9 | 2026-12-02 | Step 9: browser suite (Chromium and WebKit run; Firefox could not launch in the sandbox) with axe and the image CSP, accessibility fixes, bundle budget, CI and release workflows, image build, smoke tests and Trivy run locally (clean). G14 closed except what only CI can run (Firefox, Cosign, release workflow). B5 resolved: no CSP violation from modeler or viewer. Docs rewritten. |
| 0.1.8 | 2026-12-02 | Step 8: D4 and the editor's module mode on the service; the last fixtures deleted (G1 closed); zustand removed. New questions for the Workflow team: no route saves edits to a module draft (module mode saves a whole new version), and the module list carries no archived flag. |
| 0.1.7 | 2026-12-02 | Step 7: D6 and D5 on the service; metrics for every finished action through a telemetry port; the prototype engine (reducer, seed, storage, rules) deleted, leaving only the fixture module library for D4. G8 closed; G1 open for the module library only; coverage floors 80% / 95%. |
| 0.1.6 | 2026-12-02 | Step 6b: the properties panel, IAM pickers, connector forms and module-call mapping (G7 closed). Open with the Workflow team: the key of a module call's `Depts` mapping (the module lane's name or its id; the editor uses the contract slot's label). |
| 0.1.5 | 2026-12-02 | Step 6a: D3's canvas, palette from the allow-list, live validation, autosave with both conflict paths, publish and discard; G5, G6 (palette), G8 (editor side) and G9 closed. G7 and the connector forms wait for the properties panel (6b). Modeler chunk 373 kB (104 kB gzip). |
| 0.1.4 | 2026-12-02 | Step 5: D2 and its tabs on the service; the viewer as a lazy chunk; Usage tab removed (G10 closed). Measured bundle (§15 item 11): main chunk 140 kB (39 kB gzip), viewer 213 kB (62 kB gzip), modeler 373 kB (104 kB gzip). |
| 0.1.3 | 2026-12-02 | Step 4: D1 and the New workflow dialog on the service; the flag path and the eager loader deleted (G2 closed, G1 and G10 partly); writes gated by `manage:workflows`; routes `new` and `:workflowId/edit` (G12 partly). |
| 0.1.2 | 2026-12-02 | Step 3: ports, adapters, problem adapter, zeebe moddle extension, contract tests. Swagger facts recorded in §7.5 and §7.10: the SDK sends `Idempotency-Key` on POST only (PUT and DELETE carry none; the draft save is guarded by `If-Match`); a registered moddle namespace drops unknown elements with a warning. |
| 0.1.1 | 2026-12-02 | [BPMN Designer Guide](../bpmn-designer-guide.md) added as the element reference; §15 item 8 corrected: the hand-over recommends `zeebe-bpmn-moddle` (element templates are what does not apply) |
| 0.1.1 | 2026-12-02 | `alpha.10` upgrade, ADR 0006, engineering baseline, `ownerDomain` `portal` → `workflow` (metrics `workflow_workflows_*`); G15 closed, G14 in progress. |
| 0.1 | 2026-12-02 | First LLD. Target design for D1–D6 from the workflow spec and the Definition Swagger `1.0.0`; current-state gap register (§2.3) from `main` at `1835d28` and the uncommitted `AppShellLayout` change (page outlet and tab strip only); alignment with `mfe-admin` LLD 0.1.17 and web-shell `0.5.0` (§15) |

### Table of Contents

1. [Document Overview](#1-document-overview)
2. [Responsibilities and Boundaries](#2-responsibilities-and-boundaries)
3. [Architecture and Source Layout](#3-architecture-and-source-layout)
4. [Runtime Contract with the Shell](#4-runtime-contract-with-the-shell)
5. [Platform SDK Usage](#5-platform-sdk-usage)
6. [Domain Model](#6-domain-model)
7. [Key Flows](#7-key-flows)
8. [Authorization (UI hints)](#8-authorization-ui-hints)
9. [i18n](#9-i18n)
10. [State and Storage](#10-state-and-storage)
11. [Failure Handling](#11-failure-handling)
12. [Build, Image, Configuration and Release](#12-build-image-configuration-and-release)
13. [Security](#13-security)
14. [Testing](#14-testing)
15. [Open Items](#15-open-items)

---

## 1. Document Overview

This LLD records what the remote promises its host (the exposed module, routes, shared modules, SDK dependencies) and how it authors workflows against the Definition Service: the screens D1–D6, the calls behind each action, the editor's rules, and how each failure is shown.

The Definition Service is **Built**: every route this remote calls is in its Swagger and router code (§0.2, §11.1). Unlike the other remotes, the designer has a real backend from the start, but the code still defaults to a fixture catalogue in SDK storage behind `flags.definition_service` (ADR 0005). Moving the default to the service, screen by screen, is the main build work (§2.3).

Maturity labels are the spec's: **Built** (in the Swagger and router code), **Designed** (approved LLD only), **Proposed** (HLD only). A **Gap** is something the screens need that no service provides yet; it is numbered `WF-FE-Q*` (§14 of the spec) and repeated in §15 here.

## 2. Responsibilities and Boundaries

### 2.1 In scope

| Screen | Purpose | Route (under the basename) | Backend |
|---|---|---|---|
| D1 Workflow list | List, filter, create (blank, starter, upload) | `workflows` | Built |
| D2 Workflow detail | Header, needs-attention banner, Versions, Nodes, Diff tabs; start a draft, promote, clone, save as starter, export, re-check, archive, "View runs" | `workflows/:workflowId` (`/versions`, `/nodes`, `/diff`) | Built |
| D3 BPMN editor | `bpmn-js` modeler limited to the allowed elements; properties panel; lanes as departments; live validation; autosave with the draft lock token; publish; discard | `workflows/:workflowId/edit`; `workflows/new?starter=<id>` | Built |
| D3 module mode | The same canvas for a tenant module's draft version (open lanes allowed) | `workflows/modules/:moduleId/edit` | Built |
| D4 Module library | Tenant and platform modules, versions, contract, usages; new module, new version, publish, archive | `workflows/modules`, `workflows/modules/:moduleId` | Built |
| D5 Starter gallery | Cards by category with a BPMN thumbnail; use, upload, save from D2, delete | `workflows/starters` | Built |
| D6 Connector credentials (new) | Write-only secrets per connector type and field | `workflows/connectors` | Built |
| Page outlet and section tabs | `AppShellLayout`: a tab strip (Workflows, Modules, Starters, Connectors) and an `MFEErrorBoundary` per page. web-shell draws the header, sidebar, user menu and sign-out | `app/layouts` | n/a |
| The `workflows` message catalogue, Tier 3 metrics `portal_workflows_*` | | `app/configuration`, `infrastructure/telemetry` | n/a |

### 2.2 Out of scope (owned elsewhere)

| Concern | Owner |
|---|---|
| Sign-in, tokens, session, sign-out, workspace switch, the frame (header, sidebar, user menu) | web-shell and SDK `/auth` |
| Whether an action is allowed | The Definition Service (`AdminRoles`: `tenant_admin`, `tenant_owner`) and the gateway. This remote only hides what the user cannot do |
| Role → UI permission map | web-shell `src/domain/rules/permissions.ts` (§8, §15 item 3) |
| Running workflows: instances, tasks, runs per Stage, interventions | Execution Service; screens in `mfe-dashboard` (B1, B2) and `mfe-tender` (C7, C7a, C7b) |
| Which workflow runs which tender Stage | Not stored by Definition (WF-FE-Q4): Tender Service or a future Definition field |
| Departments, levels, level labels, members | IAM (P-3, P-9, P-12, catalogue); administered in `mfe-admin` (E3) |
| Global modules and starters | Operator console O5 (`platform_operator`, WF-FE-Q11) |
| Connector execution, the secret store | `workflow-connectors` worker and the tenant's secret store, reached only through `POST`/`DELETE /connectors/credentials` |
| Hosting, the manifest, SRI, kill switch | Platform deployment, web-shell, SDK `/mfe` |

### 2.3 Current state and gap register (from `main` at `1835d28`)

| # | Today | Target (this LLD) | Section |
|---|---|---|---|
| G1 | Catalogue in SDK `storage('workflows')` with a fixture seed; the Definition Service only behind `flags.definition_service` (default off) | The Definition Service is the only source in the remote; fixtures live in tests and the standalone page only | §3, §7 |
| G2 | `loadDefinitionCatalogue` reads every workflow, then every version of each, then every module contract, before the first paint (all pages, N+1) | One query per screen: D1 is server-paged (`page`, `limit`, `search`, `status`, `is_valid`, `has_draft`); D2 reads the workflow and pages its versions; the editor reads the draft only | §7.1, §7.2 |
| G3 | `infrastructure/definition/client.ts` calls `fetch` directly and makes a new `Idempotency-Key` per request | The SDK's `ApiClient` with route templates (as `mfe-admin`); one `Idempotency-Key` per user intent, reused on automatic retry (WF-UX-6) | §5, §7.10 |
| | *Closed 2026-12-02:* `definition/client.ts` and the `WorkflowProvider` `fetch` are deleted; every call to the service goes through the SDK `ApiClient` adapters (`infrastructure/api`, `test/contract`). D1 uses them; D2 to D6 move onto them in steps 5 to 8 | | |
| G4 | Writes gated by `update:tender` (which `tender_admin` holds; the service then answers `403`) | `manage:workflows`, `manage:connector-credentials`, `read:workflows` (§4.3) | §8 |
| G5 | Client-side `validateWorkflow` (start, end, a task, a person, module, connection, credentials) is the publish gate | Live `POST /workflows/validate` (debounced) is the source of issues; client rules only for instant hints | §7.4 |
| G6 | A hard-coded palette (`PALETTE_ITEMS`) and no connector registry | Palette and context pad from `GET /bpmn/allowed-elements`; connector forms from `GET /connectors/registry` (WF-UX-12) | §7.3 |
| G7 | Diagrams omit `dept_id`, `zeebe:taskDefinition`, `candidateGroups`, `candidateUsers`, gateways and conditions; people come from a 4-row `PEOPLE` fixture; step types are `Review`/`Approval`/`Clarification`/`Handover`/`Notify` | Lanes carry `dept_id` (IAM active departments); user tasks carry step type `prep`/`review`/`approve`, level and one default person (IAM P-9 filtered to the level); gateways with conditions | §6.3, §7.3 |
| G8 | Connector secrets typed in the editor and kept in page memory (`state.credentials`, `NodeConfig.credentialRef`) | Secrets only in D6, write-only, never in the editor, the diagram or memory after submit (WF-UX-11) | §7.8, §13 |
| G9 | A "lock notice" (`lockedBy`) blocks editing | No presence signal exists (WF-FE-Q14): only the 30 s edit lock per save and `DRAFT_CONCURRENCY` | §7.5 |
| G10 | D1 shows validity, stage binding, published by/at; D2 shows running instances and a Usage tab | Not in `WorkflowSummary` (WF-FE-Q8, Q4): "Needs attention" filter chip from `is_valid=false`; D2 "View runs" link to Execution `GET /instances?workflow_version_id=` | §7.1, §7.2 |
| G11 | Version state `retired` | `DRAFT`, `PUBLISHED`, `ARCHIVED` (+ "Needs attention" for `is_valid=false`) | §6.1 |
| G12 | Routes `:workflowId/editor` and `…/usage`; no `new?starter=`, `modules/:moduleId`, `connectors` | The spec's routes (§4.4) | §4.4 |
| | *Progress 2026-12-02 (step 4):* **G2 closed** (the eager loader is deleted; D1 reads one page at a time). **G1** open until D2 to D5 leave the fixture catalogue. **G10** closed (D1 has no validity, stage or published-by columns and a "Needs attention" chip; D2 has no Usage tab and "View runs" instead of a count). **G12** has `new`, `new?starter=` and `:workflowId/edit` (with `/editor` redirecting); `modules/:moduleId` and `connectors` come with D4 and D6 | | |
| | *Progress 2026-12-02 (step 6a):* **G5 closed for the editor** (it no longer uses the client-side gate; `domain/rules/validation.ts` goes with the fixture provider). **G6 closed for the palette** (built from the allow-list); the connector registry's forms come with the properties panel. **G8 closed in the editor** (no secret field, none in memory); the fixture provider's credentials go with it. **G9 closed** (no lock notice). **G7** open: lanes, step types, levels, people and gateways are the properties panel (6b) | | |
| | *Progress 2026-12-02 (step 6b):* **G7 closed**: lanes carry `dept_id` from IAM's active departments, user tasks carry step type, level and one default person (P-9 filtered to the level), and conditions, boundaries, connector inputs and module-call mappings are written as the guide says | | |
| | *Progress 2026-12-02 (step 7):* **G8 closed**: the editor has no secret field, D6 holds the value only until the call returns, and the prototype's in-memory credentials are deleted with the engine. **G13 closed** (D6). **G1** is down to the module library fixtures (`FixtureModulesProvider`), which go with D4 in step 8. **G14**: coverage floor 80% overall and 95% per domain file | | |
| | *Progress 2026-12-02 (step 8):* **G1 closed**: the Definition Service is the only source in the remote and no fixture remains (ADR 0006 is now true in the code). D4 is on the service, platform modules read only | | |
| G13 | No D6 screen | D6 | §7.8 |
| G14 | CI runs typecheck, lint and tests only: no coverage gate, arch-lint, browser or axe suite, image scan or release workflow | As `mfe-dashboard` / `mfe-admin` | §12, §14 |
| | *Progress 2026-12-02:* arch-lint, layer, SDK-rule and catalogue tests, and a coverage gate at temporary floors (55% / 60%) are in CI. Browser and axe suites, image smoke, Trivy, the 95% bar and the release workflow are still open | | |
| G15 | The remote drew its own header, sidebar, theme picker and sign-out (an uncommitted change on `main` already reduces it to the page outlet and a tab strip) | Page outlet and tabs only. **Closed 2026-12-02** (uncommitted on `feature/workflow-designer`; ThemePicker, BrandLogo, sign-out removed) | §2.1 |

## 3. Architecture and Source Layout

The Frontend Architecture Constitution's layers (ADR 0001), as today, with the catalogue split into ports per resource. Brackets show what each layer may import.

```
src/
├── App.tsx                                exposes ./App: re-exports app/routes/App.tsx (default App, workspaceBasename)
├── app/                                   composition root (every layer)
│   ├── routes/App.tsx                     routes (§4.4), basename, QueryClientProvider, DependenciesProvider
│   ├── layouts/AppShellLayout.tsx         page outlet, section tabs, MFEErrorBoundary per page (resetKeys = path)
│   ├── providers/                         composition (which adapter backs each port), useWorkflowAccess (§8)
│   ├── bootstrap/                         main.tsx (standalone), remote.ts (empty entry)
│   └── configuration/                     i18n.ts (registerNamespace 'workflows'), locales/en.json, locales/en/<screen>.json
├── presentation/                          UI (application, domain types, shared)
│   ├── pages/                             WorkflowList, WorkflowDetail (+ tabs), Editor, ModuleLibrary, ModuleDetail,
│   │                                      StarterGallery, ConnectorCredentials
│   ├── features/editor/                   BpmnModeler (bpmn-js modeler), palette/context-pad providers from the allow-list,
│   │                                      PropertiesPanel (user task, lane, gateway, flow, call, connector, boundary),
│   │                                      ProblemsPanel, element badges
│   ├── features/viewer/                   BpmnViewer (viewer only; D2 read-only view, D5 thumbnails)
│   ├── features/*                         TanStack Query hooks per screen (queries and mutations), key factory
│   ├── components/                        UI controls; interim identity components (user chip, department label,
│   │                                      eligible-person picker) until the shared package exists (§15 item 4)
│   └── state/                             Zustand: list filters, open dialogs, editor selection (no server data)
├── application/                           use cases; no React, SDK or browser (domain, shared)
│   ├── use-cases/                         createWorkflow, startDraft, saveDraft, validateDraft, publishDraft, discardDraft,
│   │                                      promote, clone, archive, saveAsStarter, export, module and starter commands,
│   │                                      writeCredential, revokeCredential
│   ├── queries/                           query keys (§10), list filter parsing, derived status, diff grouping
│   └── ports/telemetry.ts                 WorkflowsTelemetry
├── domain/                                pure TypeScript (nothing)
│   ├── entities/                          WorkflowSummary, WorkflowDetail, Version (status, is_valid, validation_errors,
│   │                                      record_version, module_refs), PlanNode, PlanWait, VersionDiff, Module,
│   │                                      ModuleContract, ModuleUsage, Starter, ConnectorType, ConnectorField,
│   │                                      AllowedElement, BpmnIssue
│   ├── value-objects/                     RecordVersion, WorkflowKey (1–255, immutable), IdempotencyKey
│   ├── rules/                             derivedStatus, publishEnabled, canPromote, issueText (code → catalogue key),
│   │                                      authoring rules (lane name, one default person, SLA duration and date forms,
│   │                                      secret_ref fields never authored), planConflict (DRAFT_CONCURRENCY with/without
│   │                                      current_record_version)
│   └── repositories/                      WorkflowPort, VersionPort, DraftPort, ValidationPort, ModulePort, StarterPort,
│                                          BpmnCatalogPort (allowed elements, connector registry), CredentialPort,
│                                          PeoplePort (IAM), RunsLinkPort (Execution, D2 only)
├── infrastructure/                        implementations (application, domain, shared)
│   ├── api/                               one adapter per port on the SDK ApiClient; readers and mappers (snake_case →
│   │                                      domain; a missing field is a MappingError); problem.ts (§11.1)
│   ├── bpmn/                              moddle extension for the zeebe namespace (taskDefinition, assignmentDefinition,
│   │                                      properties dept_id / ignore, ioMapping, calledElement), XML read/write helpers
│   ├── configuration/standalone.ts        the standalone page: runtime.json, initializeCore, setRuntimeConfig
│   ├── storage/                           theme preference only (no catalogue, no secrets)
│   └── telemetry/metrics.ts               portal_workflows_* through /metrics
└── shared/                                constants (APP_ID = 'workflows'), hooks (useDismiss, useFocusTrap, useDebounced)
```

Rules (enforced by `npm run arch-lint` with `.dependency-cruiser.cjs` and `test/unit/architecture/layers.test.ts`, to be added, §15 item 10): `domain` and `application` import no React, SDK, `bpmn-js` or browser API; `bpmn-js` is imported only by `presentation/features/editor`, `presentation/features/viewer` and `infrastructure/bpmn`; TanStack Query only by `presentation/features/*` and `app/`; SDK storage, metrics and config never by `presentation/`; no cycles. The fixture seed (`infrastructure/storage/seed.ts`) moves to `test/fixtures` and the standalone page.

## 4. Runtime Contract with the Shell

This is the SemVer surface ([VERSIONING.md](../../VERSIONING.md)).

### 4.1 Container

| Item | Value |
|---|---|
| Container name / global | `workflows`, `var __platform_mfe_workflows` (the preset's `containerName('workflows')`) |
| Exposed module | `./App` → `src/App.tsx` (default `App`, named `workspaceBasename`) |
| Chunk loading | Relative to `remoteEntry.js`; every lazy chunk pinned by sha384 in `remoteEntry.js`. The modeler (editor routes) and the viewer are **separate lazy chunks** so D1 does not load `bpmn-js` (§12.1) |
| Images and fonts | Imported from `src/`, never root-relative. `bpmn-js` and `diagram-js` CSS and the `bpmn-font` are imported through the build, served from the remote's path |
| Manifest entry | `"workflows": { "entry", "version", "ownerDomain", "integrity" }` from `dist/remote-manifest-entry.json`. `ownerDomain` is `portal` in `config/remotes.local.json` today; confirm against the SDK's `DOMAINS` (§15 item 12) |

### 4.2 Shared modules

As the siblings: `react`, `react/jsx-runtime` (`^19.0.0`) and the SDK subpaths (`import: false`) are strict singletons from the shell. `react-router-dom`, TanStack Query, Zustand and `bpmn-js` are bundled, not shared. `test/integration/remote-entry.test.tsx` (to be added, as `mfe-dashboard`) checks that every share key is one the shell provides and no SDK code is bundled.

### 4.3 Props

`userLabel?`, `onLogout?`, both optional and unused once the frame is the shell's. A new required prop is a MAJOR change; removing these two is planned for `1.0.0`.

### 4.4 Routes

The remote's own `BrowserRouter` with `basename = workspaceBasename(pathname)` (e.g. `/t/acme`), routing `/workflows/*`. Standalone serves `/workflows/*` with no basename.

| Screen | Path | Route template |
|---|---|---|
| D1 | `workflows` | `/t/:slug/workflows` |
| D2 | `workflows/:workflowId` (tabs `versions`, `nodes`, `diff`; overview is the index) | `/t/:slug/workflows/:workflowId[/<tab>]` |
| D3 | `workflows/:workflowId/edit` | `/t/:slug/workflows/:workflowId/edit` |
| D3 new from starter | `workflows/new?starter=<id>` (opens D1's New workflow dialog prefilled, then D3) | `/t/:slug/workflows/new` |
| D4 | `workflows/modules`, `workflows/modules/:moduleId`, `workflows/modules/:moduleId/edit` | `/t/:slug/workflows/modules[/:moduleId[/edit]]` |
| D5 | `workflows/starters` | `/t/:slug/workflows/starters` |
| D6 | `workflows/connectors` | `/t/:slug/workflows/connectors` |

`modules`, `starters`, `connectors` and `new` are reserved and never workflow IDs (IDs are UUIDs). The old paths `:workflowId/editor` and `:workflowId/usage` redirect for one release. Each page registers its template with `useRouteTemplate`. Links to other remotes (the dashboard, a tender, `mfe-admin`'s E3) go through SDK `/nav` `navigate(appId, '/t/<slug>/…')`; web-shell `0.5.0` remounts a remote when `navigate()` moves inside it.

## 5. Platform SDK Usage

Anything the SDK provides is used from the SDK, through public subpaths only (lint `@bcbp-solutions-fzc-llc/eslint-plugin`; `test/unit/sdk/dependency-rules.test.ts`, to be added as in the siblings).

| Concern | SDK API |
|---|---|
| User, sign-out (until the props go) | `useCurrentUser`, `useSignOut` (`/react`) |
| Basename, route naming, cross-remote links | `slugFromPath` (`/auth`), `tryGetConfig` (`/config`), `useRouteTemplate` (`/react`), `navigate` (`/nav`) |
| Permissions, read-only tenant | `useHasPermission`, `Can`, `useReadOnly` (`/react`) |
| API calls | `createApiClient({ mfe: 'workflows' })` / `useApiClient` with route templates from `/v1/…` (the client adds the same-origin `/api`), as `mfe-admin` §5. Replaces `client.ts`'s raw `fetch` (G3). Mind the client limits `mfe-admin` found (§15 #18 there: `/users:batch`, repeated query keys) |
| Problems | `isProblemError` (`/problem`), `problemMessage` (`/i18n`) for generic text; the Workflow problem adapter (§11.1) for codes and fields |
| Messages, dates, numbers | `registerNamespace`, `useT('workflows')`, `formatDate`, `formatNumber` |
| Logs, metrics, render errors | `getLogger({ mfe: 'workflows' })`, `getServiceMeter`, `MFEErrorBoundary` |
| Storage | `storage('workflows')`: theme preference only |
| Flags | `getFlag` only for staged rollout of a screen, never to choose a fixture backend in production (ADR 0005 to be superseded, §15 item 9) |
| Standalone page | `loadRuntimeConfig`, `initializeCore`, `setRuntimeConfig` (`infrastructure/configuration/standalone.ts`) |
| Tests | `createTestPlatform`, `mockApi` (`/testing`) |

## 6. Domain Model

### 6.1 Design-time types (from the Definition Swagger)

| Type | Fields | Rules |
|---|---|---|
| `WorkflowSummary` | `id`, `key` (unique in the tenant, case-sensitive, immutable), `name`, `description`, `activeVersionId?`, `activeVersionNumber?` (omitted, never null, when none), `hasDraft`, `createdAt`, `updatedAt` | List columns available: name, key, active version number, has draft, created, updated |
| Derived status (`derivedStatus`) | active version → "Published v{n}" (+ "Draft in progress" when `hasDraft`); no active + draft → "Draft"; neither → "Archived" | "Archived" in the filter means "no active version", which includes never published |
| `Version` | `id`, `status` `DRAFT`/`PUBLISHED`/`ARCHIVED`, `versionNumber?` (none on a draft), `isValid`, `validationErrors[{nodeId, error}]`, `bpmnXml`, `moduleRefs`, `recordVersion` (draft lock token), `createdByUserId`, `publishedAt?` | At most one draft per workflow; published versions are frozen; publishing makes the draft active at once; running instances keep their version |
| `isValid` | `false` when IAM removes or demotes a version's default person | Not BPMN validity. An invalid **active** version blocks new runs (`VERSION_INVALID`) until a fixed draft is published or a valid older version is promoted |
| `PlanNode` | `nodeKey` (`<department id>/<node id>`), `nodeId`, `name?`, `stageType`, `roleLevel`, `department {id, label, iamDepartmentId?}`, `defaultUserIds[]` | Read from a published or archived version (`getVersionNodes`) |
| `PlanWait` | `key`, `kind` `receive_task`/`message_boundary`, `message` | "Waits for an outside answer" |
| `VersionDiff` | `changeType` `STRUCTURAL`/`METADATA_ONLY`, departments added/removed, stage changes, step changes (before/after), metadata changes | A draft can be compared (compiled on the fly) |
| `Module` | `id`, `scope` `tenant`/`global`, `name`, `description`, `processId` (fixed), active version, archived; versions; `ModuleContract`: slots (open / fixed department), tasks by `assigneeKey` (level, default people), messages, error codes, "names people"; `ModuleUsage`: workflow, its version, module version used, behind | Platform (global) modules are read-only here |
| `Starter` | `id`, `scope`, `name`, `description`, `category` (≤ 64), `bpmnXml`, `sourceWorkflowVersionId?` | A starter is a copy, not a link |
| `ConnectorType` | `type` (`storage`, `send-email`, `rest-call` today), `displayName`, `description`, `inputs[]`, `outputs[]`, `retry` | Fields: `name`, `kind` (`string`, `bool`, `int`, `float`, `enum`, `list`, `map`, `any`, `document_ref`, `secret_ref`, `timestamp`), `required`, `enumValues?`, `condition?`, `description?` |
| `AllowedElement` | the allow-list from `GET /bpmn/allowed-elements` (`elements[]`) | Blocked: script and business-rule tasks, transactions, ad-hoc and complex constructs, compensation/cancel/conditional/link events, loop markers |
| `BpmnIssue` | `nodeId` (empty = whole document), `code` (`BpmnErrorCode`, 55 today, extensible), `severity` `error`/`warning`, `message` | An unknown code is a generic issue with the server's message |

### 6.2 Limits

| Limit | Value | Where |
|---|---|---|
| Key, name | 1–255; key immutable, unique (`409 DUPLICATE_TEMPLATE_KEY`) | D1, clone |
| Description | ≤ 2000 | D1, D3, D4, D5 |
| BPMN document | ≤ 10 MiB (`413`) | upload, save, validate |
| Tasks after calls expand | 1000 (`TASK_LIMIT_EXCEEDED`) | publish |
| Lanes per process | 100 (`LANE_LIMIT_EXCEEDED`) | validate |
| Revert loop trips at run time | 50 | D3 note |
| Starter category | ≤ 64 | D5 |
| Credential field name | `^[a-zA-Z0-9_-]+$`, ≤ 128 | D6 |
| Paging (Definition) | `page` from 1, `limit` 1–100 (default 20) → `pagination{total_count, page, limit}` | every list |

### 6.3 Authoring model (what the editor writes)

From the spec's D3 and the connectors S-Appendix. The editor never offers Camunda element templates.

| BPMN element | The editor writes | Rule |
|---|---|---|
| Lane | `zeebe:properties` `dept_id` (an **active** tenant department from IAM P-3, named from the catalogue); lane name matching the department, without `/`, `::` or `~`; `ignore = true` for an outside-party pool or lane | Every task sits in a lane (`TASK_NOT_IN_LANE`, `MISSING_DEPT_ID`, `INVALID_DEPT_ID`) |
| User task | `name`; `zeebe:taskDefinition` type = step type (`prep`/`review`/`approve` or another registered type); `zeebe:assignmentDefinition` `candidateGroups` = level (`preparator`/`reviewer`/`approver`, shown with the tenant's labels from P-12) and `candidateUsers` = **one** user ID (P-9 for the lane's department, filtered to the level); due date / follow-up date as RFC 3339 date-times only; at most one timer boundary (positive ISO 8601 duration such as `PT48H`, `P5D`) and one message boundary, interrupting or not | `CANDIDATE_USERS_EMPTY` is a warning while editing and an error at publish; one default person today (WF-FE-Q13); relative SLAs do not set `due_at` (WF-FE-Q3) |
| Gateways | Exclusive (a condition on every outgoing flow but one; `= decision == "approved"` form), parallel, inclusive (no conditions) | `GATEWAY_BRANCH_WITHOUT_CONDITION` warning; variable names come from the completing step's payload (WF-FE-Q6) |
| Revert loop | Starts at an exclusive gateway and goes back to a task | `UNGUARDED_LOOP`, `UNSUPPORTED_REVERT_TARGET` |
| Sub-process | Own start and end; no nesting | |
| Call activity (module) | `calledElement` = the module's `processId`; from `GET /modules/:id/versions/:vid/contract`: **Depts** (bind every open slot to a department) and **Assignees** (a person per `assigneeKey`, filtered to the task's level); error boundaries matching the module's `errorCodes` | `UNRESOLVED_CALLED_ELEMENT`, `CALLED_ELEMENT_CYCLE`, `MISSING_DEPT_INPUT_FOR_MODULE` |
| Connector task | `zeebe:taskDefinition type="connector:<type>"`; one input per **non-secret** field (literal or `=variable`); outputs map result keys to variables; no assignee | A `secret_ref` field is never an input: show "Uses the stored {field} credential" with a link to D6 (`CONNECTOR_SECRET_AUTHORED`) |

## 7. Key Flows

### 7.1 D1 Workflow list

1. `GET /api/v1/workflows?page&limit&search&key&status&is_valid&has_draft` (newest first; `search` is a case-insensitive substring of the name; `status` `active` / `archived`; `is_valid` applies to the active version only). Filters live in the URL.
2. Columns: name, key, derived status (§6.1), active version, created, updated. A "Needs attention" filter chip runs `is_valid=false` (one extra call for its count). Validity, last published by/at and Stage binding are not in the list (WF-FE-Q8, Q4) and are not shown here.
3. **New workflow** dialog: key, name, description, source (blank canvas, a starter from D5, or a `.bpmn` upload ≤ 10 MiB) → `POST /workflows {key, name, description?, bpmn_xml}` → D3 on `201`. `POST /workflows` validates the document as authored and refuses error-severity issues (`422 BPMN_VALIDATION_FAILED` → the problems list in the dialog).
4. `403 PLAN_QUOTA_EXCEEDED` carries `plan_code`, `limit`, `current_count` → "Your plan allows {limit} workflows ({current_count} in use)". A counter before the error needs Entitlements (§10 of the spec).
5. States: empty ("No workflows yet — start from a starter"), loading, error with Retry.

### 7.2 D2 Workflow detail

| Part | Calls | Notes |
|---|---|---|
| Header | `GET /workflows/:id` | Name, key, description, status, active version. "Edit draft" when `has_draft`, else "Start a draft" → `POST /workflows/:id/draft` (`409 NO_ACTIVE_VERSION`; `409 DRAFT_ALREADY_EXISTS` → open it) |
| Needs-attention banner | the active version's `is_valid`, `validation_errors` | Each `node_id` with its node name and the people affected; "Fix in a draft" / "Promote an earlier valid version". New runs are blocked until then |
| Versions tab | `GET /workflows/:id/versions?page&limit` | Number, status chip, valid, created by (user chip), published at. Row actions: View (read-only viewer), Export (`GET …/export` → `<key>-v<n>.bpmn`), Compare, **Promote** (published and valid only), **Clone to new workflow** (published/archived: new key, name, description → `POST …/clone`), **Save as starter** (published/archived → `POST /starters/from-workflow-version/:vid`), **Re-check** (`GET …/validation`: today's rules on the stored BPMN) |
| Nodes tab | `GET …/versions/:vid/nodes` | Step, stage type, department, level, default people (users:batch), outside waits |
| Diff tab | `GET …/versions/:vid/diff/:target` | Two version pickers; a draft can be compared |
| View runs | link | Execution `GET /api/v1/instances?workflow_version_id=<vid>&status=RUNNING` (no public count; admins see all). Shown as a link to a paged list, not a number |
| Archive | `POST /workflows/:id/archive` | Confirm "New runs can't start from this workflow. Running ones finish on their version." `409 ACTIVE_INSTANCES_EXIST` → "Wait for running workflows to finish or cancel them"; `409 NO_ACTIVE_VERSION`; `503` → "We couldn't check for running workflows, so nothing was archived". Archiving frees the plan slot unless a draft remains |
| Promote | `POST …/versions/:vid/promote` | Rollback or roll-forward; valid versions only (`409 INVALID_VERSION_STATUS` otherwise); can hit `PLAN_QUOTA_EXCEEDED`; "Running workflows keep the version they started with" |
| Rename / describe without a draft | — | `PATCH /workflows/:id` is planned, not built (WF-FE-Q9): until then only through a draft (§7.5) |

### 7.3 D3 Editor: load, palette and properties

1. `GET /workflows/:id/draft` → `bpmn_xml`, `record_version`. `404 DRAFT_NOT_FOUND` → "Start a draft from v{n}" (`POST …/draft`).
2. `GET /bpmn/allowed-elements` and `GET /connectors/registry` once per session (they change only with a release). The palette and context pad offer only allowed elements; blocked ones are never offered (WF-UX-12).
3. Properties panel per element as §6.3. Pickers: departments (IAM P-3, active only, names from `GET /departments`), level labels (P-12), the eligible-person picker (P-9 for the lane's IAM department, filtered to the level, availability shown), modules (D4 list) and their contract, connector types (registry).
4. Limits from §6.2 are shown before the server refuses them.

### 7.4 D3 Live validation

`POST /workflows/validate {bpmn_xml}` about 1.5 s after the last change (it compiles the whole document; a request in flight is aborted by a newer one). `issues[]` fill the problems panel and badge the elements (`node_id`; empty = whole document). `error` blocks Publish, `warning` does not. Show the server's `message`, plus a friendly line for frequent codes (the spec's D3 table: `TASK_NOT_IN_LANE` → "Put this step in a department lane", … ; anything else → the server's message). The client's own rules only give instant hints before the first answer; they never enable Publish on their own.

### 7.5 D3 Autosave and the draft lock

| Step | Behaviour |
|---|---|
| Save | Debounced about 2 s after a change, and on blur and leave → `PUT /workflows/:id/draft` with `If-Match: <record_version>` and any of `name` (≤ 255), `description` (≤ 2000), `bpmn_xml`; keep the returned `record_version`. Each save holds a 30-second edit lock |
| `PUT` checks | Only that the XML is well-formed (`400 INVALID_BPMN_XML` → keep the canvas, "Couldn't save — the diagram file is damaged"); full checks are §7.4 |
| `409 DRAFT_CONCURRENCY` **with** `current_record_version` | Someone else saved: "This draft changed in another tab or by another admin" → Reload (theirs) / Download mine as `.bpmn`, then reload. Never overwrite silently |
| `409 DRAFT_CONCURRENCY` **without** it | Another save is in flight: retry once after 1–2 s |
| Name and description | Saved through the draft but applied to the **workflow at once** and not restored by discarding; the fields say so |
| Presence | None exists (WF-FE-Q14): no "being edited by" notice |
| Idempotency | The SDK sets `Idempotency-Key` on POST only, so a `PUT` save carries none; `If-Match` is its guard, and the SDK retries `PUT` and `GET` itself |
| Lossy read | Opening a document with `bpmn-moddle` drops any zeebe element the descriptor lacks and returns a warning. The editor shows the warning and does not autosave over it |

### 7.6 D3 Publish and discard

Publish is enabled when the last validation had no errors and no save is pending → `POST /workflows/:id/versions/:draftId/publish`:

| Answer | Behaviour |
|---|---|
| `200` | "Published v{n}. New runs use it; running ones keep their version." |
| `409 STRUCTURAL_DIVERGENCE` | Open the Diff (draft vs active), ask "Publish structural changes?" → re-send with `{force_publish_structural: true}` |
| `422 BPMN_VALIDATION_FAILED` | `invalid_params[{name: node id, reason, code}]` into the problems panel (publish adds `CANDIDATE_USERS_EMPTY` as an error, expands calls, checks `TASK_LIMIT_EXCEEDED`) |
| `422 ASSIGNEE_INELIGIBLE` | Mark the steps whose default person is no longer eligible (IAM is asked at publish) |
| `409 DRAFT_CONCURRENCY` | Reload and publish again |
| `409 INVALID_VERSION_STATUS` | Someone published it already: refresh |
| `503` | Nothing published |

Discard: confirm (name and description changes stay) → `DELETE /workflows/:id/draft`.

### 7.7 D4 Modules and D5 Starters

| Screen | Calls | Notes |
|---|---|---|
| D4 list | `GET /modules?page&limit&scope&q` | Name, scope (Your workspace / Platform), active version, updated; archived ones included with a chip |
| D4 detail | `GET /modules/:id`, `…/versions`, `…/versions/:vid/contract`, `…/usages` | Contract: slots (open = chosen by the calling workflow; fixed = a department), tasks (`assignee_key`, level, default people), messages, error codes, "names people". Used by: workflow, its version, module version used, **behind** ("uses v2; v3 is current" — picked up only when the workflow is next published) |
| D4 actions (tenant only) | `POST /modules {name, description?, bpmn_xml}` (exactly one process; `409 MODULE_PROCESS_ID_CONFLICT`); `POST /modules/:id/versions {bpmn_xml?}` (copy of active or upload; `409 DRAFT_ALREADY_EXISTS`) then the editor in module mode (open lanes allowed); `POST …/versions/:vid/publish` (revalidates; `422 BPMN_VALIDATION_FAILED`); `DELETE /modules/:id` (archive; `409 MODULE_IN_USE` with `uses[]` → list the workflows to change first) | Platform modules are read-only |
| D5 | `GET /starters?page&limit&scope&category&q` (each carries its BPMN); cards by category with a viewer thumbnail; **Use this starter** → D1's dialog prefilled (`/workflows/new?starter=<id>`); **Upload starter** → `POST /starters {name, description?, category?, bpmn_xml}`; **Save as starter** from D2; **Delete** (tenant starters, permanent) → `DELETE /starters/:id` | |

### 7.8 D6 Connector credentials

1. One card per connector type from `GET /connectors/registry`; inside, every field whose `kind` is `secret_ref` (today `storage`: `accessKey`, `secretKey`, `azureAccountName`, `azureAccountKey`, `gcpServiceAccountKey`, `driveServiceAccountKey`; `send-email`: `apiKey`, `accessKey`, `secretKey`, `clientSecret`, `serviceAccountKey`; `rest-call`: none). The list is read from the registry, never hard-coded.
2. **Set / replace:** a password-style field → `POST /connectors/credentials {connector_type, field_name, value}` → `201`. Writing again replaces it (a new secret version). The value is never shown again; the field and every copy in memory are cleared after the call returns, success or not.
3. **Remove:** confirm "Steps using this connector will fail until you set it again. This can't be undone." → `DELETE /connectors/credentials/:type/:field` → `204` (also for a field never set).
4. There is no read of which fields are set (WF-FE-Q12): every field shows "Replace"; the last change is in the audit log (`mfe-admin` E7, `config.*` entries).
5. `400 INVALID_INPUT` (unknown type, bad field name); `503` → "The secure store is unavailable. Nothing was saved."

### 7.9 Lifecycle summary

The spec's §5.1 state diagram is the contract: create (blank, starter, upload) or clone → Draft; autosave and live validate; publish (structural confirm) → active; a new draft copies the active version; discard; promote an older valid version; archive (`ACTIVE_INSTANCES_EXIST` while runs are live); promote from archived (counts against the plan again). Creating, cloning and promoting a workflow that has no active version and no draft count against the plan's template limit.

### 7.10 Every mutation

One `Idempotency-Key` (UUID) per user intent, reused on automatic retry. `409 IDEMPOTENCY_KEY_REPLAY` / `IDEMPOTENCY_REQUEST_IN_PROGRESS` → wait and re-read; never resubmit with a new key. Retries only on `429` and `503`, and only for reads or keyed calls. Never retry `409` or `422`. A `503` means nothing changed: say so and never show success (WF-UX-13).

## 8. Authorization (UI hints)

All checks are hints; the Definition Service decides (`AdminRoles` on every write).

| UI | Permission (spec §4.3) | Roles |
|---|---|---|
| D1, D2, D4, D5 read-only; run Validate | `read:workflows` | every role (the API admits any member; the UI shows the designer to admins and read-only to Tender Admin, v0.2 §4.2) |
| Create, edit draft, publish, promote, clone, archive; tenant modules and starters | `manage:workflows`, and not `useReadOnly()` | `tenant_admin`, `tenant_owner` |
| D6 | `manage:connector-credentials`, and not `useReadOnly()` | `tenant_admin`, `tenant_owner` |
| Global modules and starters | — (operator console only) | `platform_operator` (WF-FE-Q11) |

None of the three keys is in web-shell `0.5.0`'s role map (checked 2026-12-02). The code today gates writes on `update:tender`, which `tender_admin` holds while the service refuses that role (G4). Until the keys exist the remote must not widen access: writes stay hidden for everyone (§15 item 3).

## 9. i18n

Namespace `workflows`. Chrome strings in `locales/en.json`, each screen's in `locales/en/<screen>.json` with a screen prefix (`list.`, `detail.`, `editor.`, `modules.`, `starters.`, `connectors.`). Engine codes (version status, BPMN issue codes, connector kinds, step types, levels) stay codes in the domain and are translated through one literal `t()` per known code; an unknown code shows as sent (issue codes fall back to the server's `message`). Level names come from the tenant's labels (P-12), not the catalogue. Catalogue test fails on missing, unused or unprefixed keys and on hard-coded text.

## 10. State and Storage

| State | Where | Lifetime |
|---|---|---|
| Server data (lists, workflow, versions, nodes, diff, modules, starters) | TanStack Query, keys `['workflows', slug, resource, …params]`, one `QueryClient` per mount | Stale after 30 s; invalidated by the mutations that change it |
| Published version, its nodes and BPMN | Query cache | Immutable: `staleTime: Infinity` by version ID |
| Allowed elements, connector registry | Query cache | The session (change only with a release) |
| The open draft (canvas XML, `record_version`, pending save) | the editor's state; the last saved `record_version` from the `PUT` answer | The editor's mount |
| List filters | the URL | — |
| Open dialogs, selection | Zustand | The mount |
| Theme | SDK `storage('workflows')` | Until sign-out |
| Connector secret values | the D6 input only | Until the call returns; then cleared |

No catalogue, diagram or secret is written to browser storage (G1, G8). Raw storage APIs are rejected by lint.

## 11. Failure Handling

### 11.1 Problem shapes

Definition answers RFC 9457 `application/problem+json` with `code`, `invalid_params[{name, reason, code?}]` (`code` = BPMN issue code on `BPMN_VALIDATION_FAILED`, `name` = element id), `trace_id`, `request_id`, and extras: `current_record_version` (`DRAFT_CONCURRENCY`), `plan_code` / `limit` / `current_count` (`PLAN_QUOTA_EXCEEDED`), `uses[]` (`MODULE_IN_USE`). Before a handler runs, the shared library answers `PlatformProblem` with `errorCode`. A planned release renames `code` → `errorCode`, `invalid_params` → `validationErrors` (`{field, message}`), `trace_id` → `traceId` (WF-FE-Q10). The adapter reads `code ?? errorCode`, `invalid_params ?? validationErrors`, `trace_id ?? traceId` into `{status, code, message, fields[], traceId, extras}` and offers "Copy details". The current `problem.ts` already reads both names (ADR 0005): keep it, move it behind the SDK client.

### 11.2 Codes

| Code | Status | Present as |
|---|---|---|
| `INVALID_INPUT` | 400/422 | Field messages from `invalid_params` |
| `INVALID_BPMN_XML` | 400 | "This file isn't a valid BPMN diagram" (upload) / "Couldn't save — the diagram file is damaged" (save) |
| `BPMN_VALIDATION_FAILED` | 422 | Problems panel |
| `FORBIDDEN` | 403 | "Only administrators can change workflows" |
| `PLAN_QUOTA_EXCEEDED` | 403 | Upgrade prompt with `limit` and `current_count` |
| `NOT_FOUND` / `DRAFT_NOT_FOUND` | 404 | Not found / "Start a draft" |
| `DUPLICATE_TEMPLATE_KEY` | 409 | "That key is taken" on the key field |
| `DRAFT_ALREADY_EXISTS` / `NO_ACTIVE_VERSION` | 409 | Open the existing draft / hide the action |
| `DRAFT_CONCURRENCY` | 409 | §7.5 |
| `INVALID_VERSION_STATUS` | 409 | Refresh; the action no longer applies |
| `STRUCTURAL_DIVERGENCE` | 409 | Diff, confirm, `force_publish_structural` |
| `ACTIVE_INSTANCES_EXIST` | 409 | "Running workflows must finish first" |
| `ASSIGNEE_INELIGIBLE` | 422 | Mark the steps |
| `MODULE_PROCESS_ID_CONFLICT` / `MODULE_IN_USE` | 409 | Explain; list `uses` |
| `IDEMPOTENCY_KEY_REPLAY` / `IDEMPOTENCY_REQUEST_IN_PROGRESS` | 409 | §7.10 |
| `PAYLOAD_TOO_LARGE` | 413 | "Diagrams are limited to 10 MB" |
| `UPSTREAM_UNAVAILABLE` | 503 | Nothing changed, retry |
| Gateway `DENY_*` | 401/403 | As the IAM spec §9.2 |

### 11.3 Other failures

| Failure | Behaviour |
|---|---|
| A list or detail load fails | Load-failed card with the problem message and Retry; logged once |
| The allow-list or registry fails | The editor opens read-only with "The editor couldn't load its element list" and Retry; never a hard-coded fallback |
| IAM pickers fail | The picker shows "Couldn't load people" with Retry; the rest of the panel works; the diagram is never saved with a guessed ID |
| A page throws | The page's `MFEErrorBoundary` (resets on path change); tabs and the shell keep working |
| Leaving D3 with a pending save | Flush the save first; if it fails, the browser's leave prompt and "Download mine as .bpmn" |

## 12. Build, Image, Configuration and Release

### 12.1 Build

`rsbuild.config.ts` builds `remote` (`pluginPlatform({ role: 'remote', name: 'workflows', exposes: { './App': './src/App.tsx' } })`) and `standalone` into `dist/`, then `config/remote-manifest-entry.mjs` writes `remote-manifest-entry.json`. Dev server port 5005. The dev proxy to a local Definition Service with gateway headers from `config/definition.local.json` (ADR 0005, the root `docker-compose.yml`) stays a dev-only tool; nothing environment-specific is compiled in. **Bundle:** `bpmn-js`'s modeler is the heaviest dependency; the editor routes and the viewer load as lazy chunks, and a bundle budget (as `mfe-tender`'s `npm run budget`) is set once measured (§15 item 11). **CSP:** the modeler and viewer must run under the shell's and the standalone page's CSP (`style-src 'self'`, no inline styles, no `eval`); checked in the browser suite.

### 12.2 Image and release

Image as `mfe-dashboard` §12.3: digest-pinned `node:26-bookworm` builder and `nginx-unprivileged:1.31-alpine` runtime, uid 101, port 8080, source maps removed, the platform SPA rule, security headers, `/config/runtime.json` mounted per environment. Release as `mfe-dashboard` §12.5: a `vX.Y.Z` tag; validate (95% coverage gate, arch-lint, lint, audit, browser and axe); image pushed by digest with provenance and SBOM; Trivy; Cosign; tags last; GitHub Release with the tarball and the manifest entry. None of this exists yet (G14, §15 item 10).

## 13. Security

| Item | Handling |
|---|---|
| Identity | Never sent (WF-UX-1; lint `no-identity-headers`); the gateway injects it. The dev proxy adds headers only on the dev server |
| Connector secrets | Typed once into D6, write-only, cleared after submit; never in a diagram, an editor field, the query cache, storage, logs, metrics labels or the exported BPMN (WF-UX-11, `CONNECTOR_SECRET_AUTHORED`). The editor has no input for a `secret_ref` field (G8) |
| Uploaded BPMN | Parsed only by `bpmn-js` and the service; ≤ 10 MiB; never rendered as HTML; DOCTYPE and entity declarations are refused by the service (`INVALID_BPMN_XML`) |
| HTML injection | No `dangerouslySetInnerHTML`; issue messages and names are text |
| Exported BPMN | Carries no secret (a test exports a workflow with connector steps and checks it) |
| Image and supply chain | As the siblings (§12.2) |

## 14. Testing

| Suite | Covers |
|---|---|
| `test/unit/domain` | `derivedStatus`, `publishEnabled`, `canPromote`, `issueText`, the authoring rules and `planConflict`, each on both paths; every `src/domain` file above 95% |
| `test/unit/architecture`, `sdk`, `i18n`, `metrics` | Layer rules, SDK rules, catalogue, metric inventory (the metrics test exists today) |
| `test/contract` | Every adapter through the real SDK client with a stubbed `fetch`, against a vendored, SHA-256-pinned copy of `workflow-definition-service.yaml` (and the Execution file for "View runs", the IAM files for P-3, P-9, P-12, users:batch), as `mfe-admin` §14: every request exists in the Swagger, every fixture is a valid answer |
| `test/e2e` | Against a fake Definition Service: create from blank, starter and upload; autosave with a `DRAFT_CONCURRENCY` conflict both ways; validate with errors and warnings; publish with `STRUCTURAL_DIVERGENCE` and `ASSIGNEE_INELIGIBLE`; promote; archive refused by running instances; module in use; D6 write and remove with the value cleared; plan quota |
| `test/integration` | The built `remoteEntry.js` loaded through a shell share scope |
| `test/browser` | Playwright (Chromium, Firefox, WebKit): the modeler and viewer under the document CSP, keyboard use of the palette and properties panel, axe WCAG 2.1 AA on every screen and dialog, light and dark |
| `test/smoke` | The image: headers, SPA rule, `remoteEntry.js`, manifest integrity |

Rstest stays the runner (ADR 0003); Playwright is added for the browser suite (ADR 0003 deferred it).

## 15. Open Items

| # | Item | Owner |
|---|---|---|
| 1 | **Platform packages.** This remote is on `1.0.0-alpha.6`; web-shell `0.5.0` and `mfe-admin` are on `1.0.0-alpha.10`. Upgrade first (SDK, webpack-preset, eslint-plugin together, never newer than web-shell's) | mfe-workflow-designer |
| 2 | **Move to the Definition Service** (G1–G3): retire the storage catalogue and the eager loader, one query per screen on the SDK client, contract tests. Supersede ADR 0005 (flag-selected backend) with an ADR that makes the service the only source; keep ADR 0004 (TanStack Query) with per-resource keys | mfe-workflow-designer |
| 3 | **Permissions.** `read:workflows`, `manage:workflows`, `manage:connector-credentials` (spec §4.3) are not in web-shell's role map. Today's `update:tender` gate shows writes to `tender_admin`, which the service refuses (G4). Add the keys in web-shell; until then hide writes | web-shell |
| 4 | **Shared components** (spec §7): the BPMN viewer, the eligible-person picker, status chips, the problems panel, the confirm-with-reason dialog, the problem adapter, and the identity components `mfe-admin` built as interim copies (user chip, department label, member picker; mfe-admin §15 #5, ADR 0003). Home, package and owner undecided; `mfe-dashboard` (its item 24) and `mfe-tender` (its item 18) need the same. Until then: interim copies behind ports | platform-reactcommon, web-shell |
| 5 | **Workflow gaps that change these screens** (spec §14): WF-FE-Q3 (relative SLA into `due_at` / `follow_up_at`: the D3 SLA fields), Q4 (Stage binding: no D1/D2 column), Q6 (per-node outcome variables: the condition editor), Q8 (`WorkflowSummary` validity, published by/at: D1 columns), Q9 (`PATCH /workflows/:id`: header edit), Q10 (error-format release date), Q11 (`platform_operator` source: O5), Q12 (which credentials are set: D6 status), Q13 (several default people: D3 picker), Q14 (editor presence), Q17 (the Definition LLD's picker route → IAM P-9) | Definition, Execution, Tender, product |
| 6 | **IAM data the editor needs.** Lanes take an **active** tenant department (P-3) by IAM UUID; defaults come from P-9 filtered to the level; labels from P-12. What happens to a published version whose lane department is later retired in `mfe-admin` E3 is not specified (only membership revocation flips `is_valid`) | IAM, Definition |
| 7 | **Plan counter.** The template limit is known only inside `PLAN_QUOTA_EXCEEDED`; a D1 counter needs Entitlements' effective limit (v0.2 F-limits panel) | Entitlements, product |
| 8 | **Moddle extension.** The editor needs a `zeebe` moddle descriptor for `taskDefinition`, `assignmentDefinition`, `taskSchedule`, `properties` (`dept_id`, `ignore`), `ioMapping` and `calledElement`. The Workflow hand-over (`docs/definition-service/integration.md` §9) recommends the `zeebe-bpmn-moddle` package; Camunda element-template JSON does not apply. Confirm version and licence, and pin it with round-trip and validate tests on `reference.bpmn` ([BPMN Designer Guide](../bpmn-designer-guide.md) §9, §14 item 6) | mfe-workflow-designer, Definition |
| 9 | **Fixture mode.** Keep fixtures for the standalone page and tests only; production never selects them by flag (ADR 0005 superseded) | mfe-workflow-designer |
| 10 | **Engineering baseline** (G14): arch-lint and the layer tests, SDK dependency rules, catalogue test, contract tests, coverage gate (95%), the browser suite with axe, image smoke, Trivy, release workflow, CHANGELOG discipline, as `mfe-dashboard` / `mfe-admin` | mfe-workflow-designer |
| 11 | **Bundle and CSP for `bpmn-js`.** Lazy chunks for the modeler and the viewer, a measured budget, and a browser check that neither needs inline styles or `eval` under the CSP | mfe-workflow-designer |
| 12 | **`ownerDomain`.** The local manifest says `portal` (metrics prefix `portal_workflows_*`). Confirm with platform observability whether workflow design belongs to `portal` or a workflow domain in the SDK's `DOMAINS`; a change renames the metrics | platform observability |
| 13 | **Frame.** web-shell `0.5.0` draws the frame; the uncommitted `AppShellLayout` change reduces this remote to the page outlet and tabs. Commit it with the props removal planned for `1.0.0` (§4.3); confirm with web-shell whether the four sections become a sidebar sub-menu (as Admin's) instead of tabs | web-shell, mfe-workflow-designer |
| 14 | **Read-only Tender Admin view.** The spec shows the D-screens read-only to Tender Admin and other members; the API admits any member to every read. Confirm whether `read:workflows` goes to every role or only `tender_admin` and above | product, web-shell |
