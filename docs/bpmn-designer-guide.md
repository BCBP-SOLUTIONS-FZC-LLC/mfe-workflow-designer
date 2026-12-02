# BPMN Designer Guide

## How to draw workflows that the Workflow Definition Service accepts and the Execution Service runs

| | |
|---|---|
| Who it is for | **Part 1:** workflow authors (Tenant Admins and Owners using the D3 editor). **Part 2:** engineers building or testing the designer (`mfe-workflow-designer`) |
| Applies to | Workflow Definition Service API `1.0.0` (`docs/workflow-swagger/workflow-definition-service.yaml`); Workflow Product and Screen Specification v0.1 (§2.1, §5.1, §6 D3, §7.7); [mfe-workflow-designer LLD](lld/mfe-workflow-designer-lld.md) v0.1 §6.3 |
| Built from | The Swagger's `BpmnErrorCode`, `BpmnValidationFailure`, `ConnectorRegistryField` and route descriptions; the Workflow team's hand-over [definition-service/integration.md](definition-service/integration.md) (15 Nov 2026, service 0.2.0) §7–§10; [definition-service/reference.bpmn](definition-service/reference.bpmn) |
| Supersedes | integration.md §7–§10 as the designer's element reference. Where the two differ, this guide follows the `1.0.0` Swagger and lists the difference in §14 |
| Version | 0.1, 2 December 2026 |
| Rule of thumb | The service decides. `POST /workflows/validate` and publish are the only checks that count; this guide explains what they check so you can draw it right the first time |

---

# Part 1 — For workflow authors

## 1. What you are drawing

A **workflow** is your organisation's process for one kind of tender Stage, for example "Prequalification review". It has a key (unique in your workspace, case-sensitive, never changed after creation), a name and a description.

| Idea | What it means for you |
|---|---|
| **Draft** | The only version you can edit. A workflow has at most one draft. Your changes save automatically |
| **Publish** | Turns the draft into a numbered version (v1, v2, …) and makes it **active** at once. New runs use the active version |
| **Running workflows keep their version** | Publishing, promoting or archiving never changes a run that has already started |
| **Promote** | Makes an older published version active again. This is how you roll back |
| **Archive** | Stops new runs from this workflow. Refused while runs are still going |
| **Needs attention** | A published version whose default person has left the department or lost the level. New runs are blocked until you publish a fixed draft or promote a valid older version. This is about people, not about the drawing |

Name and description changes made in the editor apply to the workflow straight away, even before you publish, and stay if you discard the draft.

## 2. Designing a workflow in seven steps

### Step 1 — One pool runs

Draw your process in one pool. That pool is the only one that runs. If someone outside your workspace takes part (a supplier, the client), draw them in a **second pool** and mark it **outside party**: their steps are drawn for the picture and never run. A called module's own pool is also allowed in the file.

### Step 2 — Lanes are departments

Each lane is one of your workspace's **active** departments. Pick it from the department list; the lane name should match it and may not contain `/`, `::` or `~`. Every step must sit in a lane. A lane says **who** does a step, never **when**: the arrows decide the order, and work can move between lanes and back.

A lane can also be marked **outside party**. Its people steps (user, send and receive tasks) pass straight through without waiting. It may not hold modules, sub-processes, automated steps or loops.

### Step 3 — People steps

Every step a person does is a **user task** with:

| Setting | Choices | Why it matters |
|---|---|---|
| Step type | Prepare (`prep`), Review (`review`), Approve (`approve`) | Decides which dashboard tab the work lands in. Approvals are signed in the tender screens with a fresh MFA login |
| Required level | Preparator, Reviewer, Approver (shown with your workspace's own labels) | Only people holding this level in the lane's department can take the step |
| Default person | One person from that department at that level | Who gets the step when the run starts. Optional while drafting, **required to publish**. The person starting a run can choose someone else per step |
| Due date / follow-up date | A full date and time | Optional. Only absolute dates are supported today; for "within 48 hours" use a timer (step 5) |

Send tasks, receive tasks and automated steps never take a person.

### Step 4 — Arrows and decisions

- An element has **one way out**. To split, use a **gateway**.
- **Exclusive gateway** — choose one path. Put a condition on every outgoing arrow but one; the arrow without a condition is the default.
- **Parallel gateway** — run every branch and wait for all of them at a matching join.
- **Inclusive gateway** — behaves like parallel here; its arrows carry no conditions. It also needs a matching join.
- Every split needs its matching join.
- A **condition** compares one field of the last completed step's answer with a value: `= decision = "reject"`, `score == 70`, `is_complete = true`. Which fields a step sends is agreed with the Workflow team (WF-FE-Q6).
- **Sending work back** (rework): draw an arrow from an exclusive gateway back to an earlier task, give it a condition, and leave the forward arrow as the default. One gateway can send work back at most 50 times in a run. You cannot send work back into a sub-process or module call.

### Step 5 — Waiting and deadlines

| You want | Draw |
|---|---|
| "Chase them after 48 hours, but keep the step open" | A **timer boundary** on the step, duration `PT48H`, **non-interrupting**, leading to a chase step |
| "After 5 days, take the work away and escalate" | A timer boundary, duration `P5D`, **interrupting**, leading to the escalation step |
| "Stop if the client withdraws" | A **message boundary** on the step (name the message), leading to an end or a clean-up step |
| "Wait for the supplier's quote" | A **receive task** fed by a message arrow from the supplier's outside-party pool. The run shows "Waits for an outside answer" |
| "Tell the supplier" | A **send task** (it sends and moves on) |
| "If the approval is rejected, record it" | Put the approval in a **sub-process** or module call and attach an **error boundary** to it |

A step has at most one timer and one message boundary. Durations are written like `PT48H` (48 hours), `P5D` (5 days), `P1W` (1 week). Specific dates and repeating timers are not supported. The path out of a boundary starts with a task or goes straight to an end.

### Step 6 — Automation and modules

**Automated steps** (connectors) store a document, send an email or call a web service. Pick the connector type and fill its fields from the form. Fields can hold a fixed value or `=variable` to use a value from the run. **Credentials are never typed into the diagram**: they are stored once under **Workflows → Connectors** and every step of that type uses them. An automated step has no person.

**Modules** are reusable pieces published in the module library. A module call needs two things:
- **Departments:** map each of the module's open lanes to one of your lanes.
- **People:** a person for each step the module leaves open, at that step's level.

A workflow keeps the module version it was published with. When the module moves on, the library shows the workflow as "behind" until you publish the workflow again.

### Step 7 — Check and publish

The editor checks the whole diagram about a second and a half after each change and lists problems by element. **Errors** block Publish; **warnings** do not. Publishing then runs the final checks:

| Publish answer | What to do |
|---|---|
| "Publish structural changes?" (with a comparison) | Steps, departments or boundaries changed compared with the active version. Read the comparison and confirm |
| Steps marked "default person no longer eligible" | Pick someone else at the right level in that department |
| Problems listed | Fix them; the list points at the elements |
| "This draft changed in another tab or by another admin" | Reload their version, or download yours as `.bpmn` first |

There is no "being edited by" notice. Two people editing one draft are kept apart by the save check above.

## 3. Patterns you can copy

Each pattern is in [reference.bpmn](definition-service/reference.bpmn), which publishes as is.

| Pattern | How it is drawn | In the reference file |
|---|---|---|
| Prepare → review → approve | Three user tasks in sequence with step types `prep`, `review`, `approve` | `Task_prepare` → `Task_review` → `Task_approve` |
| Send back for rework | Exclusive gateway after the review; conditioned arrow back to the preparer; forward arrow is the default | `Gateway_review`, `Flow_reject` (`= decision = "reject"`) |
| Two departments at once | Parallel split and join | `Gateway_split` … `Gateway_join` |
| Chase without cancelling | Non-interrupting `PT48H` timer to a chase step | `Boundary_chase` → `Task_chase` |
| Withdrawal | Interrupting message boundary to an end | `Boundary_withdrawn` → `End_withdrawn` |
| Ask a supplier and wait | Send task and receive task, message arrows to and from an outside-party pool | `Task_send_rfq`, `Task_receive_quote`, pool `Supplier_party` |
| Handle a rejection | Error boundary on a sub-process | `Sub_approval`, `Boundary_rejected` |
| Store a document automatically | `storage` connector with literal and `=variable` inputs | `Task_store` |
| Reuse a module | Call activity with `Assignees` | `Call_legal` → `Legal_check` |
| Notify both departments | Inclusive split and join | `Gateway_notify` … `Gateway_notified` |

## 4. What you cannot draw (and what to use instead)

| Not available | Use instead |
|---|---|
| Script tasks, business-rule tasks, plain service tasks | An automated step (connector), or a person |
| Intermediate catch events, event-based gateways (planned, not yet supported) | A receive task, or a message or timer boundary on a step |
| Intermediate throw events | A send task |
| Timer dates and repeating timers | A duration timer boundary |
| Loops and multi-instance markers | A revert loop from an exclusive gateway |
| Sub-process inside a sub-process | A module call, or flatten it |
| Transactions, ad-hoc sub-processes, complex gateways | Ordinary gateways and sub-processes |
| Terminate, compensation, cancel, escalation, conditional, link and signal events | End events and boundaries |
| Groups, categories, data objects | Text annotations (drawn, ignored) |

Text annotations, associations, documentation and data store references are drawn and ignored when the workflow runs.

## 5. Problems and fixes

| The editor says | Fix |
|---|---|
| Put this step in a department lane | Move the step into a lane |
| Choose the department for this lane | Pick a department in the lane's settings |
| Choose a default person for this step | Pick a person (needed before publishing) |
| Use a gateway to split the flow | Replace the second arrow out of the step with a gateway |
| This branch needs a matching join | Close every split with a join of the same kind |
| This element isn't connected to the flow | Connect it, or delete it |
| A process needs one start and at least one end | One start event per process and sub-process; at least one end |
| A loop back needs an exclusive gateway with a way forward | Start the loop at an exclusive gateway whose default arrow goes forward |
| Use a duration like PT48H / Use a full date and time | Fix the timer or due-date field |
| Remove this credential from the step — store it under Connectors | Delete the field from the step; set it under Workflows → Connectors |
| This connector type isn't available | Pick a connector from the list |
| This element can't be used in workflows | See §4 |
| Exactly one pool must run — mark the others as outside parties | Mark every pool except yours as outside party |
| Check the module this step calls | Pick a published module; map its departments and people |
| This workflow is too large | Over 1000 steps (modules expanded) or 100 lanes: split it into modules |
| Outside-party lanes can't hold this | Move the module call, sub-process or automated step to a real lane |
| Anything else | The editor shows the service's own message |

---

# Part 2 — Reference for implementers

## 6. Document rules

| Rule | Detail | Code |
|---|---|---|
| Namespaces | Root `bpmn:definitions` in the BPMN 2.0 model namespace; `xmlns:zeebe="http://camunda.org/schema/zeebe/1.0"` declared | `MISSING_NAMESPACE` (create answers `400 INVALID_BPMN_XML`) |
| Well-formed | No DOCTYPE or entity declarations; ≤ 1 000 000 XML tokens; ≤ 10 MiB | `400 INVALID_BPMN_XML`, `413` |
| Diagram | A `bpmndi:BPMNDiagram` with a shape for every flow node and an edge for every flow (bpmn-js writes them) | `MISSING_DIAGRAM`, `MISSING_DIAGRAM_SHAPE` |
| One runnable process | Exactly one process is executable, not called and not marked ignore | `MULTIPLE_PROCESSES`, `NO_RUNNABLE_PROCESS` |
| Ids | Unique per process; process ids unique per file | `DUPLICATE_ELEMENT_ID`, `DUPLICATE_PROCESS_ID` |
| One way out | A start event, task, send/receive task, sub-process, call or boundary has one outgoing flow; an end event none | `SPLIT_WITHOUT_GATEWAY`, `END_EVENT_WITH_OUTGOING_FLOW` |
| Connected | One start per process and sub-process, at least one end, every node reachable, every flow has both ends | `NO_START_EVENT`, `MULTIPLE_START_EVENTS`, `NO_END_EVENT`, `DANGLING_NODE`, `UNREACHABLE_NODE`, `INVALID_SEQUENCE_FLOW_REF` |
| Limits | ≤ 1000 user tasks; ≤ 1000 stages and calls once calls expand; ≤ 10 000 nodes visited; ≤ 100 lanes; longest path ≤ 2000 nodes; no nested sub-process | `TASK_LIMIT_EXCEEDED`, `LANE_LIMIT_EXCEEDED`, `MAX_DEPTH_EXCEEDED`, `NESTED_SUBPROCESS_NOT_SUPPORTED` |
| Allowed elements | `GET /api/v1/bpmn/allowed-elements` (`elements[]`, local names, same for every tenant) is the palette. The compiler's own refusal is the boundary | `REJECTED_ELEMENT`, `UNSUPPORTED_ELEMENT` |

## 7. Elements

Snippets show only what matters; ids and names are free. Every `zeebe:property` is written once per element (`INVALID_ZEEBE_PROPERTY`).

### 7.1 Definitions, messages, errors

```xml
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"
                  xmlns:zeebe="http://camunda.org/schema/zeebe/1.0" …>
  <bpmn:message id="Message_quote" name="supplier-quote"/>   <!-- name is what the engine matches -->
  <bpmn:error id="Error_rejected" name="Approval rejected" errorCode="approval-rejected"/>
```

Declare a `bpmn:message` for every message a task, boundary or message flow uses (`MISSING_MESSAGE_DEFINITION`: an error when a message flow names an undeclared message, a warning when a name cannot be resolved at all) and a `bpmn:error` for every error a boundary catches.

### 7.2 Process, pools, outside parties

| Item | Value | Code |
|---|---|---|
| `isExecutable="true"` | On the process that runs | `NO_RUNNABLE_PROCESS` |
| `zeebe:property name="ignore" value="true"` | On an outside party's process (or lane, §7.3) | `MULTIPLE_PROCESSES` |
| `bpmn:participant processRef` | One per pool in the collaboration | |
| `bpmn:messageFlow` | Between pools; resolves a message name when a task has none | `UNMATCHED_MESSAGE_FLOW` |

```xml
<bpmn:process id="Supplier_party" name="Supplier" isExecutable="false">
  <bpmn:extensionElements><zeebe:properties><zeebe:property name="ignore" value="true"/></zeebe:properties></bpmn:extensionElements>
```

### 7.3 Lane

| Item | Value | Code |
|---|---|---|
| `name` | No `/`, `::`, `~` | `INVALID_LANE_NAME` |
| `zeebe:property dept_id` | IAM department UUID of an **active** tenant department (IAM P-3). Required on lanes of the running process; at publish the workflow must have lanes and every expanded task must run in an IAM department | `MISSING_DEPT_ID`, `INVALID_DEPT_ID` |
| `bpmn:flowNodeRef` | One per task, event and gateway in the lane | `TASK_NOT_IN_LANE` |
| `zeebe:property ignore="true"` | Outside-party lane: user, send and receive tasks pass through | `IGNORED_LANE_WORK` (a call, sub-process, connector, a boundary on a skipped task, or a loop whose way back holds only skipped tasks) |

```xml
<bpmn:lane id="Lane_finance" name="Finance">
  <bpmn:extensionElements><zeebe:properties>
    <zeebe:property name="dept_id" value="019a7c3e-0000-7000-8000-0000000d0002"/>
  </zeebe:properties></bpmn:extensionElements>
  <bpmn:flowNodeRef>Task_review</bpmn:flowNodeRef>
</bpmn:lane>
```

### 7.4 User task

| Item | Value | Code |
|---|---|---|
| `zeebe:taskDefinition type` | `prep`, `review`, `approve` (another value compiles as a pass-through stage) | `MISSING_TASK_DEFINITION`; `UNKNOWN_STAGE_TYPE` (warning) |
| `zeebe:assignmentDefinition candidateGroups` | `preparator`, `reviewer` or `approver` (≤ 256 chars) | `MISSING_ASSIGNMENT_DEFINITION`, `CANDIDATE_GROUPS_EMPTY`, `CANDIDATE_GROUPS_INVALID` |
| `zeebe:assignmentDefinition candidateUsers` | **One** user UUID v7 (IAM P-9 member of the lane's department at the level). In a global module: none at all | `INVALID_CANDIDATE_USER`; `CANDIDATE_USERS_EMPTY` (warning on a document; error at publish and on validate for a task of the expanded plan with no default) |
| `zeebe:taskSchedule dueDate`, `followUpDate` | RFC 3339 date-times (`2026-12-01T09:00:00Z`) | `INVALID_TASK_SCHEDULE` |
| `zeebe:userTask` | Optional marker; carried into the plan | |
| Other `zeebe:property` | Passed to Execution unread unless agreed with Workflow (the compiled plan carries stage `extras` such as `requires_comment`) | |
| `bpmn:task` | Read as a user task, same rules | |

```xml
<bpmn:userTask id="Task_review" name="Review request">
  <bpmn:extensionElements>
    <zeebe:taskDefinition type="review"/>
    <zeebe:assignmentDefinition candidateGroups="reviewer" candidateUsers="019a7c3e-0000-7000-8000-000000000002"/>
  </bpmn:extensionElements>
</bpmn:userTask>
```

At publish the service asks IAM whether every default person still holds the level in the lane's department (`422 ASSIGNEE_INELIGIBLE`). Later revocation flips the published version's `is_valid` to `false`.

### 7.5 Send and receive tasks

```xml
<bpmn:sendTask id="Task_send_rfq" name="Send RFQ" messageRef="Message_rfq"/>
<bpmn:receiveTask id="Task_receive_quote" name="Receive quote" messageRef="Message_quote"/>
```

No assignment. A send task sends and goes on. A receive task waits: a send task of the same workflow can feed it; when none does (a message flow from an outside party), it waits for an answer delivered to Execution (`POST /instances/:id/nodes/:node/complete`). The published version lists such waits in `GET …/nodes` → `waits[]` (`kind: receive_task`). Without `messageRef` the name comes from a message flow, else from the task's own id.

### 7.6 Connector task

| Item | Value | Code |
|---|---|---|
| `zeebe:taskDefinition type` | `connector:<type>`, a key of `GET /connectors/registry` (`storage`, `send-email`, `rest-call` today) | plain service task → `REJECTED_ELEMENT`; unknown type → `UNKNOWN_CONNECTOR_TYPE` (warning; the step cannot run) |
| `zeebe:input` | `target` = the registry input `name`; `source` = `=name` to read a run variable, any other text is a literal | |
| `zeebe:output` | `source` = a result key, `target` = the run variable it becomes | |
| Inputs of `kind: secret_ref` | **Never.** The tenant's stored credential is always used | `CONNECTOR_SECRET_AUTHORED` |
| Assignment | Never | `CONNECTOR_TASK_HAS_ASSIGNMENT` (warning) |
| Loop / multi-instance | Never | `REJECTED_ELEMENT` |

Build the form from each registry field: `name`, `kind` (`string`, `bool`, `int`, `float`, `enum`, `list`, `map`, `any`, `document_ref`, `secret_ref`, `timestamp`), `required`, `enum_values`, `condition` (when it applies, e.g. "required for aws-s3"), `description`. Each type also says how it may be `retry`-ed (`safe`, `unsafe`, `conditional`, `not-delivered`), worth showing next to the type.

```xml
<bpmn:serviceTask id="Task_store" name="Store request">
  <bpmn:extensionElements>
    <zeebe:taskDefinition type="connector:storage"/>
    <zeebe:ioMapping>
      <zeebe:input source="aws-s3" target="provider"/>
      <zeebe:input source="=request_id" target="key"/>
      <zeebe:output source="contentRef" target="stored_document"/>
    </zeebe:ioMapping>
  </bpmn:extensionElements>
</bpmn:serviceTask>
```

### 7.7 Call activity (module)

| Item | Value | Code |
|---|---|---|
| `zeebe:calledElement processId` | The module's `process_id` (fixed text, not an expression), or a process in the same file | `UNRESOLVED_CALLED_ELEMENT` |
| `bindingType="versionTag" versionTag` | Optional: a published module version number. Without it, the newest published version when the workflow is published. Not allowed for a process id the file also defines | `UNRESOLVED_CALLED_ELEMENT` |
| `zeebe:input target="Depts"` | JSON object, module lane → a lane of this process by name (case ignored). Required when the module has two or more open lanes (no `dept_id`); with one or none it runs in the call's lane | `MISSING_DEPT_INPUT_FOR_MODULE`, `INVALID_ZEEBE_PROPERTY` |
| `zeebe:input target="Assignees"` | JSON object, module task id (the contract's `assignee_key`; `call::task` for a nested call) → user UUID v7 | `INVALID_ZEEBE_PROPERTY`; `CANDIDATE_USERS_EMPTY` at publish |
| `zeebe:input target="dept_id"` | Never (a retired input) | `INVALID_ZEEBE_PROPERTY` |
| Other `zeebe:input` | Variables passed into the module | |
| Cycles | A chain of calls may not come back to itself | `CALLED_ELEMENT_CYCLE` |

```xml
<bpmn:callActivity id="Call_docs" name="Exchange documents">
  <bpmn:extensionElements>
    <zeebe:calledElement processId="Docs_exchange" bindingType="versionTag" versionTag="1" propagateAllChildVariables="false"/>
    <zeebe:ioMapping>
      <zeebe:input source='{"Sender":"Tender","Receiver":"Engineering"}' target="Depts"/>
      <zeebe:input source='{"M_send":"019a7c3e-0000-7000-8000-000000000001"}' target="Assignees"/>
    </zeebe:ioMapping>
  </bpmn:extensionElements>
</bpmn:callActivity>
```

Drive the Depts and Assignees forms from `GET /modules/:id/versions/:vid/contract` (`slots` with `open`, `tasks` with `assignee_key` and level, `messages`, `error_codes`, `names_users`). Calling the same module twice makes two separate sets of tasks. On validate, a module task filled through `Assignees` may still warn `CANDIDATE_USERS_EMPTY` while other errors exist; publish expands the call and is the real check.

### 7.8 Sub-process

Own start and end events (`NO_START_EVENT`, `NO_END_EVENT`); inner tasks take the sub-process's lane; no sub-process inside a sub-process (`NESTED_SUBPROCESS_NOT_SUPPORTED`).

### 7.9 Boundary events

| Kind | Hosts | Definition | Notes |
|---|---|---|---|
| Timer | User task, connector task, sub-process, call | `bpmn:timeDuration`, a positive duration (`PT48H`, `P5D`, `P1W`) | `INVALID_SLA_DURATION`; `timeDate`, `timeCycle` → `REJECTED_ELEMENT` |
| Message | User task, connector task, sub-process, call | `messageRef` | No outgoing flow = a notification only; listed in `waits[]` (`kind: message_boundary`, key `<host>#<boundary id>`) when only an outside party can fire it |
| Error | Sub-process, call only | `errorRef` to a `bpmn:error`; without one it catches any failure no other boundary names | Always interrupting |

- `cancelActivity="false"` makes a timer or message boundary non-interrupting.
- At most one timer and one message boundary per host; one event definition per boundary; error boundaries only on sub-processes and calls; `errorRef` must exist (`INVALID_BOUNDARY_ATTACHMENT`). A boundary with no event definition is `MISSING_TASK_DEFINITION`.
- A boundary has one outgoing flow, and its path must reach a user task, a sub-process that starts with a user task, or an end event before any call, send or receive task (`UNSUPPORTED_BOUNDARY_TARGET`).
- Relative timers do not set the task's `due_at` (WF-FE-Q3).

```xml
<bpmn:boundaryEvent id="Boundary_chase" attachedToRef="Task_prepare" cancelActivity="false">
  <bpmn:timerEventDefinition><bpmn:timeDuration xsi:type="bpmn:tFormalExpression">PT48H</bpmn:timeDuration></bpmn:timerEventDefinition>
</bpmn:boundaryEvent>
```

### 7.10 Gateways, flows and conditions

| Gateway | Rules | Code |
|---|---|---|
| Exclusive | A condition on every outgoing flow but one (the default) | `GATEWAY_BRANCH_WITHOUT_CONDITION` (warning: only the first unconditioned flow is ever taken) |
| Parallel | Matching join | `UNMATCHED_GATEWAY` |
| Inclusive | Matching join; outgoing flows carry **no** condition | `UNMATCHED_GATEWAY`, `UNSUPPORTED_ELEMENT` |
| Any gateway | No two flows to the same target | `DUPLICATE_SEQUENCE_FLOW` |

**Condition form** (integration.md §8.11): one comparison on a field of the last completed task's result, `[= ] field (=|==|!=) literal`, the literal a double-quoted string, a number, `true` or `false`. `>`, `and`, `or` and single quotes are refused. The `1.0.0` Swagger documents `INVALID_CONDITION_EXPRESSION` only as "over 4096 characters" (§14 item 1). Conditioned flows are tried first, in order, then the first flow without one.

**Revert loop:** a flow from an exclusive gateway back to an earlier task, with a condition; the forward flow is the default. At most 50 reverts per gateway per run. `UNGUARDED_LOOP` (a self-loop, a gateway with no forward exit, or a back-edge from an element that may not start one), `CYCLE_DETECTED` (a loop with no guarded exit), `UNSUPPORTED_REVERT_TARGET` (back to a sub-process or call).

```xml
<bpmn:sequenceFlow id="Flow_reject" sourceRef="Gateway_review" targetRef="Task_prepare">
  <bpmn:conditionExpression xsi:type="bpmn:tFormalExpression">= decision = "reject"</bpmn:conditionExpression>
</bpmn:sequenceFlow>
```

## 8. Editor fields → BPMN

| D3 field | Writes |
|---|---|
| Lane → department | Lane `name` (department name) and `zeebe:property dept_id` (IAM UUID) |
| Lane / pool → outside party | `zeebe:property ignore="true"` |
| Step name | `name` |
| Step type | `zeebe:taskDefinition type` |
| Required level | `zeebe:assignmentDefinition candidateGroups` |
| Default person | `zeebe:assignmentDefinition candidateUsers` (one UUID) |
| Due date, follow-up date | `zeebe:taskSchedule dueDate`, `followUpDate` |
| Deadline (relative) | Timer boundary `bpmn:timeDuration`, interrupting or not |
| Message | `bpmn:message` + `messageRef` (task or boundary) |
| Error | `bpmn:error` + `errorRef` (boundary) |
| Condition | `bpmn:conditionExpression` on the flow |
| Module, module version | `zeebe:calledElement processId`, `bindingType="versionTag" versionTag` |
| Module departments, module people | `zeebe:input target="Depts"`, `target="Assignees"` |
| Connector type, inputs, outputs | `zeebe:taskDefinition type="connector:<type>"`, `zeebe:ioMapping` |
| Connector credential | Nothing in BPMN — D6 (`POST /connectors/credentials`) |

Fields of the old prototype with no BPMN counterpart are dropped: "SLA warning hours" (use a second, non-interrupting timer), "lock", "stage binding".

## 9. Building it in bpmn-js

1. **Model, not text.** Register the Zeebe moddle descriptor in the modeler (`moddleExtensions: { zeebe: … }`). The hand-over recommends the `zeebe-bpmn-moddle` package (integration.md §9); check its version and licence when adding it. Values then live on the business objects, `saveXML` writes them, and a file opened from the service shows its own values. Never rewrite XML text, and never use Camunda element-template JSON.
2. **Palette and context pad** from `GET /bpmn/allowed-elements`. Remove every entry not on the list (including bpmn-js's defaults); keep start and end events, the three gateways, the task kinds, sub-process, call activity, lanes and participants, and the three boundary kinds. Treat the endpoint as UX only: the compiler is the boundary.
3. **Properties** through `modeling.updateProperties` / `updateModdleProperties` on the business object's `extensionElements` so every change is undoable and fires one change event.
4. **Pickers write IDs, show names.** Department UUIDs from IAM P-3 (active only) with catalogue names; people UUIDs from P-9 filtered to the level; level labels from P-12. Never derive an ID from a name.
5. **Connectors** from `GET /connectors/registry`; skip `secret_ref` fields and show "Uses the stored {field} credential" with a link to D6.
6. **Validate** with `POST /workflows/validate {bpmn_xml}` about 1.5 s after the last command-stack change; abort a request in flight. Map `issues[].node_id` to an element (empty = whole document); badge it and list it with severity. Show the server's `message`; add the Part 1 §5 text for known codes; an unknown code is a generic issue.
7. **Save** with `PUT /workflows/:id/draft` and `If-Match: <record_version>` about 2 s after the last change; `PUT` checks only well-formedness. Handle `DRAFT_CONCURRENCY` with and without `current_record_version` (LLD §7.5).
8. **Publish** maps `invalid_params[{name, reason, code}]` the same way (`name` is the element id).
9. **Viewer** (D2, D5 thumbnails, C7 progress) uses the viewer bundle only, never the modeler.
10. **Tests:** open `reference.bpmn`, save it unchanged, and publish it against a fake that returns the real validate answers; round-trip every element's extension values; export a workflow with connector steps and assert no secret value appears.

## 10. Validation codes

Severity is error unless marked. The list can grow: show an unknown code with the server's message.

| Code | Meaning | Author fix |
|---|---|---|
| `REJECTED_ELEMENT` | Element outside the vocabulary (incl. plain service tasks, timer dates and cycles) | Part 1 §4 |
| `UNSUPPORTED_ELEMENT` | Recognised, not supported yet (event-based gateway, intermediate catch event, condition on an inclusive gateway) | Part 1 §4 |
| `MISSING_NAMESPACE` | BPMN or Zeebe namespace missing | Editor bug: report it |
| `MISSING_TASK_DEFINITION` | User task without step type; boundary with no event definition | Pick a step type / boundary kind |
| `MISSING_ASSIGNMENT_DEFINITION` | User task without level | Pick a level |
| `UNKNOWN_STAGE_TYPE` (warning) | Step type not `prep`/`review`/`approve` | Pick one of the three |
| `INVALID_TASK_DEFINITION_TYPE` | Deprecated, not raised | — |
| `TASK_NOT_IN_LANE` | Task in no lane | Move it into a lane |
| `CANDIDATE_GROUPS_EMPTY` | Level missing or too long | Pick a level |
| `CANDIDATE_GROUPS_INVALID` | Level not preparator / reviewer / approver | Pick a level |
| `INVALID_CANDIDATE_USER` | Default person not a UUID v7; any person in a global module | Pick from the list |
| `CANDIDATE_USERS_EMPTY` (warning in a draft; error at publish) | No default person | Pick a person |
| `INVALID_CONDITION_EXPRESSION` | Condition too long (and, per the hand-over, outside the one-comparison form) | Rewrite the condition |
| `INVALID_SLA_DURATION` | Timer duration missing, not positive, not a duration | Use `PT48H`, `P5D` |
| `INVALID_TASK_SCHEDULE` | Due or follow-up date not RFC 3339 | Use a full date and time |
| `INVALID_ZEEBE_PROPERTY` | A property or call input given twice, malformed, unknown lane/task in `Depts`/`Assignees`, a non-UUID person, a `dept_id` call input | Fix the module mapping |
| `MISSING_MESSAGE_DEFINITION` | Undeclared message (error) / unresolvable name (warning) | Name the message |
| `UNMATCHED_MESSAGE_FLOW` | Message flow to an unknown element | Reconnect it |
| `TASK_LIMIT_EXCEEDED` | Over 1000 tasks / stages and calls expanded / 10 000 nodes visited | Split into modules |
| `LANE_LIMIT_EXCEEDED` | Over 100 lanes | Merge lanes |
| `MULTIPLE_START_EVENTS` / `NO_START_EVENT` / `NO_END_EVENT` | Start and end rules | One start, at least one end |
| `MULTIPLE_END_EVENTS` | Deprecated, not raised | — |
| `DANGLING_NODE` / `UNREACHABLE_NODE` | Not connected / not reachable | Connect or delete |
| `CYCLE_DETECTED` | Loop with no guarded exit | Start it at an exclusive gateway with a forward default |
| `UNGUARDED_LOOP` | Self-loop, gateway with no forward exit, wrong source | As above |
| `UNMATCHED_GATEWAY` | Split without join | Add the join |
| `INVALID_SEQUENCE_FLOW_REF` | Half-drawn flow | Reconnect it |
| `MULTIPLE_PROCESSES` / `NO_RUNNABLE_PROCESS` | Not exactly one runnable pool | Mark other pools outside party |
| `MAX_DEPTH_EXCEEDED` | Path over 2000 nodes | Split into modules |
| `INVALID_BOUNDARY_ATTACHMENT` | Second timer, error boundary on a task, unknown `errorRef`, two definitions | One per kind; errors on sub-process or call |
| `MISSING_DIAGRAM` / `MISSING_DIAGRAM_SHAPE` | Diagram section or a shape missing | Editor bug: report it |
| `UNRESOLVED_CALLED_ELEMENT` | Call names no usable process or version | Pick a published module |
| `NESTED_SUBPROCESS_NOT_SUPPORTED` | Sub-process in a sub-process | Use a module or flatten |
| `MISSING_DEPT_INPUT_FOR_MODULE` | Open module lanes not mapped | Map every open lane |
| `CALLED_ELEMENT_CYCLE` | Calls loop back | Break the chain |
| `DUPLICATE_PROCESS_ID` / `DUPLICATE_ELEMENT_ID` | Duplicate ids | Editor bug: report it |
| `SPLIT_WITHOUT_GATEWAY` | Two flows out of a non-gateway | Add a gateway |
| `DUPLICATE_SEQUENCE_FLOW` | Two gateway flows to one target | Remove one |
| `END_EVENT_WITH_OUTGOING_FLOW` | End with a flow out | Remove the flow |
| `GATEWAY_BRANCH_WITHOUT_CONDITION` (warning) | Two unconditioned flows from an exclusive split | Add a condition |
| `UNSUPPORTED_BOUNDARY_TARGET` | Boundary path reaches a call, send or receive first | Start the path with a task |
| `UNSUPPORTED_REVERT_TARGET` | Revert into a sub-process or call | Revert to a task |
| `MISSING_DEPT_ID` | Lane without department; module lane bound to one; no lanes at publish | Pick a department |
| `INVALID_DEPT_ID` | Department not a UUID | Pick from the list |
| `INVALID_LANE_NAME` | `/`, `::` or `~` in a lane name | Rename the lane |
| `IGNORED_LANE_WORK` | Work an outside-party lane cannot pass through | Move it to a real lane |
| `UNKNOWN_CONNECTOR_TYPE` (warning) | Connector type not in the registry | Pick from the list |
| `CONNECTOR_TASK_HAS_ASSIGNMENT` (warning) | Assignment on a connector | Remove it |
| `CONNECTOR_SECRET_AUTHORED` | Secret field authored on a step | Remove it; use D6 |

HTTP-level codes (`INVALID_BPMN_XML`, `BPMN_VALIDATION_FAILED`, `DRAFT_CONCURRENCY`, `STRUCTURAL_DIVERGENCE`, `ASSIGNEE_INELIGIBLE`, …) are in the LLD §11.2.

## 11. The reference file

[reference.bpmn](definition-service/reference.bpmn) is a purchase-request workflow that uses every supported element and publishes as is (with real IAM IDs substituted for its sample UUIDs). Pools: `Purchase_request` (runs; lanes Procurement and Finance), `Supplier_party` (outside party, `ignore`), `Legal_check` (a module in the same file, called by `Call_legal`). Keep it in the contract tests (§9 step 10) and use it as the D5 "kitchen sink" starter in dev.

## 12. Who owns what

| Data | Owner | Designer reads it from |
|---|---|---|
| Departments, members, levels, level labels | IAM (Org & Membership) | P-3, P-9, P-12, `GET /departments` |
| Step types, levels, allowed elements | `workflow-models` | `GET /bpmn/allowed-elements` |
| Connector types, fields, credentials | `workflow-connectors` | `GET /connectors/registry`; D6 |
| Modules, contracts, starters, workflows | Definition Service | the module, starter and workflow routes |
| Condition field names a step sends | Workflow + Tender (WF-FE-Q6) | not served yet |

## 13. Keeping this guide current

Update it in the same change as any of: the Definition Swagger's `BpmnErrorCode`, `ConnectorRegistryField` or route descriptions; the spec's D3; the LLD §6.3; `reference.bpmn`. Add a revision line below.

| Version | Date | Change |
|---|---|---|
| 0.1 | 2026-12-02 | First guide: author part, implementer reference, 55 validation codes, aligned with the Definition Swagger `1.0.0` |

## 14. To confirm with the Workflow team

| # | Point |
|---|---|
| 1 | `INVALID_CONDITION_EXPRESSION`: the `1.0.0` Swagger says "over 4096 characters"; the hand-over says one comparison only (`=`, `==`, `!=`). Which does the compiler enforce? |
| 2 | Condition field names per step type (WF-FE-Q6), so the condition editor can offer them |
| 3 | Whether the designer should write `requires_comment` (seen in compiled-plan `extras`) or the service derives it from the step type |
| 4 | Relative SLAs into `due_at` / `follow_up_at` (WF-FE-Q3): until then "due within" is a timer boundary only |
| 5 | Several default people per step (WF-FE-Q13) |
| 6 | The source and version of the Zeebe moddle descriptor the designer should pin (`zeebe-bpmn-moddle` per the hand-over) |
| 7 | What happens to a published version whose lane department is later retired in IAM (only member revocation is known to flip `is_valid`) |
| 8 | The key of a call's `Depts` mapping: the module lane's **name** or its **id**? The editor writes the contract slot's `label` (`{"Checker":"Finance"}`), as the hand-over's example reads, and `Assignees` by `assignee_key` |
| 9 | Module drafts: there is no route to save edits to a module's DRAFT version (`POST /modules/:id/versions` creates it from a whole BPMN, and a second call is `409 DRAFT_ALREADY_EXISTS`). The editor in module mode therefore saves all edits at once as a new draft, and cannot replace one that exists. Should there be a `PUT` for a module draft (with `If-Match`, as for a workflow), or a way to discard one? |
| 10 | The module list (`ModuleSummary`) has no status, so an archived module cannot be told from one never published: both have no `active_version_id`. The spec says archived modules show an "Archived" chip; the editor shows "No active version" until the list carries the status |
