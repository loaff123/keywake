import storm, { hold } from './demo.mjs'
import { plan, decode, csv, keyframes, fromCSV, sourceCSV } from './core.mjs'
const $ = (id) => document.getElementById(id)
const t = (a, b) => (zh ? b : a)
const txt = (id, s) => ($(id).textContent = s)
const el = (tag, s) => {
  const e = document.createElement(tag)
  e.textContent = s
  return e
}
function px(n) {
  const rounded = n.toFixed(2)
  if (n > 0 && n < 0.005) return '<0.005 px'
  if (n > Number(rounded) && Number(rounded) === x.tolerance) return '>' + rounded + ' px'
  return rounded + ' px'
}
let zh = false,
  x = structuredClone(storm),
  r = plan(x),
  time = x.points[r.peak][0],
  raf = 0,
  origin = 'storm'
let transform, byTime, playhead, sourceDot, planDot, tether
function svg(parent, tag, attrs) {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [a, b] of Object.entries(attrs)) n.setAttribute(a, b)
  parent.append(n)
  return n
}
function staticText() {
  const labels = {
    local: t('Runs locally · No uploads', '本机计算 · 不上传'),
    lang: t('简体中文', 'English'),
    category: t('MOTION GRAPHICS   /   LINEAR XY', '动态图形   /   二维线性插值'),
    title: t('Reduce position keys', '精简位置关键帧'),
    open: t('Open CSV / JSON', '打开 CSV / JSON'),
    save: t('Save project', '保存项目'),
    waapi: t('Web keyframes ↓', '网页关键帧 ↓'),
    storm: t('Storm track', '风暴路径'),
    hold: t('Stop & go', '走走停停'),
    edit: t('Edit samples', '编辑采样'),
    source:
      origin === 'storm'
        ? t(
            'NHC · Katrina, August 2005 · Historical positions',
            'NHC · 2005 年 8 月卡特里娜飓风 · 历史位置',
          )
        : origin === 'hold'
          ? t('Synthetic · Linear motion with a pause', '模拟 · 含停顿的直线运动')
          : t('Custom samples', '自定义采样'),
    editTitle: t('Source positions', '原始位置'),
    dataLabel: t('Frame, X, Y, lock (0 or 1)', '帧号、横坐标、纵坐标、锁定标记（0 或 1）'),
    help: t(
      'Paste 2–300 integer rows, comma separated. Frames 0–2000 must increase. X and Y range from −10000 to 10000 px. The last column is optional. Endpoints stay locked. CSV keeps the current budget within the valid range.',
      '粘贴 2–300 行整数，用英文逗号分隔。帧号 0–2000，严格递增。坐标范围 ±10000 像素。最后一列可省略。两端固定，CSV 会把当前预算调整到有效范围内。',
    ),
    apply: t('Apply samples', '应用采样'),
    cancel: t('Cancel', '取消'),
    pathTitle: t('Playback comparison', '回放对比'),
    orig: t('Source', '原始'),
    reduced: t('Reduced', '精简'),
    pins: t('Locked', '锁定'),
    play: t('Play', '播放'),
    timeLabel: t('Frame', '帧号'),
    peak: t('Peak error', '最大误差'),
    planTitle: t('Keyframe budget', '关键帧预算'),
    capLabel: t('Maximum keys', '最多保留'),
    limitLabel: t('Target error (px)', '目标误差（像素）'),
    fit: t('Apply target', '按目标调整'),
    prev: t('Previous', '上一种'),
    next: t('Next', '下一种'),
    csv: t('Download retained keys · CSV', '下载保留帧 · CSV'),
    profileTitle: t('Error at each frame', '逐帧位置误差'),
    profileHint: t(
      'Select a sample to seek. Lock the current frame below to keep it in every plan. “Required” means every optimal plan uses it even without a lock.',
      '选择采样点跳转，在下方锁定当前帧。标为“必选”的帧即使未锁定，也出现在当前全部最优方案中。',
    ),
    costTitle: t('Error by exact key count', '指定帧数下的最小误差'),
    costCsv: t('Error table ↓', '误差表 ↓'),
    costHint: t(
      'Choose a count as the new ceiling. Forcing an extra original sample can increase error, so the plan may use fewer keys.',
      '选择帧数作为新的上限。强行多留一个原始采样点有时反而会增大误差，因此实际方案可能少用几帧。',
    ),
    methodTitle: t('How to use the result', '如何使用结果'),
    method: t(
      'The solver keeps original samples, minimises the largest same-frame distance, then uses the fewest keys. Set both time and space interpolation to linear. The comparison runs at 24 fps. Web keyframes contain normalised offsets and CSS translations. Use the original frame span for duration.',
      '求解器保留原采样点，先最小化同帧最大距离，再最小化帧数。时间和空间都需线性插值。对比按每秒 24 帧回放。网页关键帧含归一化时间和 CSS 位移，时长取原始帧跨度。',
    ),
    scope: t(
      'Only the supplied linear path is covered. Curved motion, easing, rescaling and unseen movement can change the error. JSON saves the project inputs. CSV and web exports follow the displayed plan.',
      '误差保证仅覆盖输入的线性路径。曲线、缓动、缩放和未采样的运动都可能改变误差。JSON 保存项目输入，CSV 和网页导出按当前显示方案生成。',
    ),
    provenance: t(
      'The storm preset plots 31 regular positions plus Florida landfall from NOAA / NHC report AL122005, Table 1. One frame represents 30 minutes. Pixel coordinates are illustrative. This is a historical graphic, with no forecast or geographic accuracy claim.',
      '风暴样例采用 NOAA / NHC 报告 AL122005 表 1 的 31 个定时位置和佛罗里达登陆点，每帧代表 30 分钟。像素坐标仅供历史图示，不涉及预报或地理精度。',
    ),
  }
  for (const [k, v] of Object.entries(labels)) txt(k, v)
  document.documentElement.lang = zh ? 'zh-CN' : 'en'
  for (const id of ['storm', 'hold']) $(id).setAttribute('aria-pressed', origin === id)
}
function interpolate(samples, f) {
  let j = 1
  while (j < samples.length - 1 && samples[j][0] < f) j++
  const [a, u, v] = samples[j - 1],
    [b, s, y] = samples[j],
    q = f - a,
    d = b - a
  return [(u * d + q * (s - u)) / d, (v * d + q * (y - v)) / d]
}
function draw() {
  const p = x.points,
    chosen = r.keys.map((i) => p[i]),
    xx = p.map((a) => a[1]),
    yy = p.map((a) => a[2])
  const xmin = Math.min(...xx),
    ymin = Math.min(...yy),
    width = Math.max(...xx) - xmin,
    height = Math.max(...yy) - ymin
  const scale = Math.min(582 / (width || 1), 324 / (height || 1))
  transform = ([a, b]) => [
    320 + (a - xmin - width / 2) * scale,
    190 + (b - ymin - height / 2) * scale,
  ]
  byTime = (f) => [interpolate(p, f), interpolate(chosen, f)]
  const map = $('map')
  map.setAttribute('aria-label', t('Source and reduced XY motion paths', '原始及精简的二维轨迹'))
  map.replaceChildren()
  for (let i = 0; i <= 640; i += 40)
    svg(map, 'path', {
      d: 'M' + i + ' 0v380' + (i < 380 ? ' M0 ' + i + 'h640' : ''),
      stroke: '#263755',
    })
  for (const [list, color, w] of [
    [p, '#aab8ff', 3],
    [chosen, '#55e6d0', 2],
  ]) {
    svg(map, 'polyline', {
      points: list.map((a) => transform(a.slice(1)).join(',')).join(' '),
      fill: 'none',
      stroke: color,
      'stroke-width': w,
      'stroke-dasharray': w === 2 ? '9 4' : 'none',
    })
  }
  p.forEach((a, i) => {
    const [cx, cy] = transform(a.slice(1)),
      keep = r.keys.includes(i)
    svg(map, 'circle', {
      cx,
      cy,
      r: keep ? 5 : 3,
      fill: keep ? '#131f36' : '#acbaff',
      stroke: keep ? '#55e6d0' : 'none',
      'stroke-width': 2,
    })
    if (i === 0 || i === p.length - 1 || x.locks.includes(i))
      svg(map, 'rect', {
        x: cx - 5,
        y: cy - 5,
        width: 10,
        height: 10,
        transform: 'rotate(45 ' + cx + ' ' + cy + ')',
        fill: '#ffbd68',
      })
  })
  tether = svg(map, 'line', { stroke: '#ffffff', 'stroke-width': 2 })
  sourceDot = svg(map, 'circle', { r: 10, fill: 'none', stroke: '#c7cfff', 'stroke-width': 3 })
  planDot = svg(map, 'circle', { r: 6, fill: '#55e6d0', stroke: '#061c29', 'stroke-width': 2 })
  const first = p[0][0],
    last = p.at(-1)[0],
    peak = r.errors[r.peak]
  const profile = $('profile')
  profile.replaceChildren()
  profile.setAttribute('aria-label', t('Same-frame error in pixels', '同帧位置误差（像素）'))
  const coords = Array.from({ length: last - first + 1 }, (_, i) => {
    const [a, b] = byTime(first + i)
    const error = Math.hypot(a[0] - b[0], a[1] - b[1])
    return [(i * 1024) / (last - first), 90 - (error * 82) / (peak || 1)].join(',')
  }).join(' ')
  svg(profile, 'polygon', { points: '0,90 ' + coords + ' 1024,90', fill: '#d8d3fc' })
  svg(profile, 'polyline', {
    points: coords,
    stroke: '#503bbc',
    'stroke-width': 2,
    fill: 'none',
    'vector-effect': 'non-scaling-stroke',
  })
  playhead = svg(profile, 'line', {
    y1: 0,
    y2: 95,
    stroke: '#aa3b0d',
    'stroke-width': 2,
    'vector-effect': 'non-scaling-stroke',
  })
  $('cursor').min = first
  $('cursor').max = last
  txt('start', first)
  txt('end', last)
}
let marked = -1
const frame = (f) => t('Frame ', '第 ') + f + t('', ' 帧')
function seek(f) {
  time = f
  $('cursor').value = f
  const [a, b] = byTime(f)
  const [sx, sy] = transform(a),
    [tx, ty] = transform(b)
  for (const [e, cx, cy] of [
    [sourceDot, sx, sy],
    [planDot, tx, ty],
  ]) {
    e.setAttribute('cx', cx)
    e.setAttribute('cy', cy)
  }
  for (const [attr, v] of Object.entries({ x1: sx, y1: sy, x2: tx, y2: ty }))
    tether.setAttribute(attr, v)
  const v = ((f - x.points[0][0]) * 1024) / (x.points.at(-1)[0] - x.points[0][0])
  playhead.setAttribute('x1', v)
  playhead.setAttribute('x2', v)
  txt('xy', a.map((n) => n.toFixed(1)).join(', ') + ' → ' + b.map((n) => n.toFixed(1)).join(', '))
  txt('distance', 'Δ ' + px(Math.hypot(a[0] - b[0], a[1] - b[1])))
  txt('frameText', frame(f))
  const i = x.points.findIndex((p) => p[0] === f)
  if (marked !== i) {
    if (marked >= 0) $('samples').children[marked].removeAttribute('aria-current')
    if (i >= 0) $('samples').children[i].setAttribute('aria-current', 'true')
    marked = i
  }
  const fixed = i === 0 || i === x.points.length - 1
  $('pin').disabled = i < 0 || fixed
  txt(
    'pin',
    fixed
      ? t('Endpoint', '端点')
      : x.locks.includes(i)
        ? t('Unlock sample', '解锁采样')
        : t('Lock sample', '锁定采样'),
  )
  txt(
    'pointInfo',
    frame(f) +
      ' · ' +
      (i < 0
        ? t('Between samples', '插值帧')
        : r.uses[i] + ' / ' + r.ways + t(' plans', ' 种方案')),
  )
}
function stop() {
  cancelAnimationFrame(raf)
  raf = 0
  txt('play', t('Play', '播放'))
}
function jump(f) {
  stop()
  seek(f)
}
function refresh(request = '0', reset = true) {
  stop()
  r = plan(x, request)
  staticText()
  draw()
  const peak = r.errors[r.peak]
  $('metrics').replaceChildren(
    ...[
      [r.keys.length + ' / ' + x.points.length, t('Keys retained', '保留帧数')],
      [px(peak), t('Peak error', '最大误差')],
    ].map(([value, s], i) => {
      const n = el('div', ''),
        number = el('strong', value)
      if (i && !r.withinTolerance) number.className = 'over'
      n.append(number, el('span', s))
      return n
    }),
  )
  $('budget').min = x.locks.length + 2
  $('budget').max = x.points.length
  $('budget').value = x.budget
  txt('readout', x.budget)
  $('limit').setCustomValidity('')
  $('limit').value = x.tolerance
  txt(
    'minimum',
    (r.withinTolerance ? t('Target met. ', '已达标。') : t('Above target. ', '未达标。')) +
      t('Minimum ', '至少需要 ') +
      r.needed +
      t(' keys.', ' 帧。'),
  )
  txt('plans', t('Plan ', '方案 ') + (BigInt(r.index) + 1n) + ' / ' + r.ways)
  $('next').disabled = $('prev').disabled = r.ways === '1'
  const forced = r.uses.filter((v) => v === r.ways).length
  txt(
    'forced',
    forced +
      t(' keys shared by all best plans, including ', ' 帧出现在全部最优方案中，其中 ') +
      (x.locks.length + 2) +
      t(' locked.', ' 帧已锁定。'),
  )
  txt('summary', t('Peak at ', '峰值位于 ') + frame(x.points[r.peak][0]))
  const samples = $('samples')
  marked = -1
  samples.replaceChildren(
    ...x.points.map(([f], i) => {
      const n = el('button', frame(f)),
        locked = i === 0 || i === x.points.length - 1 || x.locks.includes(i)
      n.className = locked ? 'lock' : r.keys.includes(i) ? 'kept' : 'soft'
      n.append(
        el(
          'span',
          locked
            ? t('Locked', '锁定')
            : r.uses[i] === r.ways
              ? t('Required', '必选')
              : r.keys.includes(i)
                ? t('Retained', '保留')
                : r.uses[i] === '0'
                  ? t('Skipped', '跳过')
                  : t('Alternate', '备选'),
        ),
        el('span', px(r.errors[i])),
      )
      n.onclick = () => {
        jump(f)
        $('pin').focus()
      }
      return n
    }),
  )
  $('costs').replaceChildren(
    ...r.frontier.flatMap((c, i) => {
      if (!c) return []
      const n = el('button', i + t(' keys', ' 帧'))
      n.append(el('span', px(Math.sqrt(c[0] / c[1]))))
      n.setAttribute('aria-pressed', i === x.budget)
      n.onclick = () => {
        x.budget = i
        refresh()
        $('budget').focus()
      }
      return [n]
    }),
  )
  seek(reset ? x.points[r.peak][0] : time)
}
$('cursor').oninput = () => jump(+$('cursor').value)
$('play').onclick = () => {
  if (raf) return stop()
  const last = x.points.at(-1)[0],
    start = time === last ? x.points[0][0] : time
  const begin = performance.now()
  function tick(now) {
    seek(Math.min(last, start + Math.max(0, Math.floor((now - begin) * 0.024))))
    if (time === last) stop()
    else raf = requestAnimationFrame(tick)
  }
  txt('play', t('Pause', '暂停'))
  raf = requestAnimationFrame(tick)
}
$('peak').onclick = () => jump(x.points[r.peak][0])
$('pin').onclick = () => {
  const i = marked
  if (i <= 0 || i >= x.points.length - 1) return
  x.locks = x.locks.includes(i)
    ? x.locks.filter((v) => v !== i)
    : [...x.locks, i].sort((a, b) => a - b)
  x.budget = Math.max(x.budget, x.locks.length + 2)
  refresh('0', false)
}
$('budget').oninput = () => txt('readout', $('budget').value)
$('budget').onchange = () => {
  x.budget = +$('budget').value
  refresh()
}
function validTarget() {
  const limit = $('limit')
  limit.setCustomValidity(
    Number.isInteger(limit.valueAsNumber) ? '' : t('Enter a whole number.', '请输入整数。'),
  )
  return limit.reportValidity()
}
$('limit').oninput = () => {
  $('limit').setCustomValidity('')
  txt('minimum', t('Confirm with Enter or apply.', '按回车确认或应用。'))
}
$('limit').onchange = () => {
  if (!validTarget()) return
  x.tolerance = +$('limit').value
  refresh(r.index, false)
}
$('limit').onkeydown = (e) => {
  if (e.key === 'Enter') $('limit').onchange()
}
$('fit').onclick = () => {
  if (!validTarget()) return
  x.tolerance = +$('limit').value
  x.budget = r.frontier.findIndex((c) => c && c[0] <= x.tolerance ** 2 * c[1])
  refresh()
}
for (const [id, d] of [
  ['prev', -1n],
  ['next', 1n],
])
  $(id).onclick = () => {
    const total = BigInt(r.ways)
    refresh(String((BigInt(r.index) + d + total) % total), false)
  }
function editing(value) {
  $('editor').hidden = !value
  $('workspace').hidden = value
  for (const id of ['storm', 'hold', 'open', 'save', 'edit', 'waapi']) $(id).disabled = value
  txt('alert', '')
  txt('invalid', '')
}
function replace(data, label) {
  x = structuredClone(data)
  origin = label
  editing(false)
  refresh()
}
$('lang').onclick = () => {
  zh = !zh
  refresh(r.index, false)
}
$('storm').onclick = () => replace(storm, 'storm')
$('hold').onclick = () => replace(hold, 'hold')
$('edit').onclick = () => {
  stop()
  editing(true)
  $('data').value = sourceCSV(x)
  $('data').focus()
}
$('cancel').onclick = () => {
  editing(false)
  $('edit').focus()
}
$('apply').onclick = () => {
  try {
    replace(fromCSV($('data').value, x.budget, x.tolerance), 'custom')
    $('edit').focus()
  } catch (e) {
    txt('invalid', t('Check input · ', '请检查输入 · ') + e.message)
  }
}
$('open').onclick = () => $('file').click()
$('file').onchange = async () => {
  const f = $('file').files[0]
  $('file').value = ''
  if (!f) return
  stop()
  editing(true)
  $('editor').hidden = true
  try {
    if (f.size > 65536) throw Error('64 KiB')
    const bytes = await f.arrayBuffer()
    replace(
      /\.csv$/i.test(f.name)
        ? fromCSV(new TextDecoder('utf8', { fatal: true }).decode(bytes), x.budget, x.tolerance)
        : decode(bytes),
      'custom',
    )
  } catch (e) {
    editing(false)
    txt(
      'alert',
      t('Import failed. Previous plan kept. ', '导入失败，保留原方案。') +
        (e instanceof RangeError ? e.message : 'UTF-8 · CSV / JSON · 64 KiB'),
    )
  }
}
function download(name, content) {
  const a = el('a', '')
  a.href = URL.createObjectURL(
    new Blob([typeof content === 'string' ? content : JSON.stringify(content, null, 2) + '\n'], {
      type: name.endsWith('csv') ? 'text/csv' : 'application/json',
    }),
  )
  a.download = 'keywake-' + name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
$('save').onclick = () => download('project.json', x)
$('csv').onclick = () => download('keys.csv', csv(x, r))
$('waapi').onclick = () => download('animation.json', keyframes(x, r))
$('costCsv').onclick = () =>
  download(
    'errors.csv',
    'exact_keys,squared_numerator,squared_denominator,peak_px\r\n' +
      r.frontier
        .flatMap((c, i) => (c ? [[i, ...c, Math.sqrt(c[0] / c[1])].join(',')] : []))
        .join('\r\n') +
      '\r\n',
  )
refresh()
