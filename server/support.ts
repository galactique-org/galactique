import { z } from 'zod'
import { check, Platform } from './platform.ts'
import { ReadModel } from './read.ts'
import { mayWork } from '../shared/model.ts'
import type { Entry, Item, Person } from '../shared/model.ts'
import { isExternal } from '../shared/participation.ts'

const message = z.string().trim().min(1).max(2000)
const start = z
  .object({ title: z.string().trim().min(1).max(180), message, fromAgent: z.boolean().optional() })
  .strict()
const event = z
  .object({
    version: z.number().int().positive(),
    action: z.enum(['claim', 'send', 'leave', 'end', 'rate']),
    message: message.optional(),
    score: z.number().int().min(1).max(5).optional(),
  })
  .strict()
export class Support {
  app: Platform
  read: ReadModel
  constructor(app: Platform) {
    this.app = app
    this.read = new ReadModel(app)
  }
  async open(data: unknown) {
    const { title, message, fromAgent } = start.parse(data)
    const { user } = this.app
    const r = await this.app.create(isExternal(user) ? 'case' : 'incident', {
      title,
      description: message,
      fields: isExternal(user) ? { Product: 'Support chat' } : {},
    })
    r.chat = { started: Date.now(), source: fromAgent ? 'Agent' : 'Direct' }
    if (r.table === 'case') r.fields.Channel = 'Chat'
    await this.app.log(r.id, 'Chat', message)
    await this.app.save(r)
    return { id: r.id }
  }
  async list(params: URLSearchParams) {
    const user = this.app.user
    const tables = ['case', 'incident'].filter((k) => mayWork(this.app.schema(k), user))
    const mode = params.get('mode') || 'personal'
    const offset = Number(params.get('offset') || 0)
    check(Number.isSafeInteger(offset) && offset >= 0, 'Invalid offset')
    check(
      mode === 'personal' || (tables.length && ['waiting', 'mine', 'team', 'ended'].includes(mode)),
      'Queue unavailable',
      403,
    )
    const c = this.read.scope()
    c.add("r.doc ? 'chat'")
    if (mode === 'personal') c.add('r.reporter=' + c.bind(user.name))
    else {
      c.add('r.entity=ANY(' + c.bind(tables) + '::text[])')
      c.add(
        mode === 'ended'
          ? "(r.ended>0 OR r.doc->'chat'->>'finished' IS NOT NULL)"
          : "r.ended=0 AND r.doc->'chat'->>'finished' IS NULL",
      )
      if (mode === 'waiting') c.add("r.assignee=''")
      if (mode === 'mine') c.add('r.assignee=' + c.bind(user.name))
    }
    const rows = await this.app.q<{ doc: Item }>(
      `SELECT doc FROM galactique_records r WHERE ${c.sql} ORDER BY ${mode === 'waiting' ? "(r.doc->'chat'->>'started')::bigint ASC" : 'r.updated DESC'},r.id LIMIT 31 OFFSET ${offset}`,
      c.args,
    )
    const items = await this.read.sanitize(rows.slice(0, 30).map((r) => r.doc))
    return { more: rows.length > 30, rows: items.map((r, i) => this.summary(rows[i].doc, r)) }
  }
  summary(raw: Item, r: Item) {
    const { user } = this.app
    const own = raw.requester === user.name
    const assigned = raw.owner === user.name
    const staff = mayWork(this.app.schema(raw.table), user)
    const ended = !!raw.chat?.finished || !!raw.ended
    return {
      id: r.id,
      title: r.title,
      table: r.table,
      version: r.version,
      requester: r.requester,
      updated: r.updated,
      owner: r.owner,
      own,
      assigned,
      staff,
      ended,
      chat: raw.chat,
      label: ended
        ? 'Ended'
        : !raw.owner
          ? 'Waiting'
          : assigned
            ? 'Assigned to you'
            : r.owner || 'Connected',
    }
  }
  async get(id: string) {
    const r = await this.app.require(id)
    check(
      r.chat && (r.requester === this.app.user.name || mayWork(this.app.schema(r.table), this.app.user)),
      'Chat unavailable',
      404,
    )
    return r
  }
  async transcript(id: string) {
    const r = await this.get(id)
    const lines = await this.app.q<{ id: number; doc: Entry }>(
      "SELECT id,doc FROM galactique_events WHERE record=$1 AND doc->>'kind'='Chat' ORDER BY id DESC LIMIT 101",
      [id],
    )
    const user = this.app.user
    const summary = this.summary(r, (await this.read.sanitize([r]))[0])
    return {
      ...summary,
      earlier: lines.length > 100,
      messages: lines
        .slice(0, 100)
        .reverse()
        .map(({ id, doc: e }) => ({
          id,
          text: e.text,
          at: e.at,
          mine: e.actor === user.name,
          actor: e.actor === user.name ? 'You' : isExternal(user) ? 'Support' : e.actor,
        })),
    }
  }
  async act(id: string, body: unknown) {
    const input = event.parse(body)
    const r = await this.get(id),
      { user } = this.app
    const chat = r.chat!
    const { own, staff, assigned, ended } = this.summary(r, r)
    check(
      r.version === input.version,
      'Conversation changed. Review the latest messages and try again.',
      409,
    )
    if (input.action === 'rate') {
      check(own && ended && !chat.score && input.score, 'Feedback unavailable', 403)
      chat.score = input.score
      await this.app.log(id, 'Feedback', 'Chat score ' + chat.score + ' / 5', true)
    } else {
      check(!ended, 'Chat ended', 409)
      if (input.action === 'claim') {
        check(staff && !own && !r.owner, 'This conversation is unavailable for pickup', 403)
        r.owner = user.name
        chat.pickedUp ||= Date.now()
        if (r.state === 'New') {
          r.state = r.table === 'case' ? 'Open' : 'In progress'
          await this.app.log(id, 'State', 'New → ' + r.state)
          await this.app.automate(r, 'transition')
          check(r.owner === user.name, 'Assignment was changed by a workflow', 409)
        }
        await this.app.log(id, 'Response', 'Support joined the chat')
      } else if (input.action === 'leave') {
        check(
          staff && assigned && !own,
          'Only the assigned agent can return this chat to the queue',
          403,
        )
        r.owner = ''
        await this.app.log(id, 'Response', 'Returned to support queue')
      } else {
        check(own || (staff && assigned), 'Take the chat before responding', 403)
        if (input.action === 'end') {
          chat.finished = Date.now()
          await this.app.log(id, 'Response', 'Chat ended. The service record remains open.')
        } else {
          check(input.message, 'A message is required')
          if (!own) chat.firstResponse ||= Date.now()
          await this.app.log(id, 'Chat', input.message)
        }
      }
    }
    await this.app.save(r)
    return { id }
  }
  async availability() {
    const models = ['incident', 'case'].filter((k) => mayWork(this.app.schema(k), this.app.user))
    check(models.length, 'Support team access required', 403)
    const available = await this.app.q<{
      doc: { name: string; table: string; until: number; capacity: number }
      active: number
    }>(
      `SELECT c.doc,coalesce(load.n,0) AS active
     FROM galactique_config c LEFT JOIN (
     SELECT entity,assignee,count(*)::int n FROM galactique_records WHERE entity=ANY($1::text[]) AND doc ? 'chat' AND ended=0 AND doc->'chat'->>'finished' IS NULL GROUP BY entity,assignee
     ) load ON load.entity=c.doc->>'table' AND load.assignee=c.doc->>'name' WHERE c.id LIKE 'chat-presence:%' AND c.doc->>'table'=ANY($1::text[]) AND (c.doc->>'until')::bigint>$2 ORDER BY c.id`,
      [models, Date.now()],
    )
    const roster = this.app.user.managed
      ? await this.app.q<Person>(
          `SELECT account AS name,team AS "group",role,models,true AS managed,profile->'duties' AS duties FROM galactique_principals WHERE active AND account=ANY($1::text[])`,
          [available.map((a) => a.doc.name)],
        )
      : this.app.members
    const byName = new Map(roster.map((p) => [p.name, p]))
    const rows = []
    for (const { doc, active } of available) {
      const person = byName.get(doc.name)
      if (person && mayWork(this.app.schema(doc.table), person)) rows.push({ ...doc, active })
    }
    return rows.sort(
      (a, b) =>
        a.active / a.capacity - b.active / b.capacity ||
        a.active - b.active ||
        a.name.localeCompare(b.name),
    )
  }
  async capacity(data: unknown) {
    const { table, capacity } = z
      .object({ table: z.enum(['incident', 'case']), capacity: z.number().int().min(0).max(10) })
      .strict()
      .parse(data)
    const app = this.app
    check(mayWork(app.schema(table), app.user), 'Support team access required', 403)
    const profile = { name: app.user.name, table, capacity, until: capacity ? Date.now() + 3600000 : 0 }
    return app.set('chat-presence:' + table + ':' + app.user.name, profile)
  }
  async route(data: unknown) {
    const { table } = z
      .object({ table: z.enum(['incident', 'case']) })
      .strict()
      .parse(data)
    const app = this.app
    check(mayWork(app.schema(table), app.user), 'Support team access required', 403)
    const [next] = await app.q<{ doc: Item }>(
      "SELECT doc FROM galactique_records WHERE entity=$1 AND ended=0 AND assignee='' AND doc ? 'chat' AND doc->'chat'->>'finished' IS NULL ORDER BY (doc->'chat'->>'started')::bigint,id LIMIT 1 FOR UPDATE",
      [table],
    )
    check(next, 'No conversations waiting', 409)
    const person = (await this.availability()).find(
      (a) => a.table === table && a.name !== next.doc.requester && a.active < a.capacity,
    )
    check(person, 'Nobody has free capacity in this queue', 409)
    const r = await app.require(next.doc.id)
    check(!r.owner && !r.ended && r.chat && !r.chat.finished, 'Chat changed', 409)
    r.owner = person.name
    r.chat.pickedUp ||= Date.now()
    if (r.state === 'New') {
      r.state = table === 'case' ? 'Open' : 'In progress'
      await app.log(r.id, 'State', 'New → ' + r.state)
      await app.automate(r, 'transition')
      check(r.owner === person.name, 'Assignment was changed by a workflow', 409)
    }
    await app.log(r.id, 'Assignment', 'Assigned by capacity to ' + person.name, true)
    await app.log(r.id, 'Response', 'Connected to support')
    await app.save(r)
    return { id: r.id, owner: r.owner }
  }
  async workload() {
    const models = ['incident', 'case'].filter((k) => mayWork(this.app.schema(k), this.app.user))
    check(models.length, 'Support team access required', 403)
    return this.app.q(
      `SELECT entity,assignee,count(*) FILTER(WHERE ended=0 AND doc->'chat'->>'finished' IS NULL)::int active,
    count(*) FILTER(WHERE ended>0 OR doc->'chat'->>'finished' IS NOT NULL)::int finished,
    round(avg(((doc->'chat'->>'firstResponse')::bigint-(doc->'chat'->>'started')::bigint)/60000.0),1)::float8 response,
    round(avg((doc->'chat'->>'score')::int),1)::float8 score
    FROM galactique_records WHERE entity=ANY($1::text[]) AND doc ? 'chat' AND (updated>=$2 OR ended=0 AND doc->'chat'->>'finished' IS NULL)
    GROUP BY entity,assignee ORDER BY active DESC,assignee,entity`,
      [models, Date.now() - 30 * 86400000],
    )
  }
}
