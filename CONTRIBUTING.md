# Contributing

This is the workflow designer remote for the BCBP micro-frontend platform. This guide covers setup, how to extend the studio, tests, and the pull request process for `mfe-workflow-designer`.

Product behavior is in [README.md](./README.md). Module layout is in [ARCHITECTURE.md](./ARCHITECTURE.md). Image tags and the contract are in [VERSIONING.md](./VERSIONING.md).

## Prerequisites

- Node.js 22 or newer (CI uses 22; the image builder is Node 26)
- npm
- A GitHub token with `read:packages`, SSO-authorised for the organisation, exported as `NODE_AUTH_TOKEN`

`@bcbp-solutions-fzc-llc/frontend-sdk`, `webpack-preset`, and `eslint-plugin` are private packages on GitHub Packages. `.npmrc` maps the scope to `https://npm.pkg.github.com` and reads the token from `NODE_AUTH_TOKEN`. The token value is `${NODE_AUTH_TOKEN}`. Do not commit a real token.

## Development setup

```bash
git clone https://github.com/BCBP-SOLUTIONS-FZC-LLC/mfe-workflow-designer
cd mfe-workflow-designer
gh auth refresh -s read:packages
export NODE_AUTH_TOKEN=$(gh auth token)
npm ci
npm run hooks:install
npm run dev
```

On Windows PowerShell, set the token with `$env:NODE_AUTH_TOKEN = (gh auth token)`.

`npm run dev` serves `http://localhost:5005`. Open `/workflows`. The shell, when it is running on port 5001 with this remote in `config/remotes.local.json`, loads the same container at `/t/<slug>/workflows`.

| Command | What it does |
|---|---|
| `npm run dev` | Rsbuild on port 5005. HMR is off so `remoteEntry.js` stays a container |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint, including the platform SDK rules |
| `npm test` | Rstest once. See [test/README.md](test/README.md) |
| `npm run test:ci` | Coverage and the gate: 80% overall, 95% per domain file |
| `npm run arch-lint` | Layer rules (dependency-cruiser) |
| `npm run test:browser` | Playwright with axe; needs a real browser |
| `npm run build` | `tsc`, both bundles, and `dist/remote-manifest-entry.json` |
| `npm run preview` | Preview the production build |
| `npm run hooks:install` | Copy `.githooks/pre-commit` into `.git/hooks` |

Run `hooks:install` again after `.githooks/pre-commit` changes. On each commit the hook refuses a staged `.env` or `docker.local.env`, rejects HTML entities and CRLF in the workflow, Dockerfile, nginx, and hook files, requires digest-pinned `FROM` lines, then runs `tsc --noEmit`. ESLint and Rstest stay in CI. Run `npm run lint` and `npm test` before a pull request. Git for Windows runs the hook with its Bash.

Local ports used with the shell: shell **5001**, dashboard **5002**, tenders **5003**, drafting **5004**, workflows **5005**. The production image listens on **8080**.

## Project layout

```
src/app/            composition root: bootstrap, routes, layout, providers, styles, locales
src/presentation/   pages, features (editor, viewer, detail, modules, starters, connectors), components
src/application/    queries and use cases
src/domain/         entities, rules, ports, vocabulary (imports nothing)
src/infrastructure/ api adapters, bpmn model, telemetry, theme storage
src/shared/         hooks, download, app id
test/               unit, e2e screens, contract, browser, fixtures (see test/README.md)
docs/               LLD, ADRs, pipeline, observability, BPMN guide
.githooks/          pre-commit source
```

Domain imports nothing. Presentation imports domain, application and shared only, and reaches infrastructure through the `Dependencies` context. bpmn-js, bpmn-moddle and diagram-js live only in `presentation/features/{editor,viewer}` and `infrastructure/bpmn`. `npm run arch-lint` and `test/unit/architecture` enforce this.

## Extending the studio

### Adding a screen

1. Add the page under `src/presentation/pages/` and a route in `src/app/routes/App.tsx` (inside `DefinitionProviders`).
2. Read data with TanStack Query through a port from `useDependencies()`. Add keys in `src/application/queries/keys.ts`.
3. Take words from `useT`; add keys to the matching `src/app/configuration/locales/en/*.json`. Double apostrophes in ICU text.
4. Cover the journey in `test/e2e/` and, if it needs a real browser, `test/browser/`. Run axe on it.
5. A new public path is a contract change: update the routes table in `README.md` and [VERSIONING.md](VERSIONING.md) if a host depends on it.

### Adding a domain rule

Pure function in `src/domain/rules/`; no React, no SDK. Return a code, not an English sentence. Add a case in `test/unit/domain`. Domain files must stay at 95% coverage.

### Calling a new service route

1. Add or extend a port in `src/domain/repositories/`, an adapter in `src/infrastructure/api/` and a mapper that throws `MappingError` on a missing field.
2. Pin the new Swagger (`npm run contracts:pin`) and add a contract test.
3. Use `keyed(key)` for POSTs that must be retried; the SDK sends `Idempotency-Key` on POST only.

### Recording an action

Call `telemetry.done(action)` or `telemetry.failed(action, error)` where the action finishes. If the action set changes, update `src/domain/vocabulary.ts`, `src/infrastructure/telemetry/metrics.ts` and [docs/observability/metrics.md](docs/observability/metrics.md) together; the metrics test fails otherwise. Labels stay `action` and `outcome`.

### Secrets

Never put a connector secret in a diagram, editor field, query cache, storage, log or label. Use the write-only pattern of `features/connectors/CredentialField.tsx` (uncontrolled input, one adapter call, cleared in `finally`). `config/definition.local.json` and tokens are never committed.

## Pull requests

- Update [CHANGELOG.md](CHANGELOG.md) under `[Unreleased]` when behavior, the contract, or the image changes.
- Do not commit `.env`, `docker.local.env`, or a filled-in token. `.npmrc` must keep `${NODE_AUTH_TOKEN}`.
- Do not commit `.mf/`. It is generated module-federation diagnostics.
- CI runs `tsc`, lint, arch-lint, `test:ci`, the contract check, the bundle budget, the browser suite, and the image build with smoke tests and Trivy.
- A pull request that changes `src/`, the lockfile, the Dockerfile, nginx, Rsbuild, runtime config, or `index.html` must also update [CHANGELOG.md](CHANGELOG.md). `.github/workflows/changelog-check.yml` fails the pull request otherwise.
