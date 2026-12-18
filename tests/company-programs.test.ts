import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setup, alex, ada, jordan, zoe, maya, sam, other } from './company-fixture.ts'
test('Campaign branches, holds out and stops after CRM conversion with exact attribution to distinct touches', async (t) => {
  const { desk, call } = await setup(t)
  const d = desk('campaigns')
  await d.action(jordan, 'start', { title: 'Launch', interval: '2' })
  const enroll = async (company: string) => {
    let l = await call(jordan, 'records/lead', {
      title: company,
      fields: { Company: company, Email: company + '@example.org', Contact: company },
    })
    await d.action(jordan, 'enroll', { lead: l.id })
    for (const to of ['Contacted', 'Qualified'])
      l = await call(jordan, 'records/' + l.id, { version: l.version, to }, 'PATCH')
    return l
  }
  const lead = await enroll('North'),
    control = await enroll('South')
  const touch = (id: string, name: string, response = 'No response') =>
    d.action(jordan, 'touch', { lead: id, name, response })
  await assert.rejects(touch(control.id, 'MAIL'), /current option/)
  await touch(lead.id, 'REACH')
  assert.equal((await d.read(jordan)).rows[0].tag, 'Nurture')
  await touch(lead.id, 'MAIL', 'Interested')
  assert.equal((await d.read(jordan)).rows[0].tag, 'Sales follow-up')
  for (const l of [lead, control])
    await call(jordan, 'revenue', {
      action: 'convert',
      id: l.id,
      version: l.version,
      deal: { title: 'Service', amount: '100.01', probability: 75, close: '2027-05-01' },
    })
  const view = await d.read(jordan)
  assert.equal(view.facts.Influenced, '$100.01')
  assert.equal(view.facts['Holdout pipeline'], '$100.01')
  assert.deepEqual(
    view.rows.slice(0, 2).map((r) => r.tag),
    ['$50.01', '$50.00'],
  )
  await assert.rejects(touch(lead.id, 'MAIL'), /unavailable/)
})
test('Material shortage rolls back stock and output reservations. Quarantine traces consumed lots including scrap', async (t) => {
  const { desk } = await setup(t)
  const d = desk('production')
  await d.action(alex, 'start', { title: 'Table', operator: ada, target: '4' })
  for (const part of ['TOP', 'LEGS'])
    await d.action(alex, 'part', { part, per: part === 'TOP' ? '1' : '4' })
  await d.action(ada, 'receive', { part: 'TOP', lot: 'OAK', count: '5' })
  await d.action(ada, 'receive', { part: 'LEGS', lot: 'L1', count: '12' })
  const run = (lot: string, good: string, scrap: string) => d.action(ada, 'run', { lot, good, scrap })
  await assert.rejects(run('B1', '3', '1'), /Shortage of LEGS/)
  await run('B1', '2', '1')
  await d.action(ada, 'receive', { part: 'LEGS', lot: 'L2', count: '8' })
  await run('B2', '2', '0')
  assert.equal((await d.read(alex)).status, 'Complete')
  await d.action(ada, 'block', { lot: 'L1', reason: 'Incorrect length' })
  const v = await d.read(alex)
  assert.equal(v.facts.Scrap, 1)
  assert.equal(v.facts.Quarantined, 2)
  assert.equal(v.rows.filter((r) => r.tag === 'Recall').length, 1)
  assert.match(v.rows.find((r) => r.tag === 'Recall')!.detail, /L1 × 12/)
})
test('Sponsored expense shares enforce eligibility, combined bounds and amended budget through cash closeout', async (t) => {
  const { desk, account, book, hire, call, decide } = await setup(t)
  await book()
  const { id: worker } = await hire()
  await call(alex, 'expenses', { action: 'enroll', book: 'WEST', worker })
  const customer = (await account()).id
  const id = crypto.randomUUID()
  await call(sam, 'expenses', {
    action: 'submit',
    id,
    book: 'WEST',
    version: 0,
    receipt: { date: '2027-04-01', merchant: 'Metro', total: '105', converted: '105', unit: 'USD' },
    personal: '5',
    purpose: 'Travel',
    bytes: btoa('Travel receipt'),
  })
  await call(maya, 'expenses', { action: 'review', id, version: 1, approve: true, reason: 'Approved' })
  await call(alex, 'expenses', { action: 'post', id, version: 2, proof: 'RP-1' })
  await decide()
  const grant = async (code: string, purpose = 'Travel') => {
    const d = desk('grants', code)
    await d.action(alex, 'start', {
      customer,
      purpose,
      start: '2027-04-01',
      end: '2027-06-30',
      book: 'WEST',
      budget: '50',
    })
    return d
  }
  const one = await grant('A'),
    two = await grant('B'),
    wrong = await grant('C', 'Books')
  await assert.rejects(wrong.action(alex, 'split', { id, amount: '40' }), /ineligible/)
  await one.action(alex, 'split', { id, amount: '40' })
  await assert.rejects(two.action(alex, 'split', { id, amount: '60' }), /budget/)
  await two.action(alex, 'amend', { amount: '20', reason: 'Sponsor approved' })
  await two.action(zoe, 'review', { decision: 'Approved' })
  await assert.rejects(two.action(alex, 'split', { id, amount: '61' }), /Combined/)
  await two.action(alex, 'split', { id, amount: '60' })
  await two.action(alex, 'bill')
  const invoice = (await decide()).id
  await assert.rejects(two.action(zoe, 'close', { proof: 'P1' }), /unavailable/)
  async function bill(reference: string, document: object) {
    await call(alex, 'ledger', {
      book: 'WEST',
      period: '2027-04',
      action: 'bill',
      reference,
      memo: 'Sponsor',
      document,
    })
    return (await decide()).id
  }
  const receipt = await bill('RECEIPT', {
    kind: 'Receipt',
    account: { id: customer, version: (await call(alex, 'records/' + customer)).version },
    amount: '60',
  })
  await bill('CASH', { kind: 'Apply', receipt, allocations: [{ invoice, amount: '60' }] })
  await two.action(zoe, 'close', { proof: 'P1' })
  assert.equal((await two.read(alex)).status, 'Closed')
})
test('Applicants see private materials. Deferral promotes the next complete reviewed application without oversubscription', async (t) => {
  const { desk } = await setup(t)
  const d = desk('admissions')
  await d.action(alex, 'start', { title: 'Fall', places: '1', requirement: 'Portfolio' })
  for (const who of [sam, ada]) {
    await d.action(who, 'apply')
    await assert.rejects(d.action(who, 'apply'), /unavailable/)
    await assert.rejects(d.action(alex, 'review'), /unavailable/)
    await d.action(who, 'material', { reference: who === sam ? 'PRIVATE' : 'SAMPLE' })
    await d.action(alex, 'review', { account: who, result: 'Eligible', reason: 'Complete' })
  }
  assert.doesNotMatch(JSON.stringify(await d.read(ada)), /PRIVATE|Sam Taylor/)
  assert.equal((await d.read(ada)).status, 'Waitlisted')
  await d.action(sam, 'reply', { result: 'Deferred' })
  await assert.rejects(d.action(sam, 'reply', { result: 'Accepted' }), /unavailable/)
  await d.action(ada, 'reply', { result: 'Accepted' })
  assert.equal((await d.read(alex)).facts.Accepted, 1)
})
test('Administrative assignment waits for consent, drops former access immediately and retains receipt history', async (t) => {
  const { desk } = await setup(t)
  const d = desk('handoff')
  await d.action(alex, 'start', { subject: sam, next: ada, scope: 'Return call' })
  await assert.rejects(d.read(ada), /unavailable/)
  await d.action(sam, 'consent', { proof: 'A1' })
  await d.action(ada, 'receive', { proof: 'FIRST' })
  await d.action(ada, 'transfer', { next: maya })
  await assert.rejects(d.read(maya), /unavailable/)
  await d.action(sam, 'consent', { proof: 'A2' })
  await assert.rejects(d.read(ada), /unavailable/)
  assert.doesNotMatch(JSON.stringify(await d.read(maya)), /FIRST|Ada Young/)
  await d.action(maya, 'receive', { proof: 'SECOND' })
  await d.action(sam, 'revoke', { proof: 'END' })
  await assert.rejects(d.read(maya), /unavailable/)
  await assert.rejects(d.read(other), /unavailable/)
  assert.match(JSON.stringify(await d.read(sam)), /FIRST.*SECOND/)
})
