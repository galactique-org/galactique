import PowerPoint from 'pptxgenjs'
import type { TeamView } from '../shared/team'
import { teamSummary } from '../shared/team'
export function teamDeck(team: TeamView) {
  const deck = new PowerPoint()
  deck.layout = 'LAYOUT_WIDE'
  deck.author = 'Galactique'
  deck.title = team.name + ' · ' + team.today
  const { work, done, open } = teamSummary(team)
  const ink = '17284B',
    blue = '325CE9',
    teal = '077861',
    muted = '556884'
  let no = 0
  function slide(title: string) {
    const page = deck.addSlide()
    function text(
      s: string,
      x: number,
      y: number,
      w: number,
      h: number,
      size = 18,
      color = ink,
      bold = false,
    ) {
      page.addText(s.replace(/[\x00-\x1f]/g, ' '), {
        x,
        y,
        w,
        h,
        fontFace: 'Aptos',
        fontSize: size,
        bold,
        color,
        fit: 'shrink',
        margin: 0,
      })
    }
    function fill(x: number, y: number, w: number, h: number, color: string) {
      page.addShape(deck.ShapeType.rect, { x, y, w, h, fill: { color }, line: { transparency: 100 } })
    }
    fill(0, 0, 13.333, 0.085, blue)
    text('GALACTIQUE     /     TEAM REVIEW', 0.65, 0.4, 6, 0.3, 13, blue, true)
    text(title, 0.65, 0.94, 12, 0.65, 32, ink, true)
    fill(0.65, 6.75, 12, 0.018, 'DDE4F0')
    text(team.name, 0.65, 6.92, 7, 0.3, 12, muted)
    text(team.today + ' UTC      /      ' + ++no, 10.1, 6.92, 2.7, 0.3, 12, muted)
    return { page, text, fill }
  }
  const first = slide(team.name)
  first.text(done.length + ' of ' + work.length + ' tasks complete', 0.65, 1.86, 11, 0.6, 24, teal, true)
  first.fill(0.65, 2.72, 12, 0.21, 'E6ECFA')
  if (done.length) first.fill(0.65, 2.72, (12 * done.length) / work.length, 0.21, teal)
  first.text('Next actions', 0.65, 3.52, 11, 0.45, 18, ink, true)
  if (!open.length) first.text('No open follow-ups', 0.65, 4.1, 10, 0.44, 16, muted)
  open.slice(0, 4).forEach((t, i) => {
    first.text(t.id, 0.65, 4.1 + i * 0.55, 1.8, 0.4, 14, blue, true)
    first.text(t.title, 2.6, 4.1 + i * 0.55, 7.3, 0.4, 16)
    first.text(t.state, 10.1, 4.1 + i * 0.55, 2.5, 0.4, 14, muted)
  })
  if (open.length > 4)
    first.text('Plus ' + (open.length - 4) + ' more in Team space', 0.65, 6.3, 10, 0.28, 12, muted)
  if (team.budget) {
    const { total, rows, cents } = team.budget
    for (let start = 0; start < rows.length; start += 7) {
      const s = slide('Budget    /    USD ' + (total / 100).toFixed(2))
      const names = rows.slice(start, start + 7).map((r) => r[0])
      s.page.addChart(
        deck.ChartType.bar,
        [
          {
            name: 'USD',
            labels: names,
            values: cents.slice(start, start + 7).map((row) => row[2] / 100),
          },
        ],
        {
          x: 0.65,
          y: 1.9,
          w: 11.8,
          h: 4.5,
          chartColors: [blue],
          showLegend: false,
          showValue: true,
          catAxisLabelFontSize: 12,
          valAxisLabelFontSize: 11,
        },
      )
    }
  }
  return deck
}
