import { people } from '../shared/model.ts'
import { utcToday } from '../shared/staffing.ts'
import { historyExample, headerFor } from '../shared/staging.ts'
import { fingerprint } from '../shared/staging.ts'
import type { WorkRef } from '../shared/staffing.ts'
import { dispatch } from './router.ts'
import type { Store } from './tables.ts'

// Invoked only in the portable practice database. Setup uses the same commands as the UI.
// A single transaction covers the seed marker, prepared records and outstanding decisions.
export async function practiceCompany(db: Store) {
  await db.transaction(async (q) => {
    const marker = await q(
      "INSERT INTO galactique_config VALUES ('practice-company','true') ON CONFLICT DO NOTHING RETURNING id",
    )
    const local: Store = { transaction: (fn) => fn(q), close: async () => {} }
    const admin = 'Alex Morgan',
      seller = 'Jordan Cole',
      successor = 'June Patel'
    const call = (path: string, body?: object, actor = admin, method = body ? 'POST' : 'GET') =>
      dispatch(
        local,
        people.find((p) => p.name === actor)!,
        new URL('/api/' + path, 'https://practice.invalid'),
        method,
        body,
      )
    const today = utcToday(),
      month = today.slice(0, 7)
    if (marker.length) {
      const history = await historyExample()
      const { id } = await call('staging', { action: 'begin', header: await headerFor(history) })
      for (const page of history.pages) await call('staging', { action: 'page', id, page })
      const checked = await call('staging', { action: 'verify', id })
      if (checked.status !== 'Verified') throw Error('Practice snapshot failed verification')
      await call('service-calendar', {
        version: 0,
        calendar: { zone: 'America/Los_Angeles', startHour: 9, endHour: 17, holidays: [] },
      })
      const incident = await call('records/incident', {
        title: 'Label printer stopped after maintenance',
        requester: 'Sam Taylor',
        owner: 'James Wilson',
        priority: 1,
        fields: { Category: 'Hardware' },
      })
      await call(
        'records/' + incident.id,
        { version: incident.version, to: 'In progress' },
        'James Wilson',
        'PATCH',
      )
      const qualify = async (actor: string, title: string, contact: string, email: string) => {
        let lead = await call(
          'records/lead',
          {
            title,
            owner: actor,
            fields: { Company: 'Harbor Supply', Contact: contact, Email: email, Source: 'Trade fair' },
          },
          actor,
        )
        for (const to of ['Contacted', 'Qualified'])
          lead = await call('records/' + lead.id, { version: lead.version, to }, actor, 'PATCH')
        return lead
      }
      const lead = await qualify(
        seller,
        'Regional distribution renewal',
        'Robin West',
        'robin@example.org',
      )
      const receipt = await call(
        'revenue',
        {
          action: 'convert',
          id: lead.id,
          version: lead.version,
          deal: { title: lead.title, amount: '48500.00', probability: 60, close: today },
        },
        seller,
      )
      for (const person of [seller, successor])
        await call('revenue', { action: 'quota', month, seller: person, amount: '75000', revision: 0 })
      const pipeline = await call('revenue?month=' + month, undefined, seller)
      await call(
        'revenue',
        {
          action: 'capture',
          month,
          label: 'Before handoff',
          signature: await fingerprint(pipeline.forecast),
        },
        seller,
      )
      const growth = await qualify(
        successor,
        'Additional warehouse rollout',
        'Leslie Rivera',
        'leslie@example.org',
      )
      const hr = 'Taylor Singh'
      for (const [code, team, title, manager] of [
        ['SA-01', 'Sales', 'Account executive', 'Maya Chen'],
        ['OP-01', 'Operations', 'Operations lead', 'Owen Reed'],
      ]) {
        await call('staffing', { action: 'position', code, team, title, manager }, hr)
      }
      const { id: worker } = await call(
        'staffing',
        {
          action: 'hire',
          account: seller,
          seat: 'SA-01',
          since: new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10),
        },
        hr,
      )
      const upcoming = new Date(Date.now() + 7 * 86400000)
      while ([0, 6].includes(upcoming.getUTCDay())) upcoming.setUTCDate(upcoming.getUTCDate() + 1)
      const leave = upcoming.toISOString().slice(0, 10)
      for (const year of new Set([Number(today.slice(0, 4)), upcoming.getUTCFullYear()]))
        await call('staffing', { action: 'grant', worker, year, holidays: [], days: 20 }, hr)
      await call(
        'staffing',
        { action: 'request', id: crypto.randomUUID(), start: leave, end: leave },
        seller,
      )
      const work: WorkRef[] = await call('staffing?handoff=' + worker)
      await call('staffing', {
        action: 'move',
        worker,
        version: 1,
        destination: 'OP-01',
        successor,
        effective: today,
        items: work.map(({ id, version }) => ({ id, version })),
      })
      await call('ledger', {
        action: 'create',
        book: 'WEST',
        title: 'Harbor operations',
        period: month,
        controller: 'Zoe Brooks',
        currency: 'USD',
      })
      await call('ledger', {
        action: 'submit',
        book: 'WEST',
        period: month,
        reference: 'AP-101',
        memo: 'Replacement label printer',
        lines: [
          { account: '1500', side: 'Debit', amount: '820.00' },
          { account: '2000', side: 'Credit', amount: '820.00' },
        ],
      })
      await q("INSERT INTO galactique_config VALUES ('practice-links',$1)", [
        JSON.stringify({
          month,
          incident: incident.id,
          lead: growth.id,
          account: receipt.account,
          deal: receipt.deal,
        }),
      ])
    }
    const expense = await q(
      "INSERT INTO galactique_config VALUES ('practice-expenses','true') ON CONFLICT DO NOTHING RETURNING id",
    )
    if (expense.length) {
      const [assignee] = await q<{ id: string }>(
        "SELECT id FROM galactique_workers WHERE account=$1 AND NOT EXISTS(SELECT 1 FROM galactique_charges WHERE book='WEST' AND reference='RAIL-01')",
        [seller],
      )
      if (assignee)
        await call('expenses', {
          action: 'charge',
          worker: assignee.id,
          reference: 'RAIL-01',
          book: 'WEST',
          receipt: {
            merchant: 'Harbor Rail',
            date: today,
            unit: 'EUR',
            total: '100.00',
            converted: '111.11',
          },
        })
    }
    const more = await q(
      "INSERT INTO galactique_config VALUES ('practice-people','true') ON CONFLICT DO NOTHING RETURNING id",
    )
    const ready = await q(
      "INSERT INTO galactique_config VALUES ('practice-workflows','true') ON CONFLICT DO NOTHING RETURNING id",
    )
    if (ready.length) {
      async function seed(kind: string, code: string, steps: [string, Record<string, string>][]) {
        if (
          (await q('SELECT code FROM galactique_company_cases WHERE kind=$1 AND code=$2', [kind, code]))
            .length
        )
          return
        let version = 0
        for (const [action, values] of steps)
          await call('company', {
            kind,
            code,
            version: version++,
            token: crypto.randomUUID(),
            action,
            values,
          })
      }
      await seed('production', 'DOCK-1', [
        ['start', { title: 'Harbor packing kits', operator: 'Ada Young', target: '5' }],
        ['part', { part: 'CARTON', per: '1' }],
        ['part', { part: 'CLIP', per: '2' }],
        ['receive', { part: 'CARTON', lot: 'BOX-1', count: '6' }],
        ['receive', { part: 'CLIP', lot: 'CLIP-1', count: '8' }],
      ])
      await seed('admissions', 'COHORT-1', [
        [
          'start',
          { title: 'Operations apprenticeship', places: '1', requirement: 'Portfolio reference' },
        ],
      ])
      await seed('handoff', 'CALL-1', [
        ['start', { subject: 'Sam Taylor', next: 'Ada Young', scope: 'Return call' }],
      ])
    }
    if (!more.length) return
    const hr = 'Taylor Singh'
    if (
      !(
        await q(
          "SELECT code FROM galactique_requisitions WHERE code='CX-01' UNION SELECT code FROM galactique_positions WHERE upper(code)='CX-01'",
        )
      ).length
    )
      await call(
        'hiring',
        {
          action: 'propose',
          manager: 'Maya Chen',
          code: 'CX-01',
          team: 'Operations',
          title: 'Customer operations specialist',
          description: 'Coordinate Harbor Supply deliveries with the support team.',
          budget: '95000',
          planned: today,
        },
        hr,
      )
    const yesterday = new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10)
    const [current] = await q<{ id: string }>(
      "SELECT w.id FROM galactique_workers w JOIN galactique_postings p ON w.id=p.worker WHERE w.account=$1 AND p.version=1 AND p.effective<=$2 AND NOT EXISTS(SELECT 1 FROM galactique_timecards WHERE worker=w.id) AND NOT EXISTS(SELECT 1 FROM galactique_absences WHERE worker=w.id AND doc->>'start'<=$2 AND doc->>'end'>=$2)",
      [seller, yesterday],
    )
    if (current) {
      await call('timekeeping', { action: 'skill', worker: current.id, skill: 'customer support' }, hr)
      await call(
        'timekeeping',
        {
          action: 'submit',
          id: crypto.randomUUID(),
          block: {
            start: yesterday + 'T09:00',
            end: yesterday + 'T17:00',
            note: 'Harbor Supply training',
            pause: 30,
          },
        },
        seller,
      )
    }
  })
}
