# Tests

Four suites. None needs Docker except the image smoke test.

| Suite | Command | What it proves |
|---|---|---|
| Rstest (happy-dom/jsdom): `test/unit`, `test/e2e`, `test/contract`, `test/integration` | `npm test`, `npm run test:ci` (coverage gate); one folder: `test:unit`, `test:e2e`, `test:contract`, `test:integration` | Domain rules, adapters and mappers against the pinned Swagger, architecture rules, i18n, metrics against [docs/observability/metrics.md](../docs/observability/metrics.md), and every screen journey of LLD §14 |
| Playwright: `test/browser` | `npm run test:browser` | The real build in Chromium, Firefox and WebKit: real bpmn-js modeler and viewer, the image's CSP, keyboard use, and axe-core on each screen |
| Built remote: `test/integration` | `npm run test:integration` | A real Rsbuild build of the `remote` environment: `remoteEntry.js` defines `__platform_mfe_workflows`, takes React and the SDK from a share scope the way the shell hands them over (and fails without them), pins scripts and styles by integrity, ships no environment value, and `./App` renders |
| Image smoke: `test/smoke` | `SMOKE_BASE_URL=http://127.0.0.1:18080 npm run test:smoke` (CI: `.github/scripts/smoke-tests.sh`) | The served remote: document, SPA rule, container and its integrity, cache and CORS per location, runtime config validated by the SDK, security headers. Needs a running image or deployment; not part of `npm test`. See [smoke/README.md](smoke/README.md) |

## Layout

| Path | Holds |
|---|---|
| `test/fixtures/definitionServer.ts` | A fake Definition Service (handler with flags, drafts, modules, starters, stored/revoked credentials). `fakeDefinition.ts` stubs `fetch` with it; the browser suite answers `page.route` with the same handler |
| `test/fixtures/platform.ts` | `startPlatform(permissions)` and `currentPlatform().Wrapper` for a signed-in test platform and tenant |
| `test/fixtures/stubCanvas.tsx` | Replaces the bpmn-js canvas in Rstest (`RSTEST`), so screens are tested without a modeler |
| `test/contract/` | Adapter and error contract tests; `swagger/` is the pinned spec (`npm run contracts:pin`, `contracts:check`) |
| `test/e2e/workflow-*.test.tsx` | Screen journeys: list, detail, editor, properties, connectors, starters, modules, telemetry |
| `test/integration/remote-entry.test.tsx`, `test/fixtures/remote-build.ts` | The module-federation contract, against a temporary build |
| `test/smoke/` | `deployment.test.ts`, `env.ts` and a README; run by `rstest.smoke.config.ts` |
| `test/unit/` | architecture, sdk, i18n, domain, bpmn, editor, features, metrics, app |
| `test/browser/` | `designer.spec.ts`, `a11y.spec.ts`, axe helper (runs via `page.evaluate`, since the CSP blocks script injection) and `support.ts` |

## Gates

CI runs coverage with floors of 80% overall and 95% per domain file, the bundle budget, and the browser suite on three engines. The modeler itself only runs in the browser suite: the standalone page, `main.tsx` and the theme helper are covered there, not in Rstest.

Real-service behaviour (the blank diagram against the live service, real IAM pickers) is not covered by either suite.
