import { z } from 'zod'
import { subjectsFor, subjects } from '../shared/reviews.ts'
import { day, mayWork } from '../shared/model.ts'
import type { Item } from '../shared/model.ts'
import type { Subject } from '../shared/reviews.ts'
import { money } from '../shared/logic.ts'
import { check, Platform } from './platform.ts'
import { ReadModel } from './read.ts'

type Entry = Pick<Item, 'id' | 'version' | 'title' | 'state'> & {
  detail: string
  alert: boolean
  candidate: boolean
}
const count = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 3 })
const present = (value: string) =>
  !!value?.trim() && Number.isFinite(Number(value)) && Number(value) >= 0
const amount = (value: string) =>
  present(value) && /^\d+(\.\d{1,2})?$/.test(value) && Number(value) <= 1e11
const cents = (value: string) => Math.round(Number(value) * 100)
export async function review(app: Platform, subject: string, params: URLSearchParams, now = Date.now()) {
  const table = subject as Subject
  check(subjectsFor(app.user, app.schemas).includes(table), 'Report is unavailable', 403)
  const year = z.coerce
    .number()
    .int()
    .min(2000)
    .max(2200)
    .parse(params.get('year') || new Date(now).getUTCFullYear())
  const query = new URLSearchParams({ table, limit: '250', q: params.get('q') || '' })
  if (table === 'energy') {
    query.set('state', 'Verified')
    query.set('approval', 'Approved')
  } else if (table === 'application' || table === 'license') query.set('state', 'Active')
  else query.set('status', 'open')
  const { rows, total, next } = await new ReadModel(app).page(query)
  const entries: Entry[] = []
  const totals: Record<string, string> = {}
  let excluded = 0
  const add = (r: Item, detail: string, alert = false, candidate = false) =>
    entries.push({
      id: r.id,
      title: r.title,
      version: r.version,
      state: r.state,
      alert,
      detail,
      candidate,
    })
  const omit = (r: Item, why: string) => {
    excluded++
    add(r, why, true)
  }
  const today = Math.floor(now / day) * day
  if (table === 'asset') {
    let expired = 0,
      soon = 0
    for (const r of rows) {
      const date = r.fields['Warranty end']
      const days = (Date.parse(date) - today) / day
      if (!Number.isInteger(days)) {
        omit(r, 'Check warranty date')
        continue
      }
      if (days < 0) expired++
      else if (days <= 60) soon++
      add(
        r,
        date + ' · ' + (days < 0 ? 'Expired' : days === 0 ? 'Expires today' : days + ' days left'),
        days <= 60,
      )
    }
    totals.Expired = String(expired)
    totals['Due within 60 days'] = String(soon)
  } else if (table === 'license') {
    let shortage = 0,
      free = 0,
      renew = 0
    for (const r of rows) {
      const seats = r.fields['Purchased seats'],
        assigned = r.fields['Assigned seats']
      if (![seats, assigned].every((s) => present(s) && Number.isSafeInteger(+s) && +s <= 1e9)) {
        omit(r, 'Check seat counts')
        continue
      }
      const left = Number(seats) - Number(assigned)
      const due = r.fields.Renews,
        soon = !!due && Date.parse(due) <= today + 60 * day
      if (soon) renew++
      shortage += Math.max(0, -left)
      free += Math.max(0, left)
      add(
        r,
        (left < 0 ? -left + ' seats short' : left + ' seats available') +
          (due ? ' · Renewal ' + due : ' · No renewal date'),
        left < 0 || soon,
      )
    }
    totals['Seats short'] = String(shortage)
    totals['Unused seats'] = String(free)
    totals['Renewal due or past'] = String(renew)
  } else if (table === 'cloud') {
    let budget = 0,
      spend = 0,
      over = 0
    for (const r of rows) {
      const { Budget, Spend, Period } = r.fields
      if (!amount(Budget) || !amount(Spend)) {
        omit(r, 'Check spend and budget')
        continue
      }
      const gap = cents(Budget) - cents(Spend)
      budget += cents(Budget)
      spend += cents(Spend)
      over += Math.max(-gap, 0)
      add(
        r,
        (Period || 'Undated') +
          ' · ' +
          money(Math.abs(gap) / 100) +
          (gap < 0 ? ' over budget' : ' remaining'),
        gap < 0,
      )
    }
    totals.Budget = money(budget / 100)
    totals.Spend = money(spend / 100)
    totals['Sum of overruns'] = money(over / 100)
  } else if (table === 'application') {
    const costs = new Map(['Invest', 'Tolerate', 'Migrate', 'Eliminate'].map((d) => [d, 0]))
    const allowed = mayWork(app.schema('demand'), app.user)
    for (const r of rows) {
      const d = r.fields.Disposition,
        cost = r.fields['Annual cost']
      if (!costs.has(d) || !amount(cost)) {
        omit(r, 'Check disposition and annual cost')
        continue
      }
      costs.set(d, costs.get(d)! + cents(cost))
      const flag = ['Migrate', 'Eliminate'].includes(d)
      add(r, d + ' · ' + money(cents(cost) / 100) + ' annually', flag, flag && allowed)
    }
    for (const [key, cost] of costs) totals[key] = money(cost / 100)
  } else {
    const byDate = new Map<string, Item[]>()
    const series = [
      { sum: 0, energy: 0, n: 0 },
      { sum: 0, energy: 0, n: 0 },
    ]
    for (const r of rows) {
      const site = r.fields.Site?.trim().toLowerCase(),
        date = r.fields['Reporting period']
      if (
        !site ||
        !/^\d{4}-\d\d-\d\d$/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date
      ) {
        omit(r, 'Check site and reporting date')
        continue
      }
      if (![year, year - 1].includes(+date.slice(0, 4))) continue
      const key = site + ' ' + date
      const group = byDate.get(key) || []
      group.push(r)
      byDate.set(key, group)
    }
    for (const group of byDate.values()) {
      if (group.length !== 1) {
        for (const r of group) omit(r, 'Duplicate site and date')
        continue
      }
      const r = group[0],
        date = r.fields['Reporting period'],
        s = series[year - Number(date.slice(0, 4))]
      const energy = r.fields['Energy (kWh)'],
        emission = r.fields['Emissions (tCO2e)']
      if (![energy, emission].every((v) => present(v) && +v <= 1e12)) {
        omit(r, 'Check energy and emissions')
        continue
      }
      s.energy += +energy
      s.sum += +emission
      s.n++
      add(
        r,
        r.fields.Site + ' · ' + date + ' · ' + count(+energy) + ' kWh · ' + count(+emission) + ' tCO2e',
      )
    }
    series.forEach((v, i) => {
      totals[String(year - i) + ' · ' + v.n + ' readings'] = v.n
        ? count(v.sum) + ' tCO2e · ' + count(v.energy) + ' kWh'
        : 'No data'
    })
    const [a, b] = series
    totals['Change in reported emissions'] =
      a.n && b.sum ? count(((a.sum - b.sum) * 100) / b.sum) + '%' : 'No comparison'
  }
  return {
    table,
    title: subjects[table][0],
    total,
    reviewed: rows.length,
    partial: !!next || total > rows.length,
    excluded,
    totals,
    entries: entries.sort((a, b) => Number(b.alert) - Number(a.alert)),
  }
}

export async function rationalize(app: Platform, input: unknown) {
  check(
    ['application', 'demand'].every((k) => mayWork(app.schema(k), app.user)),
    'Application and demand access required',
    403,
  )
  const data = z
    .object({
      id: z.string().min(1).max(64),
      version: z.number().int().positive(),
      budget: z.string().refine(amount, 'Enter a USD budget with at most two decimal places'),
      reason: z.string().trim().min(1).max(1200),
    })
    .strict()
    .parse(input)
  await app.q('SELECT id FROM galactique_records WHERE id=$1 FOR UPDATE', [data.id])
  const r = await app.require(data.id)
  const disposition = r.fields.Disposition
  check(
    r.table === 'application' &&
      r.state === 'Active' &&
      ['Migrate', 'Eliminate'].includes(disposition) &&
      amount(r.fields['Annual cost']),
    'Choose a migration or retirement candidate',
  )
  check(r.version === data.version, 'Application changed. Review it again.', 409)
  check(
    !(
      await app.q(
        "SELECT 1 FROM galactique_records WHERE entity='demand' AND parent_id=$1 AND ended=0 LIMIT 1",
        [r.id],
      )
    ).length,
    'This application already has an open demand',
    409,
  )
  const demand = await app.create('demand', {
    title: (disposition + ' ' + r.title).slice(0, 160),
    parent: r.id,
    fields: {
      Budget: data.budget,
      'Business case':
        data.reason +
        '\nCurrent annual cost ' +
        money(+r.fields['Annual cost']) +
        ' · ' +
        r.id +
        ' v' +
        r.version,
    },
  })
  return { id: demand.id }
}
