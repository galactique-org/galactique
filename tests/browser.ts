import { managedMail } from './mail-browser.ts'
import { workspaceBrowser } from './workspace-browser.ts'
import { enterpriseBrowser } from './enterprise-browser.ts'
import { companyBrowser } from './company-browser.ts'
import { operationsBrowser } from './operations-browser.ts'
import { practiceBrowser } from './practice-browser.ts'
import { migrationBrowser } from './migration-browser.ts'
import { retryLocalAnswer } from './agent-retry.ts'
import { responseScenarios } from './response-browser.ts'
import { productScenarios } from './product-browser.ts'
import { sharedTeam } from './team-shared.ts'
import { hostingBrowser } from './hosting-browser.ts'
import { managedBrowser } from './managed-browser.ts'
import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { scenarios } from './scenarios.ts'
const portable = pathToFileURL(resolve('Galactique.html')).href
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage()
  await page.goto(portable)
  console.log(await scenarios(page))
  console.log(await productScenarios(page))
  console.log(await responseScenarios(page))
  await page.close()
  await hostingBrowser(await browser.newPage())
  await managedBrowser(await browser.newPage())
  await sharedTeam(browser)
  await managedMail(browser)
  const retryPage = await browser.newPage()
  await retryPage.goto(portable)
  await retryLocalAnswer(retryPage)
  await retryPage.close()
  const extra = await browser.newPage()
  await extra.goto(portable)
  await workspaceBrowser(extra)
  await extra.close()
  const migration = await browser.newPage()
  await migration.goto(portable)
  await migrationBrowser(migration)
  await migration.close()
  const enterprise = await browser.newPage()
  await enterprise.goto(portable)
  await enterpriseBrowser(enterprise)
  await enterprise.close()
  const practice = await browser.newPage()
  await practice.goto(portable)
  await practiceBrowser(practice)
  await practice.close()
  const operations = await browser.newPage()
  await operations.goto(portable)
  await operationsBrowser(operations)
  await operations.close()
  const company = await browser.newPage()
  await company.goto(portable)
  await companyBrowser(company)
  await company.close()
} finally {
  await browser.close()
}
