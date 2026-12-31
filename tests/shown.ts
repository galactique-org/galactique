import type { Locator, Page } from 'playwright'

// Text on the page, not a draft still in a text box. A textarea contains its own
// value, so a plain text match succeeds before the draft has been sent.
export function shown(scope: Page | Locator, text: string) {
  const page = 'page' in scope ? scope.page() : scope
  return scope.getByText(text, { exact: true }).and(page.locator(':not(textarea)')).first()
}
