import type { Inbox, Module, Workspace } from '../shared/company.ts'
import type { Person, Item } from '../shared/model.ts'
import { workingMinutes } from '../shared/incident-clock.ts'
import { controllerAccess, displayAmount } from '../shared/ledger.ts'
import type { Book, Ledger } from '../shared/ledger.ts'
import type { PlanStep, Source } from '../shared/agent.ts'
import { balance, leaveDays, utcToday } from '../shared/staffing.ts'
import { block, minutes } from '../shared/timekeeping.ts'
import type { Times } from '../shared/timekeeping.ts'
import type { Hiring } from '../shared/hiring.ts'
import type { Workforce } from '../shared/staffing.ts'
import type { Market, Outlook } from '../shared/revenue.ts'
import { salesAccess, units } from '../shared/revenue.ts'
import type { ExpenseView } from '../shared/expenses.ts'
import type { Handoff } from '../shared/handoff.ts'
import type { StageRow } from '../shared/staging.ts'
import { isExternal } from '../shared/participation.ts'

export const businessIntent = (p: string) =>
  /^(?:(?:show |review |check |explain )?(?:(?:my )?company\b|(?:my )?(?:applications|shifts|time approvals|expenses)|hiring pipeline|(?:my )?leave balance|(?:the |my )?(?:sales )?forecast|(?:incident )?(?:staging|cutover)|(?:my )?transfer approvals|(?:the )?(?:trial balance|receivables|subscriptions)|(?:the )?service clock)|how much leave|request (?:annual )?leave|convert lead|submit time)/i.test(
    p.trim(),
  )
export async function businessReply(
  prompt: string,
  user: Person,
  get: (path: string) => Promise<any>,
  sources: Map<string, Source>,
  tools: string[],
) {
  const p = prompt.trim().replace(/[?.!]$/, '')
  const say = (
    answer: string,
    page?:
      | 'company'
      | 'expenses'
      | 'time'
      | 'hiring'
      | 'leave'
      | 'moves'
      | 'forecast'
      | 'leads'
      | 'staging'
      | 'ledger',
    plan: PlanStep[] = [],
    query = '',
  ) => ({ answer, plan, ...(page ? { handoff: { kind: 'business' as const, page, query } } : {}) })
  if (isExternal(user)) return say('Use an internal workspace account to review these workflows.')
  const company = p.match(/^(?:show |review |check |explain )?(?:my )?company\b\s*(.*)$/i)
  if (company) {
    tools.push('company workflows')
    if (/^(?:work|inbox|decisions)$/i.test(company[1])) {
      const view: Inbox = await get('company/inbox')
      return say(
        view.items.length +
          (view.items.length === 1 ? ' record' : ' records') +
          ' with a review or follow-up in your ' +
          (view.more
            ? 'most recent 40 records. Browse earlier pages in the workspace.'
            : 'current scope. Open the workspace to review each action.'),
        'company',
      )
    }
    const modules: Module[] = await get('company')
    const request = company[1]
    const start = request.match(/^apply ([A-Z0-9_-]{1,48})$/i)
    const receive = request.match(
      /^receive ([A-Z0-9_-]{1,48}) ([A-Z0-9_-]{1,48}) ([A-Z0-9_-]{1,48}) (\d{1,7})$/i,
    )
    const name = start ? 'admissions' : receive ? 'production' : request.toLowerCase()
    const module = modules.find((m) => m.key === name || m.title.toLowerCase() === name)
    if (!module)
      return say(
        'Choose a workflow to review. Try “Review company production” or “Review company pay”. Available workflows include ' +
          modules.map((m) => m.title).join(', ') +
          '.',
        'company',
      )
    const kind = module.key,
      code = (start || receive)?.[1].toUpperCase()
    const query = new URLSearchParams({ kind, ...(code ? { code } : {}) }).toString()
    const view: Workspace = await get('company?' + query)
    if (code) {
      const action = receive ? 'receive' : 'apply'
      const d = view.detail
      if (!d?.actions.some((a) => a.id === action))
        return say(
          'This action is unavailable. Check your role and current workflow step.',
          'company',
          [],
          query,
        )
      const values = receive
        ? { part: receive[2].toUpperCase(), lot: receive[3].toUpperCase(), count: receive[4] }
        : {}
      const data = { kind, code, action, version: d.version, token: crypto.randomUUID(), values }
      return say(
        receive
          ? 'Review receipt of ' +
              values.count +
              ' units of ' +
              values.part +
              ' from lot ' +
              values.lot +
              ' for ' +
              code +
              '.'
          : 'Start an application for ' +
              code +
              ' under your own account. You can supply materials afterward.',
        'company',
        [{ action: 'companyStep', target: code, data }],
        query,
      )
    }
    return say(
      module.title +
        ' · ' +
        view.items.length +
        (view.more ? '+' : '') +
        ' visible records. Open the workspace to see your current actions.',
      'company',
      [],
      query,
    )
  }
  if (/^(?:show |review |check |explain )?(?:my )?expenses/i.test(p)) {
    tools.push('expense claims')
    const view: ExpenseView = await get('expenses')
    const own = view.claims.filter((c) => c.account === user.name)
    return say(
      own.length +
        ' of your claims, ' +
        own.filter((c) => c.status === 'Returned').length +
        ' returned for correction. ' +
        view.charges.length +
        ' unmatched card charges. ' +
        view.claims.filter((c) => c.canReview && c.status === 'Submitted').length +
        ' manager decisions and ' +
        view.claims.filter((c) => c.canPost && c.status === 'Approved').length +
        ' journal proposals await you.',
      'expenses',
    )
  }
  if (/^(?:show |review |check |explain )?(?:hiring pipeline|(?:my )?applications)/i.test(p)) {
    tools.push('hiring')
    const { roles }: Hiring = await get('hiring')
    if (/pipeline/i.test(p)) {
      const owned = roles.filter((r) => r.manage)
      const waiting = owned.filter((r) => r.status === 'Proposed' && r.manager === user.name).length
      return say(
        waiting +
          ' headcount requests await your decision. You manage ' +
          owned.filter((r) => r.status === 'Open').length +
          ' open positions and ' +
          owned.filter((r) => r.status === 'Accepted').length +
          ' accepted offers awaiting start.',
        'hiring',
      )
    }
    const mine = roles.flatMap((r) =>
      r.applications
        .filter((a) => a.account === user.name)
        .map(
          (a) =>
            r.code +
            ' · ' +
            r.title +
            ' · ' +
            a.status +
            (a.status === 'Interview' ? ' on ' + a.interview : ''),
        ),
    )
    return say(mine.join('\n') || 'No applications on file. Browse open positions in Hiring.', 'hiring')
  }
  if (/^(?:(?:show |review |check |explain )?(?:my )?(?:shifts|time approvals)|submit time)/i.test(p)) {
    tools.push('shifts and time')
    const t: Times = await get('timekeeping')
    if (/^submit time/i.test(p)) {
      const m = /^submit time (\d{4}-\d\d-\d\d) (\d\d:\d\d) to (\d\d:\d\d) UTC break (\d+) (.+)$/i.exec(
        p,
      )
      const b =
        m &&
        block.safeParse({
          start: m[1] + 'T' + m[2],
          end: m[1] + 'T' + m[3],
          pause: Number(m[4]),
          note: m[5],
        })
      if (!b?.success || minutes(b.data) <= 0)
        return say(
          'Use “Submit time YYYY-MM-DD 09:00 to 17:00 UTC break 30 Client support”. Use Shifts & time for overnight work.',
          'time',
        )
      const staffing: Workforce = await get('staffing')
      const worker = staffing.workers.find((w) => w.id === t.mine)
      if (!worker) return say('You need an active assignment to submit time.', 'time')
      const manager = t.members.find((w) => w.id === worker.id)!.manager
      return say(
        'Send ' +
          minutes(b.data) +
          ' worked minutes on ' +
          m![1] +
          ' to ' +
          manager +
          ' for review. Break excluded.',
        'time',
        [
          {
            action: 'submitTime',
            target: '',
            data: { action: 'submit', expected: worker.version, id: crypto.randomUUID(), block: b.data },
          },
        ],
      )
    }
    if (/approvals/i.test(p)) {
      const queue = t.cards.filter(
        (c) =>
          c.pending &&
          c.account !== user.name &&
          t.members.some((w) => w.id === c.worker && w.manager === user.name),
      )
      return say(
        queue.length +
          ' pending time entries for your review, including ' +
          queue.filter((c) => c.approved).length +
          ' corrections.',
        'time',
      )
    }
    const future = t.shifts.filter(
      (s) => s.worker === t.mine && !s.canceled && Date.parse(s.end + 'Z') > Date.now(),
    )
    const swaps = t.shifts.filter(
      (s) => s.offered === t.mine && !!t.mine && Date.parse(s.start + 'Z') > Date.now(),
    )
    const next = future[0]
    return say(
      future.length +
        ' current or upcoming shifts. ' +
        swaps.length +
        ' coverage requests.' +
        (next
          ? ' Next on the schedule · ' + next.skill + ' · ' + next.start + ' to ' + next.end + ' UTC.'
          : ''),
      'time',
    )
  }
  if (/service clock/i.test(p)) {
    const id = p.match(/\bINC\d+\b/i)?.[0].toUpperCase()
    if (!id) return say('Include an incident number, such as “Explain service clock for INC123”.')
    tools.push('service clock')
    const r: Item = await get('records/' + id)
    sources.set(r.id, { id: r.id, title: r.title, state: r.state })
    const at = r.paused || r.ended || Date.now()
    const minutes = r.timer ? workingMinutes(r.timer.calendar, at, r.due) : (r.due - at) / 60000
    const schedule = r.timer
      ? 'Weekdays ' +
        r.timer.calendar.startHour +
        ' to ' +
        r.timer.calendar.endHour +
        ' in ' +
        r.timer.calendar.zone +
        ', calendar v' +
        r.timer.version +
        '. ' +
        r.timer.holds.length +
        ' pause segments.'
      : 'Continuous service hours.'
    const status = at > r.due ? 'Breached' : r.ended ? 'Met' : r.paused ? 'Paused' : 'Running'
    return say(
      id +
        ' · ' +
        status +
        ' · ' +
        Math.ceil(Math.abs(minutes)) +
        ' service minutes ' +
        (at > r.due ? 'overdue' : 'remaining') +
        '. ' +
        schedule +
        ' ' +
        (r.paused && !r.ended
          ? 'The deadline will be recalculated if work resumes.'
          : 'Deadline ' + new Date(r.due).toISOString() + '.'),
    )
  }
  if (/(?:trial balance|receivables|subscriptions)/i.test(p)) {
    if (!controllerAccess(user)) return say('Book access is required.')
    tools.push('trial balance')
    const books: Book[] = await get('ledger')
    const code = p
      .match(/(?:trial balance|receivables|subscriptions) (?:for )?([a-z0-9_-]+)$/i)?.[1]
      .toUpperCase()
    const book = code ? books.find((b) => b.code === code) : books.length === 1 ? books[0] : undefined
    if (!book)
      return say(
        books.length
          ? 'Include one assigned book code, such as “Show trial balance for ' + books[0].code + '”.'
          : 'No books are assigned to you.',
        'ledger',
      )
    const view: Ledger = await get('ledger?book=' + book.code)
    if (/subscriptions/i.test(p)) {
      const lines = view.receivables.invoices.filter((i) => !!i.plan)
      const eligible = lines
        .filter((i) => !i.plan!.renewed && i.plan!.remaining > 0 && i.plan!.until >= view.current)
        .sort((a, b) => a.plan!.until.localeCompare(b.plan!.until))
      return say(
        book.code +
          ' · ' +
          lines.length +
          ' subscription lines. ' +
          eligible.length +
          ' eligible for renewal.' +
          (eligible.length
            ? ' Next term ' +
              eligible[0].plan!.until +
              ' · ' +
              eligible[0].reference +
              ' · ' +
              eligible[0].plan!.remaining +
              ' seats.'
            : ''),
        'ledger',
        [],
        'book=' + book.code + '&tab=subscriptions',
      )
    }
    if (/receivables/i.test(p)) {
      const s = view.receivables
      const show = (n: string) => displayAmount(n, book.currency)
      return say(
        book.code +
          ' · ' +
          book.currency +
          ' · Month end ' +
          s.asOf +
          '. Open ' +
          show(s.open) +
          ', overdue ' +
          show(s.overdue) +
          ', unapplied cash ' +
          show(s.available) +
          '. Deferred ' +
          show(s.deferred) +
          ', eligible for review ' +
          show(s.ready) +
          '. ' +
          (s.reconciled
            ? 'Customer balances agree with the ledger.'
            : 'Control balances differ. Review the journals before closing.'),
        'ledger',
        [],
        'book=' + book.code + '&tab=billing',
      )
    }
    const { entries, totals } = view
    const pending = entries.filter((e) => !e.decision).length
    return say(
      book.code +
        ' · ' +
        view.period +
        ' · ' +
        book.currency +
        '. Posted debits ' +
        displayAmount(totals.debit, book.currency) +
        ', credits ' +
        displayAmount(totals.credit, book.currency) +
        '. ' +
        pending +
        ' journals await review. ' +
        (pending
          ? 'Resolve these before closing.'
          : 'Check the account balances and supporting references before closing.'),
      'ledger',
      [],
      'book=' + book.code,
    )
  }
  if (/cutover/i.test(p)) {
    if (user.role !== 'admin') return say('An administrator can review incident rehearsals.')
    const runs: StageRow[] = await get('staging')
    const latest = runs.find((r) => r.status === 'Verified')
    if (!latest) return say('Start by verifying a synthetic history package.', 'staging')
    tools.push('cutover rehearsal')
    const view: Handoff | null = await get('handoff?run=' + latest.id)
    if (!view) return say('Open the writer rehearsal on the latest verified package.', 'staging')
    const pending = view.head - view.delivered
    return say(
      'Latest verified package · ' +
        latest.source +
        '. Simulated writer ' +
        view.writer +
        ' at epoch ' +
        view.epoch +
        '. ' +
        view.delivered +
        ' of ' +
        view.head +
        ' changes delivered. ' +
        (pending
          ? 'Resume with event ' + (view.delivered + 1) + ' before switching.'
          : view.matched
            ? 'The two copies match.'
            : 'The digests differ. Ask the integration owner to reconcile before switching.') +
        ' Live incident routing is unchanged.',
      'staging',
    )
  }
  if (/staging/i.test(p)) {
    if (user.role !== 'admin') return say('An administrator can review incident rehearsals.')
    tools.push('staging')
    const runs: StageRow[] = await get('staging')
    const latest = runs[0]
    return say(
      latest
        ? 'Latest rehearsal · ' +
            latest.source +
            ' · ' +
            latest.status +
            ' · ' +
            latest.received.length +
            ' of ' +
            latest.expected +
            ' pages. ' +
            (latest.status === 'Blocked'
              ? 'Review the issues and supply a corrected package.'
              : 'Live incidents are unchanged.')
        : 'No incident rehearsals yet. Start with the synthetic package.',
      'staging',
    )
  }
  if (/forecast|^convert lead/i.test(p)) {
    if (!salesAccess(user)) return say('A sales role is required.')
    if (/^convert lead/i.test(p)) {
      const match =
        /^convert (LEAD\d+)(?: (?:to|into) (ACC\d+))?(?: with (?:a )?deal (?:of )?(\d+(?:\.\d{1,2})?) closing (\d{4}-\d{2}-\d{2}) at (\d{1,3})%)?$/i.exec(
          p,
        )
      if (!match)
        return say(
          'Use the lead number. For example, “Convert LEAD123 with deal 2500 closing 2027-05-31 at 40%”.',
          'leads',
        )
      const [, id, company, amount, close, probability] = match
      tools.push('leads')
      const data: Market = await get('revenue')
      const lead = data.leads.find((l) => l.id === id.toUpperCase())
      if (!lead || lead.state !== 'Qualified') return say('Choose an open, qualified lead.', 'leads')
      sources.set(lead.id, { id: lead.id, title: lead.title, state: lead.state })
      const { Company, Email, Contact } = lead.fields
      if (!Company || !Email || !Contact)
        return say('Complete company, contact and email before converting.', 'leads')
      const account = data.accounts.find((a) => a.id === company?.toUpperCase())
      if (company && !account) return say('Select an active account in Sales pipeline.', 'leads')
      if (
        !company &&
        data.accounts.some((a) => a.title.trim().toLowerCase() === Company.trim().toLowerCase())
      )
        return say('An account already matches this company. Select it before converting.', 'leads')
      if (data.contacts.some((c) => c.email === Email.trim().toLowerCase()))
        return say(
          'A contact uses the same email. Review the proposed relationship in Sales pipeline.',
          'leads',
        )
      if (account) sources.set(account.id, { id: account.id, title: account.title, state: 'Active' })
      const conversion = {
        action: 'convert',
        id: lead.id,
        version: lead.version,
        ...(account ? { account: { id: account.id, version: account.version } } : {}),
        ...(amount
          ? { deal: { title: lead.title, amount, close, probability: Number(probability) } }
          : {}),
      }
      return say(
        'Close ' +
          lead.id +
          ', create a contact for ' +
          Contact +
          ' and ' +
          (account ? 'link it to ' + account.title : 'activate a new account for ' + Company) +
          '. ' +
          (amount ? 'Open a linked opportunity for ' + amount + '.' : 'No opportunity will be created.'),
        'leads',
        [{ action: 'convertLead', target: lead.id, data: conversion }],
      )
    }
    const period = p.match(/\b\d{4}-(?:0[1-9]|1[0-2])\b/)?.[0] || utcToday().slice(0, 7)
    tools.push('forecast')
    const { forecast: f }: Outlook = await get('revenue?month=' + period)
    for (const r of f.deals.slice(0, 6)) sources.set(r.id, { id: r.id, state: r.state, title: r.title })
    return say(
      period +
        ' · ' +
        f.deals.length +
        ' opportunities by close date. Open ' +
        units(f.open) +
        ', weighted ' +
        units(f.weighted) +
        ', won ' +
        units(f.won) +
        ', lost ' +
        units(f.lost) +
        '. ' +
        f.omissions.length +
        ' entries are undated or excluded. Review individual deals and save a snapshot in Sales pipeline.',
      'forecast',
      [],
      'month=' + period,
    )
  }
  tools.push('staffing')
  const data: Workforce = await get('staffing')
  if (/transfer approvals/i.test(p)) {
    const waiting = data.moves.filter(
      (m) =>
        m.status === 'Pending' &&
        [m.origin.manager, m.destination.manager].includes(user.name) &&
        !m.approvals.some((a) => a.actor === user.name),
    )
    return say(
      waiting.length +
        ' transfers need your decision. Review effective dates and handoffs before approving.',
      'moves',
    )
  }
  const worker = data.workers.find((w) => w.account === user.name)
  if (!worker)
    return say('You need an active position. Ask People Ops to register your assignment.', 'leave')
  const dates =
    /^request (?:annual )?leave (?:from |on )?(\d{4}-\d{2}-\d{2})(?: (?:to|through) (\d{4}-\d{2}-\d{2}))?$/i.exec(
      p,
    )
  const year = Number((dates?.[1] || data.today).slice(0, 4))
  const grant = data.allowances.find((a) => a.worker === worker.id && a.year === year)
  if (!grant) return say('You have no allowance for ' + year + '. Check with People Ops.', 'leave')
  const { available, approved, reserved } = balance(grant, data.requests)
  const summary =
    year + ' · ' + available + ' days available, ' + reserved + ' pending, ' + approved + ' approved.'
  if (!dates)
    return say(
      summary + ' To request time off, use “Request leave from YYYY-MM-DD to YYYY-MM-DD”.',
      'leave',
    )
  const start = dates[1],
    end = dates[2] || start,
    days = leaveDays(start, end, grant.holidays)
  if (start < data.today || !days || days > available)
    return say(
      summary + ' Choose upcoming working days within your balance and one calendar year.',
      'leave',
    )
  const manager = data.positions.find((p) => p.code === worker.seat)!.manager
  return say(
    'Request ' +
      days +
      ' working days from ' +
      start +
      ' through ' +
      end +
      '. ' +
      manager +
      ' will review it. This reserves ' +
      days +
      ' days, leaving ' +
      (available - days) +
      ' available.',
    'leave',
    [
      {
        action: 'requestLeave',
        target: '',
        data: {
          action: 'request',
          id: crypto.randomUUID(),
          start,
          end,
          expected: { assignment: worker.version, available },
        },
      },
    ],
  )
}
