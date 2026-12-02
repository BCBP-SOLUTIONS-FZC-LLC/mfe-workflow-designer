// The real thing, in three browsers (LLD §14, §15 item 11): the page under the image's CSP, the real modeler and viewer, the
// palette built from the allow-list, drawing by keyboard, live validation badges, autosave with the lock token, the thumbnails,
// and the dialogs' keyboard behaviour. The screens' logic is in test/e2e (jsdom, the same fake service); this proves what only
// a browser can.
import { expect, test } from '@playwright/test'
import { DIAGRAM, serve, STARTER, violations, watch, W, WITH_TASK } from './support'

const ID = W.id
const EXPECTED_PALETTE = ['global-connect-tool', 'hand-tool', 'lasso-tool', 'space-tool', 'create.startEvent', 'create.endEvent', 'create.userTask', 'create.sendTask', 'create.receiveTask', 'create.connectorTask', 'create.callActivity', 'create.subProcess', 'create.exclusiveGateway', 'create.parallelGateway', 'create.inclusiveGateway', 'create.participant', 'create.timerBoundary', 'create.messageBoundary', 'create.errorBoundary'].sort()

test('loads the list under the image CSP, with nothing refused, failing or logged as an error', async ({ page }) => {
  const seen = await watch(page)
  await serve(page, [W])
  await page.goto('/workflows')
  await expect(page.getByRole('heading', { level: 1, name: /Workflows/ })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Tender review' })).toBeVisible()
  expect(await violations(page)).toEqual([])
  expect(seen.failed).toEqual([])
  expect(seen.errors).toEqual([])
})

test('serves the remote entry the shell loads', async ({ request }) => {
  const entry = await request.get('/remoteEntry.js')
  expect(entry.status()).toBe(200)
  expect((await entry.text()).startsWith('var __platform_mfe_workflows;')).toBe(true)
})

test('opens the real modeler: palette from the allow-list only, the watermark kept, and no CSP violation', async ({ page }) => {
  const seen = await watch(page)
  await serve(page, [W])
  await page.goto(`/workflows/${ID}/edit`)
  await expect(page.locator('.djs-palette')).toBeVisible()
  await expect(page.locator('.djs-element[data-element-id="Start_1"]')).toBeVisible()
  // The palette offers exactly the allow-list (plus the tools), and none of bpmn-js's defaults the service refuses.
  const actions = await page.locator('.djs-palette .entry').evaluateAll((nodes) => nodes.map((n) => n.getAttribute('data-action')).filter((a): a is string => !!a))
  expect([...new Set(actions)].sort()).toEqual(EXPECTED_PALETTE)
  await expect(page.locator('.djs-palette .bpmn-icon-script-task, .djs-palette .bpmn-icon-business-rule')).toHaveCount(0)
  await expect(page.locator('.bjs-powered-by')).toBeVisible()
  expect(await violations(page)).toEqual([])
  expect(seen.failed).toEqual([])
  expect(seen.errors).toEqual([])
})

test('draws by keyboard, finishes the step in the panel, and autosaves it with the lock token', async ({ page }) => {
  await watch(page)
  const server = await serve(page, [W])
  await page.goto(`/workflows/${ID}/edit`)
  await expect(page.locator('.djs-element[data-element-id="Start_1"]')).toBeVisible()
  const bar = page.getByRole('toolbar', { name: 'Add an element' })
  await bar.getByRole('button', { name: 'Add User task' }).focus()
  await page.keyboard.press('Enter')
  // The new step is on the canvas and selected, so the panel is open on it.
  await expect(page.getByRole('region', { name: 'Selected element' }).getByText(/UserTask · /)).toBeVisible()
  const save = page.waitForRequest((r) => r.method() === 'PUT' && r.url().includes(`/workflows/${ID}/draft`) && (r.postData() ?? '').includes('bpmn:userTask'))
  await page.getByLabel('Step type').selectOption('review')
  const request = await save
  const body = JSON.parse(request.postData() ?? '{}') as { bpmn_xml: string }
  expect(body.bpmn_xml).toContain('<bpmn:userTask')
  expect(request.headers()['if-match']).toBe('3')
  await expect(page.getByText('All changes saved')).toBeVisible()
  const last = server.callsTo('PUT', `/api/v1/workflows/${ID}/draft`).at(-1)!
  expect((last.body as { bpmn_xml: string }).bpmn_xml).toContain('type="review"')
})

test('badges the element the validation names, and selects it from the problems list', async ({ page }) => {
  await watch(page)
  const server = await serve(page, [W])
  server.draft.xml = WITH_TASK
  await page.goto(`/workflows/${ID}/edit`)
  await expect(page.locator('[data-issue="error"]')).toBeVisible()
  await page.getByRole('button', { name: /Task_1: Put this step in a department lane/ }).click()
  await expect(page.getByRole('region', { name: 'Selected element' }).getByText('UserTask · Task_1')).toBeVisible()
})

test('shows a version\'s diagram in the real viewer, with the watermark and nothing refused', async ({ page }) => {
  const seen = await watch(page)
  await serve(page, [W])
  await page.goto(`/workflows/${ID}/versions`)
  await page.getByRole('button', { name: 'View v3' }).click()
  const dialog = page.getByRole('dialog', { name: 'Diagram of v3' })
  await expect(dialog.locator('svg').first()).toBeVisible()
  await expect(dialog.locator('.bjs-powered-by')).toBeVisible()
  expect(await violations(page)).toEqual([])
  expect(seen.errors).toEqual([])
})

test('draws a thumbnail on each starter card', async ({ page }) => {
  const seen = await watch(page)
  await serve(page, [W], [{ ...STARTER, bpmn_xml: DIAGRAM }])
  await page.goto('/workflows/starters')
  await expect(page.getByRole('article', { name: 'Purchase request' }).locator('svg').first()).toBeVisible()
  expect(await violations(page)).toEqual([])
  expect(seen.errors).toEqual([])
})

test('the module editor opens the real modeler and saves a new version only when asked', async ({ page }) => {
  await watch(page)
  const server = await serve(page, [W])
  await page.goto('/workflows/modules/' + (await modules(server)))
  await page.getByRole('link', { name: 'Edit in the editor' }).click()
  await expect(page.locator('.djs-palette')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save as a new version' })).toBeDisabled()
  await page.getByRole('toolbar', { name: 'Add an element' }).getByRole('button', { name: 'Add User task' }).click()
  await expect(page.getByText('Unsaved changes')).toBeVisible()
  await page.waitForTimeout(500)
  expect(server.addedBodies).toEqual([])
  await page.getByRole('button', { name: 'Save as a new version' }).click()
  await expect(page).toHaveURL(/\/workflows\/modules\/[^/]+$/)
  expect(server.addedBodies).toHaveLength(1)
  expect(server.addedBodies[0]).toContain('bpmn:userTask')
})

async function modules(server: Awaited<ReturnType<typeof serve>>) {
  return server.mods[0]!.id
}

test('keeps the keyboard inside a dialog, closes it on Escape, and returns focus to the button', async ({ page }) => {
  await serve(page, [W])
  await page.goto('/workflows')
  const open = page.getByRole('button', { name: 'New workflow' })
  await open.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'New workflow' })
  await expect(dialog).toBeVisible()
  for (let i = 0; i < 14; i += 1) {
    await page.keyboard.press('Tab')
    expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(open).toBeFocused()
})
