import { isExternal, outsideModels } from '../shared/participation.ts'
import type { Term } from '../shared/participation.ts'
import type { Item, Entry } from '../shared/model.ts'
import { canApprove, mayWork, day, visibleFields } from '../shared/model.ts'
import { Platform, check } from './platform.ts'
import { edges } from './relations.ts'
import { outstanding } from './service.ts'

// All fragments are application-owned. Values (including field names) are bound.
class Criteria {
  args: unknown[] = []
  clauses: string[] = []
  bind(value: unknown) {
    this.args.push(value)
    return '$' + this.args.length
  }
  get sql() {
    return this.clauses.join(' AND ')
  }
  add(clause: string) {
    this.clauses.push('(' + clause + ')')
  }
}
export class ReadModel {
  app: Platform
  constructor(app: Platform) {
    this.app = app
  }
  schemas() {
    const u = this.app.user
    return this.app.schemas
      .filter((s) => !isExternal(u) || outsideModels(u).includes(s.key))
      .map((s) => ({
        ...s,
        fields: visibleFields(s, u),
        ...(isExternal(u) ? { links: [], group: 'Support' } : {}),
      }))
  }
  limited() {
    const u = this.app.user
    return !!(u.managed || isExternal(u) || u.duties || u.delegations)
  }
  eventsForViewer(events: Entry[]) {
    const u = this.app.user
    if (!isExternal(u)) return events
    return events
      .filter(
        (e) =>
          !e.internal &&
          ['Comment', 'Created', 'Response', 'Attachment', 'State', 'Chat'].includes(e.kind),
      )
      .map((e) => ({ ...e, actor: e.actor === u.name ? e.actor : 'Service team' }))
  }
  staff(c: Criteria) {
    const { schemas, user } = this.app
    return (
      'r.entity=ANY(' + c.bind(schemas.filter((s) => mayWork(s, user)).map((s) => s.key)) + '::text[])'
    )
  }
  // Restrict dynamic predicates as well as projected values. Requesters cannot
  // discover staff fields via filter counts, sorting, or report dimensions.
  fieldScope(c: Criteria, field: string) {
    if (!this.limited() || this.app.user.role === 'admin') return
    const permitted = this.schemas()
      .filter((s) => s.fields.some((f) => f.label === field && !f.ref))
      .map((s) => s.key)
    c.add('r.entity=ANY(' + c.bind(permitted) + '::text[])')
  }
  scope() {
    const c = new Criteria(),
      { user } = this.app
    if (user.role === 'admin') c.add('TRUE')
    else {
      const fields: Record<Term, string> = {
        id: 'r.id',
        buyer: "r.doc->>'buyer'",
        requester: 'r.reporter',
        owner: 'r.assignee',
        state: 'r.lifecycle',
        delegatedBy: "r.doc->>'delegatedBy'",
        account: "r.doc->'fields'->>'Account'",
        supplier: "r.doc->'fields'->>'Supplier'",
        audience: "r.doc->'fields'->>'Audience'",
      }
      const paths = this.app.paths().map((p) =>
        [
          'r.entity=ANY(' + c.bind(p.models) + '::text[])',
          ...p.tests.map((t) => {
            const column = fields[t.key]
            const value = t.exclude || t.values.includes('') ? 'COALESCE(' + column + ",'')" : column
            return (t.exclude ? 'NOT ' : '') + '(' + value + '=ANY(' + c.bind(t.values) + '::text[]))'
          }),
        ].join(' AND '),
      )
      c.add([this.staff(c), ...paths].map((path) => '(' + path + ')').join(' OR '))
    }
    return c
  }
  reviewable(c: Criteria) {
    const { user, schemas } = this.app
    let where =
      "r.gate='Pending' AND r.entity=ANY(" +
      c.bind(schemas.filter((s) => canApprove(s, user)).map((s) => s.key)) +
      '::text[])'
    if (user.managed) {
      const person = c.bind(user.name)
      where +=
        ' AND r.reporter<>' +
        person +
        " AND coalesce(r.doc->>'openedBy','')<>" +
        person +
        ' AND NOT EXISTS (SELECT 1 FROM galactique_authors a WHERE a.record=r.id AND a.account=' +
        person +
        ')'
    }
    return where
  }
  tasks(c: Criteria) {
    c.add(
      'r.entity = ANY(' +
        c.bind(this.app.schemas.filter((s) => s.kind === 'task').map((s) => s.key)) +
        '::text[])',
    )
  }
  async sanitize(rows: Item[]) {
    const app = this.app
    if (app.user.role === 'admin' || !rows.length) return rows
    if (this.limited())
      rows = rows.map((r) => {
        if (mayWork(app.schema(r.table), app.user)) return r
        const allowed = visibleFields(app.schema(r.table), app.user).map((f) => f.label)
        if (isExternal(app.user)) {
          const isCase = r.table === 'case'
          const view: Item = {
            id: r.id,
            title: r.table === 'purchase' ? r.fields.Product || r.id : r.title,
            state: r.state,
            description: isCase ? r.description : '',
            table: r.table,
            created: r.created,
            updated: r.updated,
            version: r.version,
            priority: 3,
            group: isCase ? 'Customer support' : 'Purchasing',
            owner: '',
            requester: isCase ? r.requester : app.user.name,
            related: [],
            parent: '',
            resolution: isCase ? r.resolution : '',
            due: 0,
            paused: 0,
            ended: r.ended,
            approval: '',
            fields: Object.fromEntries(Object.entries(r.fields).filter(([k]) => allowed.includes(k))),
            ...(r.acknowledged ? { acknowledged: r.acknowledged } : {}),
            ...(r.invoice ? { invoice: r.invoice } : {}),
          }
          return view
        }
        return {
          ...r,
          fields: Object.fromEntries(Object.entries(r.fields).filter(([key]) => allowed.includes(key))),
        }
      })
    const refs = [...new Set(rows.flatMap((r) => edges(app.schema(r.table), r).map((e) => e.target)))]
    if (!refs.length) return rows
    const c = this.scope()
    c.add('r.id=ANY(' + c.bind(refs) + '::text[])')
    const visible = new Set(
      (await app.q<{ id: string }>('SELECT id FROM galactique_records r WHERE ' + c.sql, c.args)).map(
        (x) => x.id,
      ),
    )
    return rows.map((r) => {
      const hidden = new Set(
        app
          .schema(r.table)
          .fields.filter((f) => f.ref && !visible.has(r.fields[f.label]))
          .map((f) => f.label),
      )
      return {
        ...r,
        parent: visible.has(r.parent) ? r.parent : '',
        related: r.related.filter((id) => visible.has(id)),
        fields: Object.fromEntries(Object.entries(r.fields).filter(([k]) => !hidden.has(k))),
      }
    })
  }
  async page(params: URLSearchParams, withCount = true) {
    const c = this.scope(),
      val = (k: string) => params.get(k) || ''
    const limit = Number(val('limit') || 50),
      offset = Number(val('offset') || 0)
    check(
      Number.isSafeInteger(limit) &&
        limit >= 1 &&
        limit <= 250 &&
        Number.isSafeInteger(offset) &&
        offset >= 0,
      'Invalid page size or offset',
    )
    if (isExternal(this.app.user)) {
      check(['', 'open', 'closed'].includes(val('status')), 'Unsupported portal status', 403)
      for (const k of params.keys())
        check(
          [
            'q',
            'limit',
            'offset',
            'status',
            'table',
            'models',
            'state',
            'after',
            'ids',
            'linked',
            'outstanding',
          ].includes(k),
          'Unsupported portal filter',
          403,
        )
    }
    if (val('outstanding') === 'invoice')
      c.add("r.entity='purchase' AND r.lifecycle='Received' AND r.doc->>'invoice' IS NULL")
    if (val('queue') === 'personal') {
      const user = this.app.user
      c.add('(r.reporter=' + c.bind(user.name) + " OR r.doc->>'delegatedBy'=" + c.bind(user.name) + ')')
    }
    if (val('kind') === 'work') this.tasks(c)
    if (val('queue') === 'mine') {
      this.tasks(c)
      c.add('r.ended=0 AND r.assignee=' + c.bind(this.app.user.name))
    }
    if (val('queue') === 'approvals') c.add(this.reviewable(c))
    const columns: Record<string, string> = {
      table: 'entity',
      group: 'team',
      owner: 'assignee',
      requester: 'reporter',
      state: 'lifecycle',
      priority: 'priority',
      parent: 'parent_id',
      approval: 'gate',
    }
    for (const [key, col] of Object.entries(columns)) {
      if (!params.has(key)) continue
      const value = val(key)
      if (key === 'parent' && value && this.app.user.managed) await this.app.require(value)
      if (key === 'priority') check(/^[1-4]$/.test(value), 'Invalid priority')
      c.add('r.' + col + '=' + c.bind(key === 'owner' && value === '-' ? '' : value))
    }
    if (val('ids')) c.add('r.id=ANY(' + c.bind(val('ids').split(',')) + '::text[])')
    if (val('models')) c.add('r.entity=ANY(' + c.bind(val('models').split(',')) + '::text[])')
    if (['open', 'overdue'].includes(val('status'))) c.add('r.ended=0')
    if (val('status') === 'closed') c.add('r.ended>0')
    if (['late', 'overdue'].includes(val('status')))
      c.add(
        'r.due>0 AND r.due<COALESCE(NULLIF(r.paused,0),NULLIF(r.ended,0),' + c.bind(Date.now()) + ')',
      )
    if (val('days')) {
      const n = Number(val('days'))
      check(n > 0 && n <= 3650, 'Invalid date range')
      c.add('r.ended>=' + c.bind(Date.now() - day * n))
    }
    if (val('field')) this.fieldScope(c, val('field'))
    if (val('field') && val('value'))
      c.add(
        "strpos(lower(r.doc->'fields'->>" +
          c.bind(val('field')) +
          '),lower(' +
          c.bind(val('value')) +
          '))>0',
      )
    if (val('q').trim()) {
      const term = val('q').trim()
      check(term.length <= 300, 'Search text too long')
      const words = term.match(/[\p{L}\p{N}]+/gu)
      const index = isExternal(this.app.user)
        ? "to_tsvector('simple',r.id||' '||(CASE WHEN r.entity='purchase' THEN coalesce(r.doc->'fields'->>'Product','') WHEN r.entity='case' THEN (r.doc->>'title')||' '||(r.doc->>'description') ELSE r.doc->>'title' END))"
        : words?.length && this.limited() && this.app.user.role !== 'admin'
          ? ' (CASE WHEN ' +
            this.staff(c) +
            " THEN to_tsvector('simple',r.id||' '||(r.doc->>'title')||' '||(r.doc->>'description')||' '||r.reporter||' '||r.assignee||' '||r.team||' '||r.lifecycle) ELSE to_tsvector('simple',r.id||' '||(r.doc->>'title')||' '||(r.doc->>'description')) END)"
          : 'r.search_text'
      if (words?.length)
        c.add(index + " @@ to_tsquery('simple'," + c.bind(words.map((w) => w + ':*').join(' & ')) + ')')
      else c.add('FALSE')
    }
    let calendar = ''
    if (val('from') || val('until')) {
      const zone = val('zone') || 'UTC'
      try {
        new Intl.DateTimeFormat('en', { timeZone: zone })
      } catch {
        check(false, 'Invalid schedule time zone')
      }
      check(
        [val('from'), val('until')].every(
          (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)),
        ) && val('until') > val('from'),
        'Invalid schedule range',
      )
      const dates = ['Start', 'Due date', 'Appointment', 'Delivery date'].map((name) => {
        const field = "NULLIF(r.doc->'fields'->>'" + name + "','')"
        if (!this.limited() || this.app.user.role === 'admin') return field
        const models = this.schemas()
          .filter((s) => s.fields.some((f) => f.label === name && !f.ref))
          .map((s) => s.key)
        return 'CASE WHEN r.entity=ANY(' + c.bind(models) + '::text[]) THEN ' + field + ' END'
      })
      const local = `COALESCE(${dates.join(',')},to_char(to_timestamp(NULLIF(r.due,0)/1000.0) AT TIME ZONE ${c.bind(zone)},'YYYY-MM-DD"T"HH24:MI'))`
      c.add(local + '>=' + c.bind(val('from')) + ' AND ' + local + '<' + c.bind(val('until')))
      calendar = local
    }
    if (val('linked')) {
      const p = c.bind(val('linked'))
      await this.app.require(val('linked'))
      c.add(
        `r.id IN (SELECT target FROM galactique_edges WHERE source=${p} UNION SELECT source FROM galactique_edges WHERE target=${p})`,
      )
    }
    if (val('after')) {
      check(!calendar, 'Use offset with calendar queries')
      const last = val('after').split('.')
      check(
        last.length === 2 && /^\d{1,16}$/.test(last[0]) && !val('sort') && !val('asc'),
        'Use the default order for cursors',
      )
      c.add('(r.updated,r.id)<(' + c.bind(last[0]) + '::bigint,' + c.bind(last[1]) + ')')
    }
    const order: Record<string, string> = {
      ...columns,
      id: 'id',
      title: "doc->>'title'",
      due: 'due',
      created: 'created',
      updated: 'updated',
    }
    const sort = val('sort') || 'updated',
      dir = val('asc') === '1' ? 'ASC' : 'DESC'
    if (!Object.hasOwn(order, sort)) this.fieldScope(c, sort)
    const total = withCount
      ? Number(
          (
            await this.app.q<{ n: number }>(
              'SELECT count(*)::int n FROM galactique_records r WHERE ' + c.sql,
              c.args,
            )
          )[0].n,
        )
      : 0
    const field = Object.hasOwn(order, sort) ? order[sort] : "doc->'fields'->>" + c.bind(sort)
    const records = await this.app.q<{ doc: Item; updated: number }>(
      `SELECT doc,updated FROM galactique_records r WHERE ${c.sql} ORDER BY ${calendar ? calendar + ' ASC' : 'r.' + field + ' ' + dir},r.id ${dir} LIMIT ${limit + 1} OFFSET ${offset}`,
      c.args,
    )
    const rows = await this.sanitize(records.slice(0, limit).map((r) => r.doc))
    return {
      rows,
      total,
      next:
        !calendar && records.length > limit && sort === 'updated' && dir === 'DESC'
          ? records[limit - 1].updated + '.' + rows.at(-1)!.id
          : null,
    }
  }
  async transitions(table: string | null, days: number) {
    check(Number.isInteger(days) && days >= 1 && days <= 365, 'Invalid period')
    const c = this.scope()
    if (table) c.add('r.entity=' + c.bind(table))
    else this.tasks(c)
    const at = c.bind(Date.now() - days * day)
    return this.app.q(
      `WITH timeline AS (
 SELECT v.record,r.entity,v.version,v.doc->>'state' state,(v.doc->>'updated')::numeric at_ms,
 lag(v.doc->>'state') OVER (PARTITION BY v.record ORDER BY v.version) prev
 FROM galactique_versions v JOIN galactique_records r ON r.id=v.record WHERE ${c.sql}),
 changes AS (SELECT *,at_ms-lag(at_ms) OVER (PARTITION BY record ORDER BY version) span FROM timeline WHERE prev IS DISTINCT FROM state)
 SELECT entity AS "table",prev AS "from",state AS "to",count(*)::int count,sum(span)::float8 duration,
 (array_agg(DISTINCT record))[1:25] records FROM changes WHERE prev IS NOT NULL AND at_ms>=${at}
 GROUP BY entity,prev,state ORDER BY count DESC,entity,prev`,
      c.args,
    )
  }
  async workspace() {
    const { user, schemas, settings, flows, q } = this.app
    const c = this.scope()
    const counts = await q<{ key: string; open: number; total: number; mine: number; pending: number }>(
      `SELECT entity key,count(*) FILTER(WHERE ended=0)::int open,count(*)::int total,
 count(*) FILTER(WHERE ended=0 AND assignee=${c.bind(user.name)})::int mine,
 count(*) FILTER(WHERE ${this.reviewable(c)})::int pending FROM galactique_records r WHERE ${c.sql} GROUP BY entity`,
      c.args,
    )
    const s = this.scope()
    const internal = s.bind(schemas.filter((x) => mayWork(x, user)).map((x) => x.key))
    const events = await q<{ id: number; doc: Entry }>(
      `SELECT e.id,e.doc FROM galactique_events e LEFT JOIN galactique_records r ON r.id=e.record
 WHERE (${s.bind(!isExternal(user))}::boolean OR r.entity='case' OR e.doc->>'kind'='Response') AND ((${s.sql}) AND (r.entity=ANY(${internal}::text[]) OR NOT (e.doc->>'internal')::boolean)) OR (e.record='' AND ${s.bind(user.role === 'admin')}::boolean)
 ORDER BY e.id DESC LIMIT 80`,
      s.args,
    )
    const { rows } = await this.page(new URLSearchParams('limit=16'), false)
    return {
      user,
      schemas: this.schemas(),
      directory: await this.app.directory(),
      outstanding: await outstanding(this.app),
      settings,
      counts: Object.fromEntries(counts.map((v) => [v.key, v])),
      items: rows,
      events: this.eventsForViewer(events.map((e) => ({ ...e.doc, id: e.id }))),
      flows: user.role === 'admin' ? flows : [],
    }
  }
  async metrics(p: URLSearchParams) {
    const c = this.scope(),
      table = p.get('table'),
      by = p.get('by') || 'group',
      days = Number(p.get('days') || 30),
      now = Date.now()
    check([7, 30, 60].includes(days), 'Invalid period')
    if (table) c.add('r.entity=' + c.bind(table))
    else this.tasks(c)
    const { q } = this.app
    const start = now - days * day
    const totals = (
      await q(
        `SELECT
 count(*) FILTER(WHERE ended=0)::int AS open,
 count(*) FILTER(WHERE ended=0 AND priority=1 AND assignee='')::int AS unassigned,
 count(*) FILTER(WHERE ended=0 AND priority=1)::int critical,
 count(*) FILTER(WHERE ended=0 AND priority=2)::int high,
 count(*) FILTER(WHERE ended=0 AND priority=3)::int moderate,
 count(*) FILTER(WHERE ended=0 AND priority=4)::int low,
 round(100.0*count(*) FILTER(WHERE ended>=${start} AND COALESCE(NULLIF(paused,0),ended)<=due)/nullif(count(*) FILTER(WHERE ended>=${start} AND due>0),0),1)::float8 AS rate
 FROM galactique_records r WHERE ${c.sql}`,
        c.args,
      )
    )[0]
    const daily = await q(
      `WITH bins AS (
 SELECT ((${now}-created)/${day})::int d,1 opened,0 completed FROM galactique_records r WHERE ${c.sql} AND created>${start}
 UNION ALL SELECT ((${now}-ended)/${day})::int d,0,1 FROM galactique_records r WHERE ${c.sql} AND ended>${start})
 SELECT d,sum(opened)::int opened,sum(completed)::int completed FROM bins GROUP BY d`,
      c.args,
    )
    // Group records by the chart boundaries they cross. The number of chart
    // points is constant and each eligible record participates in one SQL group.
    const stride = 24000000,
      points = 18
    const bucket = (field: string, end: number) =>
      `CASE WHEN ${field}=0 OR ${field}>${end} THEN -1 ELSE LEAST(18,(${end}-${field})/${stride})::int END`
    const bins = await q<{
      opened: number
      closed: number
      expired: number
      volume: number
      critical: number
      approvals: number
      within: number
      timed: number
    }>(
      `SELECT
 ${bucket('created', now)} AS opened,
 ${bucket('ended', now)} AS closed,
 ${bucket('ended', start)} AS expired,
 count(*)::int volume,
 count(*) FILTER(WHERE priority=1)::int critical,
 count(*) FILTER(WHERE gate<>'')::int approvals,
 count(*) FILTER(WHERE due>0 AND COALESCE(NULLIF(paused,0),ended)<=due)::int AS "within",
 count(*) FILTER(WHERE due>0)::int timed
 FROM galactique_records r WHERE ${c.sql} AND (ended=0 OR ended>${start - (points - 1) * stride}) GROUP BY 1,2,3`,
      c.args,
    )
    const spark = Array.from({ length: points }, (_, n) => {
      const age = points - 1 - n
      let opened = 0,
        critical = 0,
        approvals = 0,
        within = 0,
        timed = 0
      for (const bin of bins) {
        if (bin.opened >= age && bin.closed < age) {
          opened += bin.volume
          critical += bin.critical
          approvals += bin.approvals
        }
        if (bin.closed >= age && bin.expired < age) {
          within += bin.within
          timed += bin.timed
        }
      }
      return {
        n,
        opened,
        critical,
        approvals,
        rate: timed ? Math.round((1000 * within) / timed) / 10 : 0,
      }
    })
    const all = this.scope()
    const [approval] = await q(
      `SELECT count(*) FILTER (WHERE created<${now - day})::int waiting FROM galactique_records r WHERE ${all.sql} AND gate='Pending'`,
      all.args,
    )
    const attrs: Record<string, string> = {
      group: 'team',
      state: 'lifecycle',
      owner: 'assignee',
      table: 'entity',
      priority: 'priority::text',
    }
    if (!Object.hasOwn(attrs, by)) this.fieldScope(c, by)
    const group = Object.hasOwn(attrs, by) ? attrs[by] : "doc->'fields'->>" + c.bind(by)
    const metrics = await q(
      `SELECT COALESCE(NULLIF(${group},''),'Unassigned') key,count(*)::int total,count(*) FILTER(WHERE ended=0)::int open,
 count(*) FILTER(WHERE due>0 AND due<COALESCE(NULLIF(paused,0),NULLIF(ended,0),${now}))::int breaches,
 coalesce(round(avg(ended-created) FILTER(WHERE ended>0)/3600000,1)::text,'—') AS "averageHours"
 FROM galactique_records r WHERE ${c.sql} AND created>=${start} GROUP BY 1 ORDER BY 2 DESC,1 LIMIT 250`,
      c.args,
    )
    return { now, totals: { ...totals, ...approval }, daily, spark, metrics }
  }

  async graph(root: string) {
    const c = this.scope()
    if (!root) {
      const [first] = await this.app.q<{ id: string }>(
        `SELECT id FROM galactique_records r WHERE ${c.sql} AND entity IN ('ci','service','application') ORDER BY (entity='service') DESC,id LIMIT 1`,
        c.args,
      )
      root = first?.id
    }
    if (!root) return { nodes: [], work: [] }
    const r = await this.app.require(root)
    check(['ci', 'service', 'application'].includes(r.table), 'Expected service or configuration item')
    const seed = c.bind(root)
    const rows = await this.app.q<{ doc: Item }>(
      `WITH RECURSIVE graph(id) AS (
 SELECT ${seed}::text UNION
 SELECT r.id FROM graph g JOIN galactique_edges e ON (g.id=e.source OR g.id=e.target)
 JOIN galactique_records r ON r.id=CASE WHEN g.id=e.source THEN e.target ELSE e.source END
 WHERE ${c.sql} AND e.relation IN ('depends','field:Root item','field:Service') AND r.entity IN ('ci','service','application')
 ) SELECT r.doc FROM graph g JOIN galactique_records r ON g.id=r.id LIMIT 251`,
      c.args,
    )
    const nodes = await this.sanitize(rows.slice(0, 250).map((x) => x.doc))
    const scoped = this.scope(),
      keys = scoped.bind(nodes.map((n) => n.id))
    const work = await this.app.q<{ doc: Item }>(
      `SELECT r.doc FROM galactique_records r WHERE ${scoped.sql} AND ended=0 AND entity IN ('incident','problem','change','event','outage') AND id IN (SELECT source FROM galactique_edges WHERE target=ANY(${keys}::text[])) ORDER BY updated DESC LIMIT 101`,
      scoped.args,
    )
    return {
      nodes,
      work: await this.sanitize(work.slice(0, 100).map((x) => x.doc)),
      truncated: work.length > 100 || rows.length > 250,
    }
  }
  async history(id: string) {
    const history = await this.app.history(id)
    const portal = isExternal(this.app.user) && (await this.app.require(id)).table !== 'case'
    return {
      ...history,
      events: this.eventsForViewer(
        portal ? history.events.filter((e) => e.kind === 'Response') : history.events,
      ),
      versions: await this.sanitize(history.versions),
    }
  }
  async detail(id: string) {
    const r = await this.app.require(id)
    const [current] = await this.sanitize([r])
    const linked = await this.page(new URLSearchParams({ linked: id, limit: '250' }))
    let nearby = linked.rows
    if (['ci', 'service', 'application'].includes(r.table))
      nearby = nearby.concat((await this.graph(id)).nodes)
    const related = Array.from(new Map([current, ...nearby].map((x) => [x.id, x])).values())
    return {
      current,
      related,
      independent: r.approval !== 'Pending' || (await this.app.independent(r)),
      more: linked.total > 250,
      ...(await this.history(id)),
    }
  }
  async events(after: number) {
    this.app.admin()
    check(Number.isSafeInteger(after) && after >= 0, 'Invalid stream cursor')
    return this.app.q(
      'SELECT seq,record,revision,topic,at_ms FROM galactique_stream WHERE seq>$1 ORDER BY seq LIMIT 250',
      [after],
    )
  }
}
