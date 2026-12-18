import { z } from 'zod'
import { filters } from './apps.ts'
const key = z.string().regex(/^[a-z][a-z0-9_-]{1,48}$/)
export const label = z.string().trim().min(1).max(80)
export const manifest = z
  .object({
    slug: key,
    name: label,
    purpose: z.string().trim().min(1).max(320),
    revision: z.number().int().min(1),
    dependencies: z.array(key).max(16).default([]),
    views: z
      .array(z.object({ name: label, models: z.array(key).min(1).max(50), filter: z.enum(filters) }))
      .min(1)
      .max(12),
    steps: z
      .array(
        z.object({
          title: label,
          model: key,
          group: label.optional(),
          hours: z.number().int().min(1).max(8760).optional(),
          link: z.number().int().nonnegative().optional(),
          completeAt: label.optional(),
          waitMinutes: z.number().int().min(0).max(525600).optional(),
          after: z.array(z.number().int().nonnegative()).max(24),
        }),
      )
      .max(24),
  })
  .strict()
