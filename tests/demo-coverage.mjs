import assert from 'node:assert/strict'
import { sections } from '../docs/product/render.ts'

// Only run on the local, throwaway copy of the public demo.
export async function demoCoverage(page) {
  const failures = []
  page.on('pageerror', (e) => failures.push(e.message))
  const { models, accounts, workflows } = await page.evaluate(async () => {
    const api = window.harbor
    const { schemas } = await api('workspace', 'GET')
    const accounts = await api('impersonation', 'GET')
    const workflows = await api('company', 'GET')
    window.routeFailures = []
    window.pendingReads = 0
    window.harbor = async function (path, method, body) {
      window.pendingReads++
      try {
        return await api(path, method, body)
      } catch (e) {
        window.routeFailures.push(location.hash + ' ' + path.split('?')[0] + ' ' + e.message)
        throw e
      } finally {
        window.pendingReads--
      }
    }
    return {
      models: schemas.map((s) => s.key),
      accounts: accounts.map((a) => a.name),
      workflows: workflows.map((w) => w.key),
    }
  })
  for (const list of [accounts, models, workflows]) {
    assert.ok(list.every(Boolean))
    assert.equal(new Set(list).size, list.length)
  }
  assert.equal(accounts.length, 31)
  assert.ok(models.length >= 106)
  assert.ok(workflows.length >= 18)
  const admin = page.getByRole('region', { name: 'Public demo' })
  const banner = page.getByRole('region', { name: 'Impersonation' })
  let routes = 0
  async function visit(who, extra = []) {
    const errors = await page.evaluate(async (extra) => {
      const links = [...document.querySelectorAll('aside nav a')].map((a) => a.hash)
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
      const issues = []
      const paths = [...new Set([...links, ...extra])]
      for (const hash of paths) {
        if (!hash.startsWith('#')) throw Error('Expected a local screen')
        location.hash = hash
        // Allow React to mount and finish its local database reads.
        await wait(70)
        for (let i = 0; i < 120 && window.pendingReads; i++) await wait(30)
        await wait(35)
        const main = document.querySelector('main')
        const rendered = main?.innerText.trim() || ''
        if (
          !rendered ||
          document.documentElement.scrollWidth > innerWidth + 1 ||
          window.pendingReads ||
          /^(Access denied|Workspace unavailable|Something went wrong|Unknown workflow)/i.test(rendered)
        )
          issues.push(hash + ' ' + rendered.slice(0, 80))
        if (window.routeFailures.length) issues.push(...window.routeFailures.splice(0))
      }
      return { issues, n: paths.length }
    }, extra)
    routes += errors.n
    for (const err of errors.issues) {
      console.log(who, err)
      failures.push(who + ' ' + err)
    }
  }
  const catalog = [
    ...new Set(
      sections
        .flatMap((section) => [...section.features, ...section.library])
        .filter((f) => f.edition !== 'managed')
        .map((f) => '#' + f.route),
    ),
  ]
  const desktop = page.viewportSize()
  const destinations = [
    ...models.map((key) => '#table/' + key),
    ...workflows.map((key) => '#company?kind=' + key),
    ...catalog,
  ]
  await visit('admin', destinations)
  await page.setViewportSize({ width: 375, height: 812 })
  await visit('mobile admin', destinations)
  await page.setViewportSize(desktop)
  console.log('Checked', catalog.length, 'unique public catalog destinations at both widths.')
  for (const name of accounts) {
    await admin.getByRole('button', { name: 'Impersonate user' }).click()
    await page.locator('.pickerRows').getByText(name, { exact: true }).click()
    await banner.getByText(name, { exact: true }).waitFor()
    assert.equal(await page.locator('aside nav a[href="#users"]').count(), 0)
    await visit(name)
    await banner.getByRole('button', { name: 'Return to admin' }).click()
    await admin.waitFor()
  }
  console.log(
    'Checked',
    routes,
    'screens across admin and',
    accounts.length,
    'accounts, including',
    models.length,
    'models and',
    workflows.length,
    'company workflows.',
  )
  assert.deepEqual(failures, [])
}
