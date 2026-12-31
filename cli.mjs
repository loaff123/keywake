import { openSync, readSync, closeSync } from 'node:fs'
import { decode, solve, csv, keyframes } from './core.mjs'
import demo from './demo.mjs'
function read(file) {
  const fd = file === '-' ? 0 : openSync(file, 'r'),
    buf = Buffer.alloc(65537)
  let offset = 0
  try {
    while (offset < buf.length) {
      const count = readSync(fd, buf, offset, buf.length - offset)
      if (!count) break
      offset += count
    }
    return decode(buf.subarray(0, offset))
  } finally {
    if (fd !== 0) closeSync(fd)
  }
}
try {
  const [path, mode, ...extra] = process.argv.slice(2)
  if (!path || extra.length || ![undefined, '--csv', '--waapi'].includes(mode))
    throw Error('node cli.mjs demo|file.json|- [--csv|--waapi]')
  const x = path === 'demo' ? demo : read(path)
  const r = solve(x)
  process.stdout.write(
    mode === '--csv'
      ? csv(x, r)
      : JSON.stringify(mode === '--waapi' ? keyframes(x, r) : { input: x, ...r }, null, 2) + '\n',
  )
} catch (e) {
  console.error(e instanceof SyntaxError ? 'Invalid JSON' : e.message)
  process.exitCode = 1
}
