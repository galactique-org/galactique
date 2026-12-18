import { guideBlocker } from './guides.ts'
import type { Item } from './model.ts'

export function amount(r: Item) {
  const f = r.fields
  return (
    Math.round(
      Number(f.Quantity) * Number(f['Unit price']) * (1 - Number(f['Discount (%)'] || 0) / 100) * 100,
    ) / 100
  )
}
export function mismatch(r: Item, items: Item[]) {
  const f = r.fields
  const po = items.find((a) => a.table === 'purchase' && a.id === f['Purchase order'])
  if (!po) return 'Link a purchase order before matching.'
  if (!['Received', 'Closed'].includes(po.state))
    return 'Confirm receipt against the purchase order first.'
  if (po.fields.Supplier !== f.Supplier) return 'Supplier differs from the purchase order.'
  if (!f.Amount || amount(po) !== Number(f.Amount))
    return 'Invoice total differs from the purchase order.'
  if (
    items.some(
      (a) =>
        a.id !== r.id &&
        a.table === 'invoice' &&
        a.state === 'Paid' &&
        a.fields['Purchase order'] === po.id,
    )
  )
    return 'The purchase order already has a paid invoice.'
  return ''
}
export function blocker(r: Item, to: string, items: Item[]) {
  const f = r.fields
  const missing = guideBlocker(r.table, to, f)
  if (missing) return missing
  if (
    r.table === 'change' &&
    ['Authorize', 'Scheduled'].includes(to) &&
    (!f.Start || !f.End || !f['Backout plan'] || !f['Implementation plan'])
  )
    return 'Add the maintenance window, implementation plan and backout plan first'
  if (r.table === 'invoice' && ['Review', 'Paid'].includes(to)) return mismatch(r, items)
  if (
    ['purchase', 'quote'].includes(r.table) &&
    ['Review', 'Ordered', 'Approved'].includes(to) &&
    (!f.Product || !Number.isInteger(Number(f.Quantity)) || Number(f.Quantity) < 1 || !f['Unit price'])
  )
    return 'Enter a product, a positive whole quantity and a unit price.'
  if (
    r.table === 'quote' &&
    to === 'Accepted' &&
    f.Expires &&
    f.Expires < new Date().toISOString().slice(0, 10)
  )
    return 'This quote has expired.'
  if (
    ((r.table === 'work_order' && to === 'Dispatched') || (r.table === 'visit' && to === 'Assigned')) &&
    (!r.owner || !f.Location || !f.Start || !f.End)
  )
    return 'Select the assignee, location and time window to dispatch.'
  if (r.table === 'asset' && to === 'In use' && !f['Assigned to'])
    return 'Specify who will receive the asset.'
  if (r.table === 'risk' && to === 'Respond' && (!f.Likelihood || !f.Impact))
    return 'Rate likelihood and impact before choosing a response.'
  if (
    r.table === 'control' &&
    to === 'Review' &&
    (!f.Evidence || !['Pass', 'Fail'].includes(f['Test result']))
  )
    return 'Record evidence and a test result before review.'
  if (r.table === 'case' && to === 'Open' && f.Entitlement) {
    const entitlement = items.find((a) => a.id === f.Entitlement)
    if (
      !entitlement ||
      entitlement.state !== 'Active' ||
      entitlement.fields.Account !== f.Account ||
      (entitlement.fields.Expires && entitlement.fields.Expires < new Date().toISOString().slice(0, 10))
    )
      return 'Select an active entitlement for this account.'
  }
  if (r.table === 'project' && to === 'Closed' && items.some((a) => a.parent === r.id && !a.ended))
    return 'Complete project tasks before closing.'
  if (r.table === 'knowledge' && to === 'Review' && !r.description)
    return 'Write the article before requesting review'
  return ''
}
export function childBlocker(parent: Item, key: string, items: Item[]) {
  if (key === 'dispute_appeal' && parent.table === 'dispute' && parent.state !== 'Closed')
    return 'Complete the dispute review first.'
  if (key === 'quote' && ['agreement', 'product_offer'].includes(parent.table)) {
    if (parent.state !== 'Active') return 'Approve and activate the terms before quoting.'
    const date = new Date().toISOString().slice(0, 10)
    if (parent.table === 'agreement' && (date < parent.fields.Start || date > parent.fields.End))
      return 'The agreement is outside its effective dates.'
  }
  if (
    key === 'opportunity' &&
    parent.table === 'outreach' &&
    (!parent.ended || parent.state !== 'Completed' || parent.fields.Disposition !== 'Qualify')
  )
    return 'Finish the sequence with a qualified lead first.'
  if (
    key === 'opportunity' &&
    parent.table === 'partner' &&
    (parent.state !== 'Active' || parent.fields['Valid until'] < new Date().toISOString().slice(0, 10))
  )
    return 'An active, unexpired partner registration is required.'
  if (key === 'telecom' && parent.table === 'connectivity' && parent.state !== 'Priced')
    return 'Finish qualification and pricing before provisioning.'
  if (key === 'change' && parent.table === 'pipeline' && parent.state !== 'Ready')
    return 'Pass the pipeline checks first.'
  if (key === 'order' && parent.table === 'quote') {
    if (!['Accepted', 'Closed'].includes(parent.state))
      return 'Accept the quote before converting it to an order.'
    if (items.some((a) => a.table === 'order' && a.parent === parent.id && a.state !== 'Canceled'))
      return 'An order already exists for this quote.'
  }
  if (key === 'catalog_task' && parent.table === 'request_item' && parent.approval !== 'Approved')
    return 'Approve the item before fulfillment.'
  if (key === 'project' && parent.table === 'demand' && parent.approval !== 'Approved')
    return 'Approve the demand before creating a project.'
  return ''
}
