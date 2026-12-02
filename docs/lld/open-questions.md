# mfe-workflow-designer: open questions and handoff

2026-12-02. Branch `feature/workflow-designer`, nothing committed. The designer (D1–D6) is built on the Workflow Definition Service `1.0.0` Swagger. This page lists what only another team, or a real environment, can settle. Owners are roles; fill in the people.

## A. Questions for the Workflow / Definition Service team

| # | Question | Why it matters | What the designer does meanwhile |
|---|---|---|---|
| Q1 | **Module drafts.** There is no route to save edits to a module DRAFT version. `POST /modules/:id/versions` creates one from a whole BPMN, and a second call returns `409 DRAFT_ALREADY_EXISTS`. Should there be a `PUT` with `If-Match` (as for workflows), or a way to discard a draft? | Module editing cannot autosave, and a user cannot replace an existing draft | Module mode saves all edits at once as a new draft. No autosave |
| Q2 | **`Depts` key.** In a call activity's `Depts` mapping, is the key the module lane's **name** or its **id**? | A wrong key silently maps no department | Writes the contract slot's `label`, as the hand-over example reads (`{"Checker":"Finance"}`) |
| Q3 | **Condition expressions.** The Swagger documents `INVALID_CONDITION_EXPRESSION` only as "over 4096 characters"; the hand-over says one comparison (`=`, `==`, `!=`). Which does the compiler enforce? Also: condition field names per step type (WF-FE-Q6). | Users can write a condition the editor accepts and publish refuses | Offers the hand-over form only; the service's refusal is shown on publish |
| Q4 | **Module list status.** `ModuleSummary` has no status, so an archived module looks like one never published (both lack `active_version_id`). Can the list carry the status or an archived flag? | The spec shows an "Archived" chip | Shows "No active version" |
| Q5 | **Relative SLA.** Will "due within" map into `due_at` / `follow_up_at` (WF-FE-Q3)? | Today it is a timer boundary only | Timer boundary only |
| Q6 | **`requires_comment`.** Seen in compiled-plan `extras`: does the designer write it, or does the service derive it from the step type? | Possible missing authoring field | Not written |
| Q7 | **Several default people per step** (WF-FE-Q13). | Picker supports one rule today | One default person rule |
| Q8 | **Zeebe descriptor.** Which source and version of the Zeebe moddle descriptor should be pinned (`zeebe-bpmn-moddle` per the hand-over)? | The designer ships a self-written descriptor; unknown elements make a diagram read-only | Self-written descriptor, with a lossy-read guard |
| Q9 | **Retired departments.** What happens to a published version whose lane department is later retired in IAM? Only member revocation is known to flip `is_valid`. | Lane display and validity for old versions | Shows the department as stored |

Source of items Q1–Q9: [bpmn-designer-guide.md §14](../bpmn-designer-guide.md) (items 1–10). Raise them with the Definition Service owner; record answers there and in the LLD revision history.

## B. Other teams

| # | Item | Owner | Needed |
|---|---|---|---|
| B1 | **web-shell permissions.** `read:workflows`, `manage:workflows` and `manage:connector-credentials` are not in the shell's role map. Spec §4.3: `read:workflows` to all roles; the two `manage:` keys to tenant_admin and tenant_owner. Draft: [web-shell-change-draft.md](web-shell-change-draft.md). web-shell was not edited. | web-shell team | Apply the draft. Until then writes and D6 stay hidden outside the standalone page |
| B2 | **IAM routes.** Confirm P-3, P-9, P-12 paths and fields, and the `/users:batch` path issue found in mfe-admin. | IAM team | Confirmed paths. The pickers are tested only against a fake |
| B3 | **Manifest.** The remote entry needs `ownerDomain: workflow` in each environment's `/remotes/manifest.json`, or the SDK drops metrics (`workflows metrics unavailable`). | Platform / release owner | Entry in each environment |
| B4 | **Observability.** Dashboards, alerts and SLO proposals are in [observability/metrics.md](../observability/metrics.md). | Frontend observability owner | Adopt or change the thresholds |

## C. Not verified here (needs CI or a real environment)

| Item | Why not run here | Owner |
|---|---|---|
| Firefox browser run | The sandbox cannot launch Firefox ("Could not find profile folder"). CI installs it, or run `npm run test:browser` outside the sandbox | This repo's engineer / CI |
| Cosign, GitHub Actions, the release workflow | Only run on GitHub. YAML parses and scripts pass `bash -n`, nothing more | Release owner |
| Blank diagram against the real service | The tests use a fake service | This repo's engineer, in a dev environment |
| Real IAM pickers in a browser | The standalone page has no tenant id | This repo's engineer, inside web-shell |
| Coverage floor 95% | CI floor is 80% overall (95% per domain file). The standalone page, `main.tsx` and `theme.ts` are covered only by the browser suite. Raise `COVERAGE_THRESHOLD` in `validate-test.yml` and delete the variable | This repo's engineer |

## D. Decisions already taken (do not reopen without cause)

- `read:workflows` comes from web-shell/reactcommon, per spec §4.3.
- `ownerDomain` is `workflow`; metrics are `workflow_workflows_*`.
- The BPMN reference is [bpmn-designer-guide.md](../bpmn-designer-guide.md).
- The remote builds on the `AppShellLayout` change as-is.
- Connector secrets are write-only: never in a diagram, editor field, query cache, storage, log, metric label or export.

## E. Before merging

1. Review and commit the branch (nothing is committed; `config/definition.local.json` and tokens must stay out).
2. Install needs `NODE_AUTH_TOKEN` with `read:packages`; CI uses `secrets.GITHUB_TOKEN`.
3. Ask the owners above for B1 and B3 before expecting writes in a shell environment.
