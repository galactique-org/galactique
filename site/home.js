// Older product guides used the homepage as a shortcut to the workspace.
const home = document.querySelector('#tour')
const hash = location.hash
if (home && /^#[a-z][\w/-]*(\?.*)?$/.test(hash) && !document.getElementById(hash.slice(1)))
  location.replace('https://beta.galactique.org/' + hash)

const one = (selector) => document.querySelector(selector)
const menu = one('.menu')
const closeMenu = () => menu.setAttribute('aria-expanded', 'false')
menu.addEventListener('click', () => {
  const open = menu.getAttribute('aria-expanded') !== 'true'
  menu.setAttribute('aria-expanded', String(open))
  if (open) one('#nav a').focus()
})
one('#nav').addEventListener('click', closeMenu)
for (const event of ['focusin', 'click'])
  document.addEventListener(event, (e) => {
    if (!e.target.closest('header')) closeMenu()
  })
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    closeMenu()
    menu.focus()
  }
})
document.documentElement.classList.add('ready')

if (home) {
  const choices = Array.from(document.querySelectorAll('[data-view]'))
  const panels = choices.map((button) => document.getElementById(button.getAttribute('aria-controls')))
  const dialog = one('dialog')
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let current = 0
  function show(i) {
    current = (i + choices.length) % choices.length
    for (const [j, link] of choices.entries()) {
      if (j === current) link.setAttribute('aria-current', 'true')
      else link.removeAttribute('aria-current')
      panels[j].hidden = j !== current
    }
    one('#progress').textContent = current + 1 + ' / ' + choices.length
  }
  function move(i) {
    show(i)
    history.replaceState(null, '', choices[current].hash)
  }
  function followHash() {
    const match = choices.findIndex((item) => item.hash === location.hash)
    if (match !== -1) {
      show(match)
      one('.tabs').scrollIntoView({ block: 'start' })
    }
  }
  show(0)
  followHash()
  window.addEventListener('hashchange', followHash)
  for (const [i, link] of choices.entries()) {
    link.onclick = (e) => {
      e.preventDefault()
      move(i)
    }
    link.onkeydown = (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
      e.preventDefault()
      move(
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? choices.length - 1
            : i + (e.key === 'ArrowRight' ? 1 : -1),
      )
      choices[current].focus()
    }
    panels[i].querySelector('.preview').onclick = (e) => {
      dialog.querySelector('div').replaceChildren(e.currentTarget.querySelector('img').cloneNode())
      dialog.showModal()
      dialog.querySelector('div').scrollTo(0, 0)
    }
  }
  dialog.querySelector('button').onclick = () => dialog.close()
  dialog.onclick = (e) => {
    if (e.target === dialog) dialog.close()
  }
  for (const tile of document.querySelectorAll('[data-open]')) {
    tile.onclick = (e) => {
      e.preventDefault()
      move(choices.findIndex((t) => t.dataset.view === tile.dataset.open))
      choices[current].focus({ preventScroll: true })
      home.scrollIntoView({ behavior: motion.matches ? 'instant' : 'smooth' })
    }
  }
  for (const [id, step] of [
    ['#prev', -1],
    ['#next', 1],
  ]) {
    one(id).onclick = () => {
      move(current + step)
      if (one('.tabs').getBoundingClientRect().bottom < 0)
        one('.tabs').scrollIntoView({ behavior: motion.matches ? 'instant' : 'smooth' })
    }
  }
} else {
  const q = one('#query'),
    area = one('#area'),
    edition = one('#edition')
  const norm = (t) =>
    t
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
  const groups = Array.from(document.querySelectorAll('.group'), (group) => ({
    group,
    name: norm(group.querySelector('h2').textContent + ' ' + group.dataset.terms),
    rows: Array.from(group.querySelectorAll('article'), (row) => ({
      row,
      text: norm(row.textContent + ' ' + row.dataset.ids),
      access: row.dataset.edition === 'managed' ? 'managed' : 'demo',
    })),
  }))
  function filter() {
    let matches = 0
    const words = norm(q.value).split(' ')
    for (const { group, name, rows } of groups) {
      let total = 0
      const relevant = words.filter(
        (word) => !name.includes(word) || rows.some((r) => r.text.includes(word)),
      )
      for (const { row, text, access } of rows) {
        row.hidden = Boolean(
          (area.value && group.dataset.area !== area.value) ||
          (edition.value && edition.value !== access) ||
          !relevant.every((word) => text.includes(word)),
        )
        if (!row.hidden) total++
      }
      group.hidden = !total
      matches += total
    }
    one('#matches').textContent = matches + (matches === 1 ? ' feature' : ' features')
    one('#empty').hidden = matches > 0
  }
  for (const field of [q, area, edition])
    field.addEventListener('input', () => {
      if (one('.directory').getBoundingClientRect().top < 0) one('.directory').scrollIntoView()
      filter()
    })
  one('#reset').onclick = () => {
    q.value = area.value = edition.value = ''
    filter()
    q.focus()
  }
  filter()
}
