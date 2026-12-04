# Implementation Prompt: mfe-workflow-designer (D1–D6)

Paste the prompt below into a fresh Claude Code session started in the `mfe-workflow-designer` checkout, with the sibling repos (`mfe-admin`, `mfe-dashboard`, `mfe-tender`, `web-shell`) and the shared `docs/` folder beside it. It was written against [mfe-workflow-designer-lld.md](mfe-workflow-designer-lld.md) v0.1 and the Workflow Product and Screen Specification v0.1 (1 Dec 2026). If either changes, update this prompt with it.

Notes:
- The repo already holds a prototype that runs on a fixture catalogue. The prompt moves it onto the Definition Service screen by screen (the spec's phase 2: D1, D2, D3, D5, D6, then D4), closing the gap register in LLD §2.3 (G1–G15).
- It stops at known blockers (LLD §15) and asks instead of inventing.
- It ends by waiting for a go-ahead. Delete the last sentence to let the session start straight away.

---

````text
You are turning `mfe-workflow-designer`, the workflow designer Module Federation remote (container `workflows`, v0.0.0, unreleased), from a fixture-backed prototype into the production designer for D1–D6 on the Workflow Definition Service, exactly as its LLD describes. Work from the design documents, not from memory or from the prototype's behaviour.

## Source of truth (read first, in this order)
1. docs/lld/mfe-workflow-designer-lld.md (v0.1). Read the Status row, §2.3 (gap register G1–G15) and §15 first, then §3–§14 in full. The LLD is the target design; where today's code differs, the LLD wins until you change it deliberately.
2. /Users/balaji/BCBP/xpertpms/docs/workflow-product-screen-spec.md v0.1 (the workflow spec). It wins over the LLD on any Workflow matter. Read §2.1, §3 (WF-UX-1…15), §4, §5.1, §6 D1–D6, §7, §9.1–§9.2, §10, §11.1, §12, §13 and §14.
3. /Users/balaji/BCBP/xpertpms/docs/workflow-swagger/workflow-definition-service.yaml (1.0.0). Every route, body, limit and error code you use must be in it. docs/definition-service/openapi.yaml in this repo is byte-identical today; keep it that way or point at the shared file. Use workflow-execution-service.yaml only for D2's "View runs" link (listInstances).
4. /Users/balaji/BCBP/xpertpms/docs/iam-product-screen-spec.md for P-3 (tenant departments), P-9 (department members), P-12 (level labels), GET /departments and POST /users:batch.
5. docs/bpmn-designer-guide.md: the element-by-element authoring reference, condition form, editor-field mapping, bpmn-js rules and the 55 validation codes. Its §14 lists the points still to confirm with the Workflow team. Then the repo's own docs: README.md, ARCHITECTURE.md, CONTRIBUTING.md, VERSIONING.md, CHANGELOG.md, docs/adr/0001–0005, docs/observability/metrics.md, docs/definition-service/{README,integration}.md and docs/definition-service/reference.bpmn. Also read the Definition Service's bpmn-designer-guide.md and the workflow-connectors S-Appendix ("BPMN Authoring Reference for UI Implementers") if you can find them in the workspace; if you cannot, ask me for them before writing the BPMN extension.
6. Sibling repos, as read-only references:
   - ../mfe-admin is the model for the API side. Copy its approach to adapters on the SDK ApiClient with route templates, its reader/mapper split with MappingError, its pinned-Swagger contract tests (test/contract, PIN.json, contracts:check), its problem reader, the user batcher, the interim identity components (ADR 0003) and its use of TanStack Query (ADR 0001) and Rstest (ADR 0005).
   - ../mfe-dashboard and ../mfe-tender are the models for the engineering baseline: arch-lint with dependency-cruiser, SDK dependency rules, catalogue tests, coverage gate, browser and axe suites, smoke tests, nginx, the release workflow and bundle budget. Both have Workflow LLD updates (1.23, 1.6) that share open items with this one.
   - ../web-shell is the host. Look at its role map in src/domain/rules/permissions.ts, the `workflows` route, its SDK version and how navigate() remounts a remote.

Where the LLD, the workflow spec, the Swagger, this repo's ADRs and a sibling repo disagree, say so and ask; do not silently pick one. Once code exists the code wins: when you diverge, update the LLD and its revision history in the same change. Supersede an ADR with a new one rather than editing an accepted ADR's decision.

## Scope (spec phase 2)
Build in this order:
- D1, the workflow list (LLD §7.1):
  - Server-paged with page, limit, search, status, is_valid and has_draft, with the filters in the URL.
  - The derived status chip; a "Needs attention" chip for is_valid=false.
  - The New workflow dialog: blank, starter or upload. Upload is capped at 10 MiB; a 422 BPMN_VALIDATION_FAILED shows its issues inside the dialog.
  - A plan-quota prompt using limit and current_count.
  - Remove the columns the API does not return: validity, stage binding, and published by/at (G10).
- D2, the workflow detail (LLD §7.2):
  - Header with "Start a draft" or "Edit draft", and the needs-attention banner.
  - Versions tab (paged) with View (viewer), Export, Compare, Promote, Clone, Save as starter and Re-check.
  - Nodes tab and Diff tab.
  - Archive, handling its 409 and 503 answers.
  - A "View runs" link instead of a count. Remove the Usage tab (redirect it for one release).
- D3, the editor (LLD §6.3, §7.3–§7.6):
  - Load the draft.
  - Palette and context pad built from GET /bpmn/allowed-elements; connector forms from GET /connectors/registry. Nothing hard-coded.
  - The properties panel per §6.3: lanes with dept_id from IAM's active departments; user tasks with step type, level, one default person, due and follow-up dates, and the timer and message boundaries; gateways and conditions; sub-processes; call activities with the module contract's Depts and Assignees; connector tasks with no secret_ref inputs.
  - Live validation through POST /workflows/validate (debounced, with in-flight calls aborted), shown in a problems panel and as element badges, with the friendly-text table and the server's message as fallback.
  - Autosave through PUT /draft with If-Match. Handle DRAFT_CONCURRENCY in both cases: with current_record_version, show the conflict dialog (reload theirs, or download mine and then reload); without it, retry once.
  - Publish, handling STRUCTURAL_DIVERGENCE with a diff and a confirm, BPMN_VALIDATION_FAILED, ASSIGNEE_INELIGIBLE, INVALID_VERSION_STATUS and 503. Discard.
  - Remove the lock notice (G9) and the client-side publish gate (G5).
  - The new routes from LLD §4.4: `/edit` and `/new?starter=`.
- D5, the starter gallery (LLD §7.7): paged cards with viewer thumbnails; Use (through `/new?starter=`), Upload, Save from D2 and Delete (tenant starters only).
- D6, connector credentials (LLD §7.8):
  - Cards built from the registry's secret_ref fields.
  - Set and replace through POST, with the value cleared from every copy in memory after the call, whether it succeeded or failed.
  - Remove through DELETE, behind the exact confirm text.
  - Every field shows "Replace" (WF-FE-Q12); a 503 shows "Nothing was saved".
  - At the same time, remove every secret field and in-memory credential from the editor (NodeConfig.credentialRef, state.credentials) (G8).
- D4, the module library (LLD §7.7): the list, the detail (versions, contract, usages with "behind"), and new module, new version (the editor in module mode), publish and archive (MODULE_IN_USE with uses[]). Platform modules are read-only.

Applies to all screens:
- The SDK ApiClient replaces client.ts's raw fetch (G3).
- One Idempotency-Key per user intent, reused on automatic retry.
- The Workflow problem adapter (LLD §11.1).
- Per-resource TanStack Query keys (LLD §10).
- The modeler and the viewer as separate lazy chunks.
- Fixtures move to test/fixtures and the standalone page only (G1, G9).

Do NOT build:
- O5 global modules and starters, or anything for `platform_operator` (WF-FE-Q11).
- A presence or "being edited by" feature (WF-FE-Q14).
- A credential-status read (WF-FE-Q12).
- A Stage-binding UI (WF-FE-Q4).
- A plan counter before the error (needs Entitlements).
- A rename without a draft (WF-FE-Q9).
- Multiple default people per step (WF-FE-Q13).
- Any Execution action beyond D2's read-only "View runs" link.
- Anything in web-shell, mfe-admin, mfe-dashboard or mfe-tender.

## Blockers to check before writing feature code (stop and report if unmet)
1. Platform packages (§15 item 1): this repo is on 1.0.0-alpha.6; web-shell 0.5.0 and mfe-admin are on 1.0.0-alpha.10. Propose the upgrade as its own first change. Move the SDK, webpack-preset and eslint-plugin together, never newer than web-shell's, with a CHANGELOG entry. Confirm createApiClient/useApiClient, navigate and useSessionContext behave as mfe-admin relies on them.
2. Permissions (§15 items 3, 14): `read:workflows`, `manage:workflows` and `manage:connector-credentials` are not in web-shell's map. Today's `update:tender` gate shows writes to tender_admin, whom the service refuses. Do not keep that gate and do not hard-code roles. Hide writes until the keys exist, report it, and draft (without applying) the web-shell change for me to raise. Ask me whether `read:workflows` goes to every role or only tender_admin and above.
3. BPMN extension (§15 item 8): the editor needs a zeebe moddle descriptor (taskDefinition, assignmentDefinition, taskSchedule, properties dept_id and ignore, ioMapping, calledElement). docs/bpmn-designer-guide.md §9 and the hand-over docs/definition-service/integration.md §9 recommend the `zeebe-bpmn-moddle` package. Camunda element-template JSON does not apply. Confirm the package's version and licence, and prove it by round-tripping docs/definition-service/reference.bpmn and checking the service's validate answers. If that fails, stop and ask.
4. IAM routes (§15 item 6): confirm the exact P-3, P-9 and P-12 paths and fields in the IAM Swagger and the `/users:batch` path issue mfe-admin found (its §15 #18); reuse its finding. Ask what a lane should show for a department retired after publish.
5. bpmn-js (§15 item 11): check its licence (the bpmn.io watermark terms), the size of the modeler and viewer as lazy chunks, and whether either needs inline styles or eval under the CSP (`style-src 'self'`). If it breaks the CSP, stop and report the options; never loosen the CSP.
6. ownerDomain (§15 item 12): check the SDK's DOMAINS for `portal` versus a workflow domain before adding metrics. A change renames portal_workflows_*, so ask first.
7. The uncommitted AppShellLayout change on main (§15 item 13), which reduces the remote to the page outlet and a tab strip. Ask me whether to build on it as-is. Do not revert, stage or commit it yourself.

## Architecture rules (LLD §3; add the tooling, then keep it green)
- Layers:
  - app: may import every layer.
  - presentation: application, domain, shared.
  - application: domain and shared only; no React, SDK, bpmn-js or browser APIs.
  - domain: nothing (pure TypeScript).
  - infrastructure: application, domain, shared.
  - shared: nothing.
- bpmn-js only in presentation/features/{editor,viewer} and infrastructure/bpmn. TanStack Query only in presentation/features and app. SDK storage, metrics and config never in presentation.
- Add `.dependency-cruiser.cjs`, `npm run arch-lint`, test/unit/architecture/layers.test.ts and test/unit/sdk/dependency-rules.test.ts (adapt them from mfe-dashboard and mfe-admin). Extend these rules rather than loosen them.
- One port per resource, as LLD §3 lists them: WorkflowPort, VersionPort, DraftPort, ValidationPort, ModulePort, StarterPort, BpmnCatalogPort, CredentialPort, PeoplePort and RunsLinkPort.
  - Each adapter goes on the SDK ApiClient with route templates from /v1/…, with readers and mappers (a missing field is a MappingError).
  - Never send identity headers. The dev proxy in rsbuild.config.ts stays dev-only.
- Definition paging is page + limit (1–100, default 20), and a list's size comes from pagination.total_count. Never load "every page" to build a screen.
- Mutations:
  - Draft saves carry If-Match (record_version).
  - On 409, re-read; never retry blindly. Never retry a 422.
  - A 503 means nothing changed: say so, never show success.
  - Retry only on 429 or 503, and only for reads or keyed calls.
- Connector secrets live only in the D6 input until the call returns. They never go into a diagram, editor field, the query cache, storage, logs, metric labels or exported BPMN. Add a test that exports a workflow with connector steps and proves this.
- Engine codes stay codes in the domain: version status, BPMN issue codes, connector field kinds, step types and levels. Labels go in presentation, and an unknown code shows as sent (issue codes fall back to the server's message). Level names come from the tenant's labels (P-12).
- Use the SDK only through public subpaths. No raw storage (theme preference only goes through storage('workflows')), no console, no dangerouslySetInnerHTML, no tokens, no role literals in permission checks.
- i18n: namespace `workflows`; chrome strings in locales/en.json and each screen in locales/en/<screen>.json with a screen prefix. Add a catalogue test (missing, unused or unprefixed keys, and hard-coded text).
- Metrics: extend docs/observability/metrics.md first, then the code and test/unit/metrics, for example actions such as `validate`, `discard`, `write_credential`, `revoke_credential`, `create_module` and `delete_starter`. Keep closed label sets, and never use a secret, ID or key as a label.
- Accessibility: the palette, the properties panel, the problems panel and every dialog work by keyboard (focus trap, Escape, focus return). The canvas has a text alternative (the Nodes view), and status chips are not colour-only.

## Build order (one small, reviewable change each, with tests)
0. The alpha.10 upgrade. A new ADR superseding ADR 0005: the Definition Service is the only source in the remote, and fixtures are for tests and the standalone page. Confirm ADR 0004 with per-resource query keys.
1. The engineering baseline (LLD §15 item 10): arch-lint, layer and SDK rule tests, catalogue test, coverage gate (95%, every src/domain file above 95%), and CI jobs for them. Leave the browser suite, image smoke, Trivy and release workflow for step 9, as in mfe-dashboard.
2. Domain types, value objects and rules (LLD §6), plus the authoring rules, with both-path tests.
3. Ports, SDK-client adapters, mappers, the problem adapter, the BPMN moddle extension, and test/contract with pinned copies of the Definition, Execution and IAM Swagger files and a contracts:check script.
4. D1 and the New workflow dialog. Retire the eager catalogue loader.
5. D2 and its tabs, with the viewer as a lazy chunk.
6. D3: load, palette and registry, properties panel, IAM pickers (interim components behind ports), live validation, autosave and conflicts, publish and discard. The modeler is a lazy chunk.
7. D5, then D6 (removing every editor-side secret).
8. D4, including the editor's module mode.
9. Hardening:
   - e2e against a fake Definition Service, covering every flow in LLD §14.
   - The Playwright browser suite in three engines, with axe on every screen and dialog and the CSP check on the modeler and viewer.
   - Image smoke tests, Trivy, a bundle budget, and the release workflow as in mfe-dashboard §12.5.
   - Docs: LLD revision, README, ARCHITECTURE.md, CONTRIBUTING.md, and CHANGELOG [Unreleased].

## Working rules
- After each step, run `npm run lint`, `npm run arch-lint`, `npm run typecheck` and `npm test` with the coverage gate, plus the browser suite once it exists and the UI changed.
- Do not invent routes, fields or codes. If something is not in the workflow spec, the Definition Swagger or the IAM spec, stop and list it against the spec's WF-FE-Q or IAM-FE-Q numbers.
- Do not resolve LLD open items yourself. Record the dependency and carry on where you can.
- Keep the gap register (LLD §2.3) current: mark each G-item closed with the change that closed it.
- Never commit secrets: no config/definition.local.json, no tokens. Do not commit, push or open PRs unless I ask. Leave the uncommitted AppShellLayout change alone until I answer blocker 7.

## Definition of done for this milestone
- Inside web-shell, against a fake Definition Service and IAM, with no fixture catalogue in the remote:
  - D1, D2, D3 (create, edit, validate, autosave with both conflict paths, publish with the structural confirm, discard), D5 and D6 work end to end.
  - D4 works for tenant modules, and platform modules are read-only.
- Exported BPMN carries no secret.
- Lint, arch-lint, typecheck, the coverage gate, contract tests, the browser and axe suites (with the CSP check on bpmn-js) and the image smoke test are green.
- A short report lists what remains blocked: the permission keys, the shared components package, the moddle source if it is still unconfirmed, the ownerDomain decision, and WF-FE-Q3, Q4, Q6, Q8, Q9, Q10, Q12, Q13 and Q14.

Start by reading the documents, then reply with:
1. which of blockers 1–7 you confirmed, could not confirm, or found resolved;
2. the step-0 ADR in outline;
3. a step-0 to step-3 plan listing the exact files you will create, change or delete (including the prototype files that go: storage catalogue, seed, PEOPLE, the hard-coded palette, the client-side publish gate, the lock notice, the credential fields);
4. any contradictions between the LLD, the workflow spec, the Swagger, this repo's ADRs and the sibling repos.

Wait for my go-ahead before writing code.
````
