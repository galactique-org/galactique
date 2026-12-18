import { useState } from 'react'
import {
  ArrowRight,
  CalendarDays,
  ClipboardList,
  Headphones,
  MapPin,
  Package,
  Plus,
  Truck,
  Users,
  ChevronRight,
  Clock3,
} from 'lucide-react'
import { Agent } from './agent'
import { useApp, elapsed, Filter, State, Empty } from './common'
import { useRows } from './data'
import { duties, dutyModels, externalLabels, participantActions, actions } from '../shared/participation'
import { mayWork } from '../shared/model'
import { money } from '../shared/logic'
import { amount } from '../shared/business'
import type { Person, Item } from '../shared/model'
import type { Duty } from '../shared/participation'

export function roleName(user: Person) {
  if (user.external?.purchasing && user.external.kind === 'contact')
    return 'Contact and authorized buyer'
  if (user.external)
    return {
      contact: 'Customer contact',
      customer_admin: 'Account administrator',
      supplier: 'Supplier representative',
      consumer: 'Consumer',
    }[user.external.kind]
  if (user.delegations?.length && user.role === 'employee') return 'Delegate'
  if (user.duties) return user.duties.map((d) => duties[d][0]).join(' · ')
  return user.role
}
type Criteria = Record<string, string>
type Section = [string, Criteria]
function sections(duty: Duty | undefined, user: Person): Section[] {
  if (user.external?.kind === 'supplier')
    return [
      ['Purchase orders', { table: 'purchase' }],
      ['Ready to invoice', { table: 'purchase', state: 'Received', outstanding: 'invoice' }],
      ['Invoices', { table: 'invoice' }],
      ['My company', { table: 'supplier' }],
      ['Profile changes', { table: 'supplier_update' }],
    ]
  if (user.external)
    return [
      ['Open cases', { table: 'case', status: 'open' }],
      ['Waiting for you', { table: 'case', state: 'Awaiting customer' }],
      ['Proposed solutions', { table: 'case', state: 'Solution proposed' }],
      ['Closed', { table: 'case', status: 'closed' }],
      ...(user.external.purchasing
        ? ([
            ['Quotes', { table: 'quote' }],
            ['Orders', { table: 'order' }],
          ] as Section[])
        : []),
    ]
  if (duty === 'technician' || duty === 'dispatcher') {
    const filter: Criteria = duty === 'technician' ? { owner: user.name } : {}
    return [
      ...(duty === 'dispatcher'
        ? [['To dispatch', { table: 'visit', state: 'Pending' }] as Section]
        : []),
      ['Assigned', { ...filter, table: 'visit', state: 'Assigned' }],
      ['Traveling', { ...filter, table: 'visit', state: 'Traveling' }],
      ['On site', { ...filter, table: 'visit', state: 'On site' }],
      ['Completed', { ...filter, table: 'visit', state: 'Completed' }],
    ]
  }
  if (duty === 'customer_support')
    return [
      ['New cases', { table: 'case', state: 'New' }],
      ['Open', { table: 'case', state: 'Open' }],
      ['Waiting for customer', { table: 'case', state: 'Awaiting customer' }],
      ['Proposed solutions', { table: 'case', state: 'Solution proposed' }],
      ['Closed', { table: 'case', status: 'closed' }],
    ]
  if (duty === 'sales')
    return [
      ['Opportunities', { table: 'opportunity', status: 'open', sort: 'Close date', asc: '1' }],
      ['Quotes', { table: 'quote' }],
      ['Awaiting buyer', { table: 'quote', state: 'Sent' }],
      ['Accepted', { table: 'quote', state: 'Accepted' }],
      ['Orders', { table: 'order' }],
      ['Accounts', { table: 'account' }],
    ]
  if (duty === 'payables')
    return ['Received', 'Matching', 'Review', 'Paid'].map((state) => [
      state,
      { table: 'invoice', state },
    ])
  if (duty === 'buyer')
    return [
      ...['Draft', 'Review', 'Ordered', 'Received', 'Closed'].map((state): Section => [
        state,
        { table: 'purchase', state },
      ]),
      ['Profile changes', { table: 'supplier_update' }],
    ]
  if (duty === 'people_ops')
    return [
      ['HR cases', { table: 'hr_case', status: 'open' }],
      ['Employee journeys', { table: 'journey', status: 'open' }],
      ['HR tasks', { table: 'hr_task', status: 'open' }],
      ['Safety reports', { table: 'safety', status: 'open' }],
    ]
  if (duty === 'workplace')
    return [
      ['Service requests', { table: 'workplace', status: 'open' }],
      ['Bookings', { table: 'reservation', state: 'Booked' }],
      ['Checked in', { table: 'reservation', state: 'Checked in' }],
    ]
  if (duty === 'operations')
    return [
      ['Disruptions', { table: 'outage', status: 'open' }],
      ['Active services', { table: 'service', state: 'Active' }],
      ['On call', { table: 'rotation', status: 'open' }],
      ['Cloud costs', { table: 'cloud', status: 'open' }],
    ]
  if (duty === 'assets')
    return [
      ['Hardware', { table: 'asset', status: 'open' }],
      ['Licenses', { table: 'license', state: 'Active' }],
      ['Equipment', { table: 'equipment', status: 'open' }],
      ['Stockrooms', { table: 'stock', status: 'open' }],
    ]
  if (duty === 'compliance')
    return [
      ['Continuity plans', { table: 'continuity', status: 'open' }],
      ['Open risks', { table: 'risk', status: 'open' }],
      ['Remediation', { table: 'issue', status: 'open' }],
      ['Controls', { table: 'control', status: 'open' }],
      ['Audits', { table: 'audit', status: 'open' }],
    ]
  if (duty === 'sustainability')
    return [
      ['Drafts', { table: 'energy', state: 'Draft' }],
      ['Awaiting verification', { table: 'energy', state: 'Review' }],
      ['Verified', { table: 'energy', state: 'Verified' }],
    ]
  if (duty === 'portfolio')
    return [
      ['Demands', { table: 'demand', status: 'open' }],
      ['Active goals', { table: 'goal', state: 'Active' }],
      ['Projects', { table: 'project', status: 'open' }],
      ['Applications', { table: 'application', state: 'Active' }],
    ]
  const models = duty ? dutyModels(duty).join(',') : ''
  return [
    ['Open work', { models, status: 'open' }],
    ['Assigned to me', { models, owner: user.name, status: 'open' }],
    ['Unassigned', { models, owner: '-', status: 'open' }],
    ['Completed', { models, status: 'closed' }],
  ]
}
function Counter({
  section,
  active,
  select,
}: {
  section: Section
  active: boolean
  select: () => void
}) {
  const count = useRows({ ...section[1], limit: '1' })
  return (
    <button aria-pressed={active} onClick={select}>
      {section[0]} <b>{count?.total ?? '…'}</b>
    </button>
  )
}
const intros: Partial<Record<Duty, string>> = {
  sales: 'Review deals by close date, follow up with buyers and convert accepted quotes into orders.',
  operations: 'Resolve outages and check service availability and on-call coverage.',
  assets: 'Track assigned equipment, software entitlement and stock levels.',
  compliance: 'Check recovery plans, review controls and follow up on risks.',
  sustainability: 'Record site energy use and verify emissions before reporting.',
  portfolio: 'Review business applications, assess demand and fund projects against goals.',
  technician: 'Your assigned visits, travel and time entries',
  dispatcher: 'Schedule field visits and assign technicians.',
  customer_support: 'Support account contacts and individual customers.',
  payables: 'Match incoming invoices with received orders.',
  buyer: 'Track approvals, supplier confirmations and receipts.',
  people_ops: 'Handle confidential cases and employee transitions.',
  workplace: 'Manage workplace requests and space reservations.',
}
function summary(r: Item) {
  const f = r.fields
  if (r.table === 'outage')
    return [f.Service, f.Start?.replace('T', ' '), f.Cause].filter(Boolean).join(' · ')
  if (r.table === 'application')
    return [
      f.Disposition,
      f['Business owner'],
      f['Annual cost'] && money(+f['Annual cost']) + ' annually',
    ]
      .filter(Boolean)
      .join(' · ')
  if (r.table === 'asset')
    return [f.Model, f['Assigned to'], f['Warranty end'] && 'Warranty to ' + f['Warranty end']]
      .filter(Boolean)
      .join(' · ')
  if (r.table === 'opportunity') {
    const date = f['Close date']
    const today = new Intl.DateTimeFormat('en-CA').format(new Date())
    return [
      date
        ? (date < today ? 'Past target · ' : date === today ? 'Closing today · ' : 'Closes ') + date
        : 'No close date',
      f.Account,
      f.Amount && money(Number(f.Amount)),
      f['Probability (%)'] && f['Probability (%)'] + '% likely',
    ]
      .filter(Boolean)
      .join(' · ')
  }
  if (r.table === 'demand')
    return [
      f.Budget && money(+f.Budget) + ' budget',
      f.Benefit && money(+f.Benefit) + ' expected benefit',
    ]
      .filter(Boolean)
      .join(' · ')
  if (r.table === 'energy')
    return [f.Site, f['Reporting period'], f['Emissions (tCO2e)'] && f['Emissions (tCO2e)'] + ' tCO2e']
      .filter(Boolean)
      .join(' · ')
  if (r.table === 'continuity')
    return [
      f.Service,
      f['Recovery time (hours)'] && 'Recover within ' + f['Recovery time (hours)'] + ' h',
      f['Last exercise'] && 'Exercised ' + f['Last exercise'],
    ]
      .filter(Boolean)
      .join(' · ')
  if (r.table === 'visit')
    return [f.Location, f.Start?.replace('T', ' '), r.owner].filter(Boolean).join(' · ')
  if (['supplier', 'supplier_update'].includes(r.table))
    return [f.Contact, f.Email, f.Country].filter(Boolean).join(' · ')
  if (r.table === 'purchase')
    return [
      f.Product,
      f.Quantity && f.Quantity + ' units',
      money(amount(r)),
      r.acknowledged ? 'Confirmed by supplier' : '',
      r.invoice,
    ]
      .filter(Boolean)
      .join(' · ')
  if (r.table === 'quote' || r.table === 'order')
    return [
      f.Product,
      money(r.table === 'quote' ? amount(r) : Number(f.Amount)),
      f.Expires && 'Expires ' + f.Expires,
      f['Delivery date'] && 'Delivery ' + f['Delivery date'],
    ]
      .filter(Boolean)
      .join(' · ')
  if (r.table === 'invoice')
    return [f['Purchase order'], money(Number(f.Amount || 0))].filter(Boolean).join(' · ')
  if (r.table === 'hr_case')
    return [f.Service, 'Opened for ' + r.requester, f.Employee && 'About ' + f.Employee]
      .filter(Boolean)
      .join(' · ')
  if (r.table === 'case')
    return [f.Product, f.Contact || r.requester, f.Channel].filter(Boolean).join(' · ')
  return r.owner || r.group
}
export function ProductHome({ duty, section }: { duty?: Duty; section?: string }) {
  const { user, show, create, byKey } = useApp()
  const outside = user.external,
    supplier = outside?.kind === 'supplier'
  const title = outside ? externalLabels[outside.kind] : duty ? duties[duty][0] : 'My work'
  const about = outside?.purchasing
    ? 'Track your cases, review quotes and follow orders.'
    : outside
      ? {
          consumer: 'Follow your support requests and review solutions.',
          contact: 'Open and track your own support cases.',
          customer_admin: 'Review support cases across your account.',
          supplier: 'Confirm orders, submit invoices and check payment status.',
        }[outside.kind]
      : duty
        ? intros[duty] || 'Review open work and follow up with your team.'
        : ''
  const Icon = supplier
    ? Package
    : outside
      ? Headphones
      : duty === 'dispatcher'
        ? Truck
        : duty === 'technician'
          ? MapPin
          : duty === 'people_ops'
            ? Users
            : duty === 'workplace'
              ? CalendarDays
              : ClipboardList
  const tabs = sections(duty, user)
  const [chosen, choose] = useState(section === 'invoices' ? 2 : 0)
  const index = Math.min(chosen, tabs.length - 1)
  const [q, set] = useState(''),
    [offset, turn] = useState(0)
  const active = tabs[index]
  const page = useRows({ ...active[1], q, limit: '12', offset: String(offset) }, q ? 160 : 0)
  const key = outside
    ? supplier
      ? 'supplier_update'
      : 'case'
    : duty === 'dispatcher'
      ? 'visit'
      : duty === 'technician'
        ? null
        : active[1].table
  const theme = supplier
    ? 'amber'
    : duty === 'dispatcher' || duty === 'technician'
      ? 'ocean'
      : outside
        ? 'sky'
        : duty === 'people_ops'
          ? 'iris'
          : 'sky'
  return (
    <div className={'productHome ' + theme}>
      <section className="productHead">
        <div className="productMark">
          <Icon size={24} />
        </div>
        <div>
          <small>
            {user.group} · {outside ? roleName(user) : user.name}
          </small>
          <h1>{title}</h1>
          <p>{about}</p>
        </div>
        {key && (outside || (byKey[key] && mayWork(byKey[key], user))) && (
          <button className="btn primary" onClick={() => create(key)}>
            <Plus />
            {key === 'supplier_update'
              ? 'Request profile change'
              : key === 'case'
                ? 'Open a case'
                : key === 'visit'
                  ? 'Schedule visit'
                  : 'Create'}
          </button>
        )}
      </section>
      <Agent mini duty={duty} />
      <section className="card productQueue">
        <div className="productTabs">
          {tabs.map((tab, i) => (
            <Counter
              key={tab[0]}
              section={tab}
              active={index === i}
              select={() => {
                turn(0)
                set('')
                choose(i)
              }}
            />
          ))}
        </div>
        <div className="appLine">
          <h2>{active[0]}</h2>
          <Filter
            value={q}
            change={(v) => {
              set(v)
              turn(0)
            }}
            hint="Search by title or ID…"
          />
        </div>
        {page?.rows.map((r) => {
          const action = participantActions(r, user)[0]
          return (
            <button key={r.id} className="productItem" onClick={() => show(r)}>
              <div className="recordLead">
                <small>{r.id}</small>
                <b>{r.title}</b>
                <p>{summary(r)}</p>
              </div>
              <div className="caseState">
                <State r={r} />
                <small className="row">
                  <Clock3 size={12} />
                  {elapsed(r.updated)}
                </small>
              </div>
              <span className="nextAction">
                {action ? actions[action] : 'View details'}
                <ChevronRight size={15} />
              </span>
            </button>
          )
        })}
        {!page ? (
          <p className="pad">Loading…</p>
        ) : (
          !page.rows.length && <Empty>{q ? 'No matching records.' : 'No records in this queue.'}</Empty>
        )}
        {page && (page.total > 12 || offset > 0) && (
          <div className="productFoot">
            <button disabled={!offset} onClick={() => turn(offset - 12)}>
              Previous
            </button>
            <span>
              {offset + 1}–{offset + page.rows.length} of {page.total}
            </span>
            <button disabled={offset + 12 >= page.total} onClick={() => turn(offset + 12)}>
              Next <ArrowRight size={13} />
            </button>
          </div>
        )}
      </section>
    </div>
  )
}
