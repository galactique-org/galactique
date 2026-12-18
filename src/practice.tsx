import { ArrowRight, Building2, CheckCircle2, Clock3, Landmark, TrendingUp, Users } from 'lucide-react'
import { download, Heading, practice, personaKey, useApp } from './common'
import { useData } from './data'
import type { Workforce } from '../shared/staffing'
import type { Ledger } from '../shared/ledger'
import type { Market } from '../shared/revenue'
import { salesAccess } from '../shared/revenue'
import type { StageRow } from '../shared/staging'
type Links = { month: string; incident?: string; lead?: string; account?: string }
export function Practice() {
  const { user } = useApp()
  const admin = user.role === 'admin'
  const links = useData<Links>(practice && user.role !== 'external' ? 'practice' : '')
  const staff = useData<Workforce>(practice && user.role !== 'external' ? 'staffing' : '')
  const book = useData<Ledger>(
    practice && (admin || user.name === 'Zoe Brooks') ? 'ledger?book=WEST' : '',
  )
  const sales = useData<Market>(practice && salesAccess(user) ? 'revenue' : '')
  const staging = useData<StageRow[]>(practice && admin ? 'staging' : '')
  const home = new URL(location.href)
  home.search = ''
  home.hash = 'overview'
  const company = new URL(home)
  company.search = '?practice=company'
  company.hash = 'practice'
  const move = staff?.moves.find((m) => m.account === 'Jordan Cole' && m.status !== 'Canceled')
  function as(name: string, path: string) {
    if (user.name === name) {
      location.hash = path
      return
    }
    localStorage.setItem(personaKey, name)
    location.hash = path
    location.reload()
  }
  const step = (name: string, path: string, label: string, done?: boolean) => (
    <button disabled={!practice} className="practiceStep" onClick={() => as(name, path)}>
      <span>
        <small>{name}</small>
        <strong>{label}</strong>
      </span>
      {done ? <CheckCircle2 size={18} color="#13856f" /> : <ArrowRight size={18} />}
    </button>
  )
  const approved = (name: string) => move?.approvals.some((a) => a.actor === name)
  return (
    <div className="enterprise stack">
      <Heading title="Practice company" sub="Run a handoff across sales, people, service and finance.">
        {practice ? (
          <a className="btn" href={home.href}>
            Return to main workspace
          </a>
        ) : (
          <a className="btn primary" href={company.href}>
            Open practice company <ArrowRight />
          </a>
        )}
      </Heading>
      <section className="practiceIntro card pad">
        <Building2 size={32} />
        <div>
          <h2>
            {practice
              ? 'Harbor operations · ' + user.name
              : 'A separate workspace with prepared records'}
          </h2>
          <p>
            {practice
              ? 'Choose a step to enter that person’s workspace. Return here from the sidebar to continue. Decisions persist in this browser.'
              : 'Open the practice company to try these steps. The portable app uses a separate local database and a separate demo sign-in. Your main workspace stays intact.'}
          </p>
        </div>
      </section>
      <div className="practiceGrid">
        <section className="card pad stack">
          <div className="chipRow">
            <Users />
            <h2>A seller changes teams</h2>
          </div>
          <p>
            Jordan moves to Operations. Each manager reviews the transfer. Alex applies it and June
            receives the open opportunity. A pending day off follows Jordan’s assignment.
          </p>
          <div>
            {step('Maya Chen', 'staffing/moves', 'Review the outgoing transfer', approved('Maya Chen'))}
            {step('Owen Reed', 'staffing/moves', 'Review the incoming transfer', approved('Owen Reed'))}
            {step(
              'Alex Morgan',
              'staffing/moves',
              'Apply the approved move',
              move?.status === 'Applied',
            )}
            {step('Owen Reed', 'staffing/review', 'Decide the leave request')}
            {step('Jordan Cole', 'staffing', 'Check leave and assignment history')}
          </div>
        </section>
        <section className="card pad stack">
          <div className="chipRow">
            <TrendingUp />
            <h2>A customer expands</h2>
          </div>
          <p>
            Compare the renewal with “Before handoff”. Then convert the warehouse lead into the existing
            Harbor Supply account. Add a deal in the same month to see the forecast change.
          </p>
          <div>
            {step(
              'June Patel',
              'revenue/forecast' + (links ? '?month=' + links.month : ''),
              'Review the forecast',
            )}
            {step(
              'June Patel',
              'revenue',
              'Convert the qualified lead',
              !!sales?.receipts.some((r) => r.lead === links?.lead),
            )}
            {step('June Patel', 'revenue/contacts', 'Check the two contacts')}
          </div>
          {links?.lead && (
            <p className="notice">
              In Agent, try “Convert {links.lead} to {links.account}” to preview a conversion without a
              deal.
            </p>
          )}
        </section>
        <section className="card pad stack">
          <div className="chipRow">
            <Clock3 />
            <h2>A service queue moves</h2>
          </div>
          <p>
            Inspect the verified history and select a comparison copy. Separately, review a working
            incident with weekday service hours. Place it on hold, resume it and resolve it.
          </p>
          <div>
            {step(
              'Alex Morgan',
              'studio/staging',
              'Compare historical incidents',
              !!staging?.some((r) => r.current === r.id),
            )}
            {step('Alex Morgan', 'studio/hours', 'Inspect service hours')}
            {step(
              'James Wilson',
              links?.incident ? 'record/' + links.incident : 'mine',
              'Work the printer incident',
            )}
          </div>
          {links?.incident && (
            <p className="notice">In Agent, try “Explain service clock for {links.incident}”.</p>
          )}
        </section>
        <section className="card pad stack">
          <div className="chipRow">
            <Landmark />
            <h2>A replacement is booked</h2>
          </div>
          <p>
            Inspect AP-101 for the replacement printer. Zoe can post it and close the month. Alex can
            then open the closed period and submit a linked reversal in the next month.
          </p>
          <div>
            {step(
              'Zoe Brooks',
              'ledger',
              'Review the 820.00 USD journal',
              book?.entries.find((e) => e.reference === 'AP-101')?.decision?.approved ||
                !!book?.closes.length,
            )}
            {step('Alex Morgan', 'ledger', 'Inspect the book and prepare a reversal')}
            {step('Zoe Brooks', 'ledger', 'Review the reversal')}
          </div>
          <p className="notice">In Agent, try “Show trial balance for WEST”.</p>
        </section>
        <section className="card pad stack">
          <div className="chipRow">
            <Users />
            <h2>A new colleague joins</h2>
          </div>
          <p>
            Open CX-01 with a $95,000 ceiling. Use today for the interview and start date. Try a revised
            offer and check that only the latest terms can be accepted.
          </p>
          <div>
            {step('Maya Chen', 'staffing/hiring', 'Approve headcount for CX-01')}
            {step('Sam Taylor', 'staffing/hiring', 'Apply for the opening')}
            {step('Maya Chen', 'staffing/hiring', 'Screen Sam and schedule the interview')}
            {step('Taylor Singh', 'staffing/hiring', 'Offer $90,000 to Sam')}
            {step('Sam Taylor', 'staffing/hiring', 'Accept the latest offer')}
            {step('Taylor Singh', 'staffing/hiring', 'Start the hire and open onboarding')}
          </div>
          <p className="notice">In Agent, try “Show my applications” as Sam.</p>
        </section>
        <section className="card pad stack">
          <div className="chipRow">
            <Clock3 />
            <h2>Hours change after approval</h2>
          </div>
          <p>
            Review Jordan’s training as the current manager. Export yesterday’s work month, correct the
            break to 45 minutes, then approve again. The second export should contain −15 minutes.
          </p>
          <div>
            {step(
              move?.status === 'Applied' ? 'Owen Reed' : 'Maya Chen',
              'staffing/time',
              'Review training hours',
            )}
            {step('Taylor Singh', 'staffing/time', 'Export approved minutes')}
            {step('Jordan Cole', 'staffing/time', 'Correct the break')}
          </div>
          <p className="notice">Try “Review time approvals” as the manager.</p>
        </section>
        <section className="card pad stack">
          <div className="chipRow">
            <Landmark />
            <h2>A customer pays in advance</h2>
          </div>
          <p>
            Invoice Harbor Supply for $300 over three months. After posting, record a $300 receipt,
            allocate it, then recognize the first $100. Return to Zoe after each proposal.
          </p>
          <div>
            {step('Alex Morgan', 'ledger?book=WEST&tab=billing', 'Prepare a customer journal')}
            {step('Zoe Brooks', 'ledger?book=WEST', 'Post a customer journal')}
            {step('Zoe Brooks', 'ledger?book=WEST&tab=billing', 'Inspect balances and earnings')}
            {step('Alex Morgan', 'ledger?book=WEST&tab=subscriptions', 'Price a seat change or renewal')}
          </div>
          <p className="notice">In Agent, try “Show receivables for WEST”.</p>
        </section>
        <section className="card pad stack">
          <div className="chipRow">
            <Landmark />
            <h2>A card charge includes personal travel</h2>
          </div>
          <p>
            Save the sample receipt. As Jordan, attach it to RAIL-01 and mark €20 personal. The $111.11
            statement should split into $88.89 for travel and $22.22 due from Jordan.
          </p>
          <div>
            <button
              className="link"
              onClick={() =>
                download(
                  'rail-example.txt',
                  'Harbor Rail · RAIL-01 · Synthetic ticket. Business travel EUR 80. Personal travel EUR 20. Total EUR 100.',
                  'text/plain',
                )
              }
            >
              Download example receipt
            </button>
          </div>
          <div>
            {step('Jordan Cole', 'staffing/expenses', 'Submit the rail receipt')}
            {step(
              move?.status === 'Applied' ? 'Owen Reed' : 'Maya Chen',
              'staffing/expenses',
              'Check the expense split',
            )}
            {step('Alex Morgan', 'staffing/expenses', 'Prepare the card journal')}
            {step('Zoe Brooks', 'ledger?book=WEST', 'Post the rail charge')}
          </div>
        </section>
        <section className="card pad stack">
          <div className="chipRow">
            <Building2 />
            <h2>A component lot is recalled</h2>
          </div>
          <p>
            Receive four clips from CLIP-2. Record five good kits and one scrap in lot RUN-1. Quarantine
            CLIP-1 and trace the impact on available kits.
          </p>
          <div>
            {step('Ada Young', 'company?kind=production&code=DOCK-1', 'Receive missing clips')}
            {step('Alex Morgan', 'company?kind=production&code=DOCK-1', 'Trace affected kits')}
          </div>
          <p className="notice">
            Try “Company receive DOCK-1 CLIP CLIP-2 4” in Agent before recording output.
          </p>
        </section>
        <section className="card pad stack">
          <div className="chipRow">
            <Users />
            <h2>One place and two applicants</h2>
          </div>
          <p>
            Start both applications and submit a portfolio reference for each. Review both as eligible,
            then defer the first offer to release the next.
          </p>
          <div>
            {step('Sam Taylor', 'company?kind=admissions&code=COHORT-1', 'Review Sam’s application')}
            {step('June Patel', 'company?kind=admissions&code=COHORT-1', 'Review June’s application')}
            {step('Alex Morgan', 'company?kind=admissions&code=COHORT-1', 'Allocate the program place')}
          </div>
        </section>
        <section className="card pad stack">
          <div className="chipRow">
            <CheckCircle2 />
            <h2>A participant controls access</h2>
          </div>
          <p>
            Authorize Ada to return a call. Record a receipt, propose a transfer to Maya and authorize it
            as Sam. Ada should lose access.
          </p>
          <div>
            {step('Sam Taylor', 'company?kind=handoff&code=CALL-1', 'Authorize a coordinator')}
            {step('Ada Young', 'company?kind=handoff&code=CALL-1', 'Acknowledge the handoff')}
            {step('Maya Chen', 'company?kind=handoff&code=CALL-1', 'Verify the transfer')}
          </div>
        </section>
      </div>
    </div>
  )
}
