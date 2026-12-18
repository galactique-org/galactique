import { z } from 'zod'
import { mayWork } from '../shared/model.ts'
import { catalog } from '../shared/catalog.ts'
import { synonyms } from '../shared/answers.ts'
import type { Answers } from '../shared/answers.ts'
import { check } from './platform.ts'
import type { ReadModel } from './read.ts'

const ignore = new Set(
  'a an and or the i me my on at for by how can what do did to where is am are we should it about help find show with from please tell get there need of for our if this that does who you could would articles article'.split(
    ' ',
  ),
)
const words = (text: string) =>
  Array.from(
    new Set(
      (
        text
          .toLowerCase()
          .replace(/wi-fi/g, 'wifi')
          .match(/[\p{L}\p{N}]+/gu) || []
      ).filter((w) => !ignore.has(w)),
    ),
  )
export function rank(query: string, lexicon = synonyms) {
  const terms = words(query)
    .slice(0, 12)
    .map((w) => [w, ...(lexicon.find((t) => t.includes(w)) || []).filter((x) => x !== w)])
  return (title: string, keywords: string, description: string) => {
    if (!terms.length) return query.trim() ? 0 : 1
    const fields = [title, keywords, description].map((x) => new Set(words(x)))
    let score = 0,
      hits = 0
    for (const group of terms) {
      let best = 0
      for (const [i, field] of fields.entries()) {
        for (const [j, term] of group.entries()) {
          if (field.has(term)) best = Math.max(best, [10, 8, 4][i] - (j ? 2 : 0))
          else if (term.length >= 4 && [...field].some((x) => x.startsWith(term)))
            best = Math.max(best, [6, 4, 1][i])
        }
      }
      if (best) hits++
      score += best
    }
    return hits >= Math.ceil(terms.length / 2) ? score : 0
  }
}
export async function answers(
  read: ReadModel,
  p: URLSearchParams,
  preview?: string[][],
): Promise<Answers> {
  const { app } = read
  const term = z
    .string()
    .trim()
    .max(300)
    .parse(p.get('q') || '')
  const offset = z.coerce
    .number()
    .int()
    .min(0)
    .max(1000000)
    .parse(p.get('offset') || 0)
  const filter = z.enum(['All', 'Lesson', 'Announcement', 'Reference']).parse(p.get('format') || 'All')
  const size = z.coerce
    .number()
    .int()
    .min(1)
    .max(25)
    .parse(p.get('limit') || 10)
  const score = rank(term, preview ?? (term ? (await vocabulary(read)).groups : synonyms))
  const c = read.scope()
  c.add("r.entity='knowledge' AND r.lifecycle='Published'")
  if (filter !== 'All')
    c.add("COALESCE(NULLIF(r.doc->'fields'->>'Format',''),'Reference')=" + c.bind(filter))
  const user = c.bind(app.user.name)
  const staff = mayWork(app.schema('knowledge'), app.user)
  // Search only the visible, published library. Never send the client reader names.
  const recent = await app.q<{
    id: string
    version: number
    title: string
    description: string
    fields: Record<string, string>
    acknowledged: boolean
    count: number
  }>(
    `
 SELECT r.id,r.version::int,r.doc->>'title' title,r.doc->>'description' description,r.doc->'fields' AS fields,
 EXISTS (SELECT 1 FROM galactique_reading s WHERE s.record=r.id AND s.revision=r.version AND s.actor=${user}) acknowledged,
 ${staff ? '(SELECT count(*)::int FROM galactique_reading s WHERE s.record=r.id AND s.revision=r.version)' : '0'} AS count
 FROM galactique_records r WHERE ${c.sql} ORDER BY r.updated DESC,r.id LIMIT 1001`,
    c.args,
  )
  const ranked = recent
    .slice(0, 1000)
    .map(({ id, title, description, fields: f, version, acknowledged, count }) => {
      const team = f['Feature for team'] || ''
      const weight = score(title, f.Keywords || '', description.slice(0, 5000))
      return {
        weight,
        featured: team === app.user.group,
        row: {
          id,
          title,
          version,
          acknowledged,
          excerpt: description.slice(0, 300),
          format: f.Format || 'Reference',
          team,
          category: f.Category || '',
          ...(staff ? { count } : {}),
        },
      }
    })
    .filter((x) => x.weight)
    .sort(
      (a, b) =>
        b.weight - a.weight ||
        Number(b.featured) - Number(a.featured) ||
        Number(a.row.acknowledged) - Number(b.row.acknowledged),
    )
  const services = term
    ? catalog
        .map((x) => ({ name: x.name, score: score(x.name, x.category, x.summary) }))
        .filter((x) => x.score)
        .sort((a, b) => b.score - a.score)
        .slice(0, 4)
        .map((x) => x.name)
    : []
  return {
    total: ranked.length,
    more: offset + size < ranked.length,
    partial: recent.length > 1000,
    rows: ranked.slice(offset, offset + size).map((x) => x.row),
    services,
  }
}

export async function acknowledge(read: ReadModel, body: unknown) {
  const { id, version } = z
    .object({ id: z.string().max(32), version: z.number().int().positive() })
    .strict()
    .parse(body)
  const { app } = read
  const r = await app.require(id)
  check(r.table === 'knowledge' && r.state === 'Published', 'Article unavailable', 404)
  check(r.version === version, 'Content changed. Read the latest revision first.', 409)
  check(['Lesson', 'Announcement'].includes(r.fields.Format), 'Choose a lesson or announcement')
  await app.q(
    'INSERT INTO galactique_reading(record,revision,actor,at_ms) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',
    [id, version, app.user.name, Date.now()],
  )
  return { id, version }
}

async function vocabulary(read: ReadModel) {
  const [current] = await read.app.q<{ doc: { version: number; groups: string[][] } }>(
    "SELECT doc FROM galactique_config WHERE id='search-vocabulary'",
  )
  return current?.doc || { version: 0, groups: synonyms }
}
export async function tune(read: ReadModel, body?: unknown) {
  const { app } = read
  app.admin()
  const before = await vocabulary(read)
  if (body === undefined) return before
  const { version, groups, query } = z
    .object({
      version: z.number().int().min(0),
      groups: z
        .array(
          z
            .array(
              z
                .string()
                .trim()
                .toLowerCase()
                .min(2)
                .max(40)
                .regex(/^[\p{L}\p{N}]+$/u),
            )
            .min(2)
            .max(10),
        )
        .max(60),
      query: z.string().trim().min(1).max(180).optional(),
    })
    .strict()
    .parse(body)
  check(version === before.version, 'Search settings changed. Refresh first.', 409)
  const terms = groups.flat()
  check(
    !terms.some((t) => ignore.has(t)) && new Set(terms).size === terms.length,
    'Use each term once and omit common filler words',
  )
  if (query) {
    const params = new URLSearchParams({ q: query, limit: '5' })
    const test = async (list: string[][]) => {
      const data = await answers(read, params, list)
      return {
        titles: data.rows.map((r) => r.title),
        services: data.services,
        total: data.total,
        partial: data.partial,
      }
    }
    return { before: await test(before.groups), after: await test(groups) }
  }
  const next = { version: version + 1, groups }
  const updated =
    version === 0
      ? await app.q(
          "INSERT INTO galactique_config VALUES ('search-vocabulary',$1) ON CONFLICT DO NOTHING RETURNING id",
          [JSON.stringify(next)],
        )
      : await app.q(
          "UPDATE galactique_config SET doc=$1 WHERE id='search-vocabulary' AND (doc->>'version')::int=$2 RETURNING id",
          [JSON.stringify(next), version],
        )
  check(updated.length, 'Search settings changed. Refresh first.', 409)
  await app.log(
    '',
    'Search settings',
    'Published vocabulary v' + next.version + ' · ' + groups.length + ' groups',
    true,
  )
  return next
}
