// The `zeebe` extension the Definition Service reads, as a moddle descriptor. Written from the BPMN Designer Guide §7
// (docs/bpmn-designer-guide.md) and checked against docs/definition-service/reference.bpmn and the service's own validate
// answers, not taken from Camunda's packages or element templates (LLD §15 item 8). It covers exactly what the guide
// lists: lane and pool properties (`dept_id`, `ignore`), the task definition (step type, `connector:<type>`), the
// assignment (level and one default person), task dates, connector and module-call input/output mappings, and the called
// element. Anything else in the zeebe namespace is kept as a generic element and written back unchanged.
export const ZEEBE_NAMESPACE = 'http://camunda.org/schema/zeebe/1.0'

export const zeebeDescriptor = {
  name: 'Zeebe',
  uri: ZEEBE_NAMESPACE,
  prefix: 'zeebe',
  xml: { tagAlias: 'lowerCase' },
  associations: [],
  types: [
    {
      // `<zeebe:properties><zeebe:property name="dept_id" value="…"/></zeebe:properties>` on a lane, pool process or element.
      name: 'Properties',
      superClass: ['Element'],
      properties: [{ name: 'properties', type: 'Property', isMany: true }],
    },
    {
      name: 'Property',
      superClass: ['Element'],
      properties: [
        { name: 'name', type: 'String', isAttr: true },
        { name: 'value', type: 'String', isAttr: true },
      ],
    },
    {
      // User task: step type (`prep`, `review`, `approve`). Connector task: `connector:<type>`.
      name: 'TaskDefinition',
      superClass: ['Element'],
      properties: [{ name: 'type', type: 'String', isAttr: true }],
    },
    {
      // User task: `candidateGroups` is the level, `candidateUsers` is one user ID (UUID v7).
      name: 'AssignmentDefinition',
      superClass: ['Element'],
      properties: [
        { name: 'candidateGroups', type: 'String', isAttr: true },
        { name: 'candidateUsers', type: 'String', isAttr: true },
      ],
    },
    {
      // RFC 3339 date-times.
      name: 'TaskSchedule',
      superClass: ['Element'],
      properties: [
        { name: 'dueDate', type: 'String', isAttr: true },
        { name: 'followUpDate', type: 'String', isAttr: true },
      ],
    },
    {
      // Optional marker on a user task; carried into the plan.
      name: 'UserTask',
      superClass: ['Element'],
      properties: [],
    },
    {
      // Connector inputs and outputs, and a module call's `Depts` and `Assignees`.
      name: 'IoMapping',
      superClass: ['Element'],
      properties: [
        { name: 'inputParameters', type: 'Input', isMany: true },
        { name: 'outputParameters', type: 'Output', isMany: true },
      ],
    },
    {
      name: 'Input',
      superClass: ['Element'],
      properties: [
        { name: 'source', type: 'String', isAttr: true },
        { name: 'target', type: 'String', isAttr: true },
      ],
    },
    {
      name: 'Output',
      superClass: ['Element'],
      properties: [
        { name: 'source', type: 'String', isAttr: true },
        { name: 'target', type: 'String', isAttr: true },
      ],
    },
    {
      // Call activity: the module's `process_id`, optionally pinned to a published version number.
      name: 'CalledElement',
      superClass: ['Element'],
      properties: [
        { name: 'processId', type: 'String', isAttr: true },
        { name: 'propagateAllChildVariables', type: 'Boolean', isAttr: true },
        { name: 'bindingType', type: 'String', isAttr: true },
        { name: 'versionTag', type: 'String', isAttr: true },
      ],
    },
  ],
} as const
