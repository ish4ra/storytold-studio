#!/usr/bin/env node
/**
 * Bakes src/components/animations/cable3d/globeData.json for the subsea cable globe:
 *  - simplified coastlines (Natural Earth 1:50m, public domain, via the world-atlas package)
 *  - subsea cable corridors between real landing regions, path-found through ocean cells only
 *
 * Corridors are illustrative (real landing regions, computed paths), not a survey of actual cables.
 * Usage: node scripts/build_globe_data.mjs <dir containing node_modules/{world-atlas,topojson-client}>
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const depDir = path.resolve(process.argv[2] ?? '.');
const require = createRequire(path.join(depDir, 'noop.js'));
const topojson = require('topojson-client');
const world = require('world-atlas/land-50m.json');
const OUT = new URL('../src/components/animations/cable3d/globeData.json', import.meta.url);

// ---------------------------------------------------------------- coastlines
const land = topojson.feature(world, world.objects.land);
const polys = land.features.flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates));

function simplify(ring, tol) {
  const keep = new Uint8Array(ring.length);
  keep[0] = keep[ring.length - 1] = 1;
  const stack = [[0, ring.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = ring[a];
    const [bx, by] = ring[b];
    const len = Math.hypot(bx - ax, by - ay);
    let best = 0;
    let idx = -1;
    for (let i = a + 1; i < b; i++) {
      const [x, y] = ring[i];
      const d = len < 1e-9 ? Math.hypot(x - ax, y - ay) : Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / len;
      if (d > best) {
        best = d;
        idx = i;
      }
    }
    if (best > tol) {
      keep[idx] = 1;
      stack.push([a, idx], [idx, b]);
    }
  }
  return ring.filter((_, i) => keep[i]);
}
const area = (r) => Math.abs(r.reduce((s, [x, y], i) => s + x * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * y, 0) / 2);
const rings = polys.flatMap((p) => p.map((r) => r)).filter((r) => area(r) > 0.12);
const coast = rings.map((r) => simplify(r, 0.12)).filter((r) => r.length > 3);

// ---------------------------------------------------------------- ocean grid
const STEP = 0.5;
const W = 360 / STEP;
const H = 180 / STEP;
const isLand = new Uint8Array(W * H);
for (let j = 0; j < H; j++) {
  const lat = 90 - (j + 0.5) * STEP;
  const xs = [];
  for (const r of rings) {
    for (let i = 0; i < r.length - 1; i++) {
      const [x1, y1] = r[i];
      const [x2, y2] = r[i + 1];
      if (y1 > lat !== y2 > lat) xs.push(x1 + ((lat - y1) / (y2 - y1)) * (x2 - x1));
    }
  }
  xs.sort((a, b) => a - b);
  for (let k = 0; k + 1 < xs.length; k += 2) {
    for (let i = Math.max(0, Math.ceil((xs[k] + 180) / STEP - 0.5)); i < W && -180 + (i + 0.5) * STEP < xs[k + 1]; i++) isLand[j * W + i] = 1;
  }
}
const cell = (lon, lat) => {
  const i = ((Math.floor((lon + 180) / STEP) % W) + W) % W;
  const j = Math.min(H - 1, Math.max(0, Math.floor((90 - lat) / STEP)));
  return j * W + i;
};
// Narrow straits a half-degree raster closes, plus the terrestrial Suez and Panama hand-offs
const carve = (pts) => {
  for (let k = 0; k + 1 < pts.length; k++) {
    for (let s = 0; s <= 40; s++) {
      const t = s / 40;
      isLand[cell(pts[k][0] + (pts[k + 1][0] - pts[k][0]) * t, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * t)] = 0;
    }
  }
};
carve([[32.4, 31.6], [32.5, 30], [33.2, 28.4], [34.2, 27.2]]);
carve([[-80, 9.6], [-79.5, 8.7]]);
carve([[-6.6, 35.9], [-4.6, 36]]);
carve([[42.6, 13.6], [43.4, 12.5], [44.4, 12]]);
carve([[98.5, 5.8], [100.6, 3.2], [102.5, 1.8], [104.4, 1.2]]);

const near = new Uint8Array(W * H);
for (let j = 1; j < H - 1; j++)
  for (let i = 0; i < W; i++)
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if (isLand[(j + dj) * W + ((i + di + W) % W)]) near[j * W + i] = 1;

const rad = Math.PI / 180;
const lonOf = (c) => -180 + ((c % W) + 0.5) * STEP;
const latOf = (c) => 90 - (Math.floor(c / W) + 0.5) * STEP;
const gc = (a, b) => {
  const [l1, p1, l2, p2] = [a[0] * rad, a[1] * rad, b[0] * rad, b[1] * rad];
  const h = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin((l2 - l1) / 2) ** 2;
  return (2 * Math.asin(Math.min(1, Math.sqrt(h)))) / rad;
};

function wet(lon, lat) {
  const c0 = cell(lon, lat);
  if (!isLand[c0]) return c0;
  let best = -1;
  let bd = 1e9;
  for (let dj = -8; dj <= 8; dj++)
    for (let di = -8; di <= 8; di++) {
      const c = cell(lon + di * STEP, lat + dj * STEP);
      const d = Math.hypot(di, dj);
      if (!isLand[c] && d < bd) {
        bd = d;
        best = c;
      }
    }
  return best;
}

function astar(a, b) {
  const g = new Float32Array(W * H).fill(1e9);
  const from = new Int32Array(W * H).fill(-1);
  const goal = [lonOf(b), latOf(b)];
  const heap = [[0, a]];
  g[a] = 0;
  const push = (n) => {
    heap.push(n);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (l + 1 < heap.length && heap[l + 1][0] < heap[m][0]) m = l + 1;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  const done = new Uint8Array(W * H);
  while (heap.length) {
    const [, c] = pop();
    if (c === b) break;
    if (done[c]) continue;
    done[c] = 1;
    const j = Math.floor(c / W);
    const i = c % W;
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        if ((!di && !dj) || j + dj < 1 || j + dj >= H - 1) continue;
        const n = (j + dj) * W + ((i + di + W) % W);
        if (isLand[n]) continue;
        const cost = g[c] + Math.hypot(di * Math.cos(latOf(c) * rad), dj) * STEP * (near[n] ? 1.9 : 1);
        if (cost < g[n]) {
          g[n] = cost;
          from[n] = c;
          push([cost + gc([lonOf(n), latOf(n)], goal), n]);
        }
      }
  }
  if (from[b] < 0) return null;
  const out = [];
  for (let c = b; c !== -1; c = from[c]) out.push([lonOf(c), latOf(c)]);
  return out.reverse();
}

const vec = ([lon, lat]) => [Math.cos(lat * rad) * Math.cos(lon * rad), Math.sin(lat * rad), Math.cos(lat * rad) * Math.sin(lon * rad)];
const unvec = ([x, y, z]) => {
  const l = Math.hypot(x, y, z);
  return [Math.atan2(z, x) / rad, Math.asin(y / l) / rad];
};
const slerp = (a, b, t) => {
  const [u, v] = [vec(a), vec(b)];
  const w = Math.acos(Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]));
  if (w < 1e-6) return a;
  const [s, k] = [Math.sin((1 - t) * w) / Math.sin(w), Math.sin(t * w) / Math.sin(w)];
  return unvec([0, 1, 2].map((i) => u[i] * s + v[i] * k));
};
const clear = (a, b) => {
  const n = Math.ceil(gc(a, b) / 0.2);
  for (let i = 0; i <= n; i++) if (isLand[cell(...slerp(a, b, i / n))]) return false;
  return true;
};

function route(a, b) {
  const raw = astar(wet(...a), wet(...b));
  if (!raw) return null;
  const taut = [raw[0]];
  for (let i = 0; i < raw.length - 1; ) {
    let k = raw.length - 1;
    while (k > i + 1 && !clear(raw[i], raw[k])) k -= Math.max(1, Math.floor((k - i) / 24));
    taut.push(raw[k]);
    i = k;
  }
  let pts = [];
  for (let i = 0; i + 1 < taut.length; i++) {
    const n = Math.max(1, Math.round(gc(taut[i], taut[i + 1]) / 1.5));
    for (let k = 0; k < n; k++) pts.push(slerp(taut[i], taut[i + 1], k / n));
  }
  pts.push(taut[taut.length - 1]);
  // Relax the corners, but never onto land
  for (let pass = 0; pass < 6; pass++) {
    pts = pts.map((p, i) => {
      if (!i || i === pts.length - 1) return p;
      const q = slerp(slerp(pts[i - 1], pts[i + 1], 0.5), p, 0.4);
      return isLand[cell(...q)] || !clear(pts[i - 1], q) ? p : q;
    });
  }
  return pts;
}

// ---------------------------------------------------------------- landing regions
const L = {
  nyc: [-73.6, 40.3], vab: [-75.7, 36.8], mia: [-79.8, 26.2], hal: [-63, 44.4], bud: [-5, 50.6], bil: [-3, 43.7], lis: [-9.6, 38.6],
  irl: [-10, 53.4], dnk: [7.6, 55.8], nor: [5, 59.8], isl: [-22, 63.6], mrs: [5.2, 43], gen: [8.9, 44.1], pal: [13.2, 38.4], ath: [23.4, 37.4],
  alx: [29.8, 31.6], tlv: [34.4, 32], jed: [38.8, 21.4], dji: [43.6, 11.8], fuj: [56.8, 25.1], kar: [66.6, 24.6], mum: [72.4, 18.9],
  che: [80.6, 13], cmb: [79.5, 6.8], sin: [104.2, 1.2], jkt: [106.8, -5.8], per: [115.4, -32], dar: [130.4, -12], syd: [151.6, -33.9],
  akl: [175.2, -36.4], fij: [178, -18.4], hkg: [114.4, 21.9], mnl: [120, 14.4], twn: [122.2, 24.8], sha: [122.6, 31], bus: [129.4, 34.9],
  shi: [137.2, 33.9], chi: [140.3, 34.8], gum: [144.6, 13.3], haw: [-158.3, 21.2], tah: [-149.8, -17.4], lax: [-118.8, 33.7],
  sfo: [-122.9, 37.4], ore: [-124.4, 45.3], sea: [-125.2, 48.3], ank: [-150, 58.8], mex: [-106.8, 23], pac: [-79.4, 8.4], col: [-80, 9.8],
  lim: [-77.6, -12.1], val: [-72, -33], brm: [-64.8, 32.2], pri: [-66, 18.8], ccs: [-67, 11], for: [-38.2, -3.4], rio: [-42.8, -23.4],
  bue: [-56.2, -36.8], can: [-15.8, 28.4], dak: [-17.9, 14.6], abi: [-4, 4.9], lag: [3.4, 6], lua: [12.8, -8.9], cpt: [18, -33.8],
  dur: [31.6, -29.4], mda: [47.6, -25.4], mba: [40, -4.3], mru: [57.4, -20.6], mog: [45.8, 1.8], vnm: [109.6, 12], brn: [114.6, 5.4],
};
const PAIRS = `nyc-bud nyc-irl nyc-dnk nyc-lis nyc-bil vab-bil vab-dnk vab-for hal-irl hal-bud nyc-brm nyc-pri mia-pri mia-brm mia-col mia-for mia-ccs
mia-rio mia-lis nyc-can isl-irl isl-dnk isl-hal nor-bud dnk-bud bud-lis bud-bil lis-can lis-dak lis-mrs lis-for lis-rio lis-cpt lis-lag can-dak dak-abi abi-lag lag-lua
lua-cpt lua-for cpt-rio cpt-dur dak-for for-rio rio-bue bue-for lag-rio cpt-lag bud-cpt mrs-alx mrs-pal gen-pal pal-alx mrs-tlv ath-alx mrs-jed alx-jed alx-dji mrs-mum
jed-dji dji-mum dji-mba dji-fuj fuj-mum fuj-kar mog-mba mba-dur dji-cmb cmb-sin mum-cmb che-sin che-cmb dur-mda mda-mru mru-cmb dur-mru mru-per dur-sin dji-sin mba-mum
sin-jkt sin-hkg sin-vnm vnm-hkg sin-brn brn-mnl jkt-per sin-per per-syd dar-jkt dar-gum syd-akl syd-fij akl-fij akl-haw syd-haw syd-gum syd-lax syd-tah tah-haw
hkg-twn hkg-mnl hkg-shi twn-sha twn-shi sha-bus bus-shi mnl-gum gum-chi gum-haw gum-sin chi-ore chi-lax chi-sfo chi-sea shi-haw shi-lax twn-ore twn-lax hkg-lax sha-sfo mnl-lax bus-sea
haw-lax haw-sfo haw-ore fij-haw akl-lax ank-ore ank-chi lax-mex mex-pac lax-pac pac-lim lim-val pac-val val-lax val-syd val-tah col-pri col-ccs ccs-for lua-rio dak-lis
nyc-for hal-isl irl-isl bil-can cpt-mru sin-gum twn-gum lim-lax`
  .split(/\s+/)
  .map((p) => p.split('-'));

const routes = [];
let bad = 0;
for (const [a, b] of PAIRS) {
  const r = route(L[a], L[b]);
  if (!r) {
    console.error('no route', a, b);
    continue;
  }
  bad += r.filter((p) => isLand[cell(...p)]).length;
  routes.push(r);
}
const q = (r) => r.flatMap(([x, y]) => [Math.round(x * 10), Math.round(y * 10)]);
const data = { coast: coast.map((r) => q(r)), routes: routes.map(q), hubs: Object.values(L).flatMap(([x, y]) => [Math.round(x * 10), Math.round(y * 10)]) };
fs.writeFileSync(OUT, JSON.stringify(data));
console.log({ coastRings: coast.length, coastPts: coast.reduce((n, r) => n + r.length, 0), routes: routes.length, routePts: routes.reduce((n, r) => n + r.length, 0), pointsOnLand: bad, bytes: fs.statSync(OUT).size });
