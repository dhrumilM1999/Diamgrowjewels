/*
  Live 3D ring. Plain WebGL2, no library.

  1. Gem cuts      each cut is a list of planes; the stone is the space inside all of them
  2. Metal meshes  band, prongs, bezel and halo are built from the chosen options, in millimeters
  3. Shaders       metal reflects a studio; stones trace light through their own facets
  4. RingView      draws, turns and zooms one ring on a canvas
  5. <dg-ring3d>   connects the form controls on the page to a RingView
*/
(() => {
  if (customElements.get('dg-ring3d')) return;

  const TAU = Math.PI * 2, rad = (d) => (d * Math.PI) / 180;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  /* ---------- 1. Gem cuts. Half the width of every stone is 1; y is up, z runs along its length. ---------- */

  const arcTip = (length) => { // half outline made of one arc that ends in a point
    const c = (length * length - 1) / 2, end = Math.atan2(length, c);
    return (t) => [(1 + c) * Math.cos(t * end) - c, (1 + c) * Math.sin(t * end)];
  };
  function outline(cut) {
    const P = [], N = 240, { ratio: L, power: e } = cut;
    if (cut.corner) { // straight sides with cut corners
      const c = cut.corner;
      return [[1, L - c], [1 - c, L], [c - 1, L], [-1, L - c], [-1, c - L], [c - 1, -L], [1 - c, -L], [1, c - L]];
    }
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU, c = Math.cos(a), s = Math.sin(a);
      if (cut.tips && (s >= 0 || cut.tips === 2)) {
        const q = Math.abs((((a + Math.PI / 2) % Math.PI) - Math.PI / 2) / (Math.PI / 2)), [x, z] = arcTip(L)(q);
        P.push([x * Math.sign(c || 1), z * Math.sign(s || 1)]);
      } else if (cut.tips) P.push([c, s]);
      else P.push([Math.sign(c) * Math.abs(c) ** (2 / e), L * Math.sign(s) * Math.abs(s) ** (2 / e)]);
    }
    return P;
  }
  // mm: width in mm of a 1 ct diamond. four / six: where the prongs hold the stone, in degrees.
  const CORNERS = [45, 135, 225, 315];
  const CUTS = {
    Round: { ratio: 1, power: 2, mm: 6.5, four: CORNERS, six: [30, 90, 150, 210, 270, 330] },
    Oval: { ratio: 1.38, power: 2, mm: 5.7, four: CORNERS, six: [0, 50, 130, 180, 230, 310] },
    Cushion: { ratio: 1.06, power: 2.9, mm: 5.6, four: CORNERS, six: [0, 45, 135, 180, 225, 315] },
    Emerald: { ratio: 1.4, corner: 0.28, mm: 5, four: CORNERS, six: [0, 45, 135, 180, 225, 315] },
    Radiant: { ratio: 1.25, power: 6, mm: 5.2, four: CORNERS, six: [0, 45, 135, 180, 225, 315] },
    Princess: { ratio: 1, power: 16, mm: 5.5, four: CORNERS, six: [0, 45, 135, 180, 225, 315] },
    Pear: { ratio: 2, tips: 1, mm: 5.6, four: [90, 8, 172, 270], six: [90, 20, 160, 215, 325, 270] },
    Marquise: { ratio: 1.9, tips: 2, mm: 4.9, four: [90, 270, 0, 180], six: [90, 270, 28, 152, 208, 332] }
  };
  const GIRDLE = 0.025;

  const support = (P, d) => P.reduce((m, p) => (p[0] * d[0] + p[1] * d[1] > m[0] * d[0] + m[1] * d[1] + 1e-9 ? p : m));
  const facing = (cut, deg) => { // outward direction at an angle around the stone, spread to suit long stones
    const x = Math.cos(rad(deg)), z = Math.sin(rad(deg)) / (cut.corner || cut.power > 5 ? 1 : Math.sqrt(cut.ratio)), l = Math.hypot(x, z);
    return [x / l, z / l];
  };

  function facets(cut, P) {
    const F = []; // [nx, ny, nz, distance]
    // The plane that touches the outline (shrunk by k, at height y) in direction d and passes through the axis at height tip.
    const plane = (d, k, y, tip) => {
      const p = support(P, d), s = k * (p[0] * d[0] + p[1] * d[1]), h = Math.abs(tip - y), n = unit([d[0] * h, Math.sign(tip - y) * s, d[1] * h]);
      F.push([...n, n[0] * d[0] * s + n[1] * y + n[2] * d[1] * s]);
    };
    if (cut.corner) { // step cut: each side has parallel steps at its own angle
      const sides = [0, 90, 180, 270].map((a) => facing(cut, a)).concat([[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, z]) => [x * Math.SQRT1_2, z * Math.SQRT1_2]));
      const steps = (list, up) => {
        let inset = 0, y = up * GIRDLE;
        for (const [angle, width] of list) {
          for (const d of sides) {
            const p = support(P, d), s = p[0] * d[0] + p[1] * d[1] - inset, c = Math.cos(rad(angle)), n = [d[0] * Math.sin(rad(angle)), up * c, d[1] * Math.sin(rad(angle))];
            F.push([...n, Math.sin(rad(angle)) * s + up * c * y]);
          }
          inset += width; y += up * width * Math.tan(rad(angle));
        }
        return y;
      };
      const top = steps([[47, 0.12], [37, 0.13], [27, 0.13]], 1);
      steps([[54, 0.2], [45, 0.34], [38, 1]], -1);
      F.push([0, 1, 0, top]);
      cut.crown = top;
    } else {
      const round = (n, off, ...a) => { for (let i = 0; i < n; i++) plane(facing(cut, ((i + off) * 360) / n), ...a); };
      const top = GIRDLE + 0.6745 * 0.44;
      round(8, 0, 1, GIRDLE, GIRDLE + 0.6745); // crown mains
      round(16, 0.5, 1, GIRDLE, GIRDLE + 0.775); // upper halves
      round(8, 0.5, 0.54, top, top + 0.218); // stars
      if (cut.power > 5) { // square outlines: nested V-shaped facets that fan out from each corner
        for (const side of [0, 90, 180, 270]) for (const [turn, tip] of [[0, 1.2], [13, 0.9], [-13, 0.9], [26, 0.83], [-26, 0.83], [45, 0.8]]) plane(facing(cut, side + turn), 1, -GIRDLE, -GIRDLE - tip);
      } else {
        round(8, 0, 1, -GIRDLE, -GIRDLE - 0.869); // pavilion mains
        round(16, 0.5, 1, -GIRDLE, -GIRDLE - 0.889); // lower halves
      }
      F.push([0, 1, 0, top]);
      cut.crown = top;
    }
    return F;
  }

  // Cut a large square on every plane with all the other planes. What is left is that facet.
  function gemMesh(F, P) {
    const walls = [];
    for (let i = 0; i < P.length; i += P.length > 20 ? 4 : 1) {
      const a = P[i], b = P[(i + (P.length > 20 ? 4 : 1)) % P.length], d = [b[1] - a[1], a[0] - b[0]], l = Math.hypot(...d);
      if (l > 1e-6) { const s = d[0] * a[0] + d[1] * a[1] < 0 ? -1 : 1; walls.push([(s * d[0]) / l, 0, (s * d[1]) / l, (s * (d[0] * a[0] + d[1] * a[1])) / l]); }
    }
    const all = F.concat(walls), pos = [], nor = [];
    let low = 0;
    for (const f of all) {
      const n = f.slice(0, 3), u = unit(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), v = cross(n, u), o = n.map((x) => x * f[3]);
      let poly = [[-9, -9], [9, -9], [9, 9], [-9, 9]].map(([a, b]) => add(add(o, u, a), v, b));
      for (const g of all) {
        if (g === f || !poly.length) continue;
        const out = [], side = (p) => dot(g, p) - g[3];
        poly.forEach((p, i) => {
          const q = poly[(i + 1) % poly.length], a = side(p), b = side(q);
          if (a <= 1e-7) out.push(p);
          if ((a < -1e-7 && b > 1e-7) || (a > 1e-7 && b < -1e-7)) out.push(add(p, sub(q, p), a / (a - b)));
        });
        poly = out;
      }
      for (let i = 2; i < poly.length; i++) for (const p of [poly[0], poly[i - 1], poly[i]]) { pos.push(...p); nor.push(...n); low = Math.min(low, p[1]); }
    }
    return { pos: new Float32Array(pos), nor: new Float32Array(nor), low };
  }

  const gemCache = {};
  function gem(name) {
    if (gemCache[name]) return gemCache[name];
    const cut = CUTS[name], P = outline(cut), F = facets(cut, P);
    return (gemCache[name] = { cut, P, F: new Float32Array(F.flat()), count: F.length, mesh: gemMesh(F, P) });
  }

  // How wide the stone still is at height y, as a share of its outline. Keeps metal out of the stone.
  const shareAt = (g, y) => { let x = 1; for (let i = 0; i < g.count; i++) { const [a, b, , w] = g.F.subarray(i * 4); if (a > 1e-4) x = Math.min(x, (w - b * y) / a); } return Math.max(x, 0); };

  // Length and width in mm. Weight grows with volume, so size grows with its cube root.
  function stoneSize(shape, carat) {
    const { cut, P } = gem(shape), w = cut.mm * Math.cbrt(carat), z = P.map((p) => p[1]);
    return [(w / 2) * (Math.max(...z) - Math.min(...z)), w];
  }

  /* ---------- 2. Metal meshes ---------- */

  class Mesh {
    constructor() { this.pos = []; this.idx = []; }
    // rows x cols points joined into a skin; either direction can close on itself
    skin(rows, cols, closeRows, closeCols, at) {
      const base = this.pos.length / 3;
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) this.pos.push(...at(i, j));
      for (let i = 0; i < rows - (closeRows ? 0 : 1); i++) for (let j = 0; j < cols - (closeCols ? 0 : 1); j++) {
        const a = base + i * cols + j, b = base + i * cols + ((j + 1) % cols), c = base + ((i + 1) % rows) * cols + j, d = base + ((i + 1) % rows) * cols + ((j + 1) % cols);
        this.idx.push(a, b, c, b, d, c);
      }
    }
    tube(path, r, ref, closed = false, cols = 12) {
      const n = path.length, rows = [];
      const dir = (i) => unit(sub(path[closed ? (i + 1) % n : Math.min(i + 1, n - 1)], path[closed ? (i + n - 1) % n : Math.max(i - 1, 0)]));
      if (!closed) for (let k = 0; k < 4; k++) rows.push([add(path[0], dir(0), -r * Math.cos((k * Math.PI) / 8)), r * Math.sin((k * Math.PI) / 8), 0]);
      path.forEach((p, i) => rows.push([p, r, i]));
      if (!closed) for (let k = 3; k >= 0; k--) rows.push([add(path[n - 1], dir(n - 1), r * Math.cos((k * Math.PI) / 8)), r * Math.sin((k * Math.PI) / 8), n - 1]);
      const frames = rows.map(([, , i]) => { const t = dir(i), s = unit(cross(t, ref(i))); return [s, cross(s, t)]; });
      this.skin(rows.length, cols, closed, true, (i, j) => { const a = (j / cols) * TAU, [c, q] = rows[i]; return add(add(c, frames[i][0], q * Math.cos(a)), frames[i][1], q * Math.sin(a)); });
    }
    ball(c, r) { this.skin(6, 8, false, true, (i, j) => { const a = (i / 5) * Math.PI, b = (j / 8) * TAU; return add(c, [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)], r); }); }
    done(place) {
      const p = place ? [] : this.pos, n = new Float32Array(this.pos.length);
      if (place) for (let i = 0; i < this.pos.length; i += 3) p.push(...place([this.pos[i], this.pos[i + 1], this.pos[i + 2]]));
      const at = (i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
      for (let i = 0; i < this.idx.length; i += 3) {
        const t = [this.idx[i], this.idx[i + 1], this.idx[i + 2]], [a, b, c] = t.map(at), f = cross(sub(b, a), sub(c, a));
        for (const k of t) for (let q = 0; q < 3; q++) n[k * 3 + q] += f[q];
      }
      return { pos: p, nor: n, idx: this.idx };
    }
  }
  const join = (list) => {
    const size = list.reduce((s, m) => s + m.pos.length, 0), pos = new Float32Array(size), nor = new Float32Array(size), idx = [];
    let o = 0;
    for (const m of list) { pos.set(m.pos, o); nor.set(m.nor, o); for (const i of m.idx) idx.push(i + o / 3); o += m.pos.length; }
    return { pos, nor, idx: new Uint32Array(idx) };
  };
  const spline = (P, steps = 6) => {
    const out = [];
    for (let i = 0; i < P.length - 1; i++) {
      const [a, b, c, d] = [P[Math.max(i - 1, 0)], P[i], P[i + 1], P[Math.min(i + 2, P.length - 1)]];
      for (let k = 0; k < steps; k++) { const t = k / steps; out.push(b.map((_, q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3))); }
    }
    return [...out, P[P.length - 1]];
  };
  // Evenly spaced points on the outline, moved outward by off. Used for bezels, rails and halos.
  function around(P, scale, off, count) {
    const n = P.length, pts = P.map((p, i) => {
      const a = P[(i + n - 1) % n], b = P[(i + 1) % n], e1 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, e2 = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1;
      let x = (p[1] - a[1]) / e1 + (b[1] - p[1]) / e2, z = -(p[0] - a[0]) / e1 - (b[0] - p[0]) / e2; const l = Math.hypot(x, z) || 1; x /= l; z /= l;
      const s = x * p[0] + z * p[1] < 0 ? -1 : 1;
      return [p[0] * scale + s * x * off, p[1] * scale + s * z * off];
    });
    const len = [0]; for (let i = 0; i < n; i++) len.push(len[i] + Math.hypot(pts[(i + 1) % n][0] - pts[i][0], pts[(i + 1) % n][1] - pts[i][1]));
    const total = len[n], m = typeof count === 'function' ? count(total) : count;
    return Array.from({ length: m }, (_, k) => {
      const s = (k / m) * total; let i = 0; while (len[i + 1] < s) i++;
      const t = (s - len[i]) / (len[i + 1] - len[i] || 1), a = pts[i], b = pts[(i + 1) % n];
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    });
  }

  // Everything that holds one stone, around a girdle at the origin.
  function head(g, half, style, drop) {
    const m = new Mesh(), { P, cut } = g, deep = -g.mesh.low * half, r = clamp(half * 0.1, 0.26, 0.42), big = Math.max(...P.map((p) => p[1]));
    const near = (v) => clamp(v, -0.75, 0.75); // feet stay on the band
    const ring = (y, q) => { const line = around(P, half * shareAt(g, y / half), q + 0.04, 72).map(([x, z]) => [x, y, z]); m.tube(line, q, () => [0, 1, 0], true, 10); };
    if (style === 'Bezel') {
      const lip = cut.crown * half * 0.42, wall = [[-0.16, lip], [0.2, lip + 0.1], [0.52, lip - 0.12], [0.55, -0.5], [0.3, -deep * 0.5], [-0.15, -deep * 0.72], [-0.5, -deep * 0.7], [-0.25, -0.45], [0, -0.05], [0, lip * 0.5]];
      const rows = wall.map(([off, y]) => around(P, half * (y < -0.6 ? 1 + y / (deep * 1.9) : 1), off, 120).map(([x, z]) => [x, y, z]));
      m.skin(rows.length, 120, true, true, (i, j) => rows[i][j]);
      const k = 0.42; for (const a of [0, 90, 180, 270]) { const d = facing(cut, a), p = support(P, d); m.tube([[p[0] * half * k, -deep * 0.6, p[1] * half * k], [near(p[0] * half * 0.25), -drop, near(p[1] * half * 0.25)]], r * 0.9, () => [d[1], 0, -d[0]]); }
      return m;
    }
    for (const a of style === 'Six prongs' ? cut.six : cut.four) {
      const d = facing(cut, a), p = support(P, d), at = (k, off, y) => [p[0] * half * k + d[0] * off, y, p[1] * half * k + d[1] * off];
      const into = Math.min(0.17 * half, 0.6), lift = cut.crown * half * clamp((into / half) / 0.44, 0, 1);
      const mid = -deep * 0.55;
      m.tube(spline([[near(p[0] * half * 0.3), -drop, near(p[1] * half * 0.3)], at(shareAt(g, mid / half), r + 0.08, mid), at(1, r * 0.35, -0.3), at(1, r * 0.3, 0.1), at(1, -into, lift + r * 0.4)]), r, () => [d[1], 0, -d[0]]);
    }
    ring(-deep * 0.58, r * 0.72);
    if (big > 1.3) ring(-deep * 0.28, r * 0.6);
    return m;
  }

  const sizeToMm = (us) => 11.63 + 0.8128 * us;

  function build(o) {
    if (o.loose) { // one stone, no ring
      const g = gem(o.shape), none = join([]), half = (g.cut.mm * Math.cbrt(o.carat)) / 2;
      return { band: none, metal: none, g, small: g, gems: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, half]), melee: new Float32Array(0), inner: 9, wide: 2, center: [0, g.mesh.low * half * 0.25, 0], reach: half * (g.cut.ratio || 1) * 1.12 };
    }
    const g = gem(o.shape), small = gem('Round'), half = (g.cut.mm * Math.cbrt(o.carat)) / 2, deep = -g.mesh.low * half;
    const inner = sizeToMm(o.size) / 2, pave = o.band === 'Stone-set', twist = o.band === 'Twisted', thick = pave ? 1.75 : 1.6, wide = pave ? 2.1 : 2.3;
    const metal = [], gems = [], melee = [], band = new Mesh();
    const turn = (a) => (p) => [p[0] * Math.cos(a) + p[1] * Math.sin(a), -p[0] * Math.sin(a) + p[1] * Math.cos(a), p[2]];
    const place = (a, lift) => { const t = turn(a); return (p) => t([p[0], p[1] + lift, p[2]]); };
    const stone = (list, a, c, s) => { const t = turn(a); list.push(...t([1, 0, 0]), ...t([0, 1, 0]), ...t([0, 0, 1]), ...c, s); };

    // band
    if (twist) {
      for (const phase of [0, Math.PI]) {
        const n = 420, mid = inner + 1.05, pt = (i) => { const a = (i / n) * TAU, b = a * 13 + phase, q = mid + 0.52 * Math.cos(b); return [q * Math.sin(a), q * Math.cos(a), 0.62 * Math.sin(b)]; };
        band.tube(Array.from({ length: n }, (_, i) => pt(i)), 0.62, (i) => { const a = (i / n) * TAU; return [Math.sin(a), Math.cos(a), 0]; }, true, 12);
      }
    } else {
      const N = 180, M = 36, e = 2 / 3.2;
      band.skin(N, M, true, true, (i, j) => {
        const a = (i / N) * TAU, b = (j / M) * TAU, c = Math.cos(b), s = Math.sin(b), low = (1 - Math.cos(a)) / 2;
        const w = o.band === 'Tapered' ? 1.5 + 2 * low : wide, t = o.band === 'Tapered' ? 1.35 + 0.35 * low : thick;
        const q = inner + t / 2 + (t / 2) * Math.sign(s) * Math.abs(s) ** e * (s > 0 ? 1 - 0.18 * (1 - Math.abs(s)) : 1), z = (w / 2) * Math.sign(c) * Math.abs(c) ** e;
        return [q * Math.sin(a), q * Math.cos(a), z];
      });
    }
    const top = inner + (twist ? 1.9 : o.band === 'Tapered' ? 1.35 : thick), three = o.setting === 'Three stones', halo = o.setting === 'Halo';
    const style = three || halo ? 'Four prongs' : o.setting, rise = top + deep + 0.25;

    // main stone
    metal.push(head(g, half, style, deep + 0.6).done(place(0, rise)));
    stone(gems, 0, [0, rise, 0], half);
    let reach = half + 0.3;

    if (halo) {
      const d = 1.55, m = new Mesh(), y = -0.12, seats = around(g.P, half, 0.92, (len) => Math.round(len / (d * 1.05)));
      const wall = [[0.02, y - 0.1], [0.1, y - 0.75], [1.5, y - 0.75], [1.84, y - 0.4], [1.8, y + 0.02], [1.62, y - 0.12]], rows = wall.map(([off, h]) => around(g.P, half, off, 120).map(([x, z]) => [x, h, z]));
      m.skin(rows.length, 120, true, true, (i, j) => rows[i][j]);
      seats.forEach(([x, z], i) => { stone(melee, 0, [x, rise + y, z], d / 2); const [u, v] = seats[(i + 1) % seats.length], k = Math.hypot(x, z) || 1; for (const q of [-0.55, 0.6]) m.ball([(x + u) / 2 + (x / k) * q, y + 0.14, (z + v) / 2 + (z / k) * q], 0.2); });
      metal.push(m.done(place(0, rise)));
      reach = half + 1.9;
    }
    if (three) {
      const h = clamp(half * 0.66, 1.4, 2.9), lift = top - small.mesh.low * h + 0.15, a = Math.asin(clamp((half + h + 0.35) / (lift + 0.4), 0, 0.95));
      for (const s of [-1, 1]) { metal.push(head(small, h, 'Four prongs', -small.mesh.low * h + 0.5).done(place(s * a, lift))); stone(melee, s * a, turn(s * a)([0, lift, 0]), h); }
      reach = half * 1 + h * 2 + 0.6;
    }
    if (pave) {
      const d = 1.4, out = inner + thick, step = (d * 1.06) / out, first = Math.asin(clamp(Math.min(reach, half * 0.55 + (three ? h2(half) : 0)) / out, 0, 0.9)) + step * 0.6, m = new Mesh();
      for (let a = first; a < rad(118); a += step) for (const s of [-1, 1]) {
        stone(melee, s * a, turn(s * a)([0, out + 0.03, 0]), d / 2);
        for (const z of [-0.72, 0.72]) m.ball(turn(s * (a + step / 2))([0, out + 0.02, z]), 0.2);
      }
      metal.push(m.done());
    }
    const peak = rise + g.cut.crown * half, floor = inner + (twist ? 1.9 : 1.75);
    return { band: join([band.done()]), metal: join(metal), g, small, gems: new Float32Array(gems), melee: new Float32Array(melee), inner, wide: o.band === 'Tapered' ? 3.4 : wide, center: [0, (peak - floor) / 2, 0], reach: (peak + floor) / 2 + 0.6, peak };
  }
  const h2 = (half) => half * 0.5 + clamp(half * 0.66, 1.4, 2.9) * 1.1;

  /* ---------- 3. Shaders ---------- */

  const STUDIO = `#version 300 es
  precision highp float;
  float box(vec3 d, vec3 c, vec3 u, vec2 s, float b) {
    c = normalize(c); vec3 w = normalize(cross(u, c)); u = cross(c, w); float z = dot(d, c); if (z < .05) return 0.;
    vec2 q = abs(vec2(dot(d, w), dot(d, u)) / z), e = 1. - smoothstep(s - b, s + b, q); return e.x * e.y;
  }
  // The room the ring sits in: soft lamps, dark cards between them, and the dark shape of whoever is looking.
  vec3 studio(vec3 d, float b) {
    vec3 c = mix(vec3(.06, .066, .085), vec3(.56, .58, .62), smoothstep(-.9, 1., d.y));
    c += vec3(1.72, 1.7, 1.68) * box(d, vec3(-.35, 1., .45), vec3(0, 0, 1), vec2(.75, .42), b);
    c += vec3(1.45, 1.43, 1.4) * box(d, vec3(-1., .25, .35), vec3(0, 1, 0), vec2(.28, .95), b);
    c += vec3(1.05, 1.12, 1.25) * box(d, vec3(1., .3, .1), vec3(0, 1, 0), vec2(.2, 1.1), b);
    c += vec3(.9) * box(d, vec3(.5, .35, 1.), vec3(0, 1, 0), vec2(.16, .5), b);
    c += vec3(.55, .58, .66) * box(d, vec3(.2, -.7, -.9), vec3(0, 1, 0), vec2(.9, .25), b);
    return c * (1. - .55 * smoothstep(.93, .985, d.z));
  }
  vec3 film(vec3 c) { c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
  `;
  const METAL_V = `#version 300 es
  precision highp float;
  in vec3 pos, nor; uniform mat3 rot; uniform vec3 center; uniform vec4 lens; uniform vec2 depth; out vec3 m, n, w;
  void main() { m = pos; n = rot * nor; w = rot * (pos - center); vec3 v = w - vec3(0, 0, lens.z); gl_Position = vec4(v.xy * lens.xy, -v.z * depth.x - depth.y, -v.z); }`;
  const METAL_F = `${STUDIO}
  in vec3 m, n, w; out vec4 o; uniform vec3 tint; uniform vec4 lens; uniform vec3 inside; uniform sampler2D words; uniform float text;
  void main() {
    vec3 v = normalize(w - vec3(0, 0, lens.z)), N = normalize(n); if (dot(N, v) > 0.) N = -N;
    vec3 r = reflect(v, N); float f = pow(1. - max(dot(-v, N), 0.), 5.), q = length(m.xy), wall = inside.z * (1. - smoothstep(inside.x + .12, inside.x + .5, q));
    vec3 c = (studio(r, .1) * .86 + studio(normalize(r + N * .6), .5) * .26) * mix(tint, vec3(1), f * .6);
    c *= 1. - .35 * wall;
    if (text > .0 && wall > .5) { // engraving runs along the bottom, inside the band
      vec2 uv = vec2(atan(m.x, -m.y) * inside.x / text + .5, .5 - m.z / (inside.y * .62));
      if (uv.x > 0. && uv.x < 1. && uv.y > 0. && uv.y < 1.) c *= 1. - .82 * texture(words, vec2(uv.x, 1. - uv.y)).a;
    }
    o = vec4(film(c), 1);
  }`;
  const GEM_V = `#version 300 es
  precision highp float;
  in vec3 pos, nor; in vec3 ax, ay, az; in vec4 seat; uniform mat3 rot; uniform vec3 center; uniform vec4 lens; uniform vec2 depth;
  out vec3 p; flat out vec3 n, eye; flat out mat3 look;
  void main() {
    mat3 a = mat3(ax, ay, az); p = pos; n = nor; look = rot * a;
    vec3 v = rot * (a * (pos * seat.w) + seat.xyz - center) - vec3(0, 0, lens.z);
    eye = transpose(a) * (transpose(rot) * vec3(0, 0, lens.z) + center - seat.xyz) / seat.w;
    gl_Position = vec4(v.xy * lens.xy, -v.z * depth.x - depth.y, -v.z);
  }`;
  const GEM_F = `${STUDIO}
  in vec3 p; flat in vec3 n, eye; flat in mat3 look; out vec4 o;
  uniform vec4 facet[64]; uniform int facets, bounces; uniform vec3 ior, tint; uniform float glint;
  float fres(float c, float k) { float r = (k - 1.) / (k + 1.); r *= r; return r + (1. - r) * pow(1. - c, 5.); }
  vec3 seen(vec3 d) { // what a ray finds after it leaves the stone
    vec3 w = look * d, c = studio(w, .04); c = c * c * 1.3 + vec3(.05, .055, .07);
    for (int i = 0; i < 7; i++) { float a = float(i) * 2.4, h = .25 + .1 * float(i); vec3 l = vec3(cos(a) * sqrt(1. - h * h), h, sin(a) * sqrt(1. - h * h)); c += glint * smoothstep(.988, .996, dot(w, l)); }
    return d.y < -.1 ? c * mix(vec3(.86, .92, 1.), tint, .3) * .62 : c; // below the stone it meets metal
  }
  void main() {
    vec3 d = normalize(p - eye), N = n; float c = max(dot(-d, N), 0.), f = fres(c, ior.g);
    vec3 sum = f * seen(reflect(d, N)), at = p, ray = refract(d, N, 1. / ior.g); float left = 1. - f;
    for (int b = 0; b < bounces; b++) {
      float t = 1e3; vec3 h = vec3(0, 1, 0);
      for (int i = 0; i < facets; i++) { float s = dot(facet[i].xyz, ray); if (s > 1e-4) { float q = (facet[i].w - dot(facet[i].xyz, at)) / s; if (q < t) { t = q; h = facet[i].xyz; } } }
      at += ray * max(t, 0.);
      float e = 1.;
      vec3 g = refract(ray, -h, ior.g);
      if (dot(g, g) > 0.) { // some light leaves here, split into colors
        e = fres(dot(g, h), ior.g); vec3 r = refract(ray, -h, ior.r), u = refract(ray, -h, ior.b);
        r = dot(r, r) > 0. ? r : g; u = dot(u, u) > 0. ? u : g;
        sum += left * (1. - e) * vec3(seen(r).r, seen(g).g, seen(u).b);
      }
      left *= e; if (left < .02) break;
      ray = reflect(ray, h);
    }
    sum += left * seen(ray) * .6;
    o = vec4(film(sum * 1.12), 1);
  }`;

  /* ---------- 4. RingView ---------- */

  const TINT = { 'Sterling silver': [0.93, 0.925, 0.91], '14K yellow gold': [1, 0.69, 0.28], '14K white gold': [0.84, 0.83, 0.8], '14K rose gold': [0.95, 0.6, 0.47], Platinum: [0.77, 0.775, 0.78] };
  // Refraction for red, green and blue. Moissanite bends and splits light more than diamond does.
  const STONE = { 'Lab-grown diamond': [2.4, 2.424, 2.454], Moissanite: [2.6, 2.665, 2.745] };
  const VIEWS = { hand: [-0.5, 0.62, 1, 0], top: [0.12, 1.3, 1.35, 0.3], side: [1.5707, 0.12, 1.5, 0.45], through: [0, 0.06, 1, 0], words: [0, 0.68, 2.5, -0.62] };

  class RingView {
    constructor(canvas) {
      this.canvas = canvas; this.yaw = -0.5; this.pitch = 0.62; this.zoom = 1; this.focus = 0; this.to = null; this.spin = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.scale = Math.min(devicePixelRatio || 1, 2); this.slow = 0; this.visible = false; this.frame = 0;
      if (!this.start()) throw Error('no WebGL2');
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
      canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.start(); this.set(this.options); });
      this.resize = new ResizeObserver(() => this.draw()); this.resize.observe(canvas);
      this.watch = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.draw(); }); this.watch.observe(canvas);
      this.pointers();
    }
    stop() { this.resize.disconnect(); this.watch.disconnect(); cancelAnimationFrame(this.frame); this.frame = 0; this.gone = true; this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
    start() {
      const gl = (this.gl = this.canvas.getContext('webgl2', { antialias: true, alpha: true }));
      if (!gl) return false;
      const program = (v, f, names) => {
        const p = gl.createProgram();
        for (const [type, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(s)); }
        names.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p);
        const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const n = gl.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n); }
        return { p, u };
      };
      this.metal = program(METAL_V, METAL_F, ['pos', 'nor']); this.gem = program(GEM_V, GEM_F, ['pos', 'nor', 'ax', 'ay', 'az', 'seat']);
      this.parts = []; this.words = gl.createTexture(); this.said = null;
      gl.enable(gl.DEPTH_TEST);
      return true;
    }
    buffer(data, target = this.gl.ARRAY_BUFFER) { const b = this.gl.createBuffer(); this.gl.bindBuffer(target, b); this.gl.bufferData(target, data, this.gl.STATIC_DRAW); this.trash.push(b); return b; }
    shape(pos, nor, seats) {
      const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao); this.vaos.push(vao);
      [pos, nor].forEach((d, i) => { this.buffer(d); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, 0); });
      if (seats) { this.buffer(seats); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i + 2); gl.vertexAttribPointer(i + 2, i === 3 ? 4 : 3, gl.FLOAT, false, 52, i * 12); gl.vertexAttribDivisor(i + 2, 1); } }
      return vao;
    }
    set(options) {
      this.options = { ...options }; if (this.lost) return;
      const gl = this.gl, r = (this.ring = build(options));
      (this.trash || []).forEach((b) => gl.deleteBuffer(b)); (this.vaos || []).forEach((v) => gl.deleteVertexArray(v)); this.trash = []; this.vaos = [];
      const solid = (m) => { const vao = this.shape(m.pos, m.nor); this.buffer(m.idx, gl.ELEMENT_ARRAY_BUFFER); return { vao, n: m.idx.length }; };
      this.bandPart = solid(r.band); this.metalPart = solid(r.metal);
      this.gemParts = [[r.g, r.gems, 6], [r.small, r.melee, 4]].filter(([, s]) => s.length).map(([g, s, bounces]) => ({ g, bounces, count: s.length / 13, n: g.mesh.pos.length / 3, vao: this.shape(g.mesh.pos, g.mesh.nor, s) }));
      gl.bindVertexArray(null);
      const words = options.band === 'Twisted' ? '' : options.words || '';
      if (words !== this.said) { this.said = words; this.engrave(words); }
      this.draw();
    }
    engrave(words) {
      const gl = this.gl, c = document.createElement('canvas'), x = c.getContext('2d'), font = "500 84px 'DG Bodoni', Didot, serif";
      x.font = font; c.width = Math.min(2048, Math.ceil(x.measureText(words).width) + 24); c.height = 128; x.font = font; x.textBaseline = 'middle'; x.fillText(words, 12, 68);
      gl.bindTexture(gl.TEXTURE_2D, this.words); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      this.textShape = words ? c.width / c.height : 0;
    }
    look(name) { const [y, p, z, focus] = VIEWS[name]; this.spin = false; this.to = { yaw: y + TAU * Math.round((this.yaw - y) / TAU), pitch: p, zoom: z, focus }; this.draw(); }
    nudge(yaw, pitch, zoom = 1) { this.spin = false; this.to = null; this.yaw += yaw; this.pitch = clamp(this.pitch + pitch, -0.5, 1.57); this.zoom = clamp(this.zoom * zoom, 0.8, 3.2); if (zoom !== 1 && this.focus >= 0) this.focus = clamp((this.zoom - 1) * 0.6, 0, 0.6); this.draw(); }
    pointers() {
      const c = this.canvas, on = new Map(); let gap = 0;
      c.addEventListener('pointerdown', (e) => { on.set(e.pointerId, e); c.setPointerCapture(e.pointerId); gap = 0; });
      c.addEventListener('pointermove', (e) => {
        const was = on.get(e.pointerId); if (!was) return; on.set(e.pointerId, e);
        if (on.size === 1) { const k = 4.5 / c.clientHeight; this.nudge((e.clientX - was.clientX) * k, (e.clientY - was.clientY) * k); this.fling = (e.clientX - was.clientX) * k; }
        else { const [a, b] = [...on.values()], g = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (gap) this.nudge(0, 0, g / gap); gap = g; }
      });
      const end = (e) => { on.delete(e.pointerId); gap = 0; if (e.type === 'pointerup' && Math.abs(this.fling) > 0.004) this.draw(); else this.fling = 0; };
      c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
      c.addEventListener('keydown', (e) => {
        const k = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12], '+': [0, 0, 1.15], '=': [0, 0, 1.15], '-': [0, 0, 1 / 1.15] }[e.key];
        if (k) { e.preventDefault(); this.nudge(...k); }
      });
      this.held = () => on.size > 0;
    }
    draw() { if (!this.frame && this.visible && this.ring && !this.gone) this.frame = requestAnimationFrame((t) => { this.frame = 0; this.step(t); }); }
    step(t) {
      if (this.lost) return;
      const dt = Math.min((t - (this.last || t)) / 1000, 0.05), gap = t - (this.last || t); this.last = t; let more = false;
      if (this.spin) { this.yaw += dt * 0.35; more = true; }
      if (this.to) { const k = 1 - Math.exp(-dt * 7); let off = 0; for (const a of ['yaw', 'pitch', 'zoom', 'focus']) { const d = this.to[a] - this[a]; this[a] += d * k; off += Math.abs(d); } if (off < 0.002) this.to = null; else more = true; }
      if (this.fling && !this.held()) { this.yaw += this.fling; this.fling *= Math.exp(-dt * 4); if (Math.abs(this.fling) < 0.0005) this.fling = 0; else more = true; }
      // A phone that cannot keep up gets fewer pixels instead of a jerky ring.
      if (more && gap < 400) { this.slow = this.slow * 0.9 + gap * 0.1; if (this.slow > 34 && this.scale > 0.8) { this.scale = Math.max(0.8, this.scale * 0.8); this.slow = 16; } }
      this.paint(); if (more) this.draw(); else this.last = 0;
    }
    paint() {
      const { gl, canvas: c, ring: r, options: o } = this, w = Math.round(c.clientWidth * this.scale), h = Math.round(c.clientHeight * this.scale);
      if (!w || !h) return; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), rot = new Float32Array([cy, sp * sy, -cp * sy, 0, cp, sp, sy, -sp * cy, cp * cy]);
      const f = 1 / Math.tan(rad(14)), fit = Math.min(1, w / h), dist = ((r.reach / Math.sin(rad(14))) * 1.06) / fit, near = Math.max(1, dist - 30), far = dist + 30;
      const z = this.zoom, center = [0, r.center[1] + this.focus * r.reach, 0], lens = [(f * z * h) / w, f * z, dist, 1];
      const shared = (p) => { gl.useProgram(p.p); gl.uniformMatrix3fv(p.u.rot, false, rot); gl.uniform3fv(p.u.center, center); gl.uniform4fv(p.u.lens, lens); gl.uniform2f(p.u.depth, (far + near) / (far - near), (2 * far * near) / (far - near)); gl.uniform3fv(p.u.tint, TINT[o.metal]); };
      shared(this.metal); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.words); gl.uniform1i(this.metal.u.words, 0);
      for (const [part, band] of [[this.bandPart, 1], [this.metalPart, 0]]) {
        gl.uniform3f(this.metal.u.inside, r.inner, r.wide, band && o.band !== 'Twisted' ? 1 : 0); gl.uniform1f(this.metal.u.text, band ? this.textShape * r.wide * 0.62 : 0);
        gl.bindVertexArray(part.vao); gl.drawElements(gl.TRIANGLES, part.n, gl.UNSIGNED_INT, 0);
      }
      shared(this.gem); gl.uniform3fv(this.gem.u.ior, STONE[o.stone]); gl.uniform1f(this.gem.u.glint, 2.6);
      for (const q of this.gemParts) { gl.uniform4fv(this.gem.u.facet, q.g.F); gl.uniform1i(this.gem.u.facets, q.g.count); gl.uniform1i(this.gem.u.bounces, q.bounces); gl.bindVertexArray(q.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, q.n, q.count); }
      gl.bindVertexArray(null);
      this.after?.(this);
    }
    picture() { // the canvas is see-through, so put the page's backdrop behind the ring
      this.paint();
      const c = document.createElement('canvas'), x = c.getContext('2d'), w = (c.width = this.canvas.width), h = (c.height = this.canvas.height), g = x.createRadialGradient(w / 2, h * 0.42, 0, w / 2, h * 0.42, Math.max(w, h) * 0.7), root = getComputedStyle(document.documentElement);
      g.addColorStop(0, '#fff'); g.addColorStop(1, root.getPropertyValue('--soft').trim() || '#dfe9f8'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.drawImage(this.canvas, 0, 0);
      return new Promise((ok) => c.toBlob(ok, 'image/png'));
    }
  }

  /* ---------- 5. <dg-ring3d> ---------- */

  const KEYS = ['shape', 'stone', 'carat', 'metal', 'setting', 'band', 'size', 'words'];
  const START = { shape: 'Oval', stone: 'Lab-grown diamond', carat: 2, metal: '14K yellow gold', setting: 'Four prongs', band: 'Classic', size: 6, words: '' };

  // Controls are ordinary form fields marked data-ring="shape" and so on, inside the nearest [data-ring-root].
  customElements.define('dg-ring3d', class extends HTMLElement {
    connectedCallback() {
      this.root = this.closest('[data-ring-root]'); this.canvas = this.querySelector('canvas');
      this.restore();
      this.onInput = (e) => { if (e.target.matches('[data-ring]')) this.update(e.target.dataset.ring); };
      this.onClick = (e) => this.click(e);
      this.root.addEventListener('input', this.onInput); this.root.addEventListener('click', this.onClick);
      this.update();
      // Nothing is built until the ring is close to the screen.
      this.near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { this.near.disconnect(); this.open(); } }, { rootMargin: '400px' });
      this.near.observe(this);
    }
    disconnectedCallback() { this.near.disconnect(); this.root.removeEventListener('input', this.onInput); this.root.removeEventListener('click', this.onClick); this.view?.stop(); this.view = null; }
    open() {
      try { this.view = new RingView(this.canvas); this.view.set(this.options()); this.root.classList.add('is-live'); document.fonts?.load("500 84px 'DG Bodoni'").then(() => { if (this.view?.said) { this.view.said = null; this.view.set(this.options()); } }); }
      catch (e) { console.warn('3D ring:', e.message); this.view = null; this.root.classList.add('is-flat'); }
    }
    fields(key) { return [...this.root.querySelectorAll(`[data-ring="${key}"]`)]; }
    options() {
      const o = { ...START };
      for (const k of KEYS) { const f = this.fields(k), el = f[0]?.type === 'radio' ? f.find((x) => x.checked) : f[0]; if (el) o[k] = typeof START[k] === 'number' ? Number(el.value) || START[k] : el.value.trim(); }
      return o;
    }
    fill(k, value) {
      for (const f of this.fields(k)) {
        if (f.type === 'radio') { if (f.value === value) f.checked = true; }
        else if (f.tagName === 'SELECT') { if ([...f.options].some((x) => x.value === value)) f.value = value; }
        else f.value = f.maxLength > 0 ? value.slice(0, f.maxLength) : value;
      }
    }
    restore() { if (this.hasAttribute('data-save')) for (const [k, v] of new URLSearchParams(location.search)) if (KEYS.includes(k)) this.fill(k, v); }
    query(o) { return new URLSearchParams(KEYS.filter((k) => o[k] !== '').map((k) => [k, o[k]])).toString(); }
    update(changed) {
      const o = this.options(), put = (name, text) => this.root.querySelectorAll(`[data-ring-${name}]`).forEach((e) => { if ('value' in e) e.value = text; else e.textContent = text; });
      const [len, wide] = stoneSize(o.shape, o.carat), ct = `${o.carat.toFixed(2).replace(/0$/, '')} ct`, twisted = o.band === 'Twisted', words = twisted ? '' : o.words;
      const size = o.shape === 'Round' ? `${wide.toFixed(1)} mm across` : `${len.toFixed(1)} x ${wide.toFixed(1)} mm`;
      const weight = o.stone === 'Moissanite' ? `size of a ${ct} diamond` : ct;
      put('carat', ct); put('mm', `about ${size}`);
      put('summary', `${o.shape} ${o.stone.toLowerCase()}, ${weight}, about ${size}. ${o.setting}, ${o.band.toLowerCase()} band, ${o.metal}. US size ${o.size}.${words ? ` Engraved "${words}".` : ''}`);
      this.fields('words').forEach((f) => { f.disabled = twisted; }); this.root.querySelectorAll('[data-ring-nowords]').forEach((e) => { e.hidden = !twisted; });
      this.root.querySelectorAll('[data-ring-link]').forEach((a) => { a.href = `${a.dataset.ringLink}?${this.query(o)}`; });
      if (this.hasAttribute('data-save')) {
        this.link = `${location.origin}${location.pathname}?${this.query(o)}`; put('url', this.link);
        if (changed) try { history.replaceState(history.state, '', this.link); } catch { /* preview frames may refuse */ }
      }
      if (!this.view) return;
      this.view.set(o);
      if (changed === 'words' && words) this.view.look('words'); else if (this.view.focus < 0 && changed) this.view.look('hand');
    }
    async click(e) {
      const b = e.target.closest('button[data-view],button[data-zoom],button[data-do]'); if (!b) return;
      if (b.dataset.view) this.view?.look(b.dataset.view);
      if (b.dataset.zoom) this.view?.nudge(0, 0, Number(b.dataset.zoom));
      if (b.dataset.do === 'surprise') {
        for (const k of ['shape', 'metal', 'setting', 'band']) { const f = this.fields(k).filter((x) => !x.checked); if (f.length) f[Math.floor(Math.random() * f.length)].checked = true; }
        this.update('surprise');
      }
      if (b.dataset.do === 'copy') this.tell(await navigator.clipboard.writeText(this.link).then(() => 'Link copied', () => 'Copy the address of this page to share it'));
      if (b.dataset.do === 'picture' && this.view) {
        const blob = await this.view.picture(), a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'my-ring.png' });
        a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); this.tell('Picture saved');
      }
    }
    tell(text) { const s = this.root.querySelector('[data-ring-say]'); if (s) { s.textContent = text; clearTimeout(this.quiet); this.quiet = setTimeout(() => { s.textContent = ''; }, 4000); } }
  });
  // Two views of the same stone, turned together. A slider decides how much of each is seen.
  customElements.define('dg-versus', class extends HTMLElement {
    connectedCallback() {
      this.slider = this.querySelector('input'); this.move = () => this.style.setProperty('--cut', `${this.slider.value}%`);
      this.slider.addEventListener('input', this.move); this.move();
      this.near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { this.near.disconnect(); this.open(); } }, { rootMargin: '400px' }); this.near.observe(this);
    }
    disconnectedCallback() { this.near.disconnect(); this.slider.removeEventListener('input', this.move); this.views?.forEach((v) => v.stop()); this.views = null; }
    open() {
      const made = [];
      try {
        for (const [i, c] of [...this.querySelectorAll('canvas')].entries()) { const v = new RingView(c); made.push(v); v.pitch = 1.34; v.yaw = 0.14; v.set({ ...START, loose: true, shape: this.dataset.shape || 'Round', stone: i ? 'Moissanite' : 'Lab-grown diamond' }); }
        const [a, b] = made; b.spin = false; a.after = () => { b.yaw = a.yaw; b.pitch = a.pitch; b.zoom = a.zoom; b.scale = a.scale; if (!b.lost) b.paint(); };
        this.views = made; this.classList.add('is-live');
      } catch (e) { console.warn('3D stones:', e.message); made.forEach((v) => v.stop()); this.classList.add('is-flat'); }
    }
  });
  window.dgRing = { RingView, stoneSize };
})();
