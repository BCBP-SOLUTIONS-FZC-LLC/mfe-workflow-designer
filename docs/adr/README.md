# Architecture decision records

Decisions for the workflow designer under the Frontend Architecture Constitution. One file per decision; a superseded ADR stays, marked superseded.

| ADR | Decision |
|---|---|
| [0001](0001-layer-layout.md) | Source follows the constitution's layers |
| [0002](0002-platform-sdk.md) | The platform SDK is the shared framework |
| [0003](0003-test-runner.md) | Tests stay on Rstest, in `test/` |
| [0004](0004-server-state.md) | TanStack Query caches the catalogue; Zustand holds client UI |
| [0005](0005-definition-service.md) | Definition Service is the catalogue when the flag is on (superseded by 0006) |
| [0006](0006-definition-service-only.md) | The Definition Service is the only source in the remote |
