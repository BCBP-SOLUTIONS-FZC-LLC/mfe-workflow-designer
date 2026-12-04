# mfe-workflow-designer: implementation handoff

2026-12-02. Branch `feature/workflow-designer`. Nothing is committed. Source brief: [implementation-prompt.md](implementation-prompt.md) (D1–D6 on the Workflow Definition Service).

## Where things stand

- **Done, uncommitted:** the remote no longer draws its own header, brand, theme picker or sidebar. It keeps a tab strip (Workflows, Modules, Starters) and the search box (`src/app/layouts/AppShellLayout.tsx`). The e2e test that expected a Logout button now asserts there is none.
- **Done, uncommitted:** SDK, webpack-preset and eslint-plugin moved from 1.0.0-alpha.6 to 1.0.0-alpha.10, with the lockfile and a CHANGELOG entry. Typecheck, lint and all 27 tests pass.
- **Done, uncommitted (steps 0 and 1):** ADR 0006, `ownerDomain` moved to `workflow`, arch-lint, layer, SDK-rule and catalogue tests, coverage gate in CI at temporary floors (55% / 60%), prototype layer violations fixed. Draft web-shell change in [web-shell-change-draft.md](web-shell-change-draft.md).
- **Done, uncommitted (step 2):** the domain layer for the Definition Service (vocabulary, entities, value objects, rules) with both-path tests; all new domain files are at 100%.
- **Done, uncommitted (step 3):** ten ports, SDK-client adapters, mappers, problem adapter, zeebe moddle extension and contract tests against pinned Swagger (157 tests pass). Nothing uses the adapters yet.
- **Done, uncommitted (step 4):** D1 and the New workflow dialog on the Definition Service (20 screen tests against a fake service), the flag path and eager loader deleted, `manage:workflows` gate, `Dialog` focus trap. D2 to D5 still read the fixture catalogue.
- **Done, uncommitted (step 5):** D2 and its tabs on the Definition Service (26 screen tests against the fake service), the viewer as a lazy chunk. D3 to D5 still read the fixture catalogue.
- **Done, uncommitted (step 6a):** D3's canvas, palette from the allow-list, live validation, autosave with both conflict paths, publish and discard (32 editor tests against the fake service, 7 palette tests). The modeler is untested in a browser until step 9.
- **Done, uncommitted (step 6b):** the properties panel with lane, user task, connector, module call, condition and boundary fields, IAM pickers, and the pure element model (33 panel tests, 22 model tests). **Open with the Workflow team:** the key of `Depts` (guide §14 item 8).
- **Done, uncommitted (step 7):** D6 and D5 on the service, metrics for every finished action, and the prototype engine deleted (321 tests, 92.5% statements, every domain file at 100%). Only the fixture module library is left of the prototype.
- **Done, uncommitted (step 8):** D4 on the service and the editor's module mode (27 tests); the last fixtures deleted, zustand removed; 347 tests, 92% statements. **New questions for the Workflow team** (guide §14 items 9 and 10): no route saves a module draft; the module list has no archived flag.
- **Done, uncommitted (step 9):** browser suite (Chromium and WebKit; Firefox not runnable in the sandbox) with axe and the CSP, accessibility fixes, bundle budget, CI and release workflows, image build, smoke and Trivy (clean), docs rewritten. Open questions and unverified items: [open-questions.md](open-questions.md).

## Blockers and owners

Owners are roles, not names. Fill in the people.

| # | Blocker | Owner | Needed | Blocks |
|---|---|---|---|---|
| B1 | **Resolved 2026-12-02.** The workflow product spec exists at `/Users/balaji/BCBP/xpertpms/docs/workflow-product-screen-spec.md` (it was added after the first check). Read in full. | Workflow product owner | Nothing | Nothing |
| B2 | BPMN authoring references are missing: `bpmn-designer-guide.md` and the connectors appendix "BPMN Authoring Reference for UI Implementers". | Definition Service team | Both documents, or confirmation that `docs/definition-service/reference.bpmn` is the only source | The zeebe moddle descriptor (taskDefinition, assignmentDefinition, dept_id and ignore properties, ioMapping, calledElement), so the editor (D3) |
| B3 | Permission keys `read:workflows`, `manage:workflows`, `manage:connector-credentials` are not in the role map in `web-shell/src/domain/rules/permissions.ts`. Today's `update:tender` gate lets tender_admin write, and the service refuses them. | web-shell team | Add the keys. Decide whether `read:workflows` goes to every role or only tender_admin and above. A draft web-shell change is still to be written, not applied. | Writes stay hidden until then |
| B4 | IAM routes: confirm P-3, P-9, P-12 paths and fields, and the `/users:batch` path issue found in mfe-admin. Decide what a lane shows for a department retired after publish. | IAM team | Confirmed paths and the retired-department rule | Department and person pickers |
| B5 | bpmn-js and the CSP: the licence needs the bpmn.io watermark kept visible (the viewer leaves it on). Chunk sizes are measured: viewer 213 kB (62 kB gzip), modeler 373 kB (104 kB gzip), main 140 kB. Resolved in step 9: the browser suite shows neither chunk needs inline styles or eval under the image's CSP. | This repo's engineer | A report. If it breaks the CSP, list the options. Never loosen the CSP. | Modeler and viewer chunks |
| B6 | ownerDomain: check the SDK's DOMAINS for `portal` versus a workflow domain. A change renames `portal_workflows_*`. | Platform / observability | A decision before any metrics work | Metrics |
| B7 | The AppShellLayout change is on this branch, uncommitted (the brief calls it uncommitted on main). | User | Confirm to build on it as-is (assumed yes), then commit | Nothing, once confirmed |
| B8 | Installing `@bcbp-solutions-fzc-llc/*` needs `NODE_AUTH_TOKEN=$(gh auth token)` with `read:packages`. It worked this session. CI uses `secrets.GITHUB_TOKEN` with packages read. | Whoever sets up the dev machine | Token in the environment | Installs |

## Work that can start now (no spec needed)

- **Step 1, engineering baseline.** Owner: this repo's engineer. `.dependency-cruiser.cjs`, `npm run arch-lint`, layer and SDK-rule tests, a catalogue test, a 95% coverage gate and the CI jobs. Model it on mfe-dashboard and mfe-admin.
- **Step 2, domain types and rules.** Owner: this repo's engineer. From LLD §6, with tests for both paths.
- **Step 0, ADR superseding 0005.** Owner: this repo's engineer. The Definition Service is the only source; fixtures are for tests and the standalone page. Confirm ADR 0004 with per-resource query keys. Safe to draft now; review it once B1 lands.
- **SDK check on alpha.10.** Owner: this repo's engineer. Confirm `createApiClient`, `useApiClient`, `navigate` and `useSessionContext` behave as mfe-admin relies on.

## After the blockers clear

Build order is in the brief: ports, adapters and contract tests (step 3), then D1, D2, D3, D5, D6 and D4, then hardening (browser and axe suites, image smoke, Trivy, bundle budget, release workflow). The milestone report lists what stays blocked: the permission keys, the shared components package, the moddle source if unconfirmed, the ownerDomain decision, and WF-FE-Q3, Q4, Q6, Q8, Q9, Q10, Q12, Q13 and Q14.

## Rules to carry forward

- Where the LLD, spec, Swagger, ADRs and a sibling repo disagree, say so and ask.
- Do not invent routes, fields or codes. Do not resolve LLD open items.
- Do not commit, push or open PRs unless asked. Never commit secrets (`config/definition.local.json`, tokens).
- After each step run lint, arch-lint, typecheck and tests with the coverage gate.
