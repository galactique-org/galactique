import { useState, useRef, useLayoutEffect } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Clock, Download, Plus, X } from 'lucide-react'
import { occurrences } from '../shared/team'
import { useTeam, tomorrow, localCode } from './team-context'
import { calendarText } from './team-files'
import { download, useApp } from './common'
import { FileLink, TaskLink, Thread } from './team'

type EventDate = ReturnType<typeof occurrences>[number]
const pretty = (date: string, format: Intl.DateTimeFormatOptions) =>
  new Date(date).toLocaleDateString('en-US', { timeZone: 'UTC', ...format })
const dayTitle = (date: string) => pretty(date, { weekday: 'long', month: 'short', day: 'numeric' })
const startWeek = (date: string) => tomorrow(date, -((new Date(date).getUTCDay() + 6) % 7))
function monthStep(date: string, offset: number) {
  const d = new Date(date)
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + offset)
  return d.toISOString().slice(0, 10)
}
const hue = (id: string) => Array.from(id).reduce((n, c) => n + c.charCodeAt(0), 0) % 4
function time({ item }: EventDate) {
  return item.startTime ? item.startTime + '–' + item.endTime + ' UTC' : 'All day'
}

export function Calendar() {
  const { team } = useTeam()
  const [day, pick] = useState(team.today)
  const [mode, choose] = useState('Month')
  const [selected, select] = useState('')
  const [creating, create] = useState(false)
  const [hour, setHour] = useState(9)
  const side = useRef<HTMLElement>(null)
  function showDetails() {
    requestAnimationFrame(() => {
      const el = side.current
      if (el && el.getBoundingClientRect().top > innerHeight - 180) el.scrollIntoView({ block: 'start' })
    })
  }
  function schedule(h = 9) {
    setHour(h)
    create(true)
    showDetails()
  }
  const events = team.items.filter((i) => i.type === 'Meeting')
  const all = events.flatMap(occurrences)
  const active = all
    .filter((e) => e.date)
    .sort((a, b) =>
      (a.date! + (a.item.startTime || '')).localeCompare(b.date! + (b.item.startTime || '')),
    )
  const on = (date: string) => active.filter((e) => e.date === date)
  const today = on(day)
  const current = today.find((e) => e.item.id === selected) || today[0]
  const first = monthStep(day, 0)
  const week = mode === 'Week'
  const start = startWeek(week ? day : first)
  const count = week ? 7 : Math.ceil((Date.parse(monthStep(day, 1)) - Date.parse(start)) / 604800000) * 7
  const days = Array.from({ length: count }, (_, n) => tomorrow(start, n))
  const agenda = mode === 'Agenda'
  const upcoming = active.filter((e) => e.date!.startsWith(day.slice(0, 7)))
  function go(date: string, id = '') {
    pick(date)
    select(id)
  }
  const inspect = (date: string, id?: string) => {
    go(date, id)
    showDetails()
  }
  const shift = (n: number) => go(week ? tomorrow(day, n * 7) : monthStep(day, n))
  return (
    <section className="tc">
      <div className="tsLine tcHeader">
        <div className="row wrap">
          <button className="btn thin" onClick={() => go(team.today)}>
            Today
          </button>
          <button
            className="icon"
            aria-label={week ? 'Previous week' : 'Previous month'}
            onClick={() => shift(-1)}
          >
            <ChevronLeft />
          </button>
          <button
            className="icon"
            aria-label={week ? 'Next week' : 'Next month'}
            onClick={() => shift(1)}
          >
            <ChevronRight />
          </button>
          <h2>
            {week
              ? pretty(start, { month: 'short', day: 'numeric' }) +
                ' – ' +
                pretty(days[6], { month: 'short', day: 'numeric', year: 'numeric' })
              : pretty(day, { month: 'long', year: 'numeric' })}
          </h2>
        </div>
        <div className="row wrap">
          <div className="tsModes">
            {['Month', 'Week', 'Agenda'].map((m) => (
              <button key={m} aria-pressed={mode === m} onClick={() => choose(m)}>
                {m}
              </button>
            ))}
          </div>
          {team.canEdit && (
            <button className="btn primary" onClick={() => schedule()}>
              <Plus />
              New meeting
            </button>
          )}
        </div>
      </div>
      <div className="tcWorkspace">
        <div>
          {agenda ? (
            <div className="tcAgenda">
              {upcoming.map((e) => (
                <button
                  key={e.item.id + e.original}
                  aria-pressed={e === current}
                  onClick={() => inspect(e.date!, e.item.id)}
                >
                  <b>{dayTitle(e.date!)}</b>
                  <span className={'tcEvent hue' + hue(e.item.id)}>{e.item.title}</span>
                  <small>{time(e)}</small>
                </button>
              ))}
              {!upcoming.length && <p className="tsEmpty">No meetings this month.</p>}
            </div>
          ) : week ? (
            <Week
              key={start}
              days={days}
              day={day}
              events={active}
              inspect={inspect}
              add={(date, h) => {
                go(date)
                schedule(h)
              }}
            />
          ) : (
            <div className="tcGrid">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                <strong key={d}>{d}</strong>
              ))}
              {days.map((d) => {
                const meetings = on(d)
                return (
                  <div
                    key={d}
                    className={
                      'tcDay' +
                      (day === d ? ' picked' : '') +
                      (d.slice(0, 7) !== day.slice(0, 7) ? ' outside' : '')
                    }
                  >
                    <button
                      className="tcPick"
                      aria-label={d}
                      aria-pressed={d === day}
                      aria-current={team.today === d ? 'date' : undefined}
                      onClick={() => inspect(d)}
                      onDoubleClick={() => {
                        if (team.canEdit) schedule()
                      }}
                    >
                      <span>{Number(d.slice(-2))}</span>
                    </button>
                    {meetings.slice(0, 2).map((e) => (
                      <button
                        key={e.item.id}
                        className={'tcEvent hue' + hue(e.item.id)}
                        title={e.item.title + ' · ' + time(e)}
                        onClick={() => inspect(d, e.item.id)}
                      >
                        {e.item.startTime && <b>{e.item.startTime} </b>}
                        {e.item.title}
                      </button>
                    ))}
                    {meetings.length > 2 && (
                      <button className="link" onClick={() => inspect(d)}>
                        +{meetings.length - 2} more
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          )}
          <div className="tsLine tcFoot">
            <small>Times in UTC · Select a date to see its schedule</small>
            <input
              type="date"
              aria-label="Go to date"
              min="1900-01-01"
              max="2199-12-31"
              value={day}
              onChange={(e) => {
                if (e.target.value && e.target.validity.valid) go(e.target.value)
              }}
            />
          </div>
        </div>
        <section ref={side} className="tcSide stack">
          {creating ? (
            <MeetingForm
              date={day}
              hour={hour}
              cancel={() => create(false)}
              done={(date, id) => {
                create(false)
                go(date, id)
              }}
            />
          ) : (
            <>
              <h2>{dayTitle(day)}</h2>
              {!today.length && (
                <div className="stack">
                  <p>No events scheduled.</p>
                  {team.canEdit && (
                    <button className="link" onClick={() => schedule()}>
                      <Plus size={16} />
                      Schedule on this day
                    </button>
                  )}
                </div>
              )}
              {today.length > 1 && (
                <div className="stack tcChoices">
                  {today.map((e) => (
                    <button
                      key={e.item.id}
                      className={'tcEvent hue' + hue(e.item.id)}
                      aria-pressed={e === current}
                      onClick={() => select(e.item.id)}
                    >
                      {e.item.startTime || 'All day'} · {e.item.title}
                    </button>
                  ))}
                </div>
              )}
              {current && <Meeting key={current.item.id + current.original} event={current} go={go} />}
              {team.canEdit &&
                all
                  .filter((e) => e.original === day && e.date !== day)
                  .map((e) => <Exception key={e.item.id} event={e} go={go} />)}
            </>
          )}
        </section>
      </div>
    </section>
  )
}
type Go = (date: string, id?: string) => void
function Exception({ event: { item, date, original }, go }: { event: EventDate; go: Go }) {
  const { send } = useTeam()
  return (
    <div className="tsWarn">
      {item.title} · {date ? 'Moved to ' + date : 'Canceled'}
      <button
        className="link"
        onClick={async () => {
          if (await send('move', { item: item.id, occurrence: original, moved: original }))
            go(original, item.id)
        }}
      >
        Restore date
      </button>
    </div>
  )
}
const clock = (hour: number, minute = 0) =>
  String(hour).padStart(2, '0') + ':' + String(minute).padStart(2, '0')
function Week({
  days,
  day,
  events,
  inspect,
  add,
}: {
  days: string[]
  day: string
  events: EventDate[]
  inspect: Go
  add: (date: string, hour: number) => void
}) {
  const { team } = useTeam()
  const scroll = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = scroll.current!
    const first = events.find((e) => days.includes(e.date!) && e.item.startTime)
    const h = first ? Math.max(0, Number(first.item.startTime!.slice(0, 2)) - 2) : 8
    el.scrollTop =
      el.querySelector<HTMLElement>('[data-hour="' + h + '"]')!.offsetTop -
      el.querySelector('thead')!.offsetHeight
  }, [])
  const slot = (date: string, hour: number) =>
    events
      .filter(
        (e) =>
          e.date === date && (e.item.startTime ? Number(e.item.startTime.slice(0, 2)) : -1) === hour,
      )
      .map((e) => (
        <button
          className={'tcEvent hue' + hue(e.item.id)}
          key={e.item.id}
          onClick={() => inspect(date, e.item.id)}
        >
          {hour >= 0 && (
            <b>
              {e.item.startTime}–{e.item.endTime}
            </b>
          )}
          {e.item.title}
        </button>
      ))
  return (
    <div className="tcWeek" ref={scroll}>
      <table aria-label="Week schedule">
        <thead>
          <tr>
            <th>UTC</th>
            {days.map((date) => (
              <th key={date}>
                <button aria-label={date} aria-pressed={date === day} onClick={() => inspect(date)}>
                  {pretty(date, { weekday: 'short', day: 'numeric' })}
                </button>
              </th>
            ))}
          </tr>
          <tr>
            <th>All day</th>
            {days.map((date) => (
              <td key={date}>{slot(date, -1)}</td>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: 24 }, (_, h) => (
            <tr key={h} data-hour={h}>
              <th>{clock(h)}</th>
              {days.map((date) => (
                <td key={date} className={date === day ? 'picked' : ''}>
                  {team.canEdit && (
                    <button
                      className="tcSlot"
                      aria-label={'Schedule ' + date + ' at ' + clock(h)}
                      onClick={() => add(date, h)}
                    />
                  )}
                  {slot(date, h)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
function MeetingForm({
  original,
  date,
  hour,
  cancel,
  done,
}: {
  original?: EventDate['item']
  date: string
  hour: number
  cancel: () => void
  done: Go
}) {
  const { team, send } = useTeam()
  const [id] = useState(() => localCode())
  const [timed, set] = useState(original ? !!original.startTime : true)
  const [base] = useState(original?.meetingVersion)
  const [repeat, weekly] = useState(false)
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        const values = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
        if (original) {
          if (
            await send('editMeeting', {
              item: original.id,
              base: String(base),
              ...values,
              text: values.text.trim() || values.title,
            })
          )
            done(date, original.id)
          return
        }
        if (
          await send('meeting', { id, weeks: '1', ...values, text: values.text.trim() || values.title })
        )
          done(values.date, id)
      }}
    >
      <div className="tsLine">
        <h2>{original ? 'Edit meeting' : 'New meeting'}</h2>
        <button type="button" className="icon" aria-label="Cancel meeting draft" onClick={cancel}>
          <X />
        </button>
      </div>
      <input
        name="title"
        required
        maxLength={180}
        placeholder="Meeting name"
        aria-label="Meeting name"
        defaultValue={original?.title}
        autoFocus
      />
      {!original && (
        <label>
          First date
          <input type="date" name="date" required key={date} defaultValue={date} />
        </label>
      )}
      <label className="row">
        <input type="checkbox" checked={!timed} onChange={(e) => set(!e.target.checked)} />
        All day
      </label>
      {timed && (
        <div className="row wrap">
          <label>
            Start · UTC
            <input
              type="time"
              key={hour}
              name="startTime"
              required
              defaultValue={original?.startTime || clock(hour)}
            />
          </label>
          <label>
            End · UTC
            <input
              type="time"
              key={hour}
              name="endTime"
              required
              defaultValue={original?.endTime || clock(hour, 30)}
            />
          </label>
        </div>
      )}
      {!original && (
        <select
          aria-label="Repeat"
          value={repeat ? 'weekly' : 'once'}
          onChange={(e) => weekly(e.target.value === 'weekly')}
        >
          <option value="once">Does not repeat</option>
          <option value="weekly">Weekly</option>
        </select>
      )}
      {repeat && (
        <label>
          Weekly occurrences
          <input type="number" min={1} max={52} defaultValue={4} name="weeks" required />
        </label>
      )}
      <textarea
        name="text"
        aria-label="Agenda"
        defaultValue={original?.history.at(-1)?.text}
        maxLength={8000}
        rows={3}
        placeholder="Location or agenda"
      />
      {!original && (
        <select aria-label="Meeting visibility" name="audience">
          <option value="Team">Team only</option>
          <option value="Guests">Include guests</option>
        </select>
      )}
      {original && (
        <small>Changes apply to every occurrence. Changing the time clears previous responses.</small>
      )}
      <small>Shared in {team.name}. No invitations will be sent.</small>
      <button className="btn primary">{original ? 'Save meeting' : 'Schedule'}</button>
    </form>
  )
}
function Meeting({ event, go }: { event: EventDate; go: Go }) {
  const { item, original, date } = event
  const { team, send, fresh } = useTeam()
  const { notify } = useApp()
  const [move, setMove] = useState(date!)
  const [confirm, ask] = useState(false)
  const [editing, edit] = useState(false)
  if (editing && team.canEdit)
    return (
      <MeetingForm
        original={item}
        hour={9}
        date={date!}
        cancel={() => edit(false)}
        done={() => edit(false)}
      />
    )
  const update = async (moved: string) => {
    if (await send('move', { item: item.id, occurrence: original, moved }))
      go(moved || original, item.id)
  }
  return (
    <div className="stack">
      <div>
        <h3 className={'tcEvent hue' + hue(item.id)}>{item.title}</h3>
        <small className="row">
          <Clock size={14} />
          {time(event)}
          {item.weeks! > 1 ? ' · Weekly × ' + item.weeks : ''}
        </small>
      </div>
      {item.history.at(-1)!.text !== item.title && <p>{item.history.at(-1)!.text}</p>}
      <small>
        {item.audience === 'Guests' ? 'Shared with guests' : 'Team only'} · {item.history[0].author}
      </small>
      <FileLink hash={item.history.at(-1)?.file} />
      {team.role !== 'Guest' && (
        <div>
          <small>{item.weeks! > 1 ? 'Your response to the series' : 'Your response'}</small>
          <div className="row wrap tcOptions">
            {['Accepted', 'Tentative', 'Declined'].map((r) => (
              <button
                key={r}
                className="btn thin"
                aria-pressed={item.responses?.some((a) => a.name === team.actor && a.response === r)}
                onClick={() => send('rsvp', { item: item.id, response: r })}
              >
                {r} · {item.responses?.filter((a) => a.response === r).length}
              </button>
            ))}
          </div>
        </div>
      )}
      <button
        className="link"
        onClick={async () => {
          try {
            const current = (await fresh()).items.find((m) => m.id === item.id)
            if (!current) throw Error('Meeting unavailable')
            download(item.id + '.ics', calendarText(current, team.code), 'text/calendar')
          } catch (e) {
            notify((e as Error).message, true)
          }
        }}
      >
        <Download size={15} />
        Calendar file
      </button>
      {team.canEdit && (
        <button className="link" onClick={() => edit(true)}>
          {item.weeks! > 1 ? 'Edit series' : 'Edit meeting'}
        </button>
      )}
      {team.canEdit && (
        <details>
          <summary>Move or cancel this date</summary>
          <div className="stack">
            <label>
              New date
              <input type="date" value={move} onChange={(e) => setMove(e.target.value)} />
            </label>
            <button className="btn" disabled={!move || move === date} onClick={() => update(move)}>
              <CalendarDays />
              Move to this date
            </button>
            {confirm ? (
              <div className="row wrap">
                <button className="link danger" onClick={() => update('')}>
                  Confirm cancellation
                </button>
                <button className="link" onClick={() => ask(false)}>
                  Keep date
                </button>
              </div>
            ) : (
              <button className="link danger" onClick={() => ask(true)}>
                Cancel occurrence
              </button>
            )}
          </div>
        </details>
      )}
      <TaskLink item={item} />
      <Thread item={item} />
    </div>
  )
}
