// Flight in depth through the whole page. No text scrolls up: every section is a stop. It comes out of the depth, stands
// still, flat and sharp, is read, and passes the camera (CSS 3D on the real page text, so it stays readable, searchable
// and translatable), in step with the world camera. A part taller than the screen scrolls normally while it is at rest.
// Two parts: the intro, the about texts, the first sentence and the CV head share one stage (#fly, FLY.t); every section
// after the CV is a wrapper of its own with a sticky inner part (.dst-in, FLY.stops) and overlaps its neighbours by one flight.
// This file is the only place that knows where a section rests: hubble.js (camera), sections.js (rail), scroll.js (goTo)
// and vita.js read it from here. Reduced motion, or fly:false in site.config: the plain page.
import { COARSE, RM, $, $$, clamp, VH, DATA, S, pageBottom } from './core.js';

const P = 1000; // perspective distance, css px
// scroll lengths in screen heights: T = a flight between two stops, D = a stop (time to read)
// (a touch screen stands at a stop until the next swipe: its rests need no length)
const T1 = 0.9,
  D1 = COARSE ? 0.08 : 0.4,
  T2 = 1,
  D2 = COARSE ? 0.06 : 0.45,
  T3 = 1;
// how far the camera travels in each flight, in reading distances (1 = a text at rest: size 1, sharp)
const G1 = 1.3,
  G2 = 1.4,
  G3 = 1.6,
  GC = 1.8;

export const FLY = {
  on: false,
  t: null,
  mob: false,
  cz: 0,
  co: 1,
  cvDirty: false,
  vp: [0, 0],
  cd: 1,
  name: { d: 1, dy: 0, o: 1 },
  pt: { d: 1, dy: 0, o: 1, x: 0, y: 0, w: 0, h: 0 },
  sig: null,
  calm: null,
  padPx: () => (FLY.on ? Math.round(T3 * VH()) : 0),
  outPx: () => (FLY.on ? STOPS[0].T0 : 0),
  cvLen: 0,
  beats: [0],
  stops: {},
};
const fly = $('#fly'),
  st = $('#flySt'),
  stage = $('#stage'),
  root = document.documentElement;
FLY.on = !RM && !!fly && !!stage && !!DATA.fly;
if (FLY.on) {
  FLY.co = 0;
  FLY.cz = -1400;
}

// ---- the stops after the CV. T = its flight in, R = how long it rests (screen heights), g = how deep its layers come from,
// ly = its layers in the order they arrive. The sentences between the sections are short stops of their own.
const BR = $$('.bridge').filter((b) => !b.closest('#fly')),
  sent = (i, T, R) => ({ id: 'b' + i, sec: BR[i - 1], T, R, g: 1.4, ly: ['.br-t'], say: true });
const STOPS = [
  { id: 'members', sec: $('#members'), T: 0.7, R: 1.05, g: 1.35, ly: ['h2', '.sec-head+p', '.legend'] },
  sent(1, 0.55, 0.22),
  { id: 'research', sec: $('#research'), T: 0.6, R: 0.9, g: 1.35, ly: ['h2', '.res-kinds', '#resList>li'] },
  sent(2, 0.55, 0.22),
  {
    id: 'notes',
    sec: $('#notes'),
    T: 0.6,
    R: 0.9,
    g: 1.25,
    ly: ['h2', '#chips', '.note-c'],
    arc: 'note-c',
    lyN: ['h2', '#chips', '#noteGrid'],
  },
  sent(3, 0.55, 0.22),
  { id: 'contact', sec: $('#contact'), T: 0.7, R: 0, g: 1.25, ly: ['.big', '.tx', '.c-end', '.foot'] },
];
STOPS.forEach((s) => {
  s.E = s.sec.querySelector('.dst-in');
  s.T0 = 0;
  s.L = [];
  FLY.stops[s.id] = s;
});

const mk = (el) => ({ el, x: 0, y: 0, w: 0, h: 0, o: '', tr: '', pe: '' });
const Ln = mk($('.intro .i-main')),
  Lp = mk($('.intro .frame .pt')),
  La = mk($('#about')),
  Lb = mk($('#fly .br-t'));
const Lv = mk($('#stage .v-head')),
  Ly = mk($('#year')),
  Ll = mk($('#stage .lanes'));
const FL = [Ln, Lp, La, Lb],
  CV = [Lv, Ly, Ll],
  xr = $('#xr');
// position inside the stage, without transforms
function off(el, top) {
  let x = 0,
    y = 0,
    e = el;
  while (e && e !== top) {
    x += e.offsetLeft;
    y += e.offsetTop;
    e = e.offsetParent;
  }
  return [x, y];
}

// lists drawn again (language, filter): measure them before the next frame shows them
export function flyAgain() {
  if (!FLY.on) return;
  stopLayout(FLY.H);
  flyRender();
}

export function flyLayout() {
  if (!FLY.on) return;
  root.classList.add('fly-on');
  const H = VH(),
    W = innerWidth,
    bar = $('.bar'),
    hdr = bar ? bar.offsetHeight : 74,
    r = Math.round;
  FLY.mob = W <= 820;
  FLY.hdr = hdr;
  root.style.setProperty('--hdr', hdr + 'px');
  FL.forEach((L) => {
    const [x, y] = off(L.el, st);
    L.x = x;
    L.y = y;
    L.w = L.el.offsetWidth;
    L.h = L.el.offsetHeight;
  });
  CV.forEach((L) => {
    const [x, y] = off(L.el, stage);
    L.x = x;
    L.y = y;
    L.w = L.el.offsetWidth;
    L.h = L.el.offsetHeight;
  });
  const sg = $('#heroSig');
  if (sg) {
    const [x, y] = off(sg, st);
    FLY.sig = { left: x, top: y, width: sg.offsetWidth };
  }
  // where the small texts stand (right edge, top, bottom): the galaxy keeps its light away from them (spiral.js, veil)
  {
    const l = $('.intro .lead'),
      u = $('.intro .cred'),
      [lx, ly] = off(l, st),
      [, uy] = off(u, st);
    FLY.calm = [
      { x: lx + l.offsetWidth, y0: uy, y1: ly + l.offsetHeight, d: 1, dy: 0, o: 1 },
      { x: La.x + La.w, y0: La.y, y1: La.y + La.h, d: 9, dy: 0, o: 0 },
    ];
  }
  // the intro: at rest as the page opens; on a short screen it scrolls up first until its last line is in view
  const lead = $('.intro .lead'),
    [, ly] = off(lead, st),
    bot = Math.max(ly + lead.offsetHeight, Lp.y + Lp.h);
  const o0 = Math.max(0, r(bot + 32 - H));
  // the about texts: centred, below the header; taller than the screen (phone): they scroll while at rest
  const ra = Math.max(hdr + 16, r((H - La.h) / 2)),
    o1 = Math.max(0, r(ra + La.h + 32 - H));
  const t = {};
  t.r0e = o0; // the intro has been read
  t.a1 = t.r0e + r(T1 * H); // the about texts have arrived
  t.r1s = t.a1 + r((D1 * H) / 2);
  t.r1e = t.r1s + o1;
  t.l1 = t.r1e + r((D1 * H) / 2); // stop: hold, read, hold, leave
  t.a2 = t.l1 + r(T2 * H); // the bridge sentence has arrived
  t.l2 = t.a2 + r(D2 * H); // and leaves: the dive into the CV starts
  t.cv = t.l2 + FLY.padPx(); // the CV is at rest
  FLY.t = t;
  FLY.o0 = o0;
  FLY.o1 = o1;
  FLY.dyA = ra - La.y;
  FLY.dyB = r(H / 2 - (Lb.y + Lb.h / 2));
  FLY.H = H;
  FLY.W = W;
  // the stage stays on screen until the CV is at rest; the CV stage is already pinned under it for the last flight
  root.style.setProperty('--fly-h', H + t.cv + 'px');
  root.style.setProperty('--fly-vm', -(H + FLY.padPx()) + 'px');
  stopLayout(H);
  dirty = true;
}

// a stop's wrapper: its flight in as a block above, its rest and the next stop's flight as one below. The inner part is sticky at
// both ends, so it holds its first line at the top while it comes and its last line at the foot while it leaves; between
// the two it is an ordinary piece of page
function stopLayout(H) {
  const k = FLY.mob ? 0.62 : 1,
    r = Math.round;
  STOPS.forEach((s) => {
    s.T0 = r(s.T * (FLY.mob ? 0.95 : 1) * H);
  }); // (its time is the finger's, see touch.js)
  STOPS.forEach((s, i) => {
    const E = s.E,
      nx = STOPS[i + 1];
    // the list of posts keeps its height when a filter shows fewer of them, so nothing below moves
    if (s.id === 'notes') {
      const g = $('#noteGrid');
      g.style.minHeight = '';
      if (!g.querySelector('.hide')) s.gh = g.offsetHeight;
      if (s.gh) g.style.minHeight = s.gh + 'px';
    }
    s.h = E.offsetHeight;
    s.over = Math.max(0, s.h - H);
    s.hold = nx ? r(COARSE ? 0.06 * H : Math.max(s.over ? 0.3 * H : 0, s.R * k * H - s.over)) : 0; // (see D1: a touch screen's rests need no length)
    // (blocks before and after it, not padding: a sticky part may move inside its parent's content only; the end is rounded up
    // to a whole pixel, so the texts of the next stop stand on whole pixels too)
    const hf = E.getBoundingClientRect().height;
    s.sec.style.setProperty('--in', s.T0 + 'px');
    s.sec.style.setProperty('--out', (nx ? s.hold + nx.T0 + Math.ceil(hf - 0.01) - hf : 0) + 'px');
    s.sec.style.marginTop = -(H + s.T0) + 'px';
    s.sec.style.zIndex = String(20 - i);
    E.style.top = E.style.bottom = -s.over + 'px';
    // the layers; a list that was drawn again (language, filter) gives new ones
    const els = (s.lyN && innerWidth < 720 ? s.lyN : s.ly)
      .flatMap((q) => [...E.querySelectorAll(q)])
      .filter((e) => e.offsetParent); // (lyN: an upright phone, where the posts are one list)
    s.L = els.map((el) => {
      const L = s.L.find((l) => l.el === el) || mk(el),
        [x, y] = off(el, E);
      el.classList.add('ly');
      L.x = x;
      L.y = y;
      L.w = el.offsetWidth;
      L.h = el.offsetHeight;
      // cards stand on a gentle arc while they fly: the outer ones deeper and turned to the middle
      L.arc = s.arc && el.classList.contains(s.arc) ? clamp((x + L.w / 2 - FLY.W / 2) / (FLY.W / 2), -1, 1) : 0;
      return L;
    });
    s.dl = s.L.length > 1 ? Math.min(0.05 * H, (0.34 * s.T0) / (s.L.length - 1)) : 0;
  });
  measure();
}
// where a touch screen stands still, from top to bottom: [from, to]. Between the two (a part taller than the screen) the page
// follows the finger; every beat of the CV is a rest of its own (FLY.beats, from vita.js)
export function restsOf() {
  const t = FLY.t,
    end = Math.max(0, pageBottom() - FLY.H);
  // (the last page on an upright phone is one screen. Up to two screens tall it is two rests, the form, then the signature with
  // the profiles; taller, as on a phone held sideways, it follows the finger freely)
  const L = [[0, t.r0e], [t.r1s, t.r1e], [t.l2, t.l2], ...FLY.beats.map((b) => [t.cv + b, t.cv + b])],
    id = ['i0', 'i1', 'i2', ...FLY.beats.map((b, i) => 'cv.' + i)];
  STOPS.forEach((s, i) => {
    if (STOPS[i + 1]) {
      L.push([s.a1, s.a1 + s.over]);
      id.push(s.id);
    } else if (end - s.a1 > 0.4 * FLY.H && end - s.a1 <= FLY.H) {
      L.push([s.a1, s.a1], [end, end]);
      id.push(s.id, s.id + '.end');
    } else {
      L.push([s.a1, Math.max(s.a1, end)]);
      id.push(s.id);
    }
  });
  L.cv = [3, FLY.beats.length];
  L.id = id;
  return L;
} // (cv: where the beats of the CV begin, and how many; id: whose rest it is)
// where they lie on the page: a0 comes, a1 rests, l0 leaves, l1 is gone (the next one rests)
function measure() {
  if (!FLY.t) return;
  const H = FLY.H;
  FLY.t.cvE = FLY.t.cv + FLY.cvLen;
  STOPS.forEach((s, i) => {
    const [, y] = off(s.sec, null);
    s.a0 = y;
    s.a1 = y + s.T0;
    s.l0 = s.a1 + s.over + s.hold;
    s.l1 = STOPS[i + 1] ? s.l0 + STOPS[i + 1].T0 : s.l0 + H;
  });
  dirty = true;
  if (S.lenis) S.lenis.resize();
} // Lenis learns the page's new length at once, else a jump would stop at the old end
// the scroll position where a section stands still (null: this page part does not fly)
export function restOf(sel) {
  if (!FLY.on || !FLY.t) return null;
  const id = String(sel).replace('#', '');
  if (id === 'intro-s') return 0;
  if (id === 'about') return FLY.t.r1s;
  if (id === 'vita') return FLY.t.cv;
  const s = FLY.stops[id];
  return s ? s.a1 : null;
}
// the section the reader is in, for the rail: it changes half-way through a flight
export function secAt(y) {
  const t = FLY.t;
  let k = 'intro-s';
  if (y >= (t.l2 + t.cv) / 2) k = 'vita';
  for (const s of STOPS) if (!s.say && y >= s.a1 - s.T0 * 0.5) k = s.id;
  return k;
}

const ss = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// a flight: answers the first scroll at once, slows into the next stop
const fl = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return 0.35 * t + 0.65 * t * t * (3 - 2 * t);
};
// one layer: d = distance in reading distances (1 = at rest), dy = its shift at rest, o = opacity,
// vp = the vanishing point on screen; tail = a transform the CSS already gives the element
function put(L, d, dy, o, vp, tail = '') {
  const el = L.el;
  const os = o >= 0.999 ? '' : o <= 0.001 ? '0' : o.toFixed(3);
  if (os !== L.o) {
    el.style.opacity = os;
    L.o = os;
  }
  let tr;
  dy = Math.round(dy);
  if (o <= 0.001)
    tr = L.tr; // invisible: leave it where it is
  else if (Math.abs(d - 1) < 1e-4) tr = dy ? `translate(0px,${dy}px)${tail}` : '';
  else {
    const z = P * (1 - Math.max(d, 0.12)),
      ax = vp[0] - L.x + (L.sx || 0),
      ay = vp[1] - L.y - dy;
    tr = `translate(${ax.toFixed(1)}px,${(ay + dy).toFixed(1)}px) perspective(${P}px) translateZ(${z.toFixed(1)}px) translate(${(-ax).toFixed(1)}px,${(-ay).toFixed(1)}px)${tail}`;
  }
  if (tr !== L.tr) {
    el.style.transform = tr;
    L.tr = tr;
  }
}
function pe(L, on) {
  const v = on ? 'auto' : '';
  if (v !== L.pe) {
    L.el.style.pointerEvents = v;
    L.pe = v;
  }
}

// the bridge sentence keeps its word-by-word clearing, now driven by its distance
// w keeps the sentence's own clock
function words(w, el, p) {
  if (!w.t) {
    const ws = el.querySelectorAll('.bw');
    if (!ws.length) return;
    w.t = gsap.fromTo(
      ws,
      { opacity: 0.07, y: 16, ...(COARSE ? {} : { filter: 'blur(8px)' }) },
      { opacity: 1, y: 0, ...(COARSE ? {} : { filter: 'blur(0px)' }), stagger: 0.14, ease: 'none', paused: true },
    );
  }
  if (Math.abs(p - (w.p ?? -1)) > 1e-4) {
    w.p = p;
    w.t.progress(p);
  }
}
const W0 = {};

// everything that flies reads Y(). On a touch screen the finger's own hand (touch.js) moves page and camera together
FLY.y = scrollY;
export const Y = () => (FLY.on ? FLY.y : scrollY);
function follow() {
  FLY.y = S.lenis && S.lenis.step ? S.lenis.step() : scrollY;
}

let lastY = NaN,
  dirty = true,
  cvIn = null;
export function flyRender() {
  if (!FLY.on || !FLY.t) return;
  const y = FLY.y;
  if (!dirty && y === lastY) return;
  lastY = y;
  dirty = false;
  const t = FLY.t,
    H = FLY.H,
    W = FLY.W,
    vp = [W / 2, H / 2];
  FLY.vp = vp;
  const e1 = fl(t.r0e, t.a1, y),
    e2 = fl(t.l1, t.a2, y),
    e3 = fl(t.l2, t.cv, y),
    e4 = fl(t.cvE, t.cvE + (STOPS[0].a1 - t.cvE) * 0.42, y);
  const out = (d) => ss(0.32, 0.7, d);
  // the intro: the name block passes the camera
  const read0 = -Math.min(y, t.r0e),
    dn = 1 - G1 * e1,
    on = out(dn);
  put(Ln, dn, read0, on, vp);
  pe(Ln, on > 0.95);
  FLY.name = { d: dn, dy: read0, o: on };
  Object.assign(FLY.calm[0], { d: dn, dy: read0, o: on });
  // the portrait is further away: on a wide screen it waits beside the about texts and passes with them, a little later
  const dp = FLY.mob ? 1 - 1.1 * e1 : 1 - 0.055 * e1 - 0.75 * e2,
    op = ss(0.27, 0.55, dp);
  put(Lp, dp, read0, op, vp);
  Object.assign(FLY.pt, { d: dp, dy: read0, o: op, x: Lp.x, y: Lp.y, w: Lp.w, h: Lp.h });
  // the about texts come out of the depth, are read, and pass
  const da = 1 + G1 * (1 - e1) - G2 * e2,
    oa = (1 - ss(1.35, 1.85, da)) * out(da);
  put(La, da, FLY.dyA - clamp(y - t.r1s, 0, FLY.o1), oa, vp);
  pe(La, oa > 0.95);
  Object.assign(FLY.calm[1], { d: da, dy: FLY.dyA - clamp(y - t.r1s, 0, FLY.o1), o: oa });
  // the bridge sentence: far, small and dim, clears word by word as it nears, waits, and passes as the gas opens
  const db = 1 + G2 * (1 - e2) - G3 * e3,
    ob = (1 - ss(2.2, 2.38, db)) * out(db);
  put(Lb, db, FLY.dyB, ob, vp);
  pe(Lb, ob > 0.95);
  words(W0, Lb.el, db <= 1 ? 1 : clamp((2.15 - db) / 1.07, 0, 1));
  // the CV head, the year and the lanes come out of R Aquarii; the cards a little later (vita.js reads cz and co). Leaving, they
  // pass in the first part of the flight, while the Butterfly still lies far back (hubble.js flies at it only afterwards)
  const cy = parseFloat(stage.style.getPropertyValue('--cy')) || H * 0.46,
    vc = [W / 2, cy];
  const dv = 1 + G3 * (1 - e3) - 1.3 * e4,
    ov = (1 - ss(1.15, 1.6, dv)) * out(dv);
  CV.forEach((L) => put(L, dv, 0, ov, vc, L === Ly ? ' translate(-50%,-50%)' : ''));
  // the cards are drawn by vita.js; cvDirty asks wire.js to draw them again even while the CV is off screen
  const dc = 1 + GC * (1 - e3) - 1.25 * e4,
    co = (1 - ss(1.12, 1.45, dc)) * ss(0.4, 0.75, dc),
    cz = 1400 * (1 - Math.max(dc, 0.3));
  if (co !== FLY.co || cz !== FLY.cz) {
    FLY.co = co;
    FLY.cz = cz;
    FLY.cd = dc;
    FLY.cvDirty = true;
  }
  const inn = FLY.co < 0.95;
  if (inn !== cvIn) {
    stage.classList.toggle('fly-in', inn);
    cvIn = inn;
  }
  STOPS.forEach((s) => stopRender(s, y, out));
}

// one stop: its layers arrive one after the other from slightly different depths, stand on the page untouched, and pass
// the camera in the same order
function stopRender(s, y, out) {
  const H = FLY.H,
    W = FLY.W,
    n = s.L.length,
    typing =
      s.id === 'contact' &&
      s.E.contains(document.activeElement) &&
      /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
  const st = typing ? 'rest' : y <= s.a0 ? 'far' : y < s.a1 ? 'come' : y <= s.l0 ? 'rest' : y < s.l1 ? 'go' : 'gone';
  if (st !== s.st) {
    s.st = st;
    s.E.classList.toggle('rest', st === 'rest');
    s.E.classList.toggle('moving', st === 'come' || st === 'go');
    if (st === 'rest') s.E.classList.add('seen');
  }
  const oE = -clamp(y - s.a1, 0, s.over),
    vp = [W / 2, H / 2 - oE];
  // (on a phone the posts lie in one row: how far the reader has pushed it aside)
  if (s.arc && (st === 'come' || st === 'go')) {
    const sx = FLY.mob ? $('#noteGrid').scrollLeft : 0;
    s.L.forEach((L) => {
      if (L.el.classList.contains(s.arc)) L.sx = sx;
    });
  }
  s.L.forEach((L, i) => {
    let d = 1;
    if (st === 'far' || st === 'gone') {
      put(L, 2, 0, 0, vp);
      return;
    }
    if (st === 'come') {
      const e = fl(s.a0 + i * s.dl, s.a1 - (n - 1 - i) * s.dl * 0.6, y);
      d = 1 + (s.g + 0.3 * Math.abs(L.arc)) * (1 - e);
    } else if (st === 'go') d = 1 - 1.3 * fl(s.l0 + i * s.dl * 0.4, s.l1, y);
    let o = (1 - ss(1.35, 1.85, d)) * out(d);
    // a title taller pages scroll up fades before it would lie under the signature in the header
    if (i === 0 && s.over) o *= ss(0, 1, (L.y + oE + L.h * 0.5 - FLY.hdr) / (L.h * 0.45));
    if (s.say) words(s, L.el, d <= 1 ? 1 : clamp((2.15 - d) / 1.07, 0, 1));
    const turn =
      L.arc && Math.abs(d - 1) > 1e-4
        ? ` translate(${L.w / 2}px,${L.h / 2}px) rotateY(${(-L.arc * 24 * clamp(d - 1, -0.4, 1)).toFixed(2)}deg) translate(${-L.w / 2}px,${-L.h / 2}px)`
        : '';
    put(L, d, 0, o, vp, turn);
  });
}

// ---- landing: whatever brings the reader to a flying text (keyboard focus, a # address, the browser's own search) ends where it rests
function land(y) {
  FLY.y = y;
  if (S.lenis) S.lenis.scrollTo(y, { immediate: true, force: true });
  else scrollTo(0, y);
}
if (FLY.on) {
  // (a moment later: the browser first scrolls to the element by itself)
  document.addEventListener('focusin', (e) =>
    setTimeout(() => {
      if (document.activeElement !== e.target) return;
      const s = STOPS.find((q) => q.E.contains(e.target));
      if (!s) {
        if (e.target.closest('#stage') && (scrollY < FLY.t.cv || scrollY > FLY.t.cvE)) land(FLY.t.cv);
        return;
      }
      if (scrollY >= s.a1 && scrollY <= s.l0) return;
      const [, ty] = off(e.target, s.E);
      land(s.a1 + clamp(ty - FLY.H * 0.4, 0, s.over));
    }),
  );
  const hash = () => {
    let y = null;
    try {
      y = restOf(decodeURIComponent(location.hash));
    } catch (e) {}
    if (location.hash.length > 1 && y !== null) land(y);
  };
  addEventListener('hashchange', hash);
  const nav = performance.getEntriesByType('navigation')[0];
  if (!nav || nav.type === 'navigate') addEventListener('load', () => setTimeout(hash, 60));
  // the browser's search jumps in one step, without wheel, touch or key on the page: finish the flight it landed in
  let inp = 0,
    ls = 0,
    ly = scrollY,
    jt = 0;
  ['wheel', 'touchstart', 'touchmove', 'keydown', 'pointerdown'].forEach((k) =>
    addEventListener(
      k,
      () => {
        inp = performance.now();
      },
      { passive: true, capture: true },
    ),
  );
  addEventListener(
    'scroll',
    () => {
      const n = performance.now(),
        y = scrollY,
        dy = y - ly,
        lone =
          !COARSE &&
          n - ls > 500 &&
          n - inp > 500 &&
          Math.abs(dy) > FLY.H * 0.3 &&
          !(S.lenis && S.lenis.isScrolling === 'smooth');
      ls = n;
      ly = y;
      clearTimeout(jt);
      if (lone)
        jt = setTimeout(() => {
          const s = dy > 0 ? STOPS.find((q) => y < q.a1) : [...STOPS].reverse().find((q) => y > q.l0);
          if (s && y >= STOPS[0].a0 && (dy > 0 ? y >= s.a0 - FLY.H * 0.5 : y <= s.l1 + FLY.H * 0.5))
            land(dy > 0 ? s.a1 : s.l0);
        }, 220);
    },
    { passive: true },
  );
}

if (FLY.on) {
  flyLayout();
  gsap.ticker.add(follow);
  gsap.ticker.add(flyRender);
  ScrollTrigger.addEventListener('refreshInit', measure);
  // text heights change with the fonts and the language switch
  let rt = 0;
  const ro = new ResizeObserver(() => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      flyLayout();
      ScrollTrigger.refresh();
    }, 120);
  });
  FL.forEach((L) => ro.observe(L.el));
  STOPS.forEach((s) => ro.observe(s.E));
}
