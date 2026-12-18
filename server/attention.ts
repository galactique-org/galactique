import { z } from 'zod'
import type { Item } from '../shared/model.ts'
import { day, mayWork } from '../shared/model.ts'
import { Platform, check } from './platform.ts'
import { ReadModel } from './read.ts'

type Rule = {
  id: string
  model: string
  title: string
  level: number
  test: string
  details: string[]
  target?: string
}
// These expressions are code owned by each product. Callers can select a rule
// by key. They cannot supply a column, comparison or SQL expression.
const field = (k: string) => "(doc->'fields'->>'" + k + "')"
const n = (k: string) => 'NULLIF(' + field(k) + ",'')::numeric"
const date = (
  id: string,
  model: string,
  title: string,
  key: string,
  days: number,
  target?: string,
  level = 2,
): Rule => ({
  id,
  model,
  title,
  level,
  target,
  test: 'NULLIF(left(' + field(key) + ",10),'')<=to_char(($1::date+" + days + "),'YYYY-MM-DD')",
  details: [key],
})
const cost = (model: string): Rule => ({
  id: model + '-budget',
  model,
  title: 'Review spending above budget',
  level: 1,
  test: n('Spend') + '>' + n('Budget'),
  details: ['Spend', 'Budget'],
  target: 'task',
})
export const rules: Rule[] = [
  cost('cloud'),
  cost('project'),
  {
    id: 'stock',
    model: 'stock',
    title: 'Replenish stock',
    level: 2,
    test: n('On hand') + '<=' + n('Reorder point'),
    details: ['Location', 'Product', 'On hand', 'Reorder point'],
    target: 'purchase',
  },
  {
    id: 'seats',
    model: 'license',
    title: 'Reconcile excess seat assignments',
    level: 1,
    test: n('Assigned seats') + '>' + n('Purchased seats'),
    details: ['Assigned seats', 'Purchased seats'],
    target: 'task',
  },
  {
    id: 'capacity',
    model: 'network',
    title: 'Review network capacity',
    level: 1,
    test: n('Capacity') + '>0 AND ' + n('Used') + '>=' + n('Capacity') + '*0.9',
    details: ['Site', 'Capacity', 'Used'],
    target: 'task',
  },
  {
    id: 'health',
    model: 'success',
    title: 'Prepare a customer recovery plan',
    level: 1,
    test: field('Health') + "='Red'",
    details: ['Health', 'Renewal'],
    target: 'case',
  },
  {
    id: 'risk',
    model: 'risk',
    title: 'Plan a response to a high risk',
    level: 1,
    test: n('Impact') + '*' + n('Likelihood') + '>=16 AND COALESCE(' + field('Response') + ",'')=''",
    details: ['Impact', 'Likelihood'],
    target: 'issue',
  },
  {
    id: 'vendor',
    model: 'vendor',
    title: 'Assess high supplier risk',
    level: 1,
    test: field('Inherent risk') + "='High'",
    details: ['Inherent risk', 'Score'],
    target: 'issue',
  },
  {
    id: 'blocked',
    model: 'incident',
    title: 'Follow up on a critical disruption',
    level: 1,
    test: "priority=1 AND lifecycle='On hold'",
    details: ['Hold reason'],
    target: 'problem',
  },
  date('renew', 'contract', 'Review contract renewal', 'End', 60, 'legal'),
  date('expire', 'quote', 'Follow up before quote expiry', 'Expires', 7, 'task'),
  date('coverage', 'entitlement', 'Review customer coverage', 'Expires', 30, 'case'),
  date('certificate', 'certificate', 'Review expiring certificate', 'Expires', 30, 'change', 1),
  date('warranty', 'asset', 'Review warranty coverage', 'Warranty end', 30, 'task'),
  date('license', 'license', 'Review subscription renewal', 'Renews', 30, 'task'),
  date('service', 'equipment', 'Schedule equipment maintenance', 'Service date', 14, 'work_order'),
  date('privacy', 'privacy', 'Review approaching privacy deadline', 'Due date', 14, 'issue', 1),
  date('policy', 'policy', 'Review published policy', 'Review date', 30, 'issue'),
  date('controls', 'control', 'Schedule the next control test', 'Next test', 30, 'issue'),
  date('public', 'public', 'Check service commitment', 'Due date', 7, 'task'),
  date('dispute', 'dispute', 'Resolve open dispute', 'Due date', 7, undefined, 1),
  date('care', 'care', 'Confirm facility service', 'Required by', 1, undefined, 1),
  date('advisory', 'exposure', 'Review remediation status', 'Due date', 7, 'security_task', 1),
]

export class Attention {
  app: Platform
  constructor(app: Platform) {
    this.app = app
  }
  async list(params: URLSearchParams, today = Date.now()) {
    const { app } = this
    const model = params.get('model'),
      id = params.get('id'),
      kind = params.get('rule'),
      offset = Number(params.get('offset') || 0)
    check(Number.isSafeInteger(offset) && offset >= 0, 'Invalid offset')
    const available = rules.filter(
      (r) =>
        mayWork(app.schema(r.model), app.user) &&
        (!model || model === r.model) &&
        (!kind || kind === r.id),
    )
    if (!available.length) return { total: 0, rows: [] }
    const args: unknown[] = [new Date(today).toISOString().slice(0, 10)]
    if (id) args.push(id)
    const select = available
      .map(
        (r) => `SELECT id,version,updated,'${r.id}' AS rule,${r.level} AS level FROM galactique_records
 WHERE entity='${r.model}' AND ${r.model === 'policy' ? "lifecycle='Published'" : 'ended=0'} AND (${r.test}) ${id ? 'AND id=$2' : ''}`,
      )
      .join(' UNION ALL ')
    const matches = `WITH candidates AS (${select}), visible AS (
 SELECT c.* FROM candidates c WHERE $1::date IS NOT NULL AND NOT EXISTS (
 SELECT 1 FROM galactique_reviews h WHERE h.source=c.id AND h.rule=c.rule AND (
 (h.version=c.version AND (h.followup IS NOT NULL OR h.until_ms>${today})) OR EXISTS(SELECT 1 FROM galactique_records t WHERE t.id=h.followup AND t.ended=0)
 )))`
    const result = await app.q<{ doc: Item; rule: string; total: number }>(
      matches +
        `
 SELECT r.doc,v.rule,v.total FROM (SELECT *,count(*) OVER()::int AS total FROM visible ORDER BY level,updated,id,rule LIMIT 40 OFFSET ${offset}) v
 JOIN galactique_records r ON r.id=v.id ORDER BY v.level,v.updated,v.id,v.rule`,
      args,
    )
    const sanitized = await new ReadModel(app).sanitize(result.map((x) => x.doc))
    return {
      total: result[0]?.total || 0,
      rows: result.map(({ rule }, i) => {
        const { title, details, target, level } = available.find((v) => v.id === rule)!
        const record = sanitized[i]
        return {
          rule,
          title,
          target,
          level,
          record,
          details: details.filter((k) => record.fields[k]).map((k) => k + ' · ' + record.fields[k]),
        }
      }),
    }
  }
  async act(input: unknown) {
    const { rule, id, version, action } = z
      .object({
        rule: z.string(),
        id: z.string().min(1),
        version: z.number().int(),
        action: z.enum(['snooze', 'create']),
      })
      .parse(input)
    const { app } = this
    const [lock] = await app.q(
      'SELECT id FROM galactique_records WHERE id=$1 AND version=$2 FOR UPDATE',
      [id, version],
    )
    check(lock, 'Review changed', 409)
    const [item] = (await this.list(new URLSearchParams({ rule, id }))).rows
    check(item, 'Review no longer available', 409)
    let work: Item | undefined
    if (action === 'create') {
      check(item.target, 'Review this record directly')
      const source = app.schema(item.record.table),
        target = app.schema(item.target)
      check(
        !source.private || (target.private && target.group === source.group),
        'Follow-up must stay with the restricted team',
      )
      const fields: Record<string, string> = {}
      if (item.rule === 'stock') {
        const source = item.record.fields
        if (source.Product) fields.Product = source.Product
        fields.Quantity = String(
          Math.max(1, Number(source['Reorder point']) - Number(source['On hand']) + 1),
        )
      }
      if (item.rule === 'risk') fields.Risk = id
      if (item.rule === 'certificate' && item.record.fields['Configuration item'])
        fields['Configuration item'] = item.record.fields['Configuration item']
      if (['coverage', 'health'].includes(rule) && item.record.fields.Account)
        fields.Account = item.record.fields.Account
      if (rule === 'service' && item.record.fields.Site) fields.Location = item.record.fields.Site
      work = await app.create(item.target, {
        title: (item.title + ' · ' + item.record.title).slice(0, 180),
        description: item.details.join('\n'),
        related: [id],
        fields,
        group: item.target === 'task' ? item.record.group : target.group,
        priority: item.level === 1 ? 2 : 3,
      })
    }
    await app.q(
      `INSERT INTO galactique_reviews(source,rule,version,followup,until_ms,actor) VALUES ($1,$2,$3,$4,$5,$6)
 ON CONFLICT(source,rule,version) DO UPDATE SET actor=EXCLUDED.actor,followup=EXCLUDED.followup,until_ms=EXCLUDED.until_ms`,
      [id, rule, version, work?.id || null, Date.now() + day, app.user.name],
    )
    await app.log(
      id,
      'Review',
      work ? 'Created ' + work.id + ' • ' + item.title : 'Deferred one day • ' + item.title,
      true,
    )
    return { id: work?.id, action }
  }
}
