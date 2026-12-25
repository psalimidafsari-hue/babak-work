// The page under a finger (touch screens, with the flight on). The browser does not scroll here: it moves the page on its own
// thread and hands the script a position that is already old, so texts, cards and camera never agree on a real phone. Here
// one hand moves everything: this file turns a swipe into a position, writes it to the page and gives the same number to the
// camera (fly.js, follow). A swipe, soft or hard, goes to the next rest and stops there; in the CV a rest is one beat (the
// next card). Only a part taller than the screen follows the finger freely between its two ends.
// It answers to the same calls as Lenis (scrollTo, stop, start, resize), so the menu, the reader and the form need not know.
import { clamp } from './core.js';
import { FLY, restsOf } from './fly.js';

const root = document.documentElement;
const GLIDE = 325, // how long a free scroll runs on (ms, time constant)
  TAP = 8,
  GO = 22,
  FLICK = 0.28; // px before a touch is a swipe; px, or px/ms, that turn the page
// the time of a flight by its length: a card of the CV about 1 s, a section 1.5 s, the dive into the CV 1.9 s
const timeOf = (d) => clamp(680 + (1180 * d) / FLY.H, 650, 2000);

export function makeTouch() {
  // x: the position, v: its speed (px/ms), k: the rest it stands in or flies to, an: the flight, gl: the free glide, d: the finger
  let L = restsOf(),
    x = scrollY,
    v = 0,
    k = 0,
    an = null,
    gl = null,
    d = null,
    off = false,
    native = false,
    own = scrollY,
    last = performance.now(),
    still = 0;
  const near = (y) => {
    let b = 0,
      m = 1e9;
    L.forEach(([p, q], i) => {
      const e = Math.max(p - y, y - q, 0);
      if (e < m) {
        m = e;
        b = i;
      }
    });
    return b;
  };
  k = near(x);
  const set = (y) => {
    x = y;
    scrollTo(0, y);
    own = scrollY;
  };
  function fly(b, T, v0) {
    const D = b - x;
    gl = null;
    if (Math.abs(D) < 0.5) {
      an = null;
      v = 0;
      set(b);
      return;
    }
    const m = D / T;
    an = { a: x, b, T, t: 0, v: Math.sign(D) * clamp(v0 * Math.sign(D), 0.9 * Math.abs(m), 2.4 * Math.abs(m)) };
  }
  function go(i, v0 = v) {
    i = clamp(i, 0, L.length - 1);
    const [p, q] = L[i],
      b = x > q ? q : x < p ? p : x;
    k = i;
    fly(b, timeOf(Math.abs(b - x)), v0);
  }
  // a finger that pulls past the end of a rest feels the next flight begin, and no more than that
  const pull = (o, i) => {
    const n = L[k + i];
    if (!n) return 0;
    const m = 0.2 * Math.abs(i > 0 ? n[0] - L[k][1] : L[k][0] - n[1]);
    return i * m * (1 - Math.exp((-Math.abs(o) * 0.42) / m));
  };

  function step() {
    const n = performance.now(),
      dt = clamp(n - last, 0, 70);
    last = n; // (after a long frame the flight goes on from where it was, it does not jump)
    if (native) {
      x = scrollY;
      own = x;
      return x;
    }
    if (an) {
      an.t += dt;
      const s = an.t / an.T;
      if (s >= 1) {
        const b = an.b;
        an = null;
        v = 0;
        set(b);
      } else {
        const s2 = s * s,
          s3 = s2 * s,
          y = (2 * s3 - 3 * s2 + 1) * an.a + (s3 - 2 * s2 + s) * an.T * an.v + (3 * s2 - 2 * s3) * an.b;
        v = dt ? (y - x) / dt : v;
        set(y);
      }
    } else if (gl) {
      gl.t += dt;
      const e = Math.exp(-gl.t / gl.tau),
        y = gl.b - (gl.b - gl.a) * e;
      v = dt ? (y - x) / dt : v;
      if (Math.abs(gl.b - y) < 0.4) {
        const b = gl.b;
        gl = null;
        v = 0;
        set(b);
      } else set(y);
    } else if (d && d.on) {
      const [p, q] = L[k],
        w = d.x + d.m,
        c = clamp(w, p, q),
        t = c + (w > q ? pull(w - q, 1) : w < p ? pull(p - w, -1) : 0),
        y = x + (t - x) * (1 - Math.exp(-dt / 28));
      v = dt ? (y - x) / dt : 0;
      if (Math.abs(y - x) > 0.02) set(y);
    } else if (Math.abs(scrollY - own) > 1.5) {
      x = own = scrollY;
      still = n;
      k = near(x);
    } // moved by something else (search, a screen reader): follow it, then come to rest
    else if (still && n - still > 350) {
      still = 0;
      go(near(x), 0);
    }
    return x;
  }

  const box = (e) => e.target && e.target.closest && e.target.closest('#reader,#pop,#menu');
  // the list of posts on an upright phone has a scroll of its own: a finger on it moves the posts and leaves the page alone. Only a
  // new swipe from the list's very end (or its top), after a short pause, goes on to the next page: quick swipes never fall through
  const LS = document.querySelector('#noteGrid');
  let moved = -1e9;
  if (LS)
    LS.addEventListener(
      'scroll',
      () => {
        moved = performance.now();
      },
      { passive: true },
    );
  const room = () => LS.scrollHeight - LS.clientHeight;
  addEventListener(
    'touchstart',
    (e) => {
      if (off || native || box(e)) return;
      if (e.touches.length > 1) {
        if (d && d.on && !an) go(k, 0);
        d = null;
        return;
      }
      const t = e.touches[0];
      if (gl) {
        gl = null;
        v = 0;
      } // (a touch holds a free scroll; a flight goes on)
      d = { id: t.identifier, px: t.clientX, py: t.clientY, x, m: 0, on: false, h: [[e.timeStamp, t.clientY]] };
      // (nor does one that lands where the list will stand while its page is still flying in: it would skip the page. What flies takes
      // no touch, so there the place is asked, not the target)
      if (LS && room() > 2 && (an ? L.id[k] === 'notes' && t.clientY > FLY.H - LS.offsetHeight : LS.contains(e.target)))
        d.ls = { y: LS.scrollTop, busy: !!an || performance.now() - moved < 650 };
    },
    { passive: true },
  );
  addEventListener(
    'touchmove',
    (e) => {
      if (!d) return;
      const t = [...e.touches].find((q) => q.identifier === d.id);
      if (!t) return;
      const dx = t.clientX - d.px,
        dy = t.clientY - d.py;
      if (!d.on) {
        if (Math.hypot(dx, dy) < TAP) return;
        if (Math.abs(dx) > Math.abs(dy) * 1.2) {
          d = null;
          return;
        }
        if (d.ls && (d.ls.busy || (dy < 0 ? d.ls.y < room() - 2 : d.ls.y > 2))) {
          moved = performance.now();
          d = null;
          return;
        }
        d.on = true;
        d.x = x;
      }
      d.m = -dy;
      d.h.push([e.timeStamp, t.clientY]);
      while (d.h.length > 2 && e.timeStamp - d.h[0][0] > 90) d.h.shift();
    },
    { passive: true },
  );
  const end = (e) => {
    if (!d) return;
    const f = d;
    if ([...e.touches].some((q) => q.identifier === f.id)) return;
    d = null;
    if (!f.on) return;
    if (e.type === 'touchcancel') {
      if (!an) go(k, 0);
      return;
    }
    const a = f.h[0],
      b = f.h[f.h.length - 1],
      w = b[0] - a[0] > 4 && e.timeStamp - b[0] < 70 ? -(b[1] - a[1]) / (b[0] - a[0]) : 0;
    const dir = Math.abs(w) >= FLICK ? Math.sign(w) : Math.abs(f.m) >= GO ? Math.sign(f.m) : 0;
    if (!dir || (f.m && Math.sign(f.m) !== dir && Math.abs(f.m) > GO)) {
      if (!an) go(k, 0);
      return;
    } // a small move, or one taken back
    if (!an) {
      const [p, q] = L[k],
        rem = dir > 0 ? q - f.x : f.x - p;
      if (rem > 0.2 * FLY.H) {
        let y = clamp(x + w * GLIDE, p, q);
        if (dir > 0 ? q - y < 0.3 * FLY.H : y - p < 0.3 * FLY.H) y = dir > 0 ? q : p; // (no last lines left behind)
        if (x < p || x > q || Math.abs(y - x) < 1) {
          go(k, 0);
          return;
        }
        gl = { a: x, b: y, t: 0, tau: clamp(Math.abs((y - x) / (w || 1e-3)), 140, GLIDE) };
        return;
      }
    }
    go(k + dir, w);
  };
  addEventListener('touchend', end, { passive: true });
  addEventListener('touchcancel', end, { passive: true });

  // while someone writes, or has zoomed in, the browser moves the page itself; afterwards it comes back to a rest
  const field = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e?.tagName || ''),
    vv = window.visualViewport;
  const mode = () => {
    const on = field(document.activeElement) || (vv && vv.scale > 1.03);
    if (on === native) return;
    native = on;
    root.classList.toggle('pan', on);
    d = an = gl = null;
    v = 0;
    if (!on) {
      x = own = scrollY;
      k = near(x);
      still = performance.now();
    }
  };
  document.addEventListener('focusin', mode);
  document.addEventListener('focusout', () => setTimeout(mode, 60));
  if (vv) vv.addEventListener('resize', mode);
  root.classList.add('touch');

  return {
    step,
    isTouch: true,
    get isScrolling() {
      return an || gl ? 'smooth' : false;
    },
    stop() {
      off = true;
      d = null;
    },
    start() {
      off = false;
    },
    on() {},
    raf() {},
    // the page was measured again (fonts, language, a turned phone): it stays in the rest it was in
    // (found by whose rest it is, never by its number: the last page may have one rest more or less when it is measured
    // again, and a rest counted from the end then was the sentence before it. A turned phone has another number of beats in the
    // CV: the same share of the years. Elsewhere the same section, as deep into it as before)
    resize() {
      const P = L,
        j = k,
        c = P.cv,
        sec = (M) => M.id.map((q) => q.split('.')[0]),
        b = sec(P)[j],
        o = x - P[sec(P).indexOf(b)][0];
      L = restsOf();
      let y0 = null;
      if (j >= c[0] && j < c[0] + c[1])
        k = L.cv[0] + (L.cv[1] === c[1] ? j - c[0] : Math.round(((j - c[0]) / Math.max(1, c[1] - 1)) * (L.cv[1] - 1)));
      else {
        const S = sec(L),
          s = S.indexOf(b);
        if (s < 0) k = near(x);
        else {
          y0 = L[s][0] + o;
          let m = 1e9;
          for (let i = s; i < L.length && S[i] === b; i++) {
            const e = Math.max(L[i][0] - y0, y0 - L[i][1], 0);
            if (e < m - 0.5) {
              m = e;
              k = i;
            }
          }
        }
      }
      k = clamp(k, 0, L.length - 1);
      if (native) return;
      if (an) {
        go(k, v);
        return;
      }
      if (gl || (d && d.on)) return;
      const [p, q] = L[k],
        y = clamp(y0 ?? p, p, q);
      if (Math.abs(y - x) > 0.5) set(y);
    },
    scrollTo(y, o = {}) {
      if (typeof y !== 'number') return;
      d = null;
      still = 0;
      k = near(y);
      if (o.immediate) {
        an = gl = null;
        v = 0;
        set(y);
      } else fly(y, (o.duration || 1.6) * 1000, 0);
    },
  };
}
