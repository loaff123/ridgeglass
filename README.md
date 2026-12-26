# Ridgeglass

[Explore the sightline · 打开地形视线演示](https://loaff123.github.io/ridgeglass/)

At 65 evenly spaced points across a 7.71 km view of Mount St. Helens, the smallest modelled clearance is **+1.00 m**. Look 41 m from the camera and it falls to **−0.82 m** under the same height error allowance. The first sampling step skipped the ridge.

Ridgeglass checks one sightline over an elevation grid. Pick a camera and target, adjust the allowed height error per node, then inspect the terrain changes that would close the gap. It finds the smallest extra camera height that keeps the line at or above the modelled surface for every allowed grid. A node used twice has the same elevation both times.

## Try it

With Node 22 or later, run from this directory. The command and example work offline without installing packages.

```sh
node cli.mjs
node cli.mjs --json > view.json
node cli.mjs --check view.json
```

The example uses a hypothetical ±2 m error per node. The base grid clears by 1.00 m. The lowest possible gap is −0.816731 m and the camera needs about 0.821099 m of extra height. In the browser, choose **Critical gap**, open **Inspect the worst terrain** and replay the four offsets. **Apply lift** adds 0.83 m to the 1.70 m camera height, rounding up to centimetres. **Reset** restores the example.

Select A or B and tap the map, or focus either button and use the arrow keys. Shift moves ten nodes. The coordinate panel accepts fractional indices. Scrub the profile to compare locations. The amber dot tracks the probe. The green terrain trace includes the optional curvature bulge. The critical view spans up to 80 m around the worst gap.

For a local browser session with Python 3 available, serve an isolated static directory and visit <http://127.0.0.1:8040/ridgeglass/>.

```sh
mkdir preview
sh tests/static.sh preview/ridgeglass
python3 -m http.server 8040 --directory preview --bind 127.0.0.1
```

## Your own terrain

Save this as `saddle.json` or import it in the browser. The two low corners face each other across a bilinear saddle. The base gap reaches −1 m halfway across. With the specified errors it reaches −2 m.

```json
{"width":2,"height":2,"dx":40,"dy":40,"z":[0,12,12,0],"a":[0,0],"b":[1,1],"camera":5,"target":5,"error":1,"curve":false}
```

```sh
node cli.mjs --input saddle.json > proof.json
node cli.mjs --check proof.json
```

- Use a rectangular projected grid, 2–512 nodes per side. Each step is 1–1000 m in X and Y. Supply finite row-major heights in metres from −12000 to 12000. Remove voids first. Nulls and −9999 are rejected. Other numeric fill values cannot be identified automatically.
- Coordinates are zero-based [column, row] from the top left. X runs right and Y runs down. Endpoints must differ. Camera and target offsets above the ground are 0.01–5000 m. The common error bound is 0–100 m. Use a boolean for curvature.
- The imported relief is stretched to fit the panel. Distances and clearances use the supplied spacings. Input files are limited to 8 MiB. The browser reads files locally. Exports include the entire terrain and both positions. Check before sharing.
- The browser rechecks imported reports by recomputation and replay. The CLI also bounds the result by a second numerical method. A consistent report can still describe the wrong inputs.

## Reproduce

```sh
sh tests/run.sh
npm ci --ignore-scripts
BROWSER_TESTS=1 sh tests/run.sh
```

Only the last two steps use development dependencies. Set CHROMIUM to a Chromium executable if it is outside /usr/bin/chromium. Set CAPTURE to an existing directory to save screenshots and reports. See [release gates](ACCEPTANCE.md), [measurements and counterexamples](results.json) and the [technical report](REPORT.md).

This is a sensitivity calculation on a smooth grid. It cannot establish real visibility, safe access or a suitable camera installation. No trees, buildings, optical refraction, terrain change, sub-grid hazards or confidence levels are modelled. Curvature is a local approximation. The software is MIT licensed. The [USGS terrain](https://data.usgs.gov/datacatalog/data/USGS%3A35f9c4d4-b113-4c8d-8691-47c428c29a5b) is public domain.

## 简体中文

圣海伦斯火山示例的视线长约 7.71 公里。只检查 65 个等距点，最小净空为 +1.00 米。在同样的节点误差假设下，连续计算发现距相机约 41 米处可能被地形挡住，最坏净空为 −0.817 米。

**快速体验**。选择“关键净空”，展开“检查最坏地形”并回放四个高程变化。点击“应用抬升”，相机会从 1.70 米升至 2.53 米。所需额外高度约为 0.821099 米，界面向上取整至厘米。可选择 A 或 B 后点按地图，也可在按钮上用方向键移动，按住 Shift 每次移动十格。下方坐标面板支持小数。

**离线复现**。使用 Node 22 或更新版本运行 `node cli.mjs`。执行 `node cli.mjs --json > view.json` 保存完整输入和结果，再用 `node cli.mjs --check view.json` 复算并独立检查界限。核心测试为 `sh tests/run.sh`。浏览器测试按上方命令安装锁定的开发依赖并配置 Chromium。

**自有数据**。可将上方鞍面示例保存为 saddle.json 导入。每边 2 到 512 个节点，高程按行排列。坐标从左上角零开始，向右为 X，向下为 Y。水平间距、高程、相机和目标离地高度、误差均用米表示。请先处理缺测值。导入图按面板拉伸，计算使用实际间距。文件在浏览器内处理，导出的 JSON 包含整张地形网格及端点。

**局限**。示例采用的 ±2 米是自选误差范围。地图使用 USGS 公有领域高程数据，采样间距 40 米。模型考虑同一节点被多个位置共享的影响，没有考虑林木、建筑、折射及网格内未记录的起伏。结果不能证明现场可见性或通行安全。软件采用 MIT 许可。
