import { check, Platform } from './platform.ts'
import { canApprove, day, overdue } from '../shared/model.ts'
import { blocker, amount } from '../shared/business.ts'
import { money } from '../shared/logic.ts'
export async function approvalBrief(app: Platform, id: string) {
  const r = await app.require(id)
  const s = app.schema(r.table)
  check(canApprove(s, app.user), 'Approval access required', 403)
  check(r.approval === 'Pending', 'No pending approval', 409)
  await app.context(s, r)
  const step = s.states[s.states.indexOf(r.state) + 1]
  const independent = await app.independent(r)
  const f = r.fields
  const value = ['purchase', 'quote'].includes(r.table)
    ? amount(r)
    : Number(f.Cost || f.Amount || f.Budget || f.Value || NaN)
  const checkList = [blocker(r, step, app.items)]
  if (!independent) checkList.push('The requester, opener or a contributor cannot approve this record.')
  if (overdue(r)) checkList.push('The service deadline has passed.')
  if (r.table === 'change' && f.Risk === 'High')
    checkList.push('High risk change. Review the backout and implementation plans.')
  if (
    r.table === 'supplier_update' &&
    r.supplierVersion !== app.items.find((a) => a.id === f.Supplier)?.version
  )
    checkList.push('The supplier has changed since submission.')
  if (r.table === 'demand' && Number(f.Benefit) < Number(f.Budget))
    checkList.push('The proposed budget exceeds the stated benefit.')
  const match = f['Catalog item'] ? 'Catalog item' : f.Product ? 'Product' : null
  const [recent] = await app.q<{ approved: number; rejected: number }>(
    `SELECT count(*) FILTER(WHERE gate='Approved')::int approved,count(*) FILTER(WHERE gate='Rejected')::int rejected FROM galactique_records
 WHERE entity=$1 AND updated>=$2 AND gate IN ('Approved','Rejected') AND ($3::text IS NULL OR doc->'fields'->>$3=$4)`,
    [r.table, Date.now() - 90 * day, match, match ? f[match] : null],
  )
  const history =
    (match ? 'Same ' + match.toLowerCase() : s.label) +
    ' updated in 90 days · ' +
    recent.approved +
    ' approved, ' +
    recent.rejected +
    ' rejected.'
  const summary =
    'For ' +
    r.requester +
    (Number.isFinite(value) ? ' · ' + money(value) : '') +
    ' · Approval moves this record to ' +
    step +
    '.' +
    (r.table === 'request_item' ? ' A fulfillment task will be created.' : '')
  return { id, version: r.version, summary, history, flags: checkList.filter(Boolean), independent }
}
