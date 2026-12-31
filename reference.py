"""Exhaustive subset check using rational playback coordinates. Python 3.12, Node 24."""

from copy import deepcopy
from fractions import Fraction
from itertools import combinations
import json
from pathlib import Path
from random import Random
import subprocess

SEED = 561829
TRIALS = 600
BATCH = """
import { solve, plan } from './core.mjs'
import { readFileSync } from 'node:fs'
const records = JSON.parse(readFileSync(0, 'utf8'))
const selected = records.map(x => {
  const {keys,cost,frontier,needed,ways,uses}=solve(x)
  // Never trust a reported count to bound an exhaustive test.
  const ranks = []
  if (BigInt(ways) > 2n**BigInt(x.points.length-2)) throw Error('invalid count')
  for (let i=0n;i<BigInt(ways);i++) {
    const candidate=plan(x,String(i))
    if(candidate.index!==String(i)) throw Error('invalid rank')
    ranks.push(candidate.keys)
  }
  const last = plan(x,'last')
  if (last.index !== String(BigInt(ways)-1n)) throw Error('invalid last')
  return {keys,cost,frontier,needed,ways,uses,ranks,last:last.keys}
})
console.log(JSON.stringify(selected))
"""


def problem(points, budget, tolerance=0, locks=()):
    return dict(points=points, budget=budget, tolerance=tolerance, locks=list(locks))


def fixtures():
    # Both middle points are interchangeable optima for the one spare key.
    yield problem([[0, 0, 0], [1, 1, 0], [2, 1, 0], [3, 0, 0]], 3)
    # Keeping a third key makes the exact-count optimum strictly worse.
    yield problem([[0, 0, 0], [1, 1, 0], [2, -1, 0], [3, 0, 0]], 3, 1)
    # Time matters even along a straight line in the image.
    yield problem([[99, 0, 0], [100, 0, 0], [101, 100, 0], [199, 100, 0]], 3, 5)
    yield problem([[0, 10000, -10000], [2000, -10000, 10000]], 2, 30000)
    # Exactly on a Euclidean tolerance boundary.
    yield problem([[3, 0, 0], [11, 3, -4], [14, 0, 0]], 2, 5)
    yield problem([[t, 20, 50] for t in range(9)], 8, 0, [7, 3, 1])
    yield problem([[0, -10000, -10000], [1000, 10000, 10000],
                   [2000, -10000, -10000]], 2, 28284)
    yield problem([[0, 9999, -9999], [1, -9999, 10000], [23, 9876, -9875],
                   [1009, -9000, -8000], [1987, 18, 99], [1999, 10000, -10000],
                   [2000, 9999, -9998]], 5, 5555, [2])
    yield problem([[i, i * i, i] for i in range(7)], 7, 30000, [3, 5, 2, 4, 1])


def generated():
    random = Random(SEED)
    for case in range(TRIALS):
        n = random.randint(3, 11)
        frames = (list(range(n)) if case % 3 == 0
                  else sorted(random.sample(range(2001), n)))
        limit = (1, 6, 400, 10000)[case % 4]
        points = []
        for frame in frames:
            if points and random.randrange(4) == 0:
                x, y = points[-1][1:]
            else:
                x = random.randint(-limit, limit)
                y = 0 if case % 5 == 0 else random.randint(-limit, limit)
            points.append([frame, x, y])
        locks = random.sample(range(1, n - 1), random.randint(0, min(n - 2, case % 5)))
        budget = random.randint(2 + len(locks), n)
        yield problem(points, budget, random.randint(0, limit), locks)


def displacement(points, keys):
    """Scan original timestamps, linearly replaying the retained path."""
    greatest = Fraction(0)
    segment = 0
    for i, (frame, x, y) in enumerate(points):
        if i == keys[segment]:
            segment += 1
            continue
        ta, xa, ya = points[keys[segment - 1]]
        tb, xb, yb = points[keys[segment]]
        elapsed = Fraction(frame - ta, tb - ta)
        dx = xa + elapsed * (xb - xa) - x
        dy = ya + elapsed * (yb - ya) - y
        greatest = max(greatest, dx * dx + dy * dy)
    return greatest


def enumerate_paths(case):
    points = case['points']
    n = len(points)
    required = {0, n - 1, *case['locks']}
    free = sorted(set(range(n)) - required)
    frontier = [None] * (n + 1)
    winners = []
    best = None
    for take in range(len(free) + 1):
        k = take + len(required)
        for added in combinations(free, take):
            indices = sorted(required.union(added))
            error = displacement(points, indices)
            if frontier[k] is None or error < frontier[k]:
                frontier[k] = error
            if k > case['budget']:
                continue
            pair = error, k
            if best is None or pair < best:
                best = pair
                winners = []
            if pair == best:
                winners.append(indices)
    needed = min(k for k, cost in enumerate(frontier)
                 if cost is not None and cost <= case['tolerance'] ** 2)
    expected = dict(keys=min(winners), ranks=sorted(winners), last=max(winners),
                    cost=best[0], frontier=frontier, needed=needed,
                    ways=str(len(winners)), uses=[str(sum(i in w for w in winners)) for i in range(n)])
    return expected, 2 ** len(free)


def ratio(value):
    assert type(value) is list and len(value) == 2
    a, b = value
    assert type(a) is int and type(b) is int and a >= 0 and b > 0
    return Fraction(a, b)


def verify(actual, expected):
    for field in ('keys', 'needed', 'ways', 'uses', 'ranks', 'last'):
        assert json.dumps(actual[field]) == json.dumps(expected[field]), field
    assert ratio(actual['cost']) == expected['cost'], 'cost'
    assert type(actual['frontier']) is list
    assert [None if x is None else ratio(x) for x in actual['frontier']] == expected['frontier']


def controls(tie, expected):
    variants = {
        'keys': [[0, 2, 3], [0, 1, 2, 3], [0, 3], [0, 0, 3], [1, 3]],
        'cost': [[0, 1], [1, 0], [1, 2], [1, 5], [1.0, 4]],
        'frontier': [tie['frontier'][:-1], [None] * 5,
                     [None, None, [1, 1], [1, 4], [1, 4]]],
        'needed': [2, 3, 5],
        'ways': ['1', 2, '02'],
        'last': [tie['keys']],
        'ranks': [list(reversed(tie['ranks'])), [tie['keys']]],
        'uses': [['2', '2', '1', '2'], ['2', '1', '1'], ['1'] * 4],
    }
    rejected = 0
    for field, corruptions in variants.items():
        for value in corruptions:
            altered = deepcopy(tie)
            altered[field] = value
            try:
                verify(altered, expected)
            except AssertionError:
                rejected += 1
            else:
                raise AssertionError(('corruption accepted', field, value))
    return rejected


def main():
    if not __debug__:
        raise RuntimeError('Enable Python assertions')
    cases = [*fixtures(), *generated()]
    response = subprocess.run(['node', '--input-type=module', '-e', BATCH], check=True,
                              cwd=Path(__file__).resolve().parent, text=True,
                              input=json.dumps(cases), stdout=subprocess.PIPE)
    outputs = json.loads(response.stdout)
    total = ties = nonmonotone = ranks = 0
    for i, (case, actual) in enumerate(zip(cases, outputs, strict=True)):
        expected, count = enumerate_paths(case)
        total += count
        ranks += len(expected["ranks"])
        ties += int(expected['ways'] != '1')
        costs = [c for c in expected['frontier'] if c is not None]
        nonmonotone += int(any(a < b for a, b in zip(costs, costs[1:])))
        try:
            verify(actual, expected)
        except Exception:
            print(json.dumps(dict(case=i, input=case, output=actual, expected=expected), default=str))
            raise
        if i == 0:
            rejected = controls(actual, expected)
    print(json.dumps(dict(seed=SEED, random=TRIALS, cases=len(cases), subsets=total,
                          tied_optima=ties, ranks=ranks, nonmonotone=nonmonotone, rejected=rejected)))


if __name__ == '__main__':
    main()
