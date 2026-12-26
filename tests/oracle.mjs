// Independent tiny-grid oracle. Enumerate actual terrains, never per-point errors.
// For fixed t the objective is affine in every node, so some corner attains
// its minimum. Taking the minimum over t can be done inside that finite loop.
import assert from 'node:assert/strict'
import { solve } from '../engine.mjs'

const EPS = 1e-6
const seed = 7296351
let state = seed
const random = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 2 ** 32
const stats = { seed, seeded: 0, fixed: 0, terrains: 0, clear: 0, raised: 0, beyond: 0, mutantsRejected: 0 }

function gapFunction(m, terrain) {
  // Sum separable tent functions over *all* nodes, including boundary nodes.
  const x = m.b[0] - m.a[0], y = m.b[1] - m.a[1]
  const bulge = m.curve ? ((m.dx * x) ** 2 + (m.dy * y) ** 2) / 12742000 : 0
  function sample(t) {
    const px = m.a[0] + x * t, py = m.a[1] + y * t
    let sum = 0
    for (let j = 0; j < m.height; j++) {
      const row = Math.max(0, 1 - Math.abs(j - py))
      for (let i = 0; i < m.width; i++) {
        sum += terrain[j * m.width + i] * row * Math.max(0, 1 - Math.abs(i - px))
      }
    }
    return sum
  }
  const a = sample(0) + m.camera, b = sample(1) + m.target
  return t => a + t * (b - a) - sample(t) - bulge * t * (1 - t)
}

function intervals(m) {
  // In grids with at most three nodes per side the only interior lines
  // are x=1 and y=1. A ray following such a line needs no extra cut.
  const cuts = new Set([0, 1])
  for (let i = 0; i < 2; ++i) {
    const t = (1 - m.a[i]) / (m.b[i] - m.a[i])
    if (t > 0 && t < 1) cuts.add(t)
  }
  return [...cuts].sort((x, y) => x - y)
}

function evaluate(m, z, cuts, result) {
  const gap = gapFunction(m, z)
  for (let k = 1; k < cuts.length; k++) {
    const s = cuts[k - 1], e = cuts[k], d = e - s
    const left = gap(s), mid = gap((s + e) / 2), right = gap(e)
    // Fit q(u) = A u² + B u + left on u in [0,1].
    const A = 2 * (left + right - 2 * mid), B = right - left - A
    const q = u => left + u * (B + u * A)
    result.min = Math.min(result.min, left, right)
    if (A > 0 && B < 0 && -B < 2 * A) result.min = Math.min(result.min, q(-B / (2 * A)))

    // Each point requires a lift of at least -q(u)/(1-s-du).
    // The target has positive height, so u=1 on the last span is omitted.
    result.lift = Math.max(result.lift, -left / (1 - s))
    if (e < 1) result.lift = Math.max(result.lift, -right / (1 - e))
    // h has the opposite sign of the ratio's derivative. h' = 2A(1-s-du).
    // Only an upward crossing can give an interior maximum of required lift.
    const h = u => (2 * A * u + B) * (1 - s - d * u) + d * q(u)
    if (A > 0 && h(0) < 0 && h(1) > 0) {
      let lo = 0, hi = 1
      for (let j = 0; j < 52; ++j) {
        const u = (lo + hi) / 2
        if (h(u) < 0) lo = u
        else hi = u
      }
      result.lift = Math.max(result.lift, -q(lo) / (1 - s - d * lo))
    }
    // Replay the reported bounds independently on every terrain.
    for (const side of ['lo', 'hi']) {
      const L = result[side]
      if (L == null) continue
      const slope = B - d * L
      const min = A > 0 && slope < 0 && -slope < 2 * A
        ? left + L * (1 - s) - slope * slope / (4 * A)
        : Math.min(left + L * (1 - s), right + L * (1 - e))
      result[side + 'Gap'] = Math.min(result[side + 'Gap'], min)
    }
  }
}

function verify(m, answer, count = true) {
  const { nominal, worst, witness, lift: { lo, hi } } = answer
  const cuts = intervals(m)
  const plain = { min: Infinity, lift: 0 }
  evaluate(m, m.z, cuts, plain)
  const robust = { min: Infinity, lift: 0, lo: hi === null ? 5000 : lo, hi, loGap: Infinity, hiGap: Infinity }
  for (let mask = 0; mask < 2 ** m.z.length; ++mask) {
    const z = m.z.map((v, i) => v + ((mask >> i) & 1 ? m.error : -m.error))
    evaluate(m, z, cuts, robust)
  }
  const altered = m.z.slice(), ids = new Set()
  for (const { i, delta } of witness) {
    assert(Number.isInteger(i) && i >= 0 && i < altered.length && !ids.has(i), 'invalid node')
    assert(Number.isFinite(delta) && Math.abs(delta) <= m.error + 1e-10, 'error bound')
    ids.add(i)
    altered[i] += delta
  }
  for (const [hit, terrain, expected] of [[nominal, m.z, plain], [worst, altered, robust]]) {
    assert(Number.isFinite(hit.t) && hit.t >= 0 && hit.t <= 1, 'position')
    assert(Number.isFinite(hit.gap) && Math.abs(hit.gap - expected.min) <= EPS,
      'gap vs corners ' + hit.gap + ' vs ' + expected.min)
    assert(Math.abs(gapFunction(m, terrain)(hit.t) - expected.min) <= EPS, 'witness replay')
  }
  if (hi === null) {
    assert(robust.lift > 5000 && robust.loGap < 0, 'incorrect lift overflow')
    if (count) ++stats.beyond
  } else {
    assert(Number.isFinite(lo) && Number.isFinite(hi) && 0 <= lo && lo <= hi && hi <= 5000, 'lift domain')
    assert(hi - lo <= 0.000100001, 'bracket width')
    assert(lo <= robust.lift + EPS && robust.lift <= hi + EPS, 'minimum lift ' + robust.lift + ' outside ' + [lo, hi])
    assert(robust.hiGap >= -EPS && (lo === 0 || robust.loGap <= EPS), 'lift replay')
    if (robust.min > EPS) assert(lo === 0 && hi === 0, 'unnecessary lift')
    if (count) ++stats[robust.lift > 0 ? 'raised' : 'clear']
  }
  if (count) stats.terrains += 2 ** m.z.length
}

function run(m, kind) {
  try {
    const answer = solve(structuredClone(m))
    verify(m, answer)
    ++stats[kind]
    return answer
  } catch (error) {
    console.error('Reproduce with', JSON.stringify(m))
    throw error
  }
}

const saddle = { width: 2, height: 2, z: [0, 8, 8, 0], dx: 100, dy: 100,
  camera: 1, target: 1, a: [0, 0], b: [1, 1], error: 2, curve: false }
const proof = run(saddle, 'fixed')
for (const [damage, reason] of [
  [p => { p.witness = [] }, /witness replay/],
  [p => { p.worst.t = 0 }, /witness replay/],
  [p => { p.nominal.gap += 0.001 }, /gap vs corners/],
  [p => { p.lift = { lo: 0, hi: 0 } }, /minimum lift/]
]) {
  const mutant = structuredClone(proof)
  damage(mutant)
  assert.throws(() => verify(saddle, mutant, false), reason)
  ++stats.mutantsRejected
}

const square = { ...saddle, width: 3, height: 3, dx: 1000, dy: 500, curve: true,
  z: [0, 1, 2, 3, 12, 4, 3, 3, 5], camera: 0.01, target: 0.5 }
for (const [a, b] of [
  [[0, 0], [2, 2]], [[2, 0], [0, 2]], [[0, 1], [2, 1]], [[1, 0], [1, 2]],
  [[2, 2], [2, 0]], [[0, 0], [2, 0]], [[0.25, 0.25], [0.75, 0.6]],
  [[0.2, 1.75], [1.7, 0.2]], [[0, 1], [1, 1.125]]
]) {
  run({ ...square, a, b }, 'fixed')
  run({ ...square, a: b, b: a, camera: square.target, target: square.camera }, 'fixed')
}
run({ ...square, a: [0, 1], b: [2, 1], z: [0, 0, 0, 0, 3100, 0, 0, 0, 0] }, 'fixed')
run({ ...square, a: [0, 0], b: [2, 2], z: Array(9).fill(200), error: 0, target: 0.01 }, 'fixed')

// Exact tangency and both sides of the maximum allowed lift.
run({ ...saddle, error: 0, z: [0, 2, 2, 0] }, 'fixed')
for (const peak of [2500.999, 2501, 2501.001]) {
  run({ ...saddle, width: 3, a: [0, 0], b: [2, 0], error: 0, z: [0, peak, 0, 0, 0, 0] }, 'fixed')
}

for (let j = 0; j < 320; ++j) {
  const width = 2 + j % 2, height = 2 + ((j >> 1) % 2)
  const endpoint = () => [random() * (width - 1), random() * (height - 1)]
  const z = Array.from({ length: width * height }, () => 2100 + 80 * random())
  const a = j % 5 ? endpoint() : [0, height - 1]
  const b = j % 7 ? endpoint() : [width - 1, 0]
  run({ width, height, z, a, b, dx: 1 + 999 * random(), dy: 1 + 999 * random(),
    camera: 0.01 + 6 * random(), target: 0.01 + 6 * random(),
    curve: !!(j & 4), error: j % 11 ? 10 * random() : 0 }, 'seeded')
}
console.log(JSON.stringify(stats))
