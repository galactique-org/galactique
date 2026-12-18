import { z } from 'zod'
import { check } from './platform.ts'
import type { Platform } from './platform.ts'
import type { Item } from '../shared/model.ts'
import { mayWork } from '../shared/model.ts'
import { leadInput, salesAccess, amountString, cents } from '../shared/revenue.ts'
import type { Market, Capture, Receipt, Conversion, Forecast, Outlook } from '../shared/revenue.ts'
import { fingerprint } from '../shared/staging.ts'

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)
const command = z.discriminatedUnion('action', [
  leadInput,
  z.strictObject({
    action: z.literal('quota'),
    month,
    seller: z.string().min(1).max(120),
    revision: z.int().nonnegative(),
    amount: amountString,
  }),
  z.strictObject({
    action: z.literal('capture'),
    month,
    label: z.string().trim().min(1).max(100),
    signature: z.string().length(64),
  }),
])
export async function revenue(app: Platform, write: boolean, body: unknown, params: URLSearchParams) {
  const { q, user } = app
  check(
    salesAccess(user) && ['lead', 'account', 'opportunity'].every((k) => mayWork(app.schema(k), user)),
    'Sales access required',
    403,
  )
  if (write) {
    const c = command.parse(body)
    if (c.action === 'convert') return convert(app, c)
    if (c.action === 'quota') {
      app.admin()
      const seller = await app.member(c.seller)
      check(seller && mayWork(app.schema('opportunity'), seller), 'Select an eligible seller')
      check(cents(c.amount) > 0n, 'Enter a positive target')
      const inserted = await q(
        'INSERT INTO galactique_quotas SELECT $1,$2,$3::int+1,$4,$5,$6 WHERE $3::int=(SELECT COALESCE(MAX(revision),0) FROM galactique_quotas WHERE period=$1 AND seller=$2) ON CONFLICT DO NOTHING RETURNING revision',
        [c.month, c.seller, c.revision, c.amount, user.name, Date.now()],
      )
      check(inserted.length, 'Target changed. Refresh the forecast.', 409)
      return inserted[0]
    }
    const current = await forecast(app, c.month)
    check(
      (await fingerprint(current)) === c.signature,
      'Pipeline changed. Refresh the forecast before saving.',
      409,
    )
    const { label } = c,
      id = crypto.randomUUID()
    await q('INSERT INTO galactique_forecasts VALUES($1,$2,$3,$4,$5,$6)', [
      id,
      c.month,
      user.name,
      Date.now(),
      label,
      JSON.stringify(current),
    ])
    return { id }
  }
  if (params.has('capture')) {
    const [saved] = await q<Capture>(
      'SELECT id,label,actor,at_ms::float8 AS at,forecast FROM galactique_forecasts WHERE id=$1',
      [z.uuid().parse(params.get('capture'))],
    )
    check(saved, 'Forecast unavailable', 404)
    return saved
  }
  if (params.has('month')) {
    const period = month.parse(params.get('month'))
    const saved = await q<Outlook['saved'][number]>(
      'SELECT id,label,actor,at_ms::float8 AS at FROM galactique_forecasts WHERE period=$1 ORDER BY at_ms DESC LIMIT 50',
      [period],
    )
    return { forecast: await forecast(app, period), saved } satisfies Outlook
  }
  const records = await q<{ doc: Item }>(
    "SELECT doc FROM galactique_records WHERE (entity='lead' AND ended=0) OR (entity='account' AND lifecycle='Active') ORDER BY updated DESC,id LIMIT 5001",
  )
  check(records.length <= 5000, 'Sales workspace supports up to 5,000 active accounts and open leads')
  const visible = records.map((r) => r.doc).filter((r) => app.readable(r))
  const leads = visible
    .filter((r) => r.table === 'lead')
    .map(({ id, version, title, state, fields }) => ({ id, version, title, state, fields }))
  const accounts = visible
    .filter((r) => r.table === 'account')
    .map(({ id, version, title }) => ({ id, version, title }))
  const contacts = await q<Market['contacts'][number]>(
    'SELECT c.id,c.name,c.email,ARRAY(SELECT a.account FROM galactique_affiliations a WHERE a.contact=c.id ORDER BY account) AS accounts FROM galactique_contacts c ORDER BY c.name,c.id LIMIT 5001',
  )
  check(contacts.length <= 5000, 'Sales workspace supports up to 5,000 contacts')
  const receipts = (
    await q<{ result: Receipt }>(
      'SELECT result FROM galactique_conversions ORDER BY at_ms DESC LIMIT 50',
    )
  ).map((r) => r.result)
  return { leads, accounts, contacts, receipts } satisfies Market
}

async function convert(app: Platform, c: Conversion) {
  const { q, user } = app
  const lead = await app.require(c.id)
  check(lead.table === 'lead', 'Choose a lead')
  const signature = await fingerprint(c)
  const [existing] = await q<{ signature: string; result: Receipt }>(
    'SELECT signature,result FROM galactique_conversions WHERE lead=$1',
    [c.id],
  )
  if (existing) {
    check(existing.signature === signature, 'This lead already has a different conversion', 409)
    return existing.result
  }
  check(
    lead.version === c.version && lead.state === 'Qualified',
    'Refresh and choose a qualified lead',
    409,
  )
  const { Company, Contact, Email } = lead.fields
  const email = Email?.trim().toLowerCase()
  check(
    Company?.trim() && Contact?.trim() && z.email().safeParse(email).success,
    'Complete company, contact name and email on the lead',
  )
  const [match] = await q<{ id: string }>('SELECT id FROM galactique_contacts WHERE email=$1', [email])
  check(match?.id === c.contact, 'Confirm the existing contact for this email before linking', 409)
  let account: Item
  if (c.account) {
    account = await app.require(c.account.id)
    check(
      account.table === 'account' && account.state === 'Active' && account.version === c.account.version,
      'Refresh the selected account',
      409,
    )
  } else {
    const duplicate = await q(
      "SELECT id FROM galactique_records WHERE entity='account' AND lower(trim(doc->>'title'))=lower(trim($1::text)) AND ended=0 LIMIT 1",
      [Company],
    )
    check(!duplicate.length, 'This company already exists. Select its active account.', 409)
    account = await app.create('account', { title: Company.trim(), fields: { Contact, Email: email } })
    account = await app.mutate(account.id, { version: account.version, to: 'Active' })
  }
  const contact = c.contact ?? crypto.randomUUID()
  if (!match)
    await q('INSERT INTO galactique_contacts VALUES($1,$2,$3)', [contact, Contact.trim(), email])
  await q('INSERT INTO galactique_affiliations VALUES($1,$2) ON CONFLICT DO NOTHING', [
    contact,
    account.id,
  ])
  const result: Receipt = {
    lead: lead.id,
    contact,
    account: account.id,
    actor: user.name,
    at: Date.now(),
  }
  if (c.deal) {
    const { amount, title, probability, close } = c.deal
    const deal = await app.create('opportunity', {
      title,
      parent: lead.id,
      owner: lead.owner || user.name,
      fields: {
        Account: account.id,
        Amount: amount,
        'Probability (%)': String(probability),
        'Close date': close,
      },
    })
    result.deal = deal.id
  }
  await app.mutate(lead.id, {
    version: c.version,
    to: 'Closed',
    note: 'Converted to ' + account.id + (result.deal ? ' and ' + result.deal : ''),
  })
  await q('INSERT INTO galactique_conversions VALUES($1,$2,$3,$4)', [
    lead.id,
    signature,
    result.at,
    JSON.stringify(result),
  ])
  return result
}

export async function forecast(app: Platform, period: string): Promise<Forecast> {
  const rows = await app.q<{ doc: Item }>(
    "SELECT doc FROM galactique_records WHERE entity='opportunity' AND lifecycle<>'Canceled' ORDER BY id LIMIT 10001",
  )
  check(rows.length <= 10000, 'Forecast exceeds 10,000 opportunities. Narrow the source portfolio.')
  const deals: Forecast['deals'] = [],
    omissions: Forecast['omissions'] = []
  let open = 0n,
    weighted = 0n,
    won = 0n,
    lost = 0n
  for (const { doc: r } of rows) {
    if (!app.readable(r)) continue
    const { id, title, state, owner, version } = r
    const { Amount: amount, 'Close date': close, 'Probability (%)': probability } = r.fields
    if (!z.iso.date().safeParse(close).success) {
      omissions.push({ id, title, reason: 'Close date missing or invalid' })
      continue
    }
    if (!close.startsWith(period)) continue
    if (!amountString.safeParse(amount).success) {
      omissions.push({ id, title, reason: 'Use a nonnegative amount with at most two decimals' })
      continue
    }
    const value = cents(amount)
    let expected = 0n
    if (state === 'Won') won += value
    else if (state === 'Lost') lost += value
    else {
      if (!/^\d{1,3}$/.test(probability) || Number(probability) > 100) {
        omissions.push({ id, title, reason: 'Use a whole probability from 0 to 100' })
        continue
      }
      open += value
      expected = (value * BigInt(probability) + 50n) / 100n
      weighted += expected
    }
    deals.push({
      id,
      title,
      state,
      owner,
      version,
      close,
      amount,
      probability: probability || '',
      weighted: String(expected),
    })
  }
  const quotas = await app.q<Forecast['quotas'][number]>(
    'SELECT DISTINCT ON (seller) seller,amount,revision,actor,at_ms::float8 AS at FROM galactique_quotas WHERE period=$1 ORDER BY seller,revision DESC',
    [period],
  )
  return {
    quotas,
    month: period,
    deals,
    omissions,
    open: String(open),
    weighted: String(weighted),
    won: String(won),
    lost: String(lost),
  }
}
