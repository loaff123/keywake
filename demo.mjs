// NOAA / NHC, AL122005 report, Table 1. Tenths of a degree north and west.
// Regular 6-hour observations from 23 Aug 2005 18 UTC to 31 Aug 06 UTC.
export const readings = [
  [231, 751],
  [234, 757],
  [238, 762],
  [245, 765],
  [254, 769],
  [260, 777],
  [261, 784],
  [262, 790],
  [262, 796],
  [259, 803],
  [254, 813],
  [251, 820],
  [249, 826],
  [246, 833],
  [244, 840],
  [244, 847],
  [245, 853],
  [248, 859],
  [252, 867],
  [257, 877],
  [263, 886],
  [272, 892],
  [282, 896],
  [295, 896],
  [311, 896],
  [326, 891],
  [341, 886],
  [356, 880],
  [370, 870],
  [386, 853],
  [401, 829],
]
function project(f, n, w) {
  return [f, (910 - w) * 5, (410 - n) * 6]
}
const points = readings.map(([n, w], i) => project(12 * i, n, w))
// Add the Florida event at 25 Aug 22:30 UTC. Protect it and peak wind.
points.splice(9, 0, project(105, 260, 801))
export default { points, locks: [9, 21], budget: 10, tolerance: 15 }

// Original motion study. A straight spatial path can still contain a stop.
export const hold = {
  points: [
    [0, 0, 80],
    [9, 60, 80],
    [18, 120, 80],
    [27, 180, 80],
    [36, 240, 80],
    [45, 240, 80],
    [57, 240, 80],
    [66, 240, 80],
    [75, 360, 80],
    [84, 480, 80],
    [93, 600, 80],
  ],
  locks: [],
  budget: 4,
  tolerance: 0,
}
