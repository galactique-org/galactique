import type { Query } from './tables.ts'
import { check } from './platform.ts'

const perAccount = 5
const perMonth = 25
export async function reserveCall(q: Query, now = Date.now()) {
  const [row] = await q(
    'INSERT INTO galactique_trial_usage VALUES($1,1) ON CONFLICT(scope) DO UPDATE SET uses=galactique_trial_usage.uses+1 WHERE galactique_trial_usage.uses<$2 RETURNING uses',
    ['calls:' + new Date(now).toISOString().slice(0, 7), 75],
  )
  check(row, 'Monthly provider request limit reached. Use local commands.', 429)
}

export async function allowance(q: Query, subject: string, reserve = false, now = Date.now()) {
  const month = new Date(now).toISOString().slice(0, 7)
  const remaining: number[] = []
  // Reserve both counters in the caller's transaction before contacting the
  // provider. A failed reservation rolls back both. Never refund a failed call.
  for (const [key, limit, message] of [
    ['month:' + month, perMonth, 'The shared monthly AI limit has been reached. Use local commands.'],
    [
      'account:' + subject,
      perAccount,
      'Your five AI turns are used. Contact the team for additional access.',
    ],
  ] as const) {
    const [row] = reserve
      ? await q<{ uses: number }>(
          'INSERT INTO galactique_trial_usage VALUES($1,1) ON CONFLICT(scope) DO UPDATE SET uses=galactique_trial_usage.uses+1 WHERE galactique_trial_usage.uses<$2 RETURNING uses',
          [key, limit],
        )
      : await q<{ uses: number }>('SELECT uses FROM galactique_trial_usage WHERE scope=$1', [key])
    if (reserve) check(row, message, 429)
    remaining.push(Math.max(0, limit - (row?.uses ?? 0)))
  }
  return { monthly: remaining[0], personal: remaining[1] }
}
