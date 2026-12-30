// Before anything goes live: is every game whole, does each page stand on its own, and does every link lead somewhere?   node .github/check.mjs
// The games are listed in games.json. A new one gets a folder under docs/ with play/index.html, LICENSES.txt and a page of its own, and an article on the home page.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'

const HOME = 'https://dionnedeh.github.io/Nyx-and-Luna/', MB = 1048576
const wrong = [], hash = text => createHash('sha256').update(text).digest('base64'), read = f => existsSync(f) ? readFileSync(f, 'utf8') : (wrong.push(f + ' is missing'), '')
const games = JSON.parse(readFileSync('.github/games.json', 'utf8')), readme = read('README.md'), home = read('docs/index.html')
const zips = games.map(g => join('docs', g.folder, g.zip))
if (!games.length || new Set(games.map(g => g.folder)).size !== games.length) wrong.push('games.json has to list every game once')

for (const { folder, name, version, zip } of games) {
  const say = text => wrong.push(`${name}: ${text}`), at = join('docs', folder)
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(folder) || !/^[a-z0-9.-]+\.zip$/.test(zip) || !/^\d+\.\d+\.\d+$/.test(version)) say('games.json has a folder, version or ZIP name of another form')

  // the game: whole, locked to its own script, and silent towards other sites
  const game = read(join(at, 'play/index.html')), policy = game.match(/Content-Security-Policy" content="([^"]*)"/)?.[1] ?? ''
  const from = game.indexOf('\n<script>') + 9, to = game.indexOf('</script>', from), script = game.slice(from, to), lock = policy.match(/script-src 'sha256-([A-Za-z0-9+/=]+)'/)?.[1]
  if (from < 9 || to < 0 || !lock || hash(script) !== lock) say('the security policy does not fit the script, so the game would be dead')
  if (!policy.startsWith("default-src 'none'") || /connect-src|https?:|\*/.test(policy)) say('the security policy lets the game reach other sites')
  if (!/<\/body>\s*<\/html>\s*$/.test(game)) say('the game is cut short')
  const around = game.slice(0, from) + game.slice(to)
  if (/<(script|img|link|iframe|video|audio)[^>]+(src|href)=["']?(https?:)?\/\//i.test(around)) say('the game loads something from another site')
  if (/__QA__|debugNyx|\/home\/[a-z]+\/|\/tmp\/|C:\\+Users/.test(game)) say("something for testing, or a path from somebody's computer, is inside the game")
  if (!game.includes(`v${version}<`)) say(`the game does not call itself v${version}`)

  // what stands around it
  const page = read(join(at, 'index.html'))
  if (!page.includes(`Version ${version}. `)) say(`its page has to name version ${version}`)
  if (!page.includes(`href="${zip}"`) || !page.includes('href="play/"')) say('its page has to link to the game and the ZIP')
  if (!readme.includes(`version ${version}`) || !readme.includes(`${HOME}${folder}/`)) say(`README.md has to name version ${version} and link to its page`)
  if (!home.includes(`id="${folder}"`) || !home.includes(`href="${folder}/play/"`) && !home.includes(`href="${folder}/"`)) say('the home page does not show it')
  if (read(join(at, 'LICENSES.txt')).length < 500) say('its licences are missing')
}
for (const f of readdirSync('docs')) if (statSync(join('docs', f)).isDirectory() && !games.some(g => g.folder === f)) wrong.push(`docs/${f} is not in games.json`)

// the pages by hand: no script, one style sheet, nothing from elsewhere, and what a shared link shows
const pages = [['docs/index.html', ''], ...games.map(g => [join('docs', g.folder, 'index.html'), g.folder + '/'])]
for (const [file, path] of pages) {
  const page = read(file)
  if (/<script|<style|\sstyle=|\son[a-z]+=/i.test(page)) wrong.push(file + ' should hold no script and no style of its own')
  if (!/Content-Security-Policy" content="default-src 'none'; img-src 'self' data:; (media-src 'self'; )?style-src 'self'; base-uri 'none'; form-action 'none'"/.test(page)) wrong.push(file + ' has another security policy')
  for (const [, link] of page.matchAll(/(?:src|poster)="([^"]+)"/g)) if (/^([a-z]+:|\/\/)/i.test(link)) wrong.push(`${file} loads ${link} from elsewhere`)
  for (const tag of ['og:title', 'og:description', 'og:image:alt']) if (!page.includes(`property="${tag}"`)) wrong.push(`${file} has no ${tag}`)
  if (!page.includes(`property="og:url" content="${HOME}${path}"`) || !page.includes(`rel="canonical" href="${HOME}${path}"`)) wrong.push(file + ' names another address than its own')
  if (!page.includes(`property="og:image" content="${HOME}${path}cover.jpg"`) || !existsSync(join(dirname(file), 'cover.jpg'))) wrong.push(file + ' has no picture for shared links')
}

// every link to a file. The ZIPs are packed after this check
for (const [file, text] of [['README.md', readme], ...pages.map(([f]) => [f, read(f)])]) for (const [, a, b] of text.matchAll(/\]\(([^)\s]+)\)|(?:src|href|poster)="([^"]+)"/g)) {
  const [bare, mark] = (a || b).split('#'); let f = bare.replace(/\?.*/, '')
  if (f.startsWith(HOME)) f = 'docs/' + f.slice(HOME.length); else if (/^[a-z]+:/i.test(f)) continue; else f = f ? join(dirname(file), f) : file
  if (zips.includes(f)) continue; if (f.endsWith('/')) f += 'index.html'
  if (!existsSync(f) || statSync(f).isDirectory()) wrong.push(`${file} points at ${f}, which is not here`); else if (mark && f.endsWith('.html') && !read(f).includes(`id="${mark}"`)) wrong.push(`${file} points at #${mark}, which ${f} does not have`)
}
let all = 0; for (const f of readdirSync('.', { recursive: true })) if (!f.startsWith('.git/') && statSync(f).isFile()) { const { size } = statSync(f); if (f.startsWith('docs/')) all += size; if (size > 95 * MB) wrong.push(f + ' is too large for GitHub') }
if (all > 900 * MB) wrong.push(`docs/ holds ${Math.round(all / MB)} MB, and GitHub Pages stops at 1 GB`)

if (wrong.length) { console.error('Not ready:\n- ' + [...new Set(wrong)].join('\n- ')); process.exit(1) }
console.log(`Ready: ${games.map(g => `${g.name} ${g.version}`).join(', ')}. Every game is whole, nothing loads from elsewhere, every link leads somewhere, and docs/ holds ${Math.round(all / MB)} MB`)
