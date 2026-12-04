# Docs

Operator and design material for `mfe-workflow-designer`. Product setup stays in the repository [README](../README.md). Version rules stay in [VERSIONING.md](../VERSIONING.md).

| Area | What it is |
|---|---|
| [architecture/](architecture/README.md) | Layer diagram embedded in [ARCHITECTURE.md](../ARCHITECTURE.md) |
| [definition-service/](definition-service/README.md) | Definition Service contract and the local stack |
| [bpmn-designer-guide.md](bpmn-designer-guide.md) | How to draw workflows the Definition Service accepts: an author guide, the element reference, editor-field mapping, bpmn-js rules and the validation codes |
| [lld/](lld/mfe-workflow-designer-lld.md) | The remote's LLD and its [implementation prompt](lld/implementation-prompt.md) |
| [architecture/constitution-assessment.md](architecture/constitution-assessment.md) | This remote against the Frontend Architecture Constitution |
| [adr/](adr/README.md) | Architecture decision records |
| [pipeline/](pipeline/README.md) | What `ci.yml` and `changelog-check.yml` run |
| [observability.md](observability.md) | Where this remote sits in the platform observability standard |

This remote has no Helm chart, schema registry, or release workflow. Those documents in `web-shell` have no counterpart here yet.
