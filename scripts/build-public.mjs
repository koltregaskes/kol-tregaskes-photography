// Build the published site into a NEW directory from public-files.txt.
// Never deploys and never deletes. Fails on a missing entry, a symlink, a path
// outside the repo, or authoring source (docs, tests, scripts, configs, agent
// files, Markdown outside news-digests).
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { buildGallery } from './build-gallery.mjs'
import { buildSitemap } from './generate-sitemap.mjs'

const BLOCKED = /^(docs|design|tests|scripts|portfolio|\.github|\.git|node_modules)\/|^(readme|security|code_of_conduct|design|agent-readiness|agents|claude)\.md$|^package(-lock)?\.json$|(^|\/)\.env|\.(py|ps1|ya?ml|sh)$/i

export function readAllowlist(root = '.') {
  return fs.readFileSync(path.join(root, 'public-files.txt'), 'utf8')
    .split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'))
}

function normalise(entry) {
  const dir = entry.endsWith('/')
  const n = path.posix.normalize(entry).replace(/^\.\//, '').replace(/\/$/, '')
  if (!n || n === '.' || n.startsWith('..') || path.posix.isAbsolute(n) || entry.includes(String.fromCharCode(92)) || entry.includes(':')) {
    throw new Error('Unsafe entry: ' + entry)
  }
  return { rel: n, dir }
}

// Refuse a symlink anywhere on the path, and anything that resolves outside root.
function assertReal(root, rel, wantDir) {
  const realRoot = fs.realpathSync(root)
  let cur = root
  for (const part of rel.split('/')) {
    cur = path.join(cur, part)
    if (!fs.existsSync(cur)) throw new Error('Missing allowlisted path: ' + rel)
    if (fs.lstatSync(cur).isSymbolicLink()) throw new Error('Symlink in public tree: ' + rel)
  }
  const st = fs.lstatSync(cur)
  if (wantDir ? !st.isDirectory() : !st.isFile()) throw new Error((wantDir ? 'Not a folder: ' : 'Not a file: ') + rel)
  const real = fs.realpathSync(cur)
  if (real !== realRoot && !real.startsWith(realRoot + path.sep)) throw new Error('Path escapes the repo: ' + rel)
}

function walk(root, rel) {
  return fs.readdirSync(path.join(root, rel), { withFileTypes: true }).flatMap(e => {
    const child = rel + '/' + e.name
    if (e.isSymbolicLink()) throw new Error('Symlink in public tree: ' + child)
    return e.isDirectory() ? walk(root, child) : [child]
  })
}

export function publicFiles(root = '.') {
  const files = []
  for (const entry of readAllowlist(root)) {
    const { rel, dir } = normalise(entry)
    assertReal(root, rel, dir)
    files.push(...(dir ? walk(root, rel) : [rel]))
  }
  for (const f of files) {
    if (BLOCKED.test(f) || (/\.md$/i.test(f) && !f.startsWith('news-digests/'))) throw new Error('Authoring source cannot be published: ' + f)
  }
  if (new Set(files).size !== files.length) throw new Error('Duplicate public file')
  return files.sort()
}

export function build(output, root = '.') {
  if (fs.existsSync(output)) throw new Error('Output already exists; choose a new directory (nothing deleted)')
  const files = publicFiles(root)
  for (const f of files) {
    const target = path.join(output, f)
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.copyFileSync(path.join(root, f), target)
  }
  return files
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const i = process.argv.indexOf('--output')
  if (i < 0 || !process.argv[i + 1]) { console.error('Usage: node scripts/build-public.mjs --output <new dir>'); process.exit(2) }
  const output = process.argv[i + 1]
  const analyticsCode = process.env.KTP_GOATCOUNTER_CODE
  if (analyticsCode && !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(analyticsCode)) {
    throw new Error('KTP_GOATCOUNTER_CODE must be a GoatCounter site code')
  }

  const files = build(output)
  const gallery = await buildGallery(output, files)
  const sitemap = buildSitemap(undefined, { gallery })
  fs.writeFileSync(path.join(output, 'sitemap.xml'), sitemap)

  if (analyticsCode) {
    const endpoint = `https://${analyticsCode}.goatcounter.com/count`
    for (const file of files.filter(file => file.endsWith('.html'))) {
      const target = path.join(output, file)
      const html = fs.readFileSync(target, 'utf8')
        .replace("script-src 'self';", "script-src 'self' https://gc.zgo.at/count.js;")
        .replace("connect-src 'self';", `connect-src 'self' ${endpoint};`)
        .replace('</head>', `    <script async src="https://gc.zgo.at/count.js" data-goatcounter="${endpoint}"></script>\n</head>`)
        .replace('This site currently runs without analytics.', 'This site uses GoatCounter to count visits and see which pages people read. It records aggregate statistics such as page paths, referring sites and browser or device information. GoatCounter uses IP addresses and browser user agents temporarily to identify repeat visits. See the <a href="https://www.goatcounter.com/help/privacy">GoatCounter privacy policy</a>.')
      fs.writeFileSync(target, html)
    }
  }
  console.log(`Public artifact built: ${files.length} files; no docs, tests, scripts or configs.`)
}
