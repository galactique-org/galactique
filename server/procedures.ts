import { z } from 'zod'
import { check, type Platform } from './platform.ts'
import { canApprove, mayWork, hour } from '../shared/model.ts'
const propose = z
  .object({
    action: z.literal('propose'),
    tasks: z.array(z.string().trim().min(1).max(80)).min(1).max(10),
    to: z.string().trim().min(1).max(100),
    suggestedVersion: z.number().int().positive().optional(),
  })
  .strict()
const command = z
  .object({
    action: z.enum(['approve', 'cancel', 'run', 'undo']),
    id: z.uuid(),
    revision: z.number().int().positive(),
  })
  .strict()
export type Procedure = {
  id: string
  revision: number
  author: string
  to: string
  reviewer?: string
  lines: { id: string; version: number; owner: string }[]
  expires: number
  state: 'Proposed' | 'Approved' | 'Applied' | 'Reverted' | 'Canceled'
  history: { actor: string; action: string; at: number }[]
}
// Intentionally constrained to assignment. Never execute supplied scripts or overwrite intervening edits.
export async function procedures(app: Platform, write: boolean, body: unknown) {
  const schema = app.schema('task'),
    actor = app.user.name,
    review = canApprove(schema, app.user)
  check(mayWork(schema, app.user), 'Task access required', 403)
  if (!write) {
    const rows = await app.q<{ doc: Procedure }>(
      `SELECT doc FROM galactique_config WHERE id LIKE 'procedure:%' AND ($1::boolean OR doc->>'author'=$2 OR doc->>'to'=$2)
 ORDER BY (doc->'history'->-1->>'at')::bigint DESC LIMIT 100`,
      [review, actor],
    )
    return rows.map((r) => r.doc)
  }
  const input = z.union([propose, command]).parse(body)
  const now = Date.now()
  let plan: Procedure
  if (input.action === 'propose') {
    check(new Set(input.tasks).size === input.tasks.length, 'Select each task once')
    if (input.suggestedVersion) {
      const best = await suggestTransfer(app, input.tasks[0])
      check(
        input.tasks.length === 1 && input.to === best.to && input.suggestedVersion === best.version,
        'Task or workload changed. Refresh the recommendation.',
        409,
      )
    }
    const recipient = await app.member(input.to)
    check(recipient && mayWork(schema, recipient), 'Select a current task assignee')
    const lines: Procedure['lines'] = []
    for (const id of input.tasks) {
      const r = await app.require(id)
      check(
        r.table === 'task' && !r.ended && r.owner !== input.to,
        'Select open tasks with a different owner',
      )
      lines.push({ id: r.id, version: r.version, owner: r.owner })
    }
    plan = {
      id: crypto.randomUUID(),
      author: actor,
      lines,
      to: input.to,
      revision: 0,
      state: 'Proposed',
      expires: now + hour,
      history: [],
    }
  } else {
    const [row] = await app.q<{ doc: Procedure }>(
      'SELECT doc FROM galactique_config WHERE id=$1 FOR UPDATE',
      ['procedure:' + input.id],
    )
    check(row && (review || row.doc.author === actor), 'Procedure unavailable', 403)
    plan = row.doc
    check(input.revision === plan.revision, 'Refresh the procedure', 409)
    if (input.action === 'cancel') {
      check(['Proposed', 'Approved'].includes(plan.state), 'Cannot cancel this procedure')
      plan.state = 'Canceled'
    } else {
      if (input.action !== 'undo')
        check(now < plan.expires, 'Procedure expired. Prepare another proposal.', 409)
      if (input.action === 'approve') {
        check(
          review && actor !== plan.author && actor !== plan.to,
          'An independent task approver is required',
          403,
        )
        check(plan.state === 'Proposed', 'Already reviewed')
        plan.reviewer = actor
        plan.state = 'Approved'
      } else if (input.action === 'run') {
        check(
          plan.state === 'Approved' && actor === plan.author && plan.reviewer,
          'Only the proposer can run an approved procedure',
          403,
        )
        const approver = await app.member(plan.reviewer)
        check(approver && canApprove(schema, approver), 'Reviewer no longer authorized', 403)
        plan.state = 'Applied'
      } else {
        check(
          plan.state === 'Applied' && (actor === plan.author || review),
          'Cannot undo this procedure',
          403,
        )
        plan.state = 'Reverted'
      }
      const target = await app.member(plan.to)
      if (input.action !== 'undo')
        check(target && mayWork(schema, target), 'Assignee no longer eligible', 409)
      for (const line of plan.lines) {
        const r = await app.require(line.id)
        check(
          !r.ended &&
            r.table === 'task' &&
            r.version === line.version &&
            r.owner === (input.action === 'undo' ? plan.to : line.owner),
          'Task changed. No assignments were modified.',
          409,
        )
        if (input.action === 'approve') continue
        const owner = input.action === 'run' ? plan.to : line.owner
        if (owner) await app.member(owner)
        await app.mutate(line.id, { version: r.version, patch: { owner } })
        check(r.owner === owner, 'An assignment rule prevented this change', 409)
        line.version = r.version
      }
    }
  }
  plan.revision++
  plan.history.push({ at: now, actor, action: input.action })
  await app.set('procedure:' + plan.id, plan)
  await app.log('', 'Procedure', plan.id + ' · ' + input.action, true)
  return plan
}

// Recommend only colleagues in the record's own team. Loads come from open tasks, not private queues.
export async function suggestTransfer(app: Platform, id: string) {
  const schema = app.schema('task')
  check(mayWork(schema, app.user), 'Task access required', 403)
  const task = await app.require(id)
  check(task.table === 'task' && !task.ended, 'An open task is required')
  const candidates = (await app.directory()).filter(
    (u) => u.group === task.group && u.name !== task.owner && u.role === 'agent' && mayWork(schema, u),
  )
  const rows = await app.q<{ assignee: string; n: number }>(
    "SELECT assignee,count(*)::int AS n FROM galactique_records WHERE entity='task' AND ended=0 AND assignee=ANY($1::text[]) GROUP BY assignee",
    [candidates.map((c) => c.name)],
  )
  const load = (name: string) => rows.find((r) => r.assignee === name)?.n || 0
  const best = candidates.sort((a, b) => load(a.name) - load(b.name) || a.name.localeCompare(b.name))[0]
  return {
    owner: task.owner,
    group: task.group,
    to: best?.name || '',
    load: best ? load(best.name) : 0,
    version: task.version,
  }
}
