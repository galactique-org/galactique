import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setup, alex, zoe, maya, sam } from './company-fixture.ts'
const period = '2027-04'
test('Payment inquiry retains instruction identity, rejected payments retry and settlement clears once', async (t) => {
  const { call, desk, book, decide } = await setup(t)
  await book()
  const patch = (r: { id: string; version: number }, to: string) =>
    call(
      alex,
      'records/' + r.id,
      { version: r.version, ...(to === 'Approved' ? { decision: to } : { to }) },
      'PATCH',
    )
  const po = await call(alex, 'records/purchase', {
    title: 'Laptop',
    fields: { Product: 'Laptop', Quantity: '2', 'Unit price': '150' },
  })
  await patch(await patch(await patch(po, 'Review'), 'Approved'), 'Received')
  const item = await call(alex, 'records/invoice', {
    title: 'Laptops',
    fields: { 'Purchase order': po.id, Amount: '300' },
  })
  await patch(await patch(await patch(item, 'Matching'), 'Review'), 'Approved')
  const p = desk('payments')
  await p.action(alex, 'start', { book: 'WEST' })
  await p.action(alex, 'add', { invoice: item.id })
  await assert.rejects(p.action(alex, 'add', { invoice: item.id }), /already used/)
  await p.action(alex, 'seal')
  await assert.rejects(p.action(alex, 'release'), /unavailable/)
  await p.action(zoe, 'release')
  const id = (await p.read(zoe)).rows.at(-1)!.title
  await p.action(zoe, 'timeout')
  await assert.rejects(p.action(zoe, 'release'), /unavailable/)
  await p.action(zoe, 'confirm', { id, result: 'Rejected', amount: '0', proof: 'R1' })
  await p.action(zoe, 'release')
  const success = { id, result: 'Settled', amount: '300', proof: 'S1' }
  await assert.rejects(p.action(zoe, 'confirm', success), /instruction ID/)
  success.id = (await p.read(zoe)).rows.at(-1)!.title
  await p.action(zoe, 'confirm', success)
  await p.action(alex, 'journal')
  await decide('WEST', false)
  await p.action(alex, 'journal')
  await decide()
  assert.equal((await p.read(zoe)).status, 'Reconciled')
  await assert.rejects(p.action(alex, 'journal'), /unavailable/)
})
test('Consolidation translates immutable closes with scale, caps paired eliminations and preserves revisions', async (t) => {
  const { call, desk, book, ledger, decide } = await setup(t)
  const g = desk('group')
  await book()
  await assert.rejects(
    g.action(alex, 'start', { period, book: 'WEST', rate: '1000000' }),
    /Close the entity/,
  )
  await book('EAST', period, 'JPY')
  for (const code of ['WEST', 'EAST']) {
    const amount = code === 'WEST' ? '50' : '10000'
    const [debit, credit] = code === 'WEST' ? ['1100', '4000'] : ['6000', '2000']
    await call(alex, 'ledger', {
      action: 'submit',
      period,
      book: code,
      reference: 'TRANSFER',
      memo: 'Sale',
      lines: [
        { account: debit, amount, side: 'Debit' },
        { account: credit, amount, side: 'Credit' },
      ],
    })
    await decide(code)
    await call(zoe, 'ledger', {
      action: 'close',
      period,
      book: code,
      signature: (await ledger(code)).signature,
    })
  }
  await g.action(alex, 'start', { period, book: 'WEST', rate: '1000000' })
  await g.action(alex, 'entity', { book: 'EAST', rate: '5000' })
  const pair = { debit: 'WEST/1100', credit: 'EAST/2000', amount: '50', proof: 'Transfer' }
  await assert.rejects(g.action(alex, 'pair', { ...pair, amount: '51' }), /remaining/)
  await g.action(alex, 'pair', pair)
  await g.action(alex, 'submit')
  await g.action(zoe, 'approve')
  await assert.rejects(g.action(alex, 'reopen'), /unavailable/)
  const first = (await g.read(zoe)).rows.at(-1)!.detail
  assert.match(first, /receivable \$0.00/)
  await g.action(zoe, 'reopen', { reason: 'Final rate' })
  await g.action(alex, 'entity', { book: 'EAST', rate: '5500' })
  await g.action(alex, 'submit')
  await g.action(zoe, 'approve')
  const view = await g.read(zoe)
  assert.equal(view.facts.Versions, 2)
  assert.ok(view.rows.at(-2)!.detail.startsWith(first))
  assert.match(view.rows.at(-1)!.detail, /payable \$-5.00/)
})
test('Equipment posts cumulative depreciation with residual, center transfer and corrected retirement', async (t) => {
  const { call, desk, book, ledger, decide } = await setup(t)
  await book()
  const asset = await call(alex, 'records/asset', { title: 'Rack', fields: { Cost: '1300' } })
  const a = desk('equipment')
  await a.action(alex, 'start', {
    asset: asset.id,
    book: 'WEST',
    start: '2027-01',
    life: '12',
    salvage: '100',
    center: 'OPS',
  })
  await a.action(alex, 'acquire')
  await decide()
  await a.action(alex, 'transfer', { center: 'IT' })
  await assert.rejects(a.action(alex, 'dispose', { proceeds: '700' }), /unavailable/)
  await a.action(alex, 'depreciate')
  await decide()
  assert.equal((await a.read(zoe)).facts['Carrying value'], '$900.00')
  await a.action(alex, 'dispose', { proceeds: '700' })
  const sale = await decide()
  assert.equal(sale.lines.find((l) => l.account === '6300')?.amount, '200.00')
  await call(alex, 'ledger', {
    action: 'reverse',
    book: 'WEST',
    period,
    reference: 'RET',
    memo: 'Return',
    original: sale.id,
  })
  await decide()
  await a.action(alex, 'dispose', { proceeds: '1000' })
  await decide()
  assert.equal((await a.read(zoe)).status, 'Disposed')
  const totals = (await ledger()).totals.accounts
  assert.equal(totals.find((l) => l.account === '6300')?.balance, '-10000')
  assert.equal(totals.find((l) => l.account === '1500')?.balance, '0')
})
test('Project time correction moves a capped invoice to a credit and reconciles margin, utilization and AR', async (t) => {
  const { call, desk, hire, time, account, book, ledger, decide } = await setup(t)
  await book()
  await hire()
  const id = await time()
  const customer = (await account()).id,
    project = (await call(alex, 'records/project', { title: 'Install' })).id
  const a = desk('projects')
  await a.action(alex, 'start', {
    project,
    customer,
    book: 'WEST',
    capacity: '10',
    cap: '350',
    start: '2027-01',
    cost: '20',
    fee: '40',
  })
  await a.action(alex, 'rate', { start: period, cost: '25', fee: '50' })
  await a.action(alex, 'link', { id })
  await assert.rejects(a.action(alex, 'link', { id }), /already used/)
  await a.action(alex, 'bill')
  await decide()
  assert.equal((await ledger()).receivables.open, '35000')
  await call(sam, 'timekeeping', {
    action: 'correct',
    id,
    version: 2,
    block: { start: '2027-04-06T08:00', end: '2027-04-06T14:00', pause: 0, note: 'Adjustment' },
  })
  assert.match((await a.read(zoe)).status, /Check time/)
  await call(maya, 'timekeeping', {
    action: 'decide',
    id,
    version: 3,
    approve: true,
    reason: 'Verified',
  })
  await a.action(alex, 'bill')
  await decide()
  const view = await a.read(zoe)
  assert.equal(view.facts.Utilization, '60.0%')
  assert.equal(view.facts.Margin, '$150.00')
  assert.equal(view.facts.Open, '$300.00')
  assert.equal((await ledger()).receivables.open, '30000')
})
test('Partial purchase receipts, returns, split invoices, clearing and legacy guards reconcile in one stockroom', async (t) => {
  const { call, desk, book, decide, ledger } = await setup(t)
  await book()
  const patch = (r: { id: string; version: number }, to: string) =>
    call(
      alex,
      'records/' + r.id,
      { version: r.version, ...(to === 'Approved' ? { decision: to } : { to }) },
      'PATCH',
    )
  const stock = await call(alex, 'records/stock', {
    title: 'Dock',
    fields: { Product: 'Carton', 'On hand': '0' },
  })
  const item = await call(alex, 'records/purchase', {
    title: 'Replenish',
    fields: { Product: 'Carton', Quantity: '10', 'Unit price': '5' },
  })
  const po = await patch(await patch(item, 'Review'), 'Approved')
  const record = desk('receiving')
  await record.action(alex, 'start', { book: 'WEST', purchase: po.id, stock: stock.id })
  await assert.rejects(patch(po, 'Received'), /Partial receiving/)
  const token = crypto.randomUUID()
  const delivery = { receipt: 'LOT1', accepted: '6', rejected: '1', reason: 'Broken carton S7' }
  await record.action(alex, 'receive', delivery, 1, token)
  await record.action(alex, 'receive', delivery, 1, token)
  await record.action(alex, 'return', {
    receipt: 'LOT1',
    count: '1',
    proof: 'RET1',
    reason: 'Wrong size',
  })
  assert.equal((await record.read(alex)).facts['Invoice basis'], '$25.00')
  const line = { receipt: 'LOT1', invoice: 'BILL1', amount: '25', count: '5' }
  await assert.rejects(record.action(alex, 'match', { ...line, amount: '30' }), /differs/)
  async function settle(which: string) {
    const invoice = 'BILL' + which
    await record.action(alex, 'match', { ...line, invoice, receipt: 'LOT' + which })
    const bill = await decide()
    const pay = desk('payments', 'PAY' + which)
    await pay.action(alex, 'start', { book: 'WEST' })
    await pay.action(alex, 'matched', { code: record.code, invoice })
    await assert.rejects(pay.action(alex, 'matched', { code: record.code, invoice }), /already used/)
    await assert.rejects(
      call(alex, 'ledger', {
        action: 'reverse',
        book: 'WEST',
        period,
        reference: 'REV',
        memo: 'Wrong',
        original: bill.id,
      }),
      /assigned/,
    )
    await pay.action(alex, 'seal')
    await pay.action(zoe, 'release')
    await pay.action(zoe, 'confirm', {
      id: (await pay.read(zoe)).rows.at(-1)!.title,
      amount: '25',
      proof: 'BANK' + which,
      result: 'Settled',
    })
    await pay.action(alex, 'journal')
    await decide()
  }
  await settle('1')
  assert.equal((await record.read(zoe)).facts.Settled, '$25.00')
  await assert.rejects(record.action(alex, 'close'), /unavailable/)
  await record.action(alex, 'receive', { receipt: 'LOT2', accepted: '5', rejected: '0' })
  await settle('2')
  await record.action(alex, 'close')
  assert.equal((await call(alex, 'records/' + po.id)).state, 'Closed')
  assert.equal((await call(alex, 'records/' + stock.id)).fields['On hand'], '10')
  const accounts = (await ledger()).totals.accounts
  assert.equal(accounts.find((a) => a.account === '2000')?.balance, '0')
  assert.equal(accounts.find((a) => a.account === '1200')?.balance, '5000')
  assert.equal(accounts.find((a) => a.account === '1000')?.balance, '-5000')
  const wrong = await call(alex, 'records/invoice', {
    title: 'Duplicate payment',
    fields: { 'Purchase order': po.id, Amount: '50' },
  })
  await assert.rejects(patch(await patch(wrong, 'Matching'), 'Review'), /Partial receiving/)
})
test('An accepted sales order becomes one subscription with partial cash, seat changes and earnings through close', async (t) => {
  const { call, desk, account, book, decide, ledger } = await setup(t)
  const a = await account()
  await book()
  let quote = await call(alex, 'records/quote', {
    title: 'Service',
    fields: { Account: a.id, Product: 'Basic', Quantity: '10', 'Unit price': '30' },
  })
  for (const to of ['Review', 'Approved', 'Sent', 'Accepted'])
    quote = await call(
      alex,
      'records/' + quote.id,
      { version: quote.version, ...(to === 'Approved' ? { decision: to } : { to }) },
      'PATCH',
    )
  const order = await call(alex, 'records/order', { parent: quote.id, title: 'Signed subscription' })
  const contract = desk('contracts')
  const link = { book: 'WEST', order: order.id }
  await contract.action(alex, 'start', link)
  await assert.rejects(desk('contracts', 'SECOND').action(alex, 'start', link), /already used/)
  await assert.rejects(
    call(
      alex,
      'records/' + order.id,
      { version: order.version, patch: { fields: { Amount: '900' } } },
      'PATCH',
    ),
    /linked/,
  )
  const terms = { agreement: 'SUB-1', start: period, months: '3', due: '2027-04-30' }
  await assert.rejects(contract.action(alex, 'invoice', { ...terms, months: '7' }), /exact monthly/)
  await contract.action(alex, 'invoice', terms)
  await assert.rejects(contract.action(alex, 'invoice', terms), /unavailable/)
  const initial = await decide()
  const invoice = initial.id
  assert.equal(initial.billing?.kind, 'Invoice')
  const customer = { id: a.id, version: a.version }
  async function bill(reference: string, document: object) {
    await call(alex, 'ledger', {
      book: 'WEST',
      period: (await ledger()).current,
      action: 'bill',
      reference,
      memo: 'Service contract',
      document,
    })
    return (await decide()).id
  }
  const receipt = await bill('WIRE', { kind: 'Receipt', account: customer, amount: '80' })
  await bill('CASH', { kind: 'Apply', receipt, allocations: [{ invoice, amount: '80' }] })
  await contract.action(alex, 'earn', { invoice, amount: '100' })
  await decide()
  await call(zoe, 'ledger', {
    book: 'WEST',
    period,
    action: 'close',
    signature: (await ledger()).signature,
  })
  await bill('CREDIT', {
    kind: 'Credit',
    invoice,
    amount: '40',
    reduction: { effective: '2027-05', agreement: 'SUB-2', seats: 2 },
  })
  await bill('EXTRA', {
    kind: 'Invoice',
    account: customer,
    amount: '60',
    due: '2027-05-31',
    start: '2027-05',
    months: 2,
    terms: {
      action: 'Expand',
      previous: invoice,
      seats: 3,
      agreement: 'SUB-3',
      product: 'Basic',
      rate: '10',
    },
  })
  const view = await contract.read(zoe)
  assert.equal(view.facts['Active seats · 2027-05'], 11)
  assert.equal(view.facts.Earned, '$100.00')
  assert.equal(view.facts.Deferred, '$220.00')
  assert.equal(view.facts.Eligible, '$110.00')
  assert.equal(view.facts['Open invoices'], '$240.00')
  assert.equal(view.facts.Paid, '$80.00')
  assert.equal((await ledger()).receivables.reconciled, true)
})
