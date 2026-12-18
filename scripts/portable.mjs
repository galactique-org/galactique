import { build, buildSync } from 'esbuild'
import { readFileSync as read, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
const demo = process.argv[2] === '--public-demo'
const load = (path) => read('dist/' + path, 'utf8')
const bundles = ['pglite.wasm', 'initdb.wasm', 'pglite.data'].map((file) =>
  gzipSync(read('node_modules/@electric-sql/pglite/dist/' + file)).toString('base64'),
)
if (demo) bundles.push(gzipSync(read('dist/harbor.tar')).toString('base64'))
const { outputFiles } = await build({
  entryPoints: [demo ? 'scripts/harbor.ts' : 'server/browser.ts'],
  write: false,
  platform: 'browser',
  format: 'esm',
  target: 'es2023',
  minify: true,
  bundle: true,
  plugins: [
    {
      name: 'omit-node-only-pglite-adapters',
      setup(build) {
        // PGlite also ships a Node filesystem. Only IndexedDB is used by the portable bundle.
        build.onResolve(
          { filter: /^(node:.*|fs|path|module|url|child_process|crypto|os|util|stream)$/ },
          (args) => ({ path: args.path, namespace: 'node-only' }),
        )
        build.onLoad({ filter: /.*/, namespace: 'node-only' }, () => ({
          contents: 'module.exports={}',
          loader: 'js',
        }))
      },
    },
  ],
})
const inline = (text) => text.replace(/<\/script/gi, '<\\/script')
// The hosted client caches the framework independently. Rejoin the emitted
// modules so the standalone demo never fetches a chunk from the network.
const portableClient = (path) =>
  buildSync({
    entryPoints: ['dist/' + path],
    bundle: true,
    format: 'esm',
    target: 'es2023',
    minify: true,
    write: false,
  }).outputFiles[0].text
const html = load('index.html')
  .replace(/<link [^>]*rel="modulepreload"[^>]*>/g, '')
  .replace(/<link [^>]*href="\/([^"]+.css)"[^>]*>/g, (_, path) => {
    const css = load(path).replace(
      /url\(\/?(assets\/[^)]+)\)/g,
      (_, font) => 'url(data:font/woff2;base64,' + read('dist/' + font).toString('base64') + ')',
    )
    return '<style>' + css + '</style>'
  })
  .replace(
    /<script [^>]*src="\/([^"]+.js)"[^>]*><\/script>/,
    (_, path) =>
      '<script type="module">const bundles=' +
      JSON.stringify(bundles) +
      ';' +
      inline(outputFiles[0].text) +
      '</script><script type="module">' +
      inline(portableClient(path)) +
      '</script>',
  )
if (!html.includes('const bundles=') || !html.includes('<style>') || /<script[^>]+src=/.test(html))
  throw Error('Could not inline the build')
const notices = [
  'react',
  'react-dom',
  'scheduler',
  'orderedmap',
  'prosemirror-commands',
  'prosemirror-history',
  'prosemirror-inputrules',
  'prosemirror-keymap',
  'prosemirror-model',
  'prosemirror-schema-list',
  'prosemirror-state',
  'prosemirror-transform',
  'prosemirror-view',
  'rope-sequence',
  'w3c-keyname',
  'lucide-react',
  '@electric-sql/pglite',
  '@fontsource/inter',
  'zod',
  'pptxgenjs',
  'jszip',
  'pako',
  'lie',
  'immediate',
  'readable-stream',
  'inherits',
  'string_decoder',
  'util-deprecate',
  'core-util-is',
  'isarray',
  'process-nextick-args',
  'safe-buffer',
  'setimmediate',
]
  .map((name) => {
    const dir = 'node_modules/' + name + '/'
    return (
      name +
      ' ' +
      JSON.parse(read(dir + 'package.json', 'utf8')).version +
      '\n\n' +
      read(
        dir +
          ({
            jszip: 'LICENSE.markdown',
            lie: 'license.md',
            immediate: 'LICENSE.txt',
            isarray: 'README.md',
            'process-nextick-args': 'license.md',
            setimmediate: 'LICENSE.txt',
          }[name] || 'LICENSE'),
        'utf8',
      )
    )
  })
  .join('\n\n')
if (!demo) writeFileSync('docs/THIRD_PARTY_NOTICES.txt', notices)
const credits = '<script type="text/plain" id="third-party-notices">' + inline(notices) + '</script>'
writeFileSync(
  demo ? 'dist/harbor.html' : 'Galactique.html',
  html.replace('</body>', () => credits + '</body>'),
)
