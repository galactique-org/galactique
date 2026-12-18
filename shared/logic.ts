import { guideMetrics } from './guides.ts'
import type { Item } from './model.ts'
export const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
export function metrics(item: Pick<Item, 'table' | 'fields'>) {
  const f = item.fields,
    n = (key: string) => Number(f[key] || 0)
  const result = guideMetrics(item.table, f)
  switch (item.table) {
    case 'risk':
      result['Risk score'] = String(n('Likelihood') * n('Impact'))
      break
    case 'purchase':
    case 'quote':
      result.Total = money(n('Quantity') * n('Unit price') * (1 - n('Discount (%)') / 100))
      break
    case 'license':
      result['Available seats'] = String(n('Purchased seats') - n('Assigned seats'))
      break
    case 'project':
    case 'cloud':
      result.Remaining = money(n('Budget') - n('Spend'))
      break
    case 'demand':
      result['Net benefit'] = money(n('Benefit') - n('Budget'))
      break
    case 'opportunity':
      result['Weighted forecast'] = money((n('Amount') * n('Probability (%)')) / 100)
      break
    case 'allocation':
      result.Cost = money(n('Hours') * n('Rate'))
      break
    case 'goal':
      if (n('Target')) result.Progress = Math.round((n('Actual') / n('Target')) * 100) + '%'
      break
    case 'stock':
      result.Replenishment = n('On hand') <= n('Reorder point') ? 'Reorder' : 'Sufficient'
      break
    case 'network':
      result['Free capacity'] = String(n('Capacity') - n('Used'))
      break
    case 'idea':
      if (n('Effort')) result['Value / effort'] = (n('Value') / n('Effort')).toFixed(2)
      break
  }
  return result
}
export function impact(items: Item[], root: string) {
  const paths = new Map<string, number>([[root, 0]])
  const nodes = items.filter((r) => ['ci', 'service', 'application'].includes(r.table))
  for (const [id, depth] of paths) {
    for (const n of nodes)
      if (
        !paths.has(n.id) &&
        (n.related.includes(id) || ['Root item', 'Service'].some((k) => n.fields[k] === id))
      )
        paths.set(n.id, depth + 1)
  }
  paths.delete(root)
  return Array.from(paths, ([id, depth]) => ({ id, depth }))
}
export function derivePriority(f: Record<string, string>) {
  if (f.Impact && f.Urgency) {
    const i = ['Enterprise', 'Department', 'Individual'].indexOf(f.Impact)
    const u = ['Immediate', 'Soon', 'Normal'].indexOf(f.Urgency)
    if (i >= 0 && u >= 0) return Math.min(4, 1 + i + u)
  }
}
export function matchFlow(r: Item, condition: string, value: string) {
  return (
    !condition ||
    String(
      (
        { owner: r.owner, priority: r.priority, group: r.group, state: r.state } as Record<
          string,
          string | number
        >
      )[condition] ?? r.fields[condition],
    ) === value
  )
}
