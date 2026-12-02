// WCAG 2.1 A and AA on every screen and every dialog, in the light and dark themes, in each browser (LLD §14). Colour contrast
// needs a real layout, which is why this is here and not in the jsdom suite. The modeler's own SVG is left out of axe (see
// axe.ts): its text alternative is the Nodes view and its keyboard path is the "Add an element" bar.
import { expect, test, type Page } from '@playwright/test'
import { wcagViolations } from './axe'
import { serve, W, WITH_TASK } from './support'

const ID = W.id
const THEMES = ['light', 'dark'] as const

async function theme(page: Page, name: (typeof THEMES)[number]) {
  await page.evaluate((value) => (document.documentElement.dataset.theme = value), name)
}

const SCREENS: { name: string; path: string; ready: (page: Page) => Promise<unknown> }[] = [
  { name: 'workflow list', path: '/workflows', ready: (p) => p.getByRole('link', { name: 'Tender review' }).waitFor() },
  { name: 'workflow detail', path: `/workflows/${ID}`, ready: (p) => p.getByRole('heading', { level: 1 }).waitFor() },
  { name: 'versions', path: `/workflows/${ID}/versions`, ready: (p) => p.getByText('v3').first().waitFor() },
  { name: 'nodes', path: `/workflows/${ID}/nodes`, ready: (p) => p.getByText('Review request').waitFor() },
  { name: 'diff', path: `/workflows/${ID}/diff?base=${W.active_version_id}&target=d-${ID}`, ready: (p) => p.getByText('Structural change').waitFor() },
  { name: 'editor', path: `/workflows/${ID}/edit`, ready: (p) => p.locator('.djs-palette').waitFor() },
  { name: 'module library', path: '/workflows/modules', ready: (p) => p.getByRole('link', { name: 'Legal check' }).waitFor() },
  { name: 'module', path: '/workflows/modules/3b9f6b1e-0d5a-4f43-9e86-7f1c8a2b4d10', ready: (p) => p.getByText('Checker: open, the calling workflow chooses').waitFor() },
  { name: 'module editor', path: '/workflows/modules/3b9f6b1e-0d5a-4f43-9e86-7f1c8a2b4d10/edit', ready: (p) => p.locator('.djs-palette').waitFor() },
  { name: 'starter gallery', path: '/workflows/starters', ready: (p) => p.getByRole('article', { name: 'Purchase request' }).waitFor() },
  { name: 'connector credentials', path: '/workflows/connectors', ready: (p) => p.getByRole('region', { name: 'Store a document' }).waitFor() },
]

for (const screen of SCREENS) {
  for (const name of THEMES) {
    test(`${screen.name} has no WCAG 2.1 A or AA violation in the ${name} theme`, async ({ page }) => {
      const server = await serve(page, [W])
      server.draft.xml = WITH_TASK
      await page.goto(screen.path)
      await screen.ready(page)
      await theme(page, name)
      expect(await wcagViolations(page)).toEqual([])
    })
  }
}

type Dialog = { name: string; path: string; open: (page: Page) => Promise<unknown>; title: string | RegExp }
const DIALOGS: Dialog[] = [
  { name: 'new workflow', path: '/workflows', open: (p) => p.getByRole('button', { name: 'New workflow' }).click(), title: 'New workflow' },
  { name: 'clone', path: `/workflows/${ID}/versions`, open: (p) => p.getByRole('button', { name: 'Clone v3' }).click(), title: 'Clone to a new workflow' },
  { name: 'promote', path: `/workflows/${ID}/versions`, open: (p) => p.getByRole('button', { name: 'Promote v2' }).click(), title: 'Promote v2' },
  { name: 're-check', path: `/workflows/${ID}/versions`, open: (p) => p.getByRole('button', { name: 'Re-check v3' }).click(), title: 'Re-check of v3' },
  { name: 'save as starter', path: `/workflows/${ID}/versions`, open: (p) => p.getByRole('button', { name: 'Save as starter v3' }).click(), title: 'Save as a starter' },
  { name: 'version diagram', path: `/workflows/${ID}/versions`, open: (p) => p.getByRole('button', { name: 'View v3' }).click(), title: 'Diagram of v3' },
  { name: 'archive', path: `/workflows/${ID}`, open: (p) => p.getByRole('button', { name: 'Archive workflow' }).click(), title: 'Archive workflow' },
  { name: 'discard draft', path: `/workflows/${ID}/edit`, open: (p) => p.getByRole('button', { name: 'Discard draft' }).click(), title: 'Discard this draft?' },
  { name: 'upload starter', path: '/workflows/starters', open: (p) => p.getByRole('button', { name: 'Upload a starter' }).click(), title: 'Upload a starter' },
  { name: 'delete starter', path: '/workflows/starters', open: (p) => p.getByRole('button', { name: 'Delete Purchase request' }).click(), title: 'Delete Purchase request?' },
  { name: 'remove credential', path: '/workflows/connectors', open: (p) => p.getByRole('button', { name: 'Remove accessKey for Store a document' }).click(), title: 'Remove accessKey?' },
  { name: 'new module', path: '/workflows/modules', open: (p) => p.getByRole('button', { name: 'New module' }).click(), title: 'New module' },
  { name: 'new module version', path: '/workflows/modules/3b9f6b1e-0d5a-4f43-9e86-7f1c8a2b4d10', open: (p) => p.getByRole('button', { name: 'New version' }).click(), title: 'New version' },
  { name: 'archive module', path: '/workflows/modules/3b9f6b1e-0d5a-4f43-9e86-7f1c8a2b4d10', open: (p) => p.getByRole('button', { name: 'Archive module' }).click(), title: 'Archive Legal check?' },
]

for (const dialog of DIALOGS) {
  for (const name of THEMES) {
    test(`the ${dialog.name} dialog has no WCAG 2.1 A or AA violation in the ${name} theme`, async ({ page }) => {
      await serve(page, [W])
      await page.goto(dialog.path)
      await page.getByRole('heading', { level: 1 }).first().waitFor()
      await dialog.open(page)
      await expect(page.getByRole('dialog', { name: dialog.title })).toBeVisible()
      await theme(page, name)
      expect(await wcagViolations(page)).toEqual([])
    })
  }
}

test('the credential form has no WCAG 2.1 A or AA violation, and its value box is a password field', async ({ page }) => {
  await serve(page, [W])
  await page.goto('/workflows/connectors')
  await page.getByRole('button', { name: 'Replace accessKey for Store a document' }).click()
  await expect(page.getByLabel('New value for accessKey')).toHaveAttribute('type', 'password')
  expect(await wcagViolations(page)).toEqual([])
})

test('the conflict and the structural-publish dialogs have no violation', async ({ page }) => {
  const server = await serve(page, [W])
  await page.goto(`/workflows/${ID}/edit`)
  await page.locator('.djs-palette').waitFor()
  server.draft.structural = true
  await expect(page.getByRole('button', { name: 'Publish' })).toBeEnabled()
  await page.getByRole('button', { name: 'Publish' }).click()
  await expect(page.getByRole('dialog', { name: 'Publish structural changes?' })).toBeVisible()
  expect(await wcagViolations(page)).toEqual([])
  await page.getByRole('button', { name: 'Cancel' }).click()
  server.draft.record = 99
  await page.getByRole('toolbar', { name: 'Add an element' }).getByRole('button', { name: 'Add User task' }).click()
  await expect(page.getByRole('dialog', { name: 'This draft changed elsewhere' })).toBeVisible({ timeout: 15_000 })
  expect(await wcagViolations(page)).toEqual([])
})
