import { timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { digest } from './access.ts'
import { betaDomain, productDomain } from '../shared/brand.ts'

export const ownerConfig = z.object({ workerDigest: z.string().regex(/^[0-9a-f]{64}$/) }).strict()
export type OwnerConfig = z.infer<typeof ownerConfig>
export function hostedOwnerSite(config: { tenant: string; origin: string }) {
  return config.tenant === 'beta' && config.origin === 'https://' + betaDomain
}
export function hostedOrigin(origin: string) {
  return new URL(origin).hostname.endsWith('.' + productDomain)
}
export function workerMatches(config: OwnerConfig, token: string) {
  return timingSafeEqual(Buffer.from(config.workerDigest, 'hex'), Buffer.from(digest(token), 'hex'))
}
