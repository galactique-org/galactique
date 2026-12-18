import { database } from '../server/storage.ts'
import { dispatch } from '../server/router.ts'
import { people } from '../shared/model.ts'
import type { TestContext } from 'node:test'
import type { Detail } from '../shared/company.ts'
import type { Ledger } from '../shared/ledger.ts'
export const alex = 'Alex Morgan',
  maya = 'Maya Chen',
  owen = 'Owen Reed',
  hr = 'Taylor Singh',
  zoe = 'Zoe Brooks',
  sam = 'Sam Taylor',
  jordan = 'Jordan Cole',
  june = 'June Patel',
  ada = 'Ada Young',
  other = 'James Wilson'
export async function setup(t: TestContext) {
  const db = await database('memory://')
  t.after(() => db.close())
  let now = Date.parse('2027-04-30T18:00Z')
  t.mock.method(Date, 'now', () => now)
  const call = (who: string, path: string, body?: object, method = body ? 'POST' : 'GET') =>
    dispatch(
      db,
      people.find((p) => p.name === who)!,
      new URL('/api/' + path, 'https://example.invalid'),
      method,
      body,
    )
  function desk(kind: string, code = 'T1') {
    let version = 0
    const read = async (who: string): Promise<Detail> =>
      (await call(who, 'company?kind=' + kind + '&code=' + code)).detail
    const action = async (
      who: string,
      action: string,
      values: Record<string, string> = {},
      v = version,
      token: string = crypto.randomUUID(),
    ) => {
      const out = await call(who, 'company', { kind, code, version: v, token, action, values })
      version = Math.max(version, out.version)
      return out
    }
    return { read, action, code }
  }
  const book = async (book = 'WEST', period = '2027-04', currency = 'USD') =>
    call(alex, 'ledger', { action: 'create', book, period, currency, title: book, controller: zoe })
  const ledger = async (book = 'WEST'): Promise<Ledger> => call(zoe, 'ledger?book=' + book)
  const decide = async (book = 'WEST', approved = true) => {
    const { current, entries } = await ledger(book)
    const journal = entries.find((e) => !e.decision)!
    await call(zoe, 'ledger', {
      action: 'decide',
      id: journal.id,
      book,
      period: current,
      approved,
      reason: 'Evidence reviewed',
    })
    return journal
  }
  const hire = async (account = sam, code = 'OPS', since = '2027-01-01') => {
    await call(hr, 'staffing', {
      action: 'position',
      code,
      team: 'Operations',
      title: 'Support',
      manager: maya,
    })
    return call(hr, 'staffing', { action: 'hire', account, seat: code, since })
  }
  const time = async (account = sam) => {
    const id = crypto.randomUUID()
    await call(account, 'timekeeping', {
      action: 'submit',
      id,
      block: { start: '2027-04-06T08:00', end: '2027-04-06T16:00', pause: 0, note: 'Planning' },
    })
    await call(maya, 'timekeeping', {
      action: 'decide',
      id,
      version: 1,
      approve: true,
      reason: 'Confirmed',
    })
    return id
  }
  const account = async () => {
    const item = await call(alex, 'records/account', { title: 'Harbor' })
    return call(alex, 'records/' + item.id, { version: item.version, to: 'Active' }, 'PATCH')
  }
  return {
    db,
    call,
    desk,
    book,
    ledger,
    decide,
    hire,
    time,
    account,
    advance: (days: number) => {
      now += days * 86400000
    },
  }
}
