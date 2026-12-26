# A missed ridge on a 7.71 km sightline

## What the example establishes

The [USGS webcam view](https://www.usgs.gov/media/images/mount-st-helens-webcam-johnston-ridge-observatory) illustrates a real landscape question from Johnston Ridge looking towards the crater. The example picks grid nodes in that area, with hypothetical offsets and a deliberately sensitive line. It does not reproduce a surveyed camera, validate a photo or claim current access. A need for an offline field-planning tool is inferred. No user study was conducted.

[ArcGIS](https://doc.esri.com/en/arcgis-pro/latest/help/mapping/exploratory-analysis/update-interactive-line-of-sight-properties.html) offers interactive observer and target placement. [GRASS](https://grass.osgeo.org/grass-stable/manuals/r.viewshed.html) describes a bilinear terrain model for viewsheds. Here the focus is a single chosen segment. Which changes in the underlying samples can block it? What extra height at one end would cover *all* allowed changes? The sampling comparisons below are controlled baselines, not measurements of either GIS package.

## Data and units

The bundled grid is derived from the [USGS 3DEP public domain 1 arc-second product](https://data.usgs.gov/datacatalog/data/USGS%3A35f9c4d4-b113-4c8d-8691-47c428c29a5b), tile [n47w123](https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1/TIFF/current/n47w123/USGS_1_n47w123.tif). The current tile can change. The fetch script stops on a SHA-256 mismatch. The included numerical grid suffices for all analysis.

- GDAL 3.10.3, full resolution, bilinear warp from NAD83 geographic to NAD83 / UTM zone 10N, outer bounds 555000, 5113000, 567000, 5125800 m. Elevations rounded to 0.1 m. Pixel centres become 300 × 320 nodes. Node (i,j) is at (555020 + 40i, 5125780 − 40j) metres. Heights retain the source vertical reference.
- Original GeoTIFF SHA-256 `ccae8dc53130bc0aaca2dddf0975e234fbd7264cdcc4dea279d2aa47d730eca6`. Grid SHA-256 `0496465786ece9e5e3f6bca5366f63cc5f0fb647ae020af69083d37f39033cf6`. The rebuild reproduced the grid byte for byte. To repeat with network access, run `bash /absolute/path/to/tests/terrain.sh` in an empty directory.
- Illustration labels are approximate. The relief, contours and cross section are drawn locally. The profile draws 501 evenly spaced points plus the extrema and probe. Its rendering does not determine the solution. The error bound applies to the **resampled grid** and does not estimate source accuracy, spatial covariance or change over time.

## Model and implementation

Let t run from A to B. Let W(t) be the four bilinear weights, embedded in a vector over all nodes. Define c(t) = (1−t) W(0) + t W(1) − W(t). With ground heights z, offsets a and b, horizontal distance D and optional K = D²/(2 × 6371000), the signed vertical gap is

    g(t) = (1−t)a + tb + c(t) · z − Kt(1−t).

The bulge uses a spherical, short-range approximation without refraction. With each node allowed to vary by up to e in either direction, the pointwise lower envelope is

    G(t) = g(t) − e Σ |c_i(t)|.

Combining weights before applying the error bound preserves cancellation when nodes are shared. At an endpoint c vanishes. Subtracting 2e everywhere can create a false alarm. At a minimising t, set each relevant change to −e sign(c_i). One such grid attains the overall minimum because the minima over positions and node changes commute. The displayed lower envelope can switch terrain from one location to the next. Coefficients of magnitude at most 1e−12 are omitted from the replay, below the replay tolerance.

Inside a grid patch, every weight along the segment is quadratic. In engine.mjs we split at grid crossings, fit each coefficient at the two ends and midpoint, and split once more at interior sign changes. On each piece a quadratic minimum is at an end or an interior convex vertex. At most twelve nodes enter each patch. For n grid crossings, sorting costs O(n log n), then each minimum takes O(n) time and the pieces take O(n) space. Validating the input separately takes time proportional to grid area.

Adding camera height L raises the line by (1−t)L. The minimum is monotone in L. Reuse the pieces while bisecting [0, 5000] to width below 1e−6 m. The browser rounds the feasible upper end up to centimetres. A null upper end means the extra lift exceeded 5000 m. The UI separately caps the resulting camera offset at 5000 m. Zero clearance counts as grazing. The display calls a gap within 1e−8 m of zero a limit case. Near zero the lift search tolerates a residual up to the smaller of 1e−10 m and 1e−7 times the camera weight.

**Numerical limits.** This is double precision, not interval arithmetic. A contact very close to B amplifies tiny clearance errors by 1/(1−t). A synthetic case with a height jump near B initially returned 2549.001575 m instead of 2549 m. Parameterising from B and subtracting a common height before summation reduced this error below 1e−6 m. The regression is in tests/check.mjs. Bracket width describes the computed model and cannot guarantee physical accuracy. Coincident points, voids and out-of-range settings should be resolved before analysis. Convert any dataset-specific missing-data codes before use.

## Separate checks

1. tests/oracle.mjs enumerates all sign corners of 2×2 through 3×3 grids. It evaluates tent functions over every node, minimises the fixed terrain and independently maximises the lift ratio using its derivative. Seed 7296351, 320 generated and 25 fixed cases, 62,944 perturbed terrains. All matched within 1e−6 m. Four damaged answers were rejected. Other tests cover invalid grids, tampered reports, almost coincident contacts, exact centimetres, 5000 m overflow and a flat 512² plateau.
2. verify.mjs independently bounds clearance with chords. On a single patch let M = K + |Δx Δy| (|z00 − z10 − z01 + z11| + 4e), with coordinate changes measured in grid steps over the full ray. For **each** fixed terrain, the gap is at least its chord minus M times the squared parameter span divided by four. Endpoint lower envelopes bound all endpoint values. Recursively subdivide until the reported minima and feasible lifted gap are bounded from below within 1e−6 m. A second bound uses the nominal chord and the universal 2e loss to avoid oversplitting flat plateaus. Direct evaluation checks the witness and the lower lift contact. The checker stops with an error above 200,000 evaluations. The tolerance is on clearance. It is not an independent guarantee of submicron lift accuracy.
3. records.mjs recomputes the deterministic result and replays its sparse witness. The CLI adds the chord check. Reports are for same-version consistency checks. They are not authenticated and cannot establish the intended input. The browser never sends imported grids to a server.

## Comparison and trade-offs

[Saved run](results.json), Linux x64, Node 24.22.3, single JS thread, CPU only. Three selected examples plus 240 seeded endpoint pairs on the same real raster, alternating full extent and short differences at 4% scale. The settings and rays are generated by tests/bench.mjs, seed 425731. These are computational cases, not observed field outcomes. After ten warm-up cases each method processes the same 243 inputs once. Both fixed methods reuse the endpoint field and evaluate the same pointwise lower envelope. They estimate lift from sampled constraints. The continuous method also returns the perturbations. The verifier runs separately. Run order and background load can affect timings.

| Method | Median ms | p95 ms | False clear | Gap too large by >0.10 m |
|---|---:|---:|---:|---:|
| 64 intervals | 0.57 | 1.84 | 2 | 118 |
| 512 intervals | 1.36 | 3.29 | 0 | 72 |
| Continuous | 1.55 | 7.52 | reference | reference |

The continuous method found negative worst gaps on 183 lines. Both fixed baselines were faster at the median. Even the denser sampler underestimated required lift by more than 10 cm on 93 lines with finite reported lifts. The maximum gap optimism was 46.00 m and 2.55 m respectively. Subtracting 2e from the continuous nominal minimum flagged 20 additional lines. The 512² synthetic stress ray crossed 1020 spans and took 52.5 ms. The chord check passed on the stress case and every benchmark line. A budget stop must never be read as evidence of visibility.

## Reproduction and rights

The static package contains the application modules, grid, style, entry point, licence and .nojekyll. There are no runtime libraries, trackers, remote imagery or account requirements. Source is MIT licensed. Development-only Playwright and playwright-core use Apache-2.0, axe-core uses MPL-2.0 and optional macOS fsevents uses MIT. No copies are distributed in the static build. Browser tests use Chromium 156 at 1280×940 and an emulated 390×844 viewport, including keyboard changes, touch, language, input rejection, actual downloads, replay, reload and selected WCAG A/AA axe rules. Physical devices and screen readers remain untested.
