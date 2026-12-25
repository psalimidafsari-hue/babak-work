// Babak's phoenix (his own line drawing, kept as the source in IntroOverlay.astro) drawn as ink with weight on a canvas:
// heavy at the bird's heart, fine towards the tips of its feathers, every stroke ending in a point. The strokes are kept in
// the drawing's own units and drawn through the canvas transform, so the bird is sharp at any size and pixel ratio.
// The wings can beat: every point of a wing turns about its shoulder, the more the further out it lies, so a wing bends.
const SEG = 24,
  HEART = [156, 140],
  REACH = 150;
const PIV = { '-1': [148, 118], 1: [164, 113] },
  TAILP = [156, 150];

// "M.. C.. Q.. l.." -> one polyline per subpath, through the transform tf
function polylines(d, tf) {
  const t = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g),
    out = [];
  let i = 0,
    c = '',
    x = 0,
    y = 0,
    cur = null;
  const n = () => +t[i++];
  while (i < t.length) {
    if (/[a-zA-Z]/.test(t[i])) c = t[i++];
    const r = c === c.toLowerCase(),
      C = c.toUpperCase(),
      ox = r ? x : 0,
      oy = r ? y : 0;
    if (C === 'M') {
      x = ox + n();
      y = oy + n();
      cur = [[x, y]];
      out.push(cur);
      c = r ? 'l' : 'L';
    } else if (C === 'L') {
      x = ox + n();
      y = oy + n();
      cur.push([x, y]);
    } else if (C === 'Q') {
      const a = ox + n(),
        b = oy + n(),
        e = ox + n(),
        f = oy + n();
      for (let k = 1; k <= SEG; k++) {
        const s = k / SEG,
          u = 1 - s;
        cur.push([u * u * x + 2 * u * s * a + s * s * e, u * u * y + 2 * u * s * b + s * s * f]);
      }
      x = e;
      y = f;
    } else if (C === 'C') {
      const a = ox + n(),
        b = oy + n(),
        e = ox + n(),
        f = oy + n(),
        g = ox + n(),
        h = oy + n();
      for (let k = 1; k <= SEG; k++) {
        const s = k / SEG,
          u = 1 - s;
        cur.push([
          u * u * u * x + 3 * u * u * s * a + 3 * u * s * s * e + s * s * s * g,
          u * u * u * y + 3 * u * u * s * b + 3 * u * s * s * f + s * s * s * h,
        ]);
      }
      x = g;
      y = h;
    } else if (C === 'Z') {
      cur.push([...cur[0]]);
    } else i++;
  }
  return out.map((p) => p.map(([a, b]) => tf(a, b)));
}

const normals = (x, y, nx, ny, n) => {
  for (let k = 0; k < n; k++) {
    const a = Math.max(0, k - 1),
      b = Math.min(n - 1, k + 1),
      dx = x[b] - x[a],
      dy = y[b] - y[a],
      l = Math.hypot(dx, dy) || 1;
    nx[k] = -dy / l;
    ny[k] = dx / l;
  }
};

// a polyline resampled at an even step, with normals and the ink's width at every sample
function stroke(pts, W0, W1) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++)
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = cum[cum.length - 1],
    n = Math.max(2, Math.ceil(L / 1.2) + 1),
    x = new Float32Array(n),
    y = new Float32Array(n);
  for (let k = 0, j = 0; k < n; k++) {
    const s = (L * k) / (n - 1);
    while (j < cum.length - 2 && cum[j + 1] < s) j++;
    const f = cum[j + 1] > cum[j] ? (s - cum[j]) / (cum[j + 1] - cum[j]) : 0;
    x[k] = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f;
    y[k] = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f;
  }
  const nx = new Float32Array(n),
    ny = new Float32Array(n),
    w = new Float32Array(n);
  normals(x, y, nx, ny, n);
  for (let k = 0; k < n; k++) {
    const s = (L * k) / (n - 1),
      h = Math.max(0, 1 - Math.hypot(x[k] - HEART[0], y[k] - HEART[1]) / REACH),
      st = 0.3 + 0.7 * Math.min(1, s / Math.max(1, Math.min(8, L * 0.12))),
      en = Math.pow(Math.max(0, Math.min(1, (L - s) / Math.max(1, Math.min(30, L * 0.32)))), 0.8); // (never below 0: at the last point L-s may be a hair negative, differently in Safari; its power is NaN, and a path in the header stops being drawn there: half a bird)
    w[k] = (W0 + (W1 - W0) * Math.pow(h, 1.25)) * st * en;
  }
  return { x, y, nx, ny, w, n, L };
}

// every stroke of the drawing, in the order a hand would draw the bird. t0/d are shares of the drawing time; side: -1 left
// wing, 1 right wing, 0 body, head and tail
export function makePhoenix(svg) {
  const src = [...svg.querySelectorAll('path')].map((p) => {
    const g = p.closest('g[transform]');
    let tf = (a, b) => [a, b];
    if (g) {
      const m = g
        .getAttribute('transform')
        .match(/-?\d*\.?\d+/g)
        .map(Number);
      tf = (a, b) => [m[0] + m[2] * a, m[1] + m[3] * b];
    }
    return polylines(p.getAttribute('d'), tf);
  });
  const S = [],
    add = (pts, t0, d, g, side = 0, k = 1) => S.push({ ...stroke(pts, 0.55 * k, 3.5 * k), t0, d, g, side });
  // the pen comes up from the name to the tip of the right wing: its outer feather opens from there, both edges at once
  const f = src[4][0],
    k = f.reduce((m, p, i) => (p[1] < f[m][1] ? i : m), 0);
  add(f.slice(0, k + 1).reverse(), 0, 0.2, 'lead', 1);
  add(f.slice(k), 0, 0.2, 'lead', 1);
  add(src[0][0].slice().reverse(), 0.08, 0.36, 'body', 0, 1.15); // the body, from the chest
  src[1].forEach((p, i) =>
    i < 2 ? add(p, 0.28 + i * 0.05, 0.17, 'crest', 0, 0.9) : add(p, 0.35 + (i - 2) * 0.05, 0.17, 'neck', 0, 0.9),
  );
  [
    [2, 4],
    [3, 5],
  ].forEach(([a, b], w) =>
    src[a].forEach((p, i) => {
      const t0 = (w ? 0.44 : 0.33) + i * (w ? 0.05 : 0.06) + 0.08,
        d = 0.26 - w * 0.04,
        g = w ? 'inner' : 'wing';
      add(p, t0, d, g, -1);
      if (w || i) add(src[b][i], t0, d, g, 1);
    }),
  ); // wings outside in, both at once
  src[6].forEach((p, i) => add(p, 0.64 + i * 0.045, 0.26, 'tail'));
  src[7].forEach((p, i) => {
    if (i === src[7].length - 1) S.push({ eye: [p[0][0] + 1, p[0][1]], t0: 0.44, d: 0.05, g: 'eye', side: 0 });
    else add(p, 0.7 + i * 0.05, 0.22, 'tail2', 0, 0.9);
  });
  const end = Math.max(...S.map((s) => s.t0 + s.d));
  S.forEach((s) => {
    s.t0 /= end;
    s.d /= end;
  });
  return S;
}

// the wings' beat: b 0 = as drawn (raised), 1 = down; tail turns by angle tl about its root
export function bend(S, b, tl) {
  for (const s of S) {
    if (s.eye) continue;
    const wing = s.side !== 0,
      tail = s.g === 'tail' || s.g === 'tail2';
    if (!(wing && b) && !(tail && tl)) {
      s.cur = null;
      continue;
    }
    if (!s.bx) {
      s.bx = new Float32Array(s.n);
      s.by = new Float32Array(s.n);
      s.bnx = new Float32Array(s.n);
      s.bny = new Float32Array(s.n);
    }
    const P = wing ? PIV[s.side] : TAILP,
      A = wing ? s.side * b * 0.82 : tl,
      R = wing ? 120 : 95,
      c = wing ? 0.16 * b : 0;
    for (let i = 0; i < s.n; i++) {
      const dx = s.x[i] - P[0],
        dy = s.y[i] - P[1],
        q = Math.min(1, Math.hypot(dx, dy) / R),
        e = q * q * (3 - 2 * q),
        a = A * e,
        sc = 1 - c * e,
        co = Math.cos(a),
        si = Math.sin(a);
      s.bx[i] = P[0] + (dx * co - dy * si) * sc;
      s.by[i] = P[1] + (dx * si + dy * co) * sc;
    }
    normals(s.bx, s.by, s.bnx, s.bny, s.n);
    s.cur = { x: s.bx, y: s.by, nx: s.bnx, ny: s.bny };
  }
}

const io = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
export const prog = (s, t) => io(Math.min(1, Math.max(0, (t - s.t0) / s.d)));

// one stroke up to share p of its length, widths times m and never under k (drawing units, so it never falls under a pixel)
export function ink(ctx, s, p, k = 0, m = 1) {
  if (p <= 0) return;
  if (s.eye) {
    ctx.beginPath();
    ctx.arc(s.eye[0], s.eye[1], Math.max(1.6, k / 2) * Math.min(1, p * 1.5), 0, 7);
    ctx.fill();
    return;
  }
  const { x, y, nx, ny } = s.cur || s,
    { w, n } = s,
    e = p * (n - 1),
    j = Math.min(n - 2, Math.floor(e)),
    f = e - j,
    W = (i) => Math.max(w[i] * m, k) / 2;
  const hx = x[j] + (x[j + 1] - x[j]) * f,
    hy = y[j] + (y[j + 1] - y[j]) * f,
    hw = W(j) + (W(j + 1) - W(j)) * f,
    hnx = nx[j],
    hny = ny[j];
  ctx.beginPath();
  ctx.moveTo(x[0] + nx[0] * W(0), y[0] + ny[0] * W(0));
  for (let i = 1; i <= j; i++) ctx.lineTo(x[i] + nx[i] * W(i), y[i] + ny[i] * W(i));
  ctx.lineTo(hx + hnx * hw, hy + hny * hw);
  const a = Math.atan2(hny, hnx);
  ctx.arc(hx, hy, hw, a, a - Math.PI, true);
  for (let i = j; i >= 0; i--) ctx.lineTo(x[i] - nx[i] * W(i), y[i] - ny[i] * W(i));
  ctx.closePath();
  ctx.fill();
}

// the whole bird at drawing time t (0..1); op(s) = how much of a stroke shows. Returns the pen points still under way.
export function drawBird(ctx, S, t, k = 0, m = 1, op = null) {
  const nibs = [],
    A = ctx.globalAlpha;
  for (const s of S) {
    const p = prog(s, t);
    if (p <= 0) continue;
    const o = op ? op(s) : 1;
    if (o <= 0) continue;
    ctx.globalAlpha = A * o;
    ink(ctx, s, p, k, m);
    if (p < 1 && !s.eye) {
      const { x, y } = s.cur || s,
        i = Math.min(s.n - 1, Math.round(p * (s.n - 1)));
      nibs.push([x[i], y[i]]);
    }
  }
  ctx.globalAlpha = A;
  return nibs;
}

// the last stretch of every stroke as it is drawn, in a warm colour that fades once the stroke is done (cool = in drawing time)
export function heat(ctx, S, t, cool) {
  const A = ctx.globalAlpha;
  for (const s of S) {
    if (s.eye) continue;
    const p = prog(s, t),
      h = p < 1 ? 1 : 1 - (t - s.t0 - s.d) / cool;
    if (p <= 0 || h <= 0) continue;
    ctx.globalAlpha = A * h;
    span(ctx, s, p - 0.2, p);
  }
  ctx.globalAlpha = A;
}

// the finished bird as one SVG path (for the small mark in the header), widths times m and never under k
export function birdPath(S, k, m = 1, pick = () => true) {
  let d = '';
  const r = (v) => Math.round(v * 10) / 10;
  for (const s of S) {
    if (s.eye || !pick(s)) continue;
    const { x, y, nx, ny, w, n } = s,
      W = (i) => Math.max(w[i] * m, k) / 2;
    d += 'M' + r(x[0] + nx[0] * W(0)) + ' ' + r(y[0] + ny[0] * W(0));
    for (let i = 1; i < n; i++) d += 'L' + r(x[i] + nx[i] * W(i)) + ' ' + r(y[i] + ny[i] * W(i));
    for (let i = n - 1; i >= 0; i--) d += 'L' + r(x[i] - nx[i] * W(i)) + ' ' + r(y[i] - ny[i] * W(i));
    d += 'Z';
  }
  return d;
}

// the part of a stroke between shares a and b, thin at a and full at b (a pen moving with its trail)
export function span(ctx, s, a, b) {
  a = Math.max(0, a);
  b = Math.min(1, b);
  if (b <= a) return;
  const { x, y, nx, ny } = s.cur || s,
    { w, n } = s,
    i0 = Math.floor(a * (n - 1)),
    i1 = Math.min(n - 1, Math.max(i0 + 1, Math.ceil(b * (n - 1)))),
    m = Math.max(1, i1 - i0),
    W = (i) => (w[i] / 2) * Math.pow((i - i0) / m, 0.6);
  ctx.beginPath();
  ctx.moveTo(x[i0], y[i0]);
  for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(x[i] + nx[i] * W(i), y[i] + ny[i] * W(i));
  ctx.arc(x[i1], y[i1], W(i1), Math.atan2(ny[i1], nx[i1]), Math.atan2(ny[i1], nx[i1]) - Math.PI, true);
  for (let i = i1; i > i0; i--) ctx.lineTo(x[i] - nx[i] * W(i), y[i] - ny[i] * W(i));
  ctx.closePath();
  ctx.fill();
}

// a curve from p0 leaving along direction a0 to p1 arriving along a1, as a stroke of width wd (screen units)
export function curve(p0, a0, p1, a1, r, wd) {
  const c1 = [p0[0] + a0[0] * r, p0[1] + a0[1] * r],
    c2 = [p1[0] - a1[0] * r, p1[1] - a1[1] * r],
    pts = [];
  for (let k = 0; k <= 64; k++) {
    const s = k / 64,
      u = 1 - s;
    pts.push([
      u * u * u * p0[0] + 3 * u * u * s * c1[0] + 3 * u * s * s * c2[0] + s * s * s * p1[0],
      u * u * u * p0[1] + 3 * u * u * s * c1[1] + 3 * u * s * s * c2[1] + s * s * s * p1[1],
    ]);
  }
  const st = stroke(pts, wd, wd);
  st.w.fill(wd);
  return st;
}

// a small glow for the pen's point, drawn once: white-hot core, the site's gold, the orange of the CV's work line at the rim
export function ember() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'),
    r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,246,228,1)');
  r.addColorStop(0.16, 'rgba(255,222,160,.85)');
  r.addColorStop(0.42, 'rgba(216,180,106,.32)');
  r.addColorStop(1, 'rgba(242,146,84,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return c;
}

// the signature at the end of the page: as it writes itself the same pen leaves its "t", catches fire and draws the bird
// beside the name, or above it where the page leaves no room at the side; the bird beats its wings and stays
const cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)),
  e2 = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
const bump = (T, t0, dn, up, a) => {
  const x = T - t0;
  return x <= 0 || x >= dn + up
    ? 0
    : a * (x < dn ? Math.sin(((Math.PI / 2) * x) / dn) : (1 + Math.cos((Math.PI * (x - dn)) / up)) / 2);
};
export function endScene(sig, src, ink0) {
  const S = makePhoenix(src),
    E = ember(),
    svg = sig.querySelector('svg'),
    cv = document.createElement('canvas'),
    ctx = cv.getContext('2d'),
    END = 2.75;
  cv.className = 'phx-end';
  cv.setAttribute('aria-hidden', 'true');
  Object.assign(cv.style, { position: 'absolute', left: 0, top: 0, width: 0, height: 0, pointerEvents: 'none' });
  cv.width = cv.height = 0;
  sig.style.position = 'relative';
  sig.append(cv);
  const vb = svg.viewBox.baseVal,
    d = [...svg.querySelectorAll('path')]
      .at(-1)
      .getAttribute('d')
      .match(/-?\d*\.?\d+/g)
      .map(Number);
  let te = [0, 0];
  for (let i = 0; i < d.length - 1; i += 2) if (d[i] > te[0]) te = [d[i], d[i + 1]];
  const BX = [1e9, -1e9],
    BY = [1e9, -1e9];
  for (const s of S)
    if (!s.eye)
      for (let i = 0; i < s.n; i++) {
        BX[0] = Math.min(BX[0], s.x[i] - 2);
        BX[1] = Math.max(BX[1], s.x[i] + 2);
        BY[0] = Math.min(BY[0], s.y[i] - 2);
        BY[1] = Math.max(BY[1], s.y[i] + 2);
      }
  const BW = BX[1] - BX[0],
    BH = BY[1] - BY[0],
    CX = BX[0] + BW / 2,
    CY = BY[0] + BH / 2;
  let L = null,
    dpr = 1,
    now = -1;
  function place() {
    const r = sig.getBoundingClientRect();
    if (!r.width) return false;
    const sw = r.width,
      sh = r.height,
      W = document.documentElement.clientWidth;
    const fr = sig.closest('section')?.querySelector('form')?.getBoundingClientRect(),
      top = fr ? fr.bottom + 22 : r.top - sw * 0.5;
    const nx = sig.nextElementSibling?.getBoundingClientRect(),
      row = nx && nx.top < r.bottom && nx.bottom > r.top,
      right = (row ? nx.left : W) - 24;
    const hR = Math.max(
        0,
        Math.min(r.bottom - sh * 0.05 - top, ((right - r.right - 18) * BH) / BW, (sw * 0.5 * BH) / BW),
      ),
      hA = Math.max(0, Math.min(r.top + sh * 0.03 - top, (sw * 0.62 * BH) / BW));
    const side = hR >= hA * 0.9,
      bh = side ? hR : hA,
      s = bh / BH,
      bw = BW * s;
    if (bh < 40) return false;
    const cx = side ? r.right + 18 + bw / 2 : r.left + sw * 0.5,
      cy = side ? r.bottom - sh * 0.05 - bh / 2 : r.top + sh * 0.03 - bh / 2;
    const x0 = Math.min(r.left, cx - bw / 2) - 24,
      y0 = Math.min(r.top, cy - bh / 2) - 24,
      x1 = Math.max(r.right, cx + bw / 2) + 24,
      y1 = Math.max(r.bottom, cy + bh / 2) + 24;
    // the section may stand a little scaled in the flight: the canvas is placed in the signature's own units
    const k = sig.offsetWidth / sw;
    dpr = Math.min(devicePixelRatio || 1, 3);
    Object.assign(cv.style, {
      position: 'absolute',
      left: (x0 - r.left) * k + 'px',
      top: (y0 - r.top) * k + 'px',
      width: (x1 - x0) * k + 'px',
      height: (y1 - y0) * k + 'px',
      pointerEvents: 'none',
    });
    cv.width = Math.round((x1 - x0) * dpr);
    cv.height = Math.round((y1 - y0) * dpr);
    const p0 = [r.left + (te[0] / vb.width) * sw - x0, r.top + (te[1] / vb.height) * sh - y0],
      b = { x: cx - x0, y: cy - y0, s },
      p1 = [b.x + (S[0].x[0] - CX) * s, b.y + (S[0].y[0] - CY) * s];
    const a0 = side ? [0.55, -0.835] : [0.196, -0.98],
      a1 = side ? [0.45, -0.893] : [-0.5, -0.866];
    L = { b, pen: curve(p0, a0, p1, a1, Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) * 0.5, Math.max(1.3, 2.4 * s)) };
    return true;
  }
  function draw(t) {
    now = t;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (!L || t < 0) return;
    const nibs = [],
      h = cl(t / 0.42) ** 2,
      tt = e2(cl((t - 0.18) / 0.5)),
      b = cl((t - 0.36) / 1.15, 0, 1.3),
      beat = bump(t, 1.62, 0.2, 0.34, 1) + bump(t, 2.18, 0.14, 0.22, 0.5);
    if (h > tt && tt < 1) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = 'rgb(236,176,104)';
      span(ctx, L.pen, tt, h);
      if (h < 1) {
        const i = Math.round(h * (L.pen.n - 1));
        nibs.push([L.pen.x[i] * dpr, L.pen.y[i] * dpr, 1]);
      }
    }
    if (b > 0) {
      const { x, y, s } = L.b;
      bend(S, beat, 0.07 * bump(t - 0.1, 1.62, 0.2, 0.34, 1));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.translate(x, y - beat * BH * s * 0.03);
      ctx.scale(s, s);
      ctx.translate(-CX, -CY);
      ctx.fillStyle = ink0;
      const at = drawBird(ctx, S, b, 0.85 / s, Math.min(1.6, Math.max(1, 0.95 / s)));
      ctx.fillStyle = 'rgb(236,176,104)';
      heat(ctx, S, b, 0.09);
      const M = ctx.getTransform();
      for (const [px, py] of at) {
        const q = M.transformPoint(new DOMPoint(px, py));
        nibs.push([q.x, q.y, 0.75]);
      }
    }
    if (nibs.length) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      const R = dpr * Math.max(5, Math.min(8, L.b.s * 6.5));
      nibs.forEach(([px, py, a], i) => {
        const r = R * a * (1 + 0.12 * Math.sin(t * 41 + i * 2.3));
        ctx.globalAlpha = 0.9;
        ctx.drawImage(E, px - r, py - r, 2 * r, 2 * r);
      });
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
  }
  let rz;
  addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(() => {
      if (now >= 0 && place()) draw(now);
    }, 220);
  });
  return {
    tl() {
      const o = { t: 0 };
      return gsap.to(o, { t: END, duration: END, ease: 'none', onStart: place, onUpdate: () => draw(o.t) });
    },
    reset() {
      now = -1;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, cv.width, cv.height);
    },
    still() {
      if (place()) draw(END);
    },
  };
}
