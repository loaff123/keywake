// One foreground solver at a time. Only the historical example uses published positions.
import assert from 'node:assert/strict'
import { cpus } from 'node:os'
import { performance } from 'node:perf_hooks'
import demo from './demo.mjs'
import { solve } from './core.mjs'

const seed = 561937
const families = ['zigzag', 'coast', 'walk', 'hold', 'ease', 'corner', 'scatter']
const size = 420
const historyId = size + 3
const budget = { msPerJob: 3000, peakKiB: 384 * 1024 }

function design(id) {
  assert(Number.isInteger(id) && id >= 0 && id <= historyId)
  if (id === historyId) return { family: 'historical', input: structuredClone(demo) }
  // One minimal counterexample to assuming that adding a key cannot hurt.
  if (id === 0)
    return {
      family: 'zigzag',
      input: {
        points: [
          [0, 0, 0],
          [1, 1, 0],
          [2, -1, 0],
          [3, 0, 0],
        ],
        locks: [],
        budget: 3,
        tolerance: 1,
      },
    }
  if (id === size + 2) {
    // A valley must be retained between successive plateaus. Each internal
    // plateau can use either shoulder. The final plateau already has a key.
    return {
      family: 'plateaus',
      input: {
        points: Array.from({ length: 300 }, (_, i) => [i, i % 3 === 0 ? 0 : 2, 0]),
        locks: [],
        budget: 200,
        tolerance: 1,
      },
    }
  }
  // Park-Miller streams are independent of generation and benchmark order.
  let state = seed + id * 262147
  function int(lo, hi) {
    state = (48271 * state) % 2147483647
    return lo + Math.floor(((state - 1) / 2147483646) * (hi - lo + 1))
  }
  const large = id >= size
  const family = large ? (id === size ? 'walk' : 'scatter') : families[id % families.length]
  const n = large ? 300 : int(9, 96)
  const points = []
  let frame = int(0, 80),
    x = 0,
    y = 0
  const split = int(2, n - 3)
  const width = int(3, 9)
  for (let i = 0; i < n; i++) {
    const step = id % 2 ? 1 : int(1, large ? 6 : 17)
    frame += step
    switch (family) {
      case 'zigzag':
        x = i * 10
        y = i % 2 ? 100 : -100
        break
      case 'coast':
        x = 3 * frame - 20
        y = 80 - 2 * frame
        break
      case 'walk':
        x += int(-30, 30)
        y += int(-30, 30)
        break
      case 'hold':
        if (i % width === 0) {
          x = int(-400, 400)
          y = int(-300, 300)
        }
        break
      case 'ease':
        x = Math.round((i * i) / 3)
        y = Math.round((i * i * (n - i)) / 100)
        break
      case 'corner':
        x = Math.min(i, split) * 25
        y = Math.max(0, i - split) * 20
        break
      case 'scatter':
        x = int(-10000, 10000)
        y = int(-10000, 10000)
        break
    }
    points.push([frame, x, y])
  }
  const fixed = new Set()
  const lockCount = large ? 0 : int(0, 4)
  while (fixed.size < lockCount) fixed.add(int(1, n - 2))
  const locks = [...fixed].sort((a, b) => a - b)
  return {
    family,
    input: {
      points,
      locks,
      budget: large ? (id === size ? 45 : 160) : int(locks.length + 2, Math.min(n, 24)),
      tolerance: int(0, 60),
    },
  }
}

// Rational squared displacement at the same instant. Products rounded to
// distinct floats have the right order. Resolve ambiguous equalities exactly.
function cmp([a, b], [c, d]) {
  const diff = a * d - c * b
  if (diff || (a === c && b === d)) return Math.sign(diff)
  const delta = BigInt(a) * BigInt(d) - BigInt(c) * BigInt(b)
  return delta < 0n ? -1 : delta > 0n ? 1 : 0
}
function scan(points, keys) {
  let cost = [0, 1],
    worst = -1,
    middle = -1,
    gap = 0
  for (let p = 1; p < keys.length; p++) {
    const a = keys[p - 1],
      b = keys[p]
    const [t0, x0, y0] = points[a],
      [t1, x1, y1] = points[b]
    for (let j = a + 1; j < b; j++) {
      const [t, x, y] = points[j]
      const dx = (x - x0) * (t1 - t) + (x - x1) * (t - t0)
      const dy = (y - y0) * (t1 - t) + (y - y1) * (t - t0)
      const value = [dx * dx + dy * dy, (t1 - t0) ** 2]
      if (cmp(value, cost) > 0) {
        cost = value
        worst = j
      }
      const distance = Math.min(t - t0, t1 - t)
      if (distance > gap) {
        gap = distance
        middle = j
      }
    }
  }
  return { cost, worst, middle }
}

function split(x, byError) {
  const keys = [0, ...x.locks, x.points.length - 1].sort((a, b) => a - b)
  let best = null
  for (;;) {
    const result = scan(x.points, keys)
    if (!best || cmp(result.cost, best.cost) < 0) best = { cost: result.cost, keys: keys.slice() }
    if (keys.length === x.budget || result.cost[0] === 0) return best
    const index = byError ? result.worst : result.middle
    keys.splice(
      keys.findIndex((v) => v > index),
      0,
      index,
    )
  }
}
const methods = {
  uniform: (x) => split(x, false),
  greedy: (x) => split(x, true),
  exact: solve,
}
function verify(input, { keys, cost }) {
  assert(keys.length <= input.budget && keys.length >= 2)
  assert.equal(keys[0], 0)
  assert.equal(keys.at(-1), input.points.length - 1)
  assert(keys.every((v, i) => Number.isInteger(v) && (!i || v > keys[i - 1])))
  for (const index of input.locks) assert(keys.includes(index))
  const observed = scan(input.points, keys).cost
  assert.equal(cmp(observed, cost), 0)
  return { px: Math.sqrt(observed[0] / observed[1]), count: keys.length }
}

function runCase(id, includeKeys = false) {
  const { family, input } = design(id)
  input.points.forEach(Object.freeze)
  Object.freeze(input.points)
  Object.freeze(input.locks)
  Object.freeze(input)
  const row = {
    id,
    family,
    n: input.points.length,
    budget: input.budget,
    locks: input.locks.length,
    ms: {},
  }
  const names = Object.keys(methods),
    plans = {}
  for (let i = 0; i < names.length; i++) {
    const name = names[(i + id) % names.length]
    const start = performance.now()
    plans[name] = methods[name](input)
    row.ms[name] = +(performance.now() - start).toFixed(6)
    row[name] = verify(input, plans[name])
    if (includeKeys) row[name].keys = plans[name].keys
  }
  row.ways = plans.exact.ways
  for (const name of ['uniform', 'greedy']) {
    const order = cmp(plans.exact.cost, plans[name].cost)
    assert(order < 0 || (order === 0 && row.exact.count <= row[name].count), id + ' ' + name)
    row[name].outcome = order < 0 ? 'error' : row.exact.count < row[name].count ? 'count' : 'tie'
  }
  if (id === 0) {
    assert.equal(row.exact.px, 1)
    assert.equal(row.exact.count, 2)
    assert.equal(cmp(plans.exact.frontier[3], [9, 4]), 0)
  }
  if (id === size + 2) {
    assert.equal(row.exact.px, 1)
    assert.equal(row.exact.count, 200)
    assert.equal(row.ways, String(2n ** 99n))
  }
  return row
}

function stats(values) {
  const a = [...values].sort((a, b) => a - b),
    n = a.length
  return {
    median: (a[Math.floor((n - 1) / 2)] + a[Math.floor(n / 2)]) / 2,
    p95: a[Math.ceil(0.95 * n) - 1],
    max: a[n - 1],
  }
}
function run() {
  for (let i = 1; i <= families.length; i++) runCase(i)
  const rows = Array.from({ length: size }, (_, i) => runCase(i))
  const stress = [size, size + 1, size + 2].map((i) => runCase(i))
  const comparisons = {},
    examples = {}
  for (const name of ['uniform', 'greedy']) {
    const gain = rows.map((r) => r[name].px - r.exact.px)
    const worstId = gain.indexOf(Math.max(...gain))
    const count = (key) => rows.filter((r) => r[name].outcome === key).length
    comparisons[name] = {
      lowerError: count('error'),
      fewerKeysAtEqualError: count('count'),
      ties: count('tie'),
      gainPx: stats(gain),
      worstId,
    }
    examples[name] = { id: worstId, input: design(worstId).input }
  }
  const timings = Object.fromEntries(
    Object.keys(methods).map((k) => [k, stats(rows.map((r) => r.ms[k]))]),
  )
  rows.push(runCase(historyId, true))
  const peakKiB = process.resourceUsage().maxRSS
  const slowest = Math.max(...rows.concat(stress).flatMap((r) => Object.values(r.ms)))
  const passed = slowest < budget.msPerJob && peakKiB < budget.peakKiB
  const summary = {
    synthetic: size,
    historyId,
    comparisons,
    timings,
    peakKiB,
    slowest,
    budget,
    passed,
  }
  const metadata = {
    seed,
    families,
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    cpu: cpus()[0].model,
  }
  const output = JSON.stringify({ summary, metadata, rows, stress, examples })
  assert(Buffer.byteLength(output) < 270000)
  console.log(output)
  if (!passed) process.exitCode = 1
}
if (process.argv.length === 2) run()
else {
  assert(process.argv.length === 4 && process.argv[2] === '--case' && /^\d+$/.test(process.argv[3]))
  console.log(JSON.stringify(design(+process.argv[3]).input, null, 2))
}
