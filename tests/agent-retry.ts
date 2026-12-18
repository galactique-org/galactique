import type { Page } from 'playwright'
import assert from 'node:assert/strict'

// Exercise the old, stored local answer in a disposable workspace. Only
// substitute the historical answer on read. The retry calls the real agent.
export async function retryLocalAnswer(page: Page) {
  const prompt = 'what are my top priority work to do today'
  await page.getByText('Work queue', { exact: true }).waitFor()
  const id = await page.evaluate(async (prompt) => {
    const view = window as unknown as {
      portable: (route: string, method: string, body: unknown, persona: string) => Promise<any>
    }
    const original = view.portable
    const thread = await original('agent', 'POST', { prompt, local: true }, 'Alex Morgan')
    view.portable = async (route, method, body, persona) => {
      const data = await original(route, method, body, persona)
      if (method === 'GET' && route === 'agent/' + thread.id) {
        data.messages[0].answer =
          'Local mode understands the suggested commands and record numbers. Connect the server to OpenAI for free-form requests.'
      }
      return data
    }
    location.hash = 'agent/' + thread.id
    return thread.id
  }, prompt)
  const retry = page.getByRole('button', { name: 'Try this question again' })
  await retry.click()
  await page
    .locator('.turn .reply')
    .nth(1)
    .filter({ hasText: /Your priorities|You have no open assignments/ })
    .waitFor()
  assert.equal(await page.locator('.turn .asked').last().textContent(), prompt)
  assert.equal(await retry.count(), 0)
  assert.ok(page.url().endsWith('#agent/' + id))
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByLabel(/Language and dates/).selectOption('es-ES')
  await page.getByRole('link', { name: /Mi trabajo/ }).waitFor()
  assert.equal(await page.locator('html').getAttribute('lang'), 'es-ES')
  await page.getByRole('button', { name: 'Configuración' }).click()
  await page.getByLabel(/Idioma y fechas/).selectOption('en-US')
  await page.getByRole('link', { name: /My work/ }).waitFor()
  console.log('Saved local answer retries the exact priority prompt in the same conversation.')
}
