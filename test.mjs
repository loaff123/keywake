import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import {
  audit,
  validate,
  solve,
  plan,
  fromCSV,
  sourceCSV,
  csv,
  decode,
  keyframes,
} from './core.mjs'
import storm, { hold, readings } from './demo.mjs'

const xy = (xs, budget = 2, tolerance = 0) => ({
  points: xs.map((x, i) => [i, x, 0]),
  budget,
  tolerance,
  locks: [],
})
const run = (input, ...args) =>
  spawnSync(process.execPath, ['cli.mjs', '-', ...args], { input, encoding: 'utf8' })
test('historical dates, protected events and projected positions', () => {
  assert.equal(readings.length, 31)
  assert.deepEqual(storm.points[9], [105, 545, 900])
  assert.deepEqual(storm.points[21], [240, 120, 882])
  assert.deepEqual(storm.points.at(-1), [360, 405, 54])
  for (const [name, x] of [
    ['storm', storm],
    ['hold', hold],
  ])
    assert.deepEqual(decode(readFileSync('examples/' + name + '.json')), x)
})
test('storm default, independent target and lock requirements', () => {
  const r = solve(storm)
  assert.equal(r.ways, '108')
  assert.deepEqual(
    r.keys.map((i) => storm.points[i][0]),
    [0, 72, 105, 120, 192, 240, 252, 288, 336, 360],
  )
  assert.equal(r.needed, 15)
  assert.equal(r.peak, 4)
  assert.equal(r.withinTolerance, false)
  assert.equal(solve({ ...storm, budget: r.needed }).withinTolerance, true)
  assert.equal(solve({ ...storm, budget: r.needed - 1 }).withinTolerance, false)
  assert.throws(
    () =>
      audit(
        storm,
        r.keys.filter((i) => i !== 9),
      ),
    /locks/,
  )
})
test('all storm alternatives are distinct and correctly counted', () => {
  const { ways, uses } = solve(storm),
    counts = uses.map(() => 0),
    seen = new Set()
  for (let i = 0; i < Number(ways); i++) {
    const r = plan(storm, String(i))
    seen.add(r.keys.join(','))
    for (const k of r.keys) counts[k]++
    assert.equal(r.cost[0] * 5184, r.cost[1] * 3753216)
  }
  assert.equal(seen.size, 108)
  assert.deepEqual(counts.map(String), uses)
  assert.deepEqual(plan(storm, 'last'), plan(storm, '107'))
  for (const arg of ['108', '-1', '00', 1, '1e2', '3'.repeat(101)])
    assert.throws(() => plan(storm, arg), /index/)
})
test('a straight line can contain a pause', () => {
  assert.deepEqual(solve(hold).keys, [0, 4, 7, 10])
  assert.deepEqual(solve(hold).cost, [0, 1])
  assert.equal(audit(hold, [0, 10]).withinTolerance, false)
})
test('exact count can be worse than a smaller plan', () => {
  const r = solve(xy([0, 1, -1, 0], 3, 1))
  assert.deepEqual(
    r.frontier.slice(2).map(([a, b]) => Math.sqrt(a / b)),
    [1, 1.5, 0],
  )
  assert.deepEqual(r.keys, [0, 3])
  assert.equal(r.needed, 2)
  assert.equal(r.withinTolerance, true)
})
test('translating and reversing time preserves cost and participation', () => {
  const x = {
    ...storm,
    locks: storm.locks.map((i) => 31 - i),
    points: storm.points.map(([t, a, b]) => [400 - t, b - 200, a + 30]).reverse(),
  }
  const r = solve(x),
    s = solve(storm)
  assert.deepEqual(r.uses, s.uses.reverse())
  assert.equal(BigInt(r.cost[0]) * BigInt(s.cost[1]), BigInt(s.cost[0]) * BigInt(r.cost[1]))
})
test('maximal numerator and tiny positive cost', () => {
  const x = {
    ...xy([0, 1, 0]),
    points: [
      [0, -10000, -10000],
      [1, 10000, 10000],
      [2000, -10000, -10000],
    ],
  }
  assert.deepEqual(solve(x).cost, [3200000000000000, 4000000])
  x.points = [
    [0, 0, 0],
    [1, 0, 0],
    [2000, 1, 0],
  ]
  assert.deepEqual(solve(x).cost, [1, 4000000])
  assert.equal(solve(x).withinTolerance, false)
})
test('full locks and two-key jobs', () => {
  const r = solve({ ...xy([0, 1, 2], 3), locks: [1] })
  assert.equal(r.frontier[2], null)
  assert.deepEqual(r.keys, [0, 1, 2])
  assert.equal(solve(xy([0, 0])).ways, '1')
  assert.equal(audit(xy([0, 0, 0]), [0, 1, 2]).withinBudget, false)
})
test('invalid project and plan inputs fail explicitly', () => {
  for (const extra of [
    { locks: [9, 9] },
    { locks: [0] },
    { locks: [31] },
    { budget: 3 },
    { budget: 33 },
    {
      points: [
        [0, 0, 0],
        [0, 0, 0],
      ],
    },
    {
      points: [
        [0, 0, 0],
        [2001, 0, 0],
      ],
    },
    { tolerance: 1.1 },
    { other: 0 },
    { tolerance: NaN },
  ])
    assert.throws(() => validate({ ...storm, ...extra }), RangeError)
  for (const keys of [[0], [0, 6, 6, 31], [0, 9, 21, 30], [0, 9, 8, 21, 31]])
    assert.throws(() => audit(storm, keys))
})
test('integer CSV round trip and malformed rows', () => {
  assert.deepEqual(fromCSV(sourceCSV(storm), 10, 15), storm)
  const cut = fromCSV(csv(storm), 32, 0)
  assert.equal(cut.points.length, 10)
  assert.deepEqual(cut.locks, [2, 5])
  for (const raw of ['0,0,0\n2,=1,2', 'frame,x,y\n1,1,1', '1,2,3\n2,0,0,2', ' '.repeat(65537)])
    assert.throws(() => fromCSV(raw, 2, 0))
})
test('animation has relative offsets with nonzero start', () => {
  const x = fromCSV('10,1,1\n11,4,2,1\n14,0,-1', 3, 1)
  const k = keyframes(x)
  assert.deepEqual(
    k.map((p) => p.offset),
    [0, 0.25, 1],
  )
  assert.equal(k[2].transform, 'translate(0px, -1px)')
  assert(k.every((p) => p.easing === 'linear'))
})
test('stdin matches library and rejects malformed files without partial stdout', () => {
  const s = JSON.stringify(storm)
  assert.deepEqual(JSON.parse(run(s).stdout), { input: storm, ...solve(storm) })
  assert.equal(run(s, '--csv').stdout, csv(storm))
  for (const input of [
    '{',
    Buffer.from([255]),
    s + ' '.repeat(65536),
    s.replace('15}', '1e-500}'),
    s.replace('15}', '1.00000000000000001}'),
  ]) {
    const res = run(input)
    assert.equal(res.status, 1)
    assert.equal(res.stdout, '')
  }
  assert.equal(run(s, '--bad').status, 1)
})
