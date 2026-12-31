# Which keys can an editor remove?

A map marker needs to reach its cue on time. A purely geometric distance to a line misses pauses and changes of speed. [Adobe's interpolation guide](https://helpx.adobe.com/after-effects/desktop/animate-in-after-effects/animation-keyframes/keyframe-interpolation.html) distinguishes spatial and temporal interpolation. The [trajectory study](https://ica-proc.copernicus.org/articles/2/128/2019/) motivates checking positions at equal times. The intended editing workflow is a design hypothesis. There were no user trials or comparisons with commercial editors.

## Worked example and rights

[NOAA / National Hurricane Center report AL122005, Table 1](https://www.nhc.noaa.gov/data/tcr/AL122005_Katrina.pdf#page=17) supplies the numerical facts in demo.mjs. Take the 31 regular six-hour positions from 23 August 2005 18 UTC through 31 August 06 UTC. Insert only the Florida landfall at 25 August 22:30 UTC (26.0° N, 80.1° W). Lock this sample and 28 August 18 UTC, the peak wind cue. Use half-hour frames starting at 0. For tenths of degrees north N and west W use x = 5(910 − W), y = 6(410 − N), increasing downward. This is an illustrative historical graphic. It cannot measure geographic accuracy or forecast a storm.

All graphics are generated from coordinates. No third-party artwork, maps or report pages are bundled. Code and original illustrations use the MIT licence. Node and the browser provide all runtime features. QA uses Playwright (Apache-2.0), greenlet (MIT and PSF licences), pyee (MIT), typing_extensions (PSF-2.0) and axe-core (MPL-2.0). These tools and Chromium are installed separately. The seven site files in release.py include the licence and no network data clients. The editor reads local files and creates downloads in memory.

## Optimisation and its boundaries

The editor and CLI call the same solver. An edge from sample i to j is allowed if it skips no interior lock. Its cost is the largest squared distance from a source position to the position interpolated on that edge **at the same frame**. On each original interval the displacement vector is affine. Its Euclidean norm is convex, so an endpoint attains the maximum. Testing the supplied positions therefore bounds even fractional times under linear playback. The plotted trace samples every integer frame. Drawing segments between those plotted values does not determine subframe error.

Multiply each coordinate difference by the edge duration before squaring. The resulting numerator is at most 2 × (20000 × 2000)² = 3.2 × 10¹⁵, below the exact integer limit of binary64. The denominator is duration squared. Rounded division preserves weak ordering. Equal rounded quotients are compared by exact BigInt cross products. Store one integer rank per distinct rational value, including zero. Displayed distances are rounded. The target comparison uses integers.

Let F(k,j) be the smallest possible worst rank ending at j with exactly k keys. Start at F(1,0) = 0. Take the minimum over legal predecessors i of max(F(k−1,i), rank(i,j)), ignoring unreachable states. Every feasible edit has such a last edge, and replacing its prefix by a better one cannot increase the maximum. Scan all feasible final counts up to the ceiling, breaking ties toward fewer keys. Scan the whole frontier separately for the first count meeting a tolerance. Case 0 has optimal errors 1, 1.5 and 0 at counts 2, 3 and 4. Binary search on exact counts can fail.

Keep every edge under or equal to the chosen optimum. A later bottleneck can hide a worse prefix, so counting only best prefixes would miss ties. Count suffix paths by remaining edges with BigInt. At each key, combine prefix and suffix counts with complementary lengths for participation. To select a rank, subtract blocks of suffix counts in index order. All resulting paths have optimal cost and use the fewest keys at that cost. This costs O(n³) arithmetic operations and O(n²) stored numbers, including a sort of O(n²) edges. Counts may take O(n) bits each. The implementation recomputes synchronously on plan changes, so large inputs can briefly stall a browser.

## Acceptance and observations

| Gate | Recorded outcome |
| --- | --- |
| Independent exhaustive check on ≥500 small tracks, no mismatch | Python Fraction enumeration, seed 561829, 609 cases, 41,643 subsets, 650 ranks, 29 cases with ties. 79 cases had an increasing exact-count step. |
| Reject ≥12 damaged outputs | 25 rejected, including altered keys, costs, participation, tolerance count and order. See controls in reference.py. |
| Same inputs and key caps on ≥300 synthetic cases, never worse than either baseline | 420 cases, seed 561937. Every output rescored and checked for locks and budget. |
| 300 samples, each job below 3000 ms, process below 384 MiB | Exact solver took 333.4, 309.3 and 350.4 ms on walk, scatter and plateaus. Benchmark peak 101300 KiB. Plateaus gave 2⁹⁹ optima with 200 keys at 1 px. |
| Export and replay, no unexpected requests or console errors | 12 Node tests. Chromium replay of 361 frames peaked at 26.9072 px on frame 48. Endpoints and cues within 0.01 px. Keyboard, import failure, reload and exports checked on four widths. |

Each baseline begins with all fixed keys. Greedy adds the earliest worst-error sample, while the time-spacing baseline (uniform in the logs) adds the earliest sample farthest in time from the nearest key. Both retain their best prefix and stop at zero error or the same ceiling. Runs use the same single foreground thread and resource caps, rotate method order and warm up seven jobs. Timings exclude input generation and independent scoring. The exact method also computes the entire frontier and tie statistics.

| Baseline | Lower peak with KeyWake | Equal peak, fewer keys | Tie | Median baseline time |
| --- | ---: | ---: | ---: | ---: |
| Greedy | 243 | 4 | 173 | 0.024 ms |
| Time spacing | 312 | 10 | 98 | 0.029 ms |

KeyWake took 0.669 ms median and 5.894 ms at p95 across these synthetic jobs on Linux x64, AMD EPYC 9V74. It trades speed for quality and complete alternatives. The largest greedy gap occurred on extreme scatter (case 90). The historical case, excluded from that table, showed a smaller gain. With ten keys allowed, the exact result was 26.90725 px, greedy 27.76256 px and time spacing 81.22192 px. These effects depend on coordinate scale and input mix. No typical production saving can be inferred.

Review found that joining sample magnitudes hid a zero crossing between opposite errors. The corrected chart evaluates both positions at every frame. Small positive peaks below 0.005 px now have a distinct label. The browser suite checks both counterexamples and rejects fractional targets. The twelve axe scans cover the default, Chinese and editor states at widths 320, 390, 768 and 1366. Axe reported no violations and could not resolve textarea contrast. A separate check verifies #19233c on white and nine hit-test locations. These are viewport tests on Chromium, without physical phones, screen reader testing or a conformance claim.

## Reproduce

Use the versions in runtime.lock. The core checks need no downloads. The benchmark exits unsuccessfully if a limit is exceeded. Compare costs and counts in evidence/benchmark.json, allowing timings and memory to vary. Cases 0–419 are synthetic, 420–422 are stress tests and 423 is historical.

```sh
node cli.mjs demo | cmp - evidence/storm.json
node --test test.mjs
python3 -B reference.py | cmp - evidence/reference.json
node benchmark.mjs > ../rerun.json
node benchmark.mjs --case 90 | node cli.mjs -
python3 -B release.py ../bundles
```

From a clean source ZIP or clean main checkout, run the browser suite with Chromium on PATH. The script stages only the site files at /keywake/ and compares served bytes. The Python wheel checksums in qa are for CPython 3.12 Linux x64.

```sh
python3 -m venv ../qa-env
../qa-env/bin/python -m pip install -r requirements.txt
npm ci --prefix qa --ignore-scripts --no-fund --no-audit
../qa-env/bin/python -B browser.py ../shots --axe qa/node_modules/axe-core/axe.min.js
```

To repeat the archive check, unzip KeyWake.zip in a fresh directory, enter keywake and repeat the commands. Compare both rebuilt archives with the originals using the same Python and zlib versions. The separate KeyWake-site.zip can be served directly after extraction.
