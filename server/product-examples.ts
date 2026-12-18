import type { Query } from './tables.ts'
import type { Item } from '../shared/model.ts'
import { hour } from '../shared/model.ts'
import { base } from '../shared/catalog.ts'
import { edges, indexLinks } from './relations.ts'

// Only sample installations have these two stable organizations. Never replace
// an existing record or add samples to a customer installation.
export async function productExamples(q: Query) {
  const account = 'ACC1000005',
    supplier = 'SUP1000008'
  if (
    (
      await q(
        "SELECT id FROM galactique_records WHERE (id=$1 AND doc->>'title'='Northwind Labs') OR (id=$2 AND doc->>'title'='Alpine Electronics')",
        [account, supplier],
      )
    ).length !== 2
  )
    return

  const now = Date.now()
  let index = 0
  async function add(
    table: string,
    title: string,
    state: string,
    requester: string,
    fields: Item['fields'],
    description = '',
    extra: Partial<Item> = {},
  ) {
    const s = base.find((m) => m.key === table)!
    const id = s.prefix + (1007801 + index++)
    const created = now - index * hour
    const row: Item = {
      id,
      table,
      title,
      state,
      requester,
      fields,
      description,
      priority: 3,
      group: s.group,
      owner: '',
      created,
      updated: created,
      version: 1,
      due: created + 72 * hour,
      paused: ['Awaiting customer', 'Awaiting information'].includes(state) ? created : 0,
      ended: 0,
      parent: '',
      related: [],
      approval: '',
      resolution: '',
      openedBy: requester,
      ...extra,
    }
    const json = JSON.stringify(row)
    if (
      !(
        await q(
          'INSERT INTO galactique_records (id,doc) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING id',
          [id, json],
        )
      ).length
    )
      return
    await q('INSERT INTO galactique_versions VALUES ($1,1,$2)', [id, json])
    await indexLinks(q, edges(s, row))
    await q('INSERT INTO galactique_events(record,doc) VALUES ($1,$2)', [
      id,
      JSON.stringify({
        record: id,
        at: created,
        actor: requester,
        kind: 'Created',
        text: 'Created ' + id,
        internal: false,
      }),
    ])
  }
  if (
    (
      await q(
        "INSERT INTO galactique_migrations(id) VALUES ('operations-examples-1') ON CONFLICT DO NOTHING RETURNING id",
      )
    ).length
  ) {
    index = 100
    const date = (h: number) => new Date(now + h * hour).toISOString().slice(0, 16)
    const service = base.find((s) => s.key === 'service')!.prefix + '1007901'
    await add(
      'service',
      'Customer sign-in',
      'Active',
      'Reese Patel',
      { 'Availability target (%)': '99.9', Tier: 'Critical', 'Service owner': 'Reese Patel' },
      '',
      { due: 0 },
    )
    await add(
      'outage',
      'Identity provider disruption',
      'Closed',
      'Reese Patel',
      { Service: service, Start: date(-78), End: date(-77), Cause: 'Timeouts' },
      '',
      { ended: now - 77 * hour, created: now - 78 * hour, updated: now - 77 * hour },
    )
    await add('outage', 'Session renewal delays', 'Investigating', 'Reese Patel', {
      Service: service,
      Start: date(-0.5),
    })
    await add(
      'rotation',
      'Day shift',
      'Active',
      'Reese Patel',
      { Start: date(-2), End: date(7), 'Escalation contact': 'James Wilson' },
      '',
      { owner: 'Reese Patel', group: 'Service Desk' },
    )
    await add(
      'rotation',
      'Evening shift',
      'Scheduled',
      'Reese Patel',
      { Start: date(8), End: date(16), 'Escalation contact': 'Reese Patel' },
      '',
      { owner: 'James Wilson', group: 'Service Desk' },
    )
    await add(
      'incident',
      'Intermittent sign-in failures',
      'New',
      'Sam Taylor',
      { Category: 'Software' },
      '',
      { priority: 2, group: 'Service Desk' },
    )
    await add(
      'continuity',
      'Customer sign-in recovery',
      'Approved',
      'Chris Baker',
      {
        'Recovery time (hours)': '2',
        'Recovery point (hours)': '1',
        'Recovery steps': 'Restore the standby site, verify test accounts and reconcile access.',
        Service: service,
      },
      '',
      { approval: 'Approved' },
    )
    await add(
      'demand',
      'Expand service capacity',
      'Approved',
      'Alexis Grant',
      { Budget: '45000', Benefit: '95000', Score: '88' },
      '',
      { approval: 'Approved' },
    )
    await add(
      'demand',
      'Improve customer onboarding',
      'Approved',
      'Alexis Grant',
      { Budget: '35000', Benefit: '75000', Score: '78' },
      '',
      { approval: 'Approved' },
    )
    await add(
      'demand',
      'Reduce manual reconciliation',
      'Approved',
      'Alexis Grant',
      { Budget: '50000', Benefit: '88000', Score: '90' },
      '',
      { approval: 'Approved' },
    )
    await add('goal', 'Reduce manual work', 'Active', 'Alexis Grant', {
      Target: '30',
      Actual: '12',
      Unit: 'Percent',
    })
    await add(
      'application',
      'Warehouse scheduler',
      'Active',
      'Alexis Grant',
      { 'Business owner': 'Operations', 'Annual cost': '27500', Disposition: 'Migrate' },
      '',
      { due: 0 },
    )
    await add(
      'license',
      'Design suite',
      'Active',
      'Morgan Ellis',
      { 'Purchased seats': '100', 'Assigned seats': '103', Renews: date(240).slice(0, 10) },
      '',
      { due: 0 },
    )
    await add(
      'asset',
      'Engineering workstation',
      'In use',
      'Morgan Ellis',
      { 'Assigned to': 'Sam Taylor', 'Warranty end': date(480).slice(0, 10) },
      '',
      { due: 0 },
    )
    await add('cloud', 'Analytics subscription', 'Reported', 'Reese Patel', {
      Budget: '9000',
      Spend: '9140',
      Period: date(0).slice(0, 10),
    })
    const year = new Date(now).getUTCFullYear()
    for (const n of [0, 1])
      await add(
        'energy',
        'Seattle site · January ' + (year - n),
        'Verified',
        'Casey Wong',
        {
          Site: 'Seattle',
          'Reporting period': year - n + '-01-01',
          'Energy (kWh)': n ? '12500' : '10000',
          'Emissions (tCO2e)': n ? '5' : '4',
        },
        '',
        { approval: 'Approved', ended: now, due: 0 },
      )
    index = 0
  }
  if (
    !(
      await q(
        "INSERT INTO galactique_migrations(id) VALUES ('product-examples-1') ON CONFLICT DO NOTHING RETURNING id",
      )
    ).length
  )
    return
  const contact = 'Cameron Blake'
  const support = { Account: account, Contact: contact, Product: 'Cloud workspace', Channel: 'Portal' }
  await add(
    'case',
    'Workspace invitation has expired',
    'Awaiting customer',
    contact,
    support,
    'Please confirm the email domain for the invitation.',
    { owner: 'Nina Park' },
  )
  await add(
    'case',
    'Missing export from the billing dashboard',
    'Solution proposed',
    contact,
    support,
    'The export was missing from the monthly statement.',
    {
      owner: 'Nina Park',
      resolution: 'We regenerated the export. Open Billing and choose Download statement to verify.',
    },
  )
  await add('case', 'Change the subscription renewal contact', 'New', 'Avery Stone', {
    ...support,
    Contact: 'Avery Stone',
  })
  await add(
    'case',
    'Cannot pair my replacement device',
    'Open',
    'Jules Rivera',
    { Product: 'Home hub', Channel: 'Portal' },
    'My old device is still listed after setup.',
  )
  await add(
    'case',
    'Delivery address needs correction',
    'Solution proposed',
    'Jules Rivera',
    { Product: 'Home hub', Channel: 'Portal' },
    'The package is still in transit.',
    { resolution: 'We updated the delivery instructions with the carrier.' },
  )
  const purchase = {
    Supplier: supplier,
    Quantity: '8',
    'Unit price': '125',
    Product: 'USB-C docking station',
  }
  await add(
    'purchase',
    'Workstation rollout',
    'Ordered',
    'Zoe Brooks',
    purchase,
    'Internal budget reference',
    { approval: 'Approved' },
  )
  await add(
    'purchase',
    'Branch displays',
    'Received',
    'Zoe Brooks',
    { ...purchase, Product: '27-inch display', Quantity: '6', 'Unit price': '320' },
    '',
    { approval: 'Approved', acknowledged: now - 3 * hour },
  )
  const at = (hours: number) => new Date(now + hours * hour).toISOString().slice(0, 16)
  await add(
    'visit',
    'Restore front desk connectivity',
    'Assigned',
    'Daniel Kim',
    { Location: 'West Annex · Level 2', Start: at(2), End: at(3) },
    'Ask for reception on arrival.',
    { owner: 'Kai Martin' },
  )
  await add(
    'visit',
    'Inspect meeting room display',
    'Assigned',
    'Daniel Kim',
    { Location: 'Market Street · Room 4', Start: at(4), End: at(5) },
    '',
    { owner: 'Kai Martin' },
  )
  await add('visit', 'Replace lobby ceiling sensor', 'Pending', 'Daniel Kim', {
    Location: 'Central Campus · Lobby',
    Start: at(6),
    End: at(7),
  })
  await add(
    'hr_case',
    'Review a change to dependent coverage',
    'Awaiting information',
    'Morgan Lee',
    { Employee: 'Sam Taylor', Service: 'Benefits' },
    'Please confirm the effective date with the benefits team.',
    { owner: 'Taylor Singh' },
  )
  await add(
    'quote',
    'Support plan renewal',
    'Sent',
    contact,
    {
      Product: 'Business support',
      Account: account,
      Quantity: '20',
      'Unit price': '125',
      'Discount (%)': '10',
      Expires: at(720).slice(0, 10),
    },
    '',
    { buyer: contact, openedBy: 'Sales', approval: 'Approved' },
  )
}
