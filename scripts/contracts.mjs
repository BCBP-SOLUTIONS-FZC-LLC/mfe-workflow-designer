// Pins and checks the vendored Swagger files (test/contract/swagger).
//   node scripts/contracts.mjs pin     copy the files from their source folders and rewrite PIN.json
//   node scripts/contracts.mjs check   compare the source folders with the pin and print what differs
// Sources: the Workflow Definition and Execution files from WORKFLOW_SWAGGER_DIR (default ../docs/workflow-swagger),
// the IAM files from IAM_SWAGGER_DIR (default ../docs/IAM_swagger). The services publish no version tag for these files,
// so the pin is the SHA-256 of each one. Read the diff before re-pinning.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const VENDOR = join(ROOT, 'test/contract/swagger')
const WORKFLOW = resolve(process.env.WORKFLOW_SWAGGER_DIR ?? join(ROOT, '../docs/workflow-swagger'))
const IAM = resolve(process.env.IAM_SWAGGER_DIR ?? join(ROOT, '../docs/IAM_swagger'))

const FILES = [
  ['workflow-definition-service.yaml', WORKFLOW],
  ['workflow-execution-service.yaml', WORKFLOW],
  ['iam-org-membership.yaml', IAM],
  ['iam-catalog-admin.yaml', IAM],
  ['iam-user-profile.yaml', IAM],
]
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')
const mode = process.argv[2] ?? 'check'

for (const dir of new Set(FILES.map(([, d]) => d))) {
  if (!existsSync(dir)) {
    console.error(`No Swagger folder at ${dir}. Set WORKFLOW_SWAGGER_DIR or IAM_SWAGGER_DIR.`)
    process.exit(2)
  }
}

if (mode === 'pin') {
  const files = {}
  for (const [name, dir] of FILES) {
    copyFileSync(join(dir, name), join(VENDOR, name))
    files[name] = sha(join(VENDOR, name))
  }
  const old = existsSync(join(VENDOR, 'PIN.json')) ? JSON.parse(readFileSync(join(VENDOR, 'PIN.json'), 'utf8')) : {}
  writeFileSync(
    join(VENDOR, 'PIN.json'),
    `${JSON.stringify({ note: 'The services publish no version tag for these files, so the pin is the SHA-256 of each. Re-pin with `npm run contracts:pin` after reading the diff.', ...old, pinnedOn: new Date().toISOString().slice(0, 10), files }, null, 2)}\n`,
  )
  console.log(`Pinned ${FILES.length} files`)
} else {
  const pin = JSON.parse(readFileSync(join(VENDOR, 'PIN.json'), 'utf8'))
  let drift = 0
  for (const [name, dir] of FILES) {
    if (sha(join(dir, name)) !== pin.files[name]) {
      drift++
      console.log(`DIFFERS  ${name}`)
    }
  }
  console.log(drift === 0 ? 'The Swagger files match the pin.' : `${drift} file(s) differ from the pin: read the diff, update the adapters and fixtures, then re-pin.`)
  process.exit(drift === 0 ? 0 : 1)
}
