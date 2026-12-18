import { useState } from 'react'
import { Clock3 } from 'lucide-react'
import { stamp, useApp } from './common'
import { useData } from './data'
import { businessWeek, deadline } from '../shared/incident-clock'
import type { ServicePolicy } from '../shared/incident-clock'

export function ServiceCalendar() {
  const policy = useData<ServicePolicy>('service-calendar')
  return policy ? <Editor key={policy.version} policy={policy} /> : <p>Loading service calendar…</p>
}
function Editor({ policy }: { policy: ServicePolicy }) {
  const { save, busy } = useApp()
  const [week, change] = useState(
    policy.calendar ?? {
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      startHour: 9,
      endHour: 17,
      holidays: [],
    },
  )
  const [days, edit] = useState(week.holidays.join(', '))
  const parsed = businessWeek.safeParse({
    ...week,
    holidays: [...new Set(days.split(/[\s,]+/).filter(Boolean))].sort(),
  })
  const calendar = parsed.data
  const now = Date.now()
  function preview() {
    if (calendar)
      try {
        return [1, 2, 3, 4].map((priority) => ({
          priority,
          at: deadline({ calendar, version: policy.version + 1, holds: [] }, now, priority),
        }))
      } catch {
        return
      }
  }
  const sample = preview()
  return (
    <section className="card pad stack enterprise">
      <div className="chipRow">
        <Clock3 />
        <h2>Incident service hours</h2>
        <span className="badge blue">
          {policy.calendar ? 'Weekdays · v' + policy.version : '24 hours, every day'}
        </span>
      </div>
      <p>
        Changes apply to new incidents. Existing tickets keep the calendar used at opening. Time on hold
        or waiting for closure after resolution is excluded from business hours.
      </p>
      {policy.at > 0 && (
        <p className="muted">
          Last published by {policy.actor} · {stamp(policy.at)}
        </p>
      )}
      <div className="formgrid">
        <label>
          Time zone
          <input
            value={week.zone}
            onChange={(e) => change({ ...week, zone: e.target.value })}
            placeholder="America/Los_Angeles"
          />
        </label>
        <label>
          Weekday start hour
          <input
            type="number"
            min={0}
            max={23}
            value={week.startHour}
            onChange={(e) => change({ ...week, startHour: +e.target.value })}
          />
        </label>
        <label>
          Weekday end hour
          <input
            type="number"
            min={1}
            max={24}
            value={week.endHour}
            onChange={(e) => change({ ...week, endHour: +e.target.value })}
          />
        </label>
        <label>
          Holidays in local time
          <input
            value={days}
            onChange={(e) => edit(e.target.value)}
            placeholder="2027-01-01, 2027-07-05"
          />
        </label>
      </div>
      {sample ? (
        <>
          <h3>Deadlines for tickets opened now</h3>
          <div className="formgrid">
            {sample.map(({ priority, at }) => (
              <p key={priority}>
                <strong>
                  P{priority} · {[0, 4, 24, 72, 168][priority]} hours
                </strong>
                <br />
                {new Intl.DateTimeFormat(undefined, {
                  timeZone: week.zone,
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }).format(at)}{' '}
                · {week.zone}
              </p>
            ))}
          </div>
        </>
      ) : (
        <p role="alert">
          Use a valid zone, whole hours with start before end, and dates in YYYY-MM-DD format.
        </p>
      )}
      <div className="chipRow">
        <button
          className="btn primary"
          disabled={busy || !sample}
          onClick={() =>
            save('service-calendar', { calendar, version: policy.version }, 'Service hours published')
          }
        >
          Publish weekday hours
        </button>
        {policy.calendar && (
          <button
            className="btn"
            disabled={busy}
            onClick={() =>
              save(
                'service-calendar',
                { calendar: null, version: policy.version },
                'New incidents use 24-hour service',
              )
            }
          >
            Restore 24-hour service
          </button>
        )}
      </div>
    </section>
  )
}
