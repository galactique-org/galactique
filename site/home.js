const views = {
  desk: 'Service desk workspace',
  people: 'People and leave workspace',
  agent: 'Galactique Agent conversation',
}
const screenImage = document.getElementById('screen')
const choices = document.querySelectorAll('[data-view]')
for (const button of choices) {
  button.addEventListener('click', () => {
    for (const item of choices) item.setAttribute('aria-pressed', String(item === button))
    screenImage.src = '/' + button.dataset.view + '.png'
    screenImage.alt = views[button.dataset.view]
  })
}
// Product links in the workflow guides use the public domain.
if (/^#[a-z][\w/-]*(\?.*)?$/.test(location.hash) && !['#tour', '#pricing'].includes(location.hash))
  location.replace('https://beta.galactique.org/' + location.hash)
