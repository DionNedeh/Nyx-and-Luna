// Pack each game to play without the internet, from the same file that is played online.   node .github/pack.mjs
// The ZIPs are made while publishing and never kept in the repository, so they can never be another version than the page.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { crc32, deflateRawSync } from 'node:zlib'

const lines = text => Buffer.from(text.replace(/\r?\n/g, '\r\n'))
for (const { folder, name, version, zip } of JSON.parse(readFileSync('.github/games.json', 'utf8'))) {
  const at = join('docs', folder), files = [['index.html', readFileSync(join(at, 'play/index.html'))], ['PLAY.txt', lines(readFileSync(`.github/play/${folder}.txt`, 'utf8').replaceAll('{version}', version))], ['LICENSES.txt', lines(readFileSync(join(at, 'LICENSES.txt'), 'utf8'))]]
  const parts = [], index = []; let to = 0
  for (const [title, data] of files) {
    const n = Buffer.from(title), z = deflateRawSync(data, { level: 9 }), head = Buffer.alloc(30), entry = Buffer.alloc(46)
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x800, 6); head.writeUInt16LE(8, 8); head.writeUInt16LE(0x5c21, 12); head.writeUInt32LE(crc32(data), 14); head.writeUInt32LE(z.length, 18); head.writeUInt32LE(data.length, 22); head.writeUInt16LE(n.length, 26)
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 4); head.copy(entry, 6, 4, 30); entry.writeUInt32LE(to, 42)
    parts.push(head, n, z); index.push(entry, n); to += 30 + n.length + z.length
  }
  const list = Buffer.concat(index), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(list.length, 12); end.writeUInt32LE(to, 16)
  const whole = Buffer.concat([...parts, list, end]); writeFileSync(join(at, zip), whole); console.log(`${join(at, zip)}, ${name} ${version}, ${(whole.length / 1e6).toFixed(1)} MB`)
}
