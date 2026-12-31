// Original positions and frame numbers are integer data. Error costs
// remain rational squared pixel distances throughout optimisation.
function check(ok, key) {
  if (!ok) throw new RangeError(key)
}
function integer(value, lo, hi, key) {
  check(Number.isSafeInteger(value) && value >= lo && value <= hi, key)
}
export function validate(x) {
  const fields = ['points', 'budget', 'locks', 'tolerance']
  check(
    x !== null &&
      typeof x === 'object' &&
      !Array.isArray(x) &&
      Object.keys(x).length === 4 &&
      fields.every((k) => Object.hasOwn(x, k)),
    fields.join(', '),
  )
  const { points, locks, budget, tolerance } = x
  check(Array.isArray(points) && points.length >= 2 && points.length <= 300, 'points (2–300)')
  let last = -1
  for (const [i, p] of points.entries()) {
    const key = 'points[' + i + ']'
    check(Array.isArray(p) && p.length === 3, key)
    integer(p[0], last + 1, 2000, key + '.frame')
    integer(p[1], -10000, 10000, key + '.x')
    integer(p[2], -10000, 10000, key + '.y')
    last = p[0]
  }
  check(
    Array.isArray(locks) &&
      locks.length <= points.length - 2 &&
      new Set(locks).size === locks.length,
    'locks',
  )
  for (const i of locks) integer(i, 1, points.length - 2, 'locks')
  integer(
    budget,
    locks.length + 2,
    points.length,
    'budget (' + (locks.length + 2) + '–' + points.length + ')',
  )
  integer(tolerance, 0, 30000, 'tolerance (0–30000)')
}
export function decode(bytes) {
  check(bytes.byteLength <= 65536, '64 KiB')
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  // Only integer literals occur in this format. Fail before JSON rounding.
  check(!/[0-9][.eE]/.test(text), 'integer literals')
  const x = JSON.parse(text)
  validate(x)
  return x
}
function numerator(a, b, p) {
  const left = b[0] - p[0],
    right = p[0] - a[0]
  const dx = (a[1] - p[1]) * left + (b[1] - p[1]) * right
  const dy = (a[2] - p[2]) * left + (b[2] - p[2]) * right
  return dx * dx + dy * dy
}
function compare(a, b) {
  // Rounded quotients are monotone. Resolve collisions by exact products.
  if (a.value !== b.value) return a.value - b.value
  if (a.num === b.num && a.den === b.den) return 0
  const left = BigInt(a.num) * BigInt(b.den),
    right = BigInt(b.num) * BigInt(a.den)
  return left < right ? -1 : left > right ? 1 : 0
}
function graph(points, locks) {
  const n = points.length,
    stop = new Set(locks)
  const edges = [],
    costs = [[0, 1]],
    ranks = new Int32Array(n * n).fill(-1)
  for (let i = 0; i < n - 1; i++) {
    for (let j = i + 1; j < n; j++) {
      let num = 0
      for (let k = i + 1; k < j; k++)
        num = Math.max(num, numerator(points[i], points[j], points[k]))
      const den = (points[j][0] - points[i][0]) ** 2
      if (num === 0) ranks[i * n + j] = 0
      else edges.push({ id: i * n + j, num, den, value: num / den })
      if (stop.has(j)) break
    }
  }
  edges.sort(compare)
  let prev
  for (const edge of edges) {
    if (!prev || compare(edge, prev) !== 0) costs.push([edge.num, edge.den])
    ranks[edge.id] = costs.length - 1
    prev = edge
  }
  return { costs, ranks }
}
// State (key count, last index). An infeasible rank is -1.
function frontierRanks(n, ranks) {
  const out = Array(n + 1).fill(-1)
  let prev = new Int32Array(n).fill(-1),
    next = new Int32Array(n)
  prev[0] = 0
  for (let k = 2; k <= n; k++) {
    next.fill(-1)
    for (let i = k - 2; i < n - 1; i++) {
      const a = prev[i]
      if (a < 0) continue
      for (let j = i + 1; j < n; j++) {
        const b = ranks[i * n + j]
        if (b < 0) break
        const w = Math.max(a, b)
        if (next[j] === -1 || next[j] > w) next[j] = w
      }
    }
    out[k] = next[n - 1]
    ;[prev, next] = [next, prev]
  }
  return out
}
// A prefix need only stay below the final threshold. Counting only
// minimax prefixes loses valid tied plans when a later segment dominates.
function choices(n, ranks, limit, count, requested) {
  const adj = Array.from({ length: n }, () => [])
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const rank = ranks[i * n + j]
      if (rank >= 0 && rank <= limit) adj[i].push(j)
    }
  const suffix = Array.from({ length: count }, () => Array(n).fill(0n))
  suffix[0][n - 1] = 1n
  for (let k = 1; k < count; k++) {
    for (let i = count - 1 - k; i < n - k; i++) {
      let total = 0n
      for (const j of adj[i]) total += suffix[k - 1][j]
      suffix[k][i] = total
    }
  }
  const ways = suffix[count - 1][0]
  check(ways > 0n, 'empty optimum')
  let rank = requested === 'last' ? ways - 1n : BigInt(requested)
  check(rank >= 0n && rank < ways, 'plan index')
  const index = String(rank)
  const keys = [0]
  for (let k = count - 2; k >= 0; k--) {
    for (const j of adj[keys.at(-1)]) {
      if (rank < suffix[k][j]) {
        keys.push(j)
        break
      }
      rank -= suffix[k][j]
    }
  }
  let prefix = Array(n).fill(0n)
  prefix[0] = 1n
  const uses = Array(n).fill(0n)
  for (let k = count - 1; k >= 0; k--) {
    const next = Array(n).fill(0n)
    for (let i = 0; i < n; i++) {
      if (!prefix[i] || !suffix[k][i]) continue
      uses[i] += prefix[i] * suffix[k][i]
      if (k) for (const j of adj[i]) if (suffix[k - 1][j]) next[j] += prefix[i]
    }
    prefix = next
  }
  return { keys, ways: String(ways), uses: uses.map(String), index }
}
export function audit(x, keys) {
  validate(x)
  const n = x.points.length
  check(
    Array.isArray(keys) &&
      keys.length >= 2 &&
      keys.length <= n &&
      keys[0] === 0 &&
      keys.at(-1) === n - 1,
    'keys',
  )
  for (const [i, v] of keys.entries()) integer(v, i ? keys[i - 1] + 1 : 0, n - 1, 'keys')
  check(
    x.locks.every((i) => keys.includes(i)),
    'locks',
  )
  let k = 1,
    peak = 0,
    best = { num: 0, den: 1, value: 0 }
  const errors = x.points.map((p, i) => {
    if (i > keys[k]) k++
    const a = x.points[keys[k - 1]],
      b = x.points[keys[k]]
    const num = numerator(a, b, p),
      den = (b[0] - a[0]) ** 2
    const e = { num, den, value: num / den }
    if (compare(e, best) > 0) {
      peak = i
      best = e
    }
    return Math.sqrt(e.value)
  })
  return {
    errors,
    peak,
    withinBudget: keys.length <= x.budget,
    withinTolerance: best.num <= best.den * x.tolerance ** 2,
    cost: [best.num, best.den],
  }
}
export function plan(x, requested = '0') {
  validate(x)
  check(
    typeof requested === 'string' && /^(?:last|0|[1-9][0-9]{0,99})$/.test(requested),
    'plan index',
  )
  const n = x.points.length,
    { ranks, costs } = graph(x.points, x.locks)
  const exact = frontierRanks(n, ranks)
  const frontier = exact.map((r) => (r < 0 ? null : costs[r]))
  let count = 2 + x.locks.length
  for (let i = count + 1; i <= x.budget; i++) if (exact[i] < exact[count]) count = i
  const needed = frontier.findIndex((c) => c && c[0] <= x.tolerance ** 2 * c[1])
  const pick = choices(n, ranks, exact[count], count, requested)
  const result = audit(x, pick.keys)
  const [num, den] = frontier[count]
  check(
    BigInt(result.cost[0]) * BigInt(den) === BigInt(num) * BigInt(result.cost[1]),
    'cost mismatch',
  )
  return { ...pick, ...result, frontier, needed }
}
export function solve(x) {
  return plan(x)
}
export function csv(x, r = solve(x)) {
  return (
    'frame,x,y,locked\r\n' +
    r.keys
      .map((i) =>
        [...x.points[i], +(i === 0 || i === x.points.length - 1 || x.locks.includes(i))].join(','),
      )
      .join('\r\n') +
    '\r\n'
  )
}
export function keyframes(x, r = solve(x)) {
  const t = x.points[0][0],
    duration = x.points.at(-1)[0] - t
  return r.keys.map((i) => {
    const [frame, a, b] = x.points[i]
    return {
      offset: (frame - t) / duration,
      transform: 'translate(' + a + 'px, ' + b + 'px)',
      easing: 'linear',
    }
  })
}
export function sourceCSV(x) {
  return (
    'frame,x,y,locked\n' +
    x.points
      .map((p, i) =>
        [...p, +(i === 0 || i === x.points.length - 1 || x.locks.includes(i))].join(','),
      )
      .join('\n') +
    '\n'
  )
}
export function fromCSV(text, budget, tolerance) {
  check(typeof text === 'string' && new TextEncoder().encode(text).length <= 65536, '64 KiB')
  const rows = text.trim().split(/\r?\n/)
  if (/^frame,x,y(,locked)?$/i.test(rows[0])) rows.shift()
  const points = [],
    locks = []
  for (const [i, line] of rows.entries()) {
    const fields = line.split(',').map((s) => s.trim())
    check(
      (fields.length === 3 || fields.length === 4) &&
        fields.every((s) => /^-?\d+$/.test(s)) &&
        (!fields[3] || /^[01]$/.test(fields[3])),
      'CSV #' + (i + 1),
    )
    points.push(fields.slice(0, 3).map(Number))
    if (i && i < rows.length - 1 && fields[3] === '1') locks.push(i)
  }
  const data = {
    points,
    locks,
    budget: Math.max(locks.length + 2, Math.min(points.length, budget)),
    tolerance,
  }
  validate(data)
  return data
}
