# KeyWake

[Open KeyWake](https://loaff123.github.io/keywake/) · [简体中文](#简体中文)

A marker can follow the right line and still arrive too early. KeyWake removes position keys from linear XY animation while keeping event frames and limiting how far playback drifts at the same instant.

## Try a real track

Run `node cli.mjs demo` with Node 24, or serve this directory with `python3 -m http.server 8080 --bind 127.0.0.1` and open [the editor](http://127.0.0.1:8080/). No build, runtime packages or file uploads. Reloading clears edits.

1. **Storm track** uses 32 historical positions. The Florida landfall and peak wind cues are locked. Ten keys give a maximum displacement of **26.91 px** at frame 48. A greedy split at the worst frame gives 27.76 px on this input.
2. Step through 108 equally good plans. Pick frame 72. Every best plan uses it even though it has no lock. Lock another sample to protect a cue. Locks can raise the key ceiling when needed.
3. Choose **Apply target** for 15 px. Fourteen keys miss it at 15.62 px. Fifteen meet it at 12.04 px. The exact-count table shows why a budget is a ceiling. Forcing an extra key can increase error.
4. Try **Stop & go**. Four keys keep a pause on a straight line exactly. Choose **Edit samples** to paste your own data. Use the arrow keys on sliders and Enter on buttons.

Save project JSON to resume with the same inputs. Reopening selects the first optimum. CSV exports the displayed keys, and the error table includes exact squared fractions. Web keyframes are ready for the Web Animations API. For the 360-frame storm span at 24 fps, pass the downloaded array as `keys` to `marker.animate(keys, { duration: 15000, fill: 'both', easing: 'linear' })`. Place the marker at the coordinate origin without an existing transform. Duration in milliseconds is 1000 times the frame span divided by fps.

## Command line and library

```sh
node cli.mjs examples/storm.json --csv
node cli.mjs demo --waapi > animation.json
echo '{"points":[[0,0,0],[1,1,0],[2,-1,0],[3,0,0]],"locks":[],"budget":3,"tolerance":1}' | node cli.mjs - --csv
```

The last command returns the two endpoints. Adding either interior key would increase the peak from 1 to 1.5 px.

```csv
frame,x,y,locked
0,0,0,1
3,0,0,1
```

Use JSON files or stdin for the CLI. The editor also accepts integer CSV with optional header and optional 0/1 lock column. CSV imports reuse the current target and clamp the budget. Files must be UTF-8 and at most 64 KiB. Use plain integer literals and unique field names. Input has four fields.

| Field | Meaning |
| --- | --- |
| points | 2–300 triples [frame, x, y]. Frames strictly increase within 0–2000. Each coordinate is −10000 to 10000 px. |
| locks | Unique zero-based interior **indices**. Both endpoints are always fixed. |
| budget | Maximum keys from the number of fixed keys through the sample count. |
| tolerance | 0–30000 px. The report also finds the minimum key count for this target, independent of the budget. |

Import `solve(input)`, `plan(input, 'last')` or `plan(input, '1')` from [core.mjs](core.mjs). Plans are ordered lexicographically by retained indices, starting at rank zero. Counts and ranks are decimal strings. Use `audit(input, indices)` to check an alternative plan. [Example output](evidence/storm.json) includes per-sample errors, participation counts and the entire exact-count frontier.

The guarantee covers piecewise-linear interpolation in both time and space in the input coordinate system. It excludes easing, curves, resizing, renderer rounding and motion between observations that the input never encoded. Only original keys can be kept. [Report and reproduction](REPORT.md) · [MIT licence](LICENSE)

## 简体中文

标记沿正确的直线移动，也可能提前到达。KeyWake 在保留指定事件帧的前提下精简二维位置关键帧，先最小化同一时刻的最大位置误差，再尽量少用帧。

用 Node 24 运行 `node cli.mjs demo`，或在项目目录执行 `python3 -m http.server 8080 --bind 127.0.0.1`，打开[编辑器](http://127.0.0.1:8080/)并切换简体中文。计算在浏览器内完成，刷新前请保存项目。

- 风暴示例使用 32 个历史位置，固定佛罗里达登陆和最大风速时刻。保留 10 帧时，最大误差为 26.91 像素，发生在第 48 帧。相同预算的贪心法为 27.76 像素。可切换 108 个并列最优方案，第 72 帧在全部方案中出现。
- 点击“按目标调整”，把误差控制在 15 像素以内至少要留 15 帧。试试“走走停停”，只用 4 帧就能完整保留直线上的停顿。
- 命令行读取 JSON，网页也接受上面示范的 CSV。文件上限 64 KiB。每行依次是帧号和两个整数坐标，可另加 0 或 1 表示是否锁定。帧号在 0 到 2000 之间严格递增，坐标绝对值不超过 10000，共 2 到 300 行。JSON 的 locks 填从零开始的内部采样下标，两端自动固定。budget 是保留帧数上限，tolerance 是 0 到 30000 的整数像素目标。
- JSON 保存输入，重开后显示首个最优方案。CSV 和网页关键帧导出当前方案。网页动画时长按首尾帧差和帧率换算，默认示例为 15 秒。只有时间和空间都线性插值、坐标尺度相同时，误差界才适用。曲线、缓动和采样间未知运动均不在保证范围内。

运行 `node --test test.mjs`、`python3 -B reference.py` 和 `node benchmark.mjs` 可复核测试、穷举与基线。详见[技术报告](REPORT.md)。
