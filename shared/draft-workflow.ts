import type { Application, Step } from './apps.ts'

// A small explicit grammar keeps dependencies predictable in local mode.
export const workflowExample =
  'Build a workflow called Office move: Pack equipment alongside Prepare the space [workplace], then Confirm arrival'
export function draftWorkflow(prompt: string): Application | undefined {
  const match = prompt
    .trim()
    .match(
      /^(?:build|draft|design|create) (?:an? )?(?:workflow|playbook)(?: called| named)?\s+([^:\n]+):\s*([\s\S]+)$/i,
    )
  if (!match) return
  const name = match[1].trim()
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  const steps: Step[] = []
  let previous: number[] = []
  const description = match[2].trim().replace(/\.$/, '')
  for (const phase of description.split(/(?:,?\s+then\s+|\r?\n+)/i)) {
    const parallel: number[] = []
    for (const part of phase.split(/\s+alongside\s+/i)) {
      const action = part.trim().match(/^([^\[\]]+?)(?:\s*\[([a-z][a-z0-9_-]+)\])?$/i)
      if (!action || !action[1].trim() || action[1].trim().length > 80) return
      parallel.push(steps.length)
      steps.push({ title: action[1].trim(), model: action[2]?.toLowerCase() || 'task', after: previous })
    }
    previous = parallel
  }
  if (!slug || name.length > 80 || steps.length < 2 || steps.length > 24 || description.length > 320)
    return
  return {
    slug: 'dev-' + slug.slice(0, 45),
    name,
    purpose: description,
    revision: 1,
    dependencies: [],
    views: [{ name: 'Open work', models: [...new Set(steps.map((s) => s.model))], filter: 'Open' }],
    steps,
  }
}
