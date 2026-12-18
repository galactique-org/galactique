import PowerPoint from 'pptxgenjs'
import type { Scenario } from '../server/planning.ts'
import { money } from '../shared/logic.ts'
import { productName } from '../shared/brand.ts'
const cash = (cents: number) => money(cents / 100)
const clean = (v: string) => v.replace(/[\u0000-\u001f]+/g, ' ').trim()
export function portfolioDeck(plan: Scenario, now = Date.now()) {
  const deck = new PowerPoint()
  deck.layout = 'LAYOUT_WIDE'
  deck.author = productName
  deck.title = clean(plan.title)
  const blue = '315FE9',
    ink = '14274B',
    muted = '526581',
    mint = '07776A'
  let page = 0
  function sheet(label: string) {
    const slide = deck.addSlide()
    const text = (
      v: string,
      x: number,
      y: number,
      w: number,
      h: number,
      size: number,
      color = ink,
      bold = false,
      align: 'left' | 'right' = 'left',
    ) =>
      slide.addText(clean(v), {
        x,
        y,
        w,
        h,
        fontSize: size,
        color,
        bold,
        align,
        fontFace: 'Aptos',
        margin: 0,
        fit: 'shrink',
        valign: 'middle',
        paraSpaceAfter: 0,
      })
    const box = (x: number, y: number, w: number, h: number, color: string) =>
      slide.addShape(deck.ShapeType.rect, { x, y, w, h, line: { transparency: 100 }, fill: { color } })
    box(0, 0, 13.333, 0.09, blue)
    text(productName + '   /   Portfolio planning', 0.65, 0.37, 6, 0.28, 14, blue, true)
    text(label, 7, 0.37, 5.65, 0.28, 13, muted, false, 'right')
    box(0.65, 6.8, 12, 0.015, 'DCE3F0')
    text(
      'Scenario saved ' +
        new Date(plan.created).toISOString().slice(0, 10) +
        '    ·    Exported ' +
        new Date(now).toISOString().slice(0, 10) +
        ' UTC    ·    USD',
      0.65,
      6.93,
      11,
      0.26,
      11,
      muted,
    )
    text(String(++page), 12, 6.93, 0.65, 0.26, 11, muted, true, 'right')
    return { text, box }
  }
  const { text, box } = sheet(String(plan.year) + '   /   ' + (plan.funded ? 'Funded' : 'Proposed'))
  text(plan.title, 0.65, 0.93, 12, 1.18, 32, ink, true)
  text(plan.goal.title, 0.65, 2.12, 12, 0.75, 17, muted)
  const balance = plan.limit - plan.cost
  const stats = [
    ['Budget', plan.limit],
    ['Planned cost', plan.cost],
    ['Expected benefit', plan.benefit],
  ] as const
  stats.forEach(([label, value], i) => {
    const x = 0.65 + i * 4.08
    box(x, 3.18, 3.84, 1.34, 'F0F4FC')
    text(label, x + 0.22, 3.35, 3.4, 0.28, 14, muted)
    text(cash(value), x + 0.22, 3.7, 3.4, 0.54, 21, i === 2 ? mint : ink, true)
  })
  text(
    cash(Math.abs(balance)) + (balance >= 0 ? ' remaining' : ' over budget'),
    0.65,
    4.94,
    8,
    0.4,
    18,
    balance < 0 ? 'AD382D' : ink,
    true,
  )
  text(
    plan.items.length + ' approved demand' + (plan.items.length === 1 ? '' : 's'),
    9,
    4.94,
    3.65,
    0.4,
    15,
    muted,
    false,
    'right',
  )
  box(0.65, 5.56, 12, 0.15, 'E5EBF6')
  if (plan.cost > 0 && plan.limit > 0)
    box(
      0.65,
      5.56,
      Math.max(0.01, 12 * Math.min(1, plan.cost / plan.limit)),
      0.15,
      balance < 0 ? 'AD382D' : blue,
    )
  text(
    plan.funded
      ? 'Funded by ' + plan.approver + ' on ' + new Date(plan.funded).toISOString().slice(0, 10)
      : 'Proposed by ' + plan.creator + ' · Funding decision pending',
    0.65,
    6,
    12,
    0.4,
    15,
    muted,
  )
  for (let offset = 0; offset < plan.items.length; offset += 5) {
    const { text, box } = sheet(plan.year + '   /   ' + plan.goal.id)
    text('Demand breakdown', 0.65, 0.88, 12, 0.65, 26, ink, true)
    for (const [label, x, w] of [
      ['Demand and linked project', 0.65, 7.1],
      ['Planned cost', 8, 2.12],
      ['Expected benefit', 10.35, 2.3],
    ] as const)
      text(label, x, 1.66, w, 0.32, 13, blue, true, x > 1 ? 'right' : 'left')
    plan.items.slice(offset, offset + 5).forEach((item, i) => {
      const y = 2.1 + i * 0.91
      box(0.65, y, 12, 0.01, 'DCE3F0')
      text(item.title, 0.65, y + 0.04, 7.18, 0.53, 14, ink, true)
      text(
        [item.id, 'v' + item.version, plan.projects?.[offset + i]].filter(Boolean).join('   ·   '),
        0.65,
        y + 0.57,
        7,
        0.24,
        11,
        muted,
      )
      text(cash(item.cost), 8, y + 0.2, 2.12, 0.46, 15, ink, false, 'right')
      text(cash(item.benefit), 10.35, y + 0.2, 2.3, 0.46, 15, mint, false, 'right')
    })
  }
  return deck
}
