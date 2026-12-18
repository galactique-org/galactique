import type { Usage } from './specialists.ts'

export type Rate = { input: string; cached: string; output: string }
// Rates are dollars per million tokens, with up to six decimal places.
// Retain trillionths of a dollar until the combined estimate is displayed.
function micros(value: string) {
  if (!/^\d{1,9}(\.\d{1,6})?$/.test(value))
    throw Error('Enter a nonnegative USD amount with up to six decimals.')
  const [whole, fraction = ''] = value.split('.')
  return BigInt(whole) * 1000000n + BigInt(fraction.padEnd(6, '0'))
}
function usd(value: bigint) {
  const n = (value + 500000n) / 1000000n
  return String(n / 1000000n) + '.' + String(n % 1000000n).padStart(6, '0')
}
export function statement(
  month: string,
  usage: Usage[],
  rates: Record<string, Rate>,
  hosting: string,
  storage: string,
) {
  if (!/^\d{4}-(0[1-9]|1[012])$/.test(month)) throw Error('Choose a month')
  let total = 0n
  const lines = usage.map((u) => {
    if (
      ![u.input, u.cached, u.output, u.requests, u.missing].every(
        (n) => Number.isSafeInteger(n) && n >= 0,
      ) ||
      u.cached > u.input ||
      u.missing > u.requests
    )
      throw Error('Check usage counts.')
    const rate = Object.hasOwn(rates, u.model) ? rates[u.model] : undefined
    if (!rate) throw Error('Enter a rate for each model.')
    const subtotal =
      micros(rate.input) * BigInt(u.input - u.cached) +
      micros(rate.cached) * BigInt(u.cached) +
      micros(rate.output) * BigInt(u.output)
    total += subtotal
    return { ...u, rate, usd: usd(subtotal) }
  })
  const missing = usage.reduce((n, u) => n + u.missing, 0)
  return {
    month,
    currency: 'USD',
    basis:
      'Estimate only. Recorded usage plus entered hosting and storage. Unknown usage excluded. No payment requested.',
    lines,
    missing,
    hosting,
    storage,
    tokenUSD: usd(total),
    estimatedUSD: usd(total + (micros(hosting) + micros(storage)) * 1000000n),
  }
}
