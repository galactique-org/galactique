import { z } from 'zod'
import { actions, participantActions, isExternal } from '../shared/participation.ts'
import type { ActionKey } from '../shared/participation.ts'
import { amount, blocker } from '../shared/business.ts'
import { check, Platform } from './platform.ts'
const command = z
  .object({
    version: z.number().int().positive(),
    participate: z.enum(Object.keys(actions) as [ActionKey, ...ActionKey[]]),
    note: z.string().trim().max(4000).default(''),
    hours: z.number().positive().max(24).optional(),
    parts: z.string().trim().max(250).optional(),
    reference: z.string().trim().max(100).optional(),
  })
  .strict()
export async function participate(app: Platform, id: string, input: unknown) {
  const { version, participate: action, note, hours, parts, reference } = command.parse(input)
  const r = await app.require(id)
  check(version === r.version, 'Record changed. Refresh before continuing.', 409)
  check(
    participantActions(r, app.user).includes(action),
    'This action is unavailable for this participant or stage',
    403,
  )
  const old = r.state
  const now = Date.now()
  switch (action) {
    case 'withdraw': {
      check(note, 'Provide a reason for withdrawal')
      // An approval or a fulfillment task must never be undone by a requester.
      await app.collect('parent_id=$1', [r.id])
      const children = app.items.filter((child) => child.parent === r.id)
      check(
        children.every(
          (child) =>
            r.table === 'request' &&
            child.table === 'request_item' &&
            child.requester === r.requester &&
            !child.ended &&
            child.state === 'Requested' &&
            child.approval === 'Pending' &&
            app.readable(child),
        ),
        'Work has started. Contact the service desk.',
        409,
      )
      if (children.length) {
        const work = await app.q(
          'SELECT 1 FROM galactique_records WHERE parent_id=ANY($1::text[]) LIMIT 1',
          [children.map((child) => child.id)],
        )
        check(!work.length, 'Fulfillment has started. Contact the service desk.', 409)
      }
      for (const child of children) {
        child.state = 'Canceled'
        child.approval = ''
        child.ended = now
        child.paused = 0
        await app.log(child.id, 'State', 'Requested → Canceled via ' + r.id)
        await app.save(child)
      }
      r.state = 'Canceled'
      r.approval = ''
      r.ended = now
      break
    }
    case 'acceptQuote': {
      check(r.buyer === app.user.name && r.approval === 'Approved', 'A reviewed quote is required', 403)
      const problem = blocker(r, 'Accepted', app.items)
      check(!problem, problem)
      r.state = 'Accepted'
      await app.winOpportunity(r, now)
      break
    }
    case 'declineQuote':
      check(note, 'Include the reason for declining')
      r.state = 'Declined'
      r.ended = now
      break
    case 'reopen':
      check(note, 'Explain what is still wrong')
      r.state = 'In progress'
      r.resolution = ''
      delete r.fields['Resolution code']
      break
    case 'confirmFix':
    case 'accept':
      r.state = 'Closed'
      r.ended = now
      break
    case 'reply':
    case 'decline':
      check(note, 'Include the information the team needs')
      r.state = r.table === 'hr_case' ? 'Work in progress' : r.table === 'case' ? 'Open' : 'In progress'
      if (action === 'decline') {
        delete r.fields.Resolution
        r.resolution = ''
      }
      break
    case 'release':
      r.state = 'Canceled'
      r.ended = now
      break
    case 'checkin':
      r.state = 'Checked in'
      break
    case 'travel':
      r.state = 'Traveling'
      break
    case 'arrive':
      r.state = 'On site'
      break
    case 'finish':
      check(hours && note, 'Enter hours and a completion note')
      r.fields['Time spent (hours)'] = String(hours)
      if (parts) r.fields.Parts = parts
      r.state = 'Completed'
      r.ended = now
      break
    case 'acknowledge':
      r.acknowledged = now
      break
    case 'invoice': {
      check(reference && amount(r) > 0, 'Enter the invoice reference for a priced purchase order')
      const linked = await app.q(
        "SELECT 1 FROM galactique_records WHERE entity='invoice' AND lifecycle NOT IN ('Rejected','Canceled') AND (doc->'fields'->>'Purchase order'=$1 OR (doc->'fields'->>'Supplier'=$2 AND doc->>'title'=$3)) LIMIT 1",
        [id, r.fields.Supplier, reference],
      )
      check(!linked.length, 'An invoice already exists for this order or reference', 409)
      const invoice = await app.create(
        'invoice',
        {
          title: reference,
          description: note,
          fields: { 'Purchase order': id, Supplier: r.fields.Supplier, Amount: String(amount(r)) },
        },
        true,
      )
      r.invoice = invoice.id
      break
    }
  }
  if (r.paused && old !== r.state) {
    if (r.due) r.due += now - r.paused
    r.paused = 0
  }
  if (note) await app.log(r.id, 'Comment', note)
  await app.log(r.id, 'Response', actions[action])
  if (old !== r.state) {
    await app.log(r.id, 'State', old + ' → ' + r.state)
    await app.automate(r, 'transition')
  }
  if (!isExternal(app.user)) await app.contribute(id)
  await app.save(r)
  return r
}
