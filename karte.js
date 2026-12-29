// Eigene, „gravierte“ Karte auf drei Leinwänden: Grund (Gewässer, Grenzen), Regen, Beschriftung.
// Kartenkoordinaten: x = Länge in Grad, y = Mercator-Grad nach Süden. S = Pixel je Grad Länge.
import { mercY, mercLat, radarImage } from './radar.js';

const S_MIN = 42, S_MAX = 620, S_START = 196;
const NEAR = 5, STEPS = [100, 200];                    // Zoomknopf: Umkreis in km, dazwischen der Startmaßstab
const X_MIN = 3, X_MAX = 17, Y_MIN = mercY(55.8), Y_MAX = mercY(46.2);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

// karte.json: ganze Tausendstelgrad, jeder Punkt als Differenz zum vorigen
function decode(a, from = 0) {
  const pts = [];
  let x = 0, y = 0;
  for (let i = from; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; pts.push([x / 1000, mercY(y / 1000)]); }
  return pts;
}
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
function shape(pts, closed, soft = true) {
  const p = new Path2D(), n = pts.length;
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of pts) { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
  p.moveTo(...pts[0]);
  if (soft && n > 2) { for (let i = 1; i < n - 1; i++) p.quadraticCurveTo(...pts[i], ...mid(pts[i], pts[i + 1])); p.lineTo(...pts[n - 1]); }
  else for (let i = 1; i < n; i++) p.lineTo(...pts[i]);
  if (closed) p.closePath();
  return { p, box };
}

export function createMap(el, { onMoveEnd }) {
  const cv = Object.fromEntries(['base', 'rain', 'top'].map((k) => [k, el.querySelector('#' + k)]));
  const homeBtn = el.querySelector('#home'), zoomBtn = el.querySelector('#zoom'), zoomText = zoomBtn.querySelector('b');
  let S = S_START, c = [10.2, mercY(51.2)], home = null, geo = null, img = null, W = 0, H = 0, colors = {}, raf = 0, dirty = 0;
  let labels = { S: 0, list: [] };
  const widths = new Map();

  fetch('karte.json').then((r) => r.json()).then((j) => {
    const sea = new Path2D();
    sea.rect(-20, mercY(70), 60, mercY(30) - mercY(70));
    for (const a of j.land) sea.addPath(shape(decode(a), true, false).p);
    geo = {
      sea,
      rivers: j.rivers.map((a) => ({ w: a[0], ...shape(decode(a, 1)) })),
      lakes: j.lakes.map((a) => shape(decode(a), true)),
      borders: j.borders.map((a) => shape(decode(a), false, false)),
      states: j.states.map((a) => shape(decode(a), false, false)),
      towns: j.towns.map(([n, x, y, p]) => ({ n, x: x / 1000, y: mercY(y / 1000), p })),
    };
    labels.S = 0;
    draw(7);
  }).catch((e) => console.warn('Karte', e));

  const off = () => [W / 2 - c[0] * S, H * 0.53 - c[1] * S];
  const toPx = (x, y) => { const o = off(); return [o[0] + x * S, o[1] + y * S]; };
  function ctx(k) {
    const el2 = cv[k], r = Math.min(3, devicePixelRatio || 1), w = Math.round(W * r), h = Math.round(H * r);
    if (el2.width !== w || el2.height !== h) { el2.width = w; el2.height = h; }
    const g = el2.getContext('2d');
    g.setTransform(r, 0, 0, r, 0, 0);
    g.clearRect(0, 0, W, H);
    return [g, r];
  }

  function drawBase() {
    const [g, r] = ctx('base');
    if (!geo) return;
    const o = off(), z = clamp(Math.sqrt(S / S_START), 0.55, 1.5);
    const view = [(-8 - o[0]) / S, (-8 - o[1]) / S, (W + 8 - o[0]) / S, (H + 8 - o[1]) / S];
    const vis = (f) => f.box[0] < view[2] && f.box[2] > view[0] && f.box[1] < view[3] && f.box[3] > view[1];
    const at = (d) => g.setTransform(r * S, 0, 0, r * S, r * (o[0] + d), r * (o[1] + d));
    g.lineCap = g.lineJoin = 'round';
    // Grenzen: feine Ritzlinien
    for (const [set, w] of [[geo.states, 0.8], [geo.borders, 1.6]]) {
      if (set === geo.states && S < 60) continue;
      for (const [d, col] of [[1, colors.hi], [0, colors.lo]]) {
        at(d); g.strokeStyle = col; g.lineWidth = w / S;
        for (const f of set) if (vis(f)) g.stroke(f.p);
      }
    }
    // Gewässer als Rillen: Schatten oben links, Lichtkante unten rechts, dann Grund
    const rivers = geo.rivers.filter((f) => vis(f) && (S > 90 || f.w < 3)), lakes = geo.lakes.filter(vis);
    for (const [d, col] of [[-1, colors.lo], [1, colors.hi], [0, colors.water]]) {
      g.strokeStyle = g.fillStyle = col;
      at(d);
      for (const f of rivers) { g.lineWidth = ([0, 4.4, 3.2, 2.2][f.w] * z) / S; g.stroke(f.p); }
      at(d * 1.5);
      for (const f of lakes) g.fill(f.p);
      g.fill(geo.sea, 'evenodd');
    }
  }

  function drawRain() {
    const [g] = ctx('rain');
    if (!img) return;
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img.canvas, ...toPx(img.x, img.y), img.w * S, img.h * S);
  }

  /** Welche Orte passen bei diesem Maßstab? Unabhängig vom Ausschnitt, damit beim Ziehen nichts springt. */
  function layout(g, font) {
    const min = S < 60 ? 400 : S < 100 ? 180 : S < 150 ? 70 : S < 260 ? 20 : S < 400 ? 12 : 8;
    const cells = new Map(), list = [], C = 160;
    const place = (b) => {
      const ks = [];
      for (let i = Math.floor(b[0] / C); i <= Math.floor(b[2] / C); i++) for (let k = Math.floor(b[1] / C); k <= Math.floor(b[3] / C); k++) ks.push(i + ':' + k);
      if (ks.some((k) => cells.get(k)?.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]))) return false;
      for (const k of ks) (cells.get(k) || cells.set(k, []).get(k)).push(b);
      return true;
    };
    const width = (n, f) => { const k = f + n; if (!widths.has(k)) { g.font = f; widths.set(k, g.measureText(n).width); } return widths.get(k); };
    if (home) {
      const f = `700 15px ${font}`, x = home.x * S, y = home.y * S;
      place([x - 18, y - 16, x + 24 + width(home.name, f), y + 16]);
    }
    for (const t of geo.towns) {
      if (t.p < min) break;                                // Liste ist nach Größe sortiert
      if (home && t.n === home.name && Math.abs(t.x - home.x) < 0.3) continue;
      const big = t.p >= 100, f = `${big ? 600 : 500} ${big ? 13 : 12}px ${font}`, x = t.x * S, y = t.y * S;
      if (place([x - 10, y - 13, x + 18 + width(t.n, f), y + 13])) list.push({ ...t, f });
    }
    labels = { S, list };
  }

  function drawTop() {
    const [g] = ctx('top');
    const font = getComputedStyle(document.body).fontFamily;
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    const text = (n, x, y, f) => { g.font = f; g.lineWidth = 3.5; g.strokeStyle = colors.well; g.fillStyle = colors.ink; g.strokeText(n, x, y); g.fillText(n, x, y); };
    if (geo) {
      if (labels.S !== S) layout(g, font);
      for (const t of labels.list) {
        const [x, y] = toPx(t.x, t.y);
        if (x < 6 || x > W - 24 || y < 10 || y > H - 10 || (x < 235 && y < 74) || (y > H - 38 && x > W - 260) || (x < 128 && y > H - 74)) continue;
        text(t.n, x + 7, y, t.f);
        g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.lineWidth = 2; g.stroke(); g.fill();
      }
    }
    if (home) {   // Standort: erhabener Knopf
      const [x, y] = toPx(home.x, home.y);
      text(home.name, x + 19, y, `700 15px ${font}`);
      g.save();
      g.shadowColor = 'rgba(15,25,45,.5)'; g.shadowBlur = 8; g.shadowOffsetX = g.shadowOffsetY = 2;
      g.fillStyle = colors.bg; g.beginPath(); g.arc(x, y, 12, 0, 7); g.fill();
      g.restore();
      g.fillStyle = colors.ink; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
    }
  }

  function draw(what = 7) {   // 1 Grund, 2 Regen, 4 Beschriftung
    dirty |= what;
    if (raf || !W) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const d = dirty; dirty = 0;
      if (d & 1) drawBase();
      if (d & 2) drawRain();
      if (d & 4) drawTop();
    });
  }
  function moved() {
    c[0] = clamp(c[0], X_MIN, X_MAX);
    c[1] = clamp(c[1], Y_MIN, Y_MAX);
    if (home) { const [x, y] = toPx(home.x, home.y); homeBtn.hidden = Math.hypot(x - W / 2, y - H * 0.53) < 24; }
    const r = radius(), km = r < 9.5 ? Math.round(r) : r < 97 ? Math.round(r / 5) * 5 : Math.round(r / 10) * 10;
    if (W && zoomText.textContent !== `${km} km`) {
      zoomText.textContent = `${km} km`;
      zoomBtn.setAttribute('aria-label', `Umkreis ${km} Kilometer, ändern`);
    }
    draw();
  }
  /** Umkreis in km, der um die Kartenmitte ganz zu sehen ist, und umgekehrt der Maßstab dazu */
  const reach = () => (Math.min(W / 2, H * 0.47) || 1) * 111 * Math.cos((mercLat((home || { y: c[1] }).y) * Math.PI) / 180);
  const radius = (s = S) => reach() / s, scale = (r) => reach() / r;
  const limit = (s) => clamp(s, Math.min(S_MIN, scale(STEPS.at(-1))), Math.max(S_MAX, scale(NEAR)));
  let endT;
  const settle = () => { clearTimeout(endT); endT = setTimeout(() => onMoveEnd?.(), 350); };
  function zoomAt(k, x = W / 2, y = H * 0.53) {
    const s = limit(S * k);
    c = [c[0] + (x - W / 2) * (1 / S - 1 / s), c[1] + (y - H * 0.53) * (1 / S - 1 / s)];
    S = s;
    moved();
  }
  const pan = (dx, dy) => { c = [c[0] - dx / S, c[1] - dy / S]; moved(); };

  // --- Gesten: ziehen (mit Nachlauf), zwei Finger, Doppeltipp, Mausrad, Tasten -------------------
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const pts = new Map();
  let v = [0, 0], tLast = 0, glide = 0, goal = 0, tap = null, path = 0;
  const stopGlide = () => { cancelAnimationFrame(glide); glide = goal = 0; };
  const pos = (e) => { const b = el.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  el.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button') || (e.pointerType === 'mouse' && e.button)) return;
    stopGlide();
    el.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, pos(e));
    v = [0, 0]; tLast = e.timeStamp;
    if (pts.size === 1) path = 0; else path = 99;
  });
  el.addEventListener('pointermove', (e) => {
    const old = pts.get(e.pointerId);
    if (!old) return;
    const p = pos(e);
    if (pts.size === 1) {
      const dx = p[0] - old[0], dy = p[1] - old[1], dt = Math.max(1, e.timeStamp - tLast);
      path += Math.hypot(dx, dy);
      v = [v[0] * 0.6 + (dx / dt) * 0.4, v[1] * 0.6 + (dy / dt) * 0.4];
      tLast = e.timeStamp;
      pan(dx, dy);
    } else if (pts.size === 2) {
      const other = [...pts].find(([id]) => id !== e.pointerId)[1];
      const m0 = mid(old, other), m1 = mid(p, other);
      const d0 = Math.hypot(old[0] - other[0], old[1] - other[1]), d1 = Math.hypot(p[0] - other[0], p[1] - other[1]);
      pan(m1[0] - m0[0], m1[1] - m0[1]);
      if (d0 > 10) zoomAt(d1 / d0, ...m1);
    }
    pts.set(e.pointerId, p);
  });
  const up = (e) => {
    if (!pts.delete(e.pointerId) || pts.size) { v = [0, 0]; return; }
    if (e.type === 'pointerup' && path < 8) {
      const p = pos(e);
      if (tap && e.timeStamp - tap.t < 320 && Math.hypot(p[0] - tap.p[0], p[1] - tap.p[1]) < 30) { zoomAt(1.7, ...p); tap = null; } else tap = { t: e.timeStamp, p };
    } else if (e.type === 'pointerup' && !calm.matches && e.timeStamp - tLast < 60 && Math.hypot(...v) > 0.15) {
      let last = performance.now();
      const step = (t) => {
        const dt = Math.min(40, t - last); last = t;
        pan(v[0] * dt, v[1] * dt);
        const k = Math.exp(-dt / 260);
        v = [v[0] * k, v[1] * k];
        if (Math.hypot(...v) > 0.02) glide = requestAnimationFrame(step); else settle();
      };
      glide = requestAnimationFrame(step);
      return;
    }
    settle();
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', (e) => { e.preventDefault(); stopGlide(); zoomAt(Math.exp(-clamp(e.deltaY, -120, 120) * (e.ctrlKey ? 0.01 : 0.0025)), ...pos(e)); settle(); }, { passive: false });
  el.addEventListener('keydown', (e) => {
    if (e.target !== el) return;
    const k = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
    if (k) pan(...k); else if (e.key === '+' || e.key === '=') zoomAt(1.3); else if (e.key === '-') zoomAt(1 / 1.3); else return;
    e.preventDefault();
    settle();
  });
  const goHome = () => { if (!home) return; stopGlide(); c = [home.x, home.y]; S = S_START; moved(); settle(); };
  homeBtn.addEventListener('click', () => { goHome(); el.focus({ preventScroll: true }); });

  /** Zoomknopf: mit jedem Tipp die nächstgrößere Stufe, nach der größten die kleinste. Der eigene Ort bleibt die Mitte. */
  function nextStep() {
    const now = radius(goal || S), start = radius(S_START);
    const next = [start, ...STEPS.filter((r) => Math.abs(Math.log(r / start)) > 0.3)].sort((a, b) => a - b).find((r) => r > now * 1.2) || NEAR;
    stopGlide();
    const s0 = S, s1 = scale(next), [x0, y0] = c, to = home ? [home.x, home.y] : c, t0 = performance.now();
    goal = s1;
    const step = (t) => {
      const q = calm.matches ? 1 : clamp((t - t0) / 420, 0, 1), e = q < 1 ? 1 - (1 - q) ** 3 : 1;
      S = q < 1 ? s0 * (s1 / s0) ** e : s1;
      // Abstand zum Ziel in Pixeln gleichmäßig abbauen, sonst schießt die Karte beim Hineinzoomen am Ort vorbei
      const k = ((1 - e) * s0) / S;
      c = [to[0] + (x0 - to[0]) * k, to[1] + (y0 - to[1]) * k];
      moved();
      if (q < 1) glide = requestAnimationFrame(step); else { stopGlide(); settle(); }
    };
    glide = requestAnimationFrame(step);
  }
  zoomBtn.addEventListener('click', nextStep);

  const recolor = () => { for (const k of ['bg', 'ink', 'lo', 'hi', 'well', 'water']) colors[k] = css('--' + k); draw(); };
  document.addEventListener('themechange', recolor);
  new ResizeObserver(() => { W = el.clientWidth; H = el.clientHeight; moved(); }).observe(el);
  recolor();

  return {
    setHome({ lat, lon, name }, center = true) {
      home = { x: lon, y: mercY(lat), name };
      labels.S = 0;
      if (center) goHome(); else moved();
    },
    setRadar(radar) { img = radar ? radarImage(radar) : null; if (!img) draw(2); },
    showFrame(i) { img?.paint(i); draw(2); },
    /** Kartenmitte und Halbmesser des sichtbaren Ausschnitts in km */
    view: () => { const lat = mercLat(c[1]); return { lat, lon: c[0], radius: (Math.max(W, H) / 2 / S) * 111 * Math.cos((lat * Math.PI) / 180) }; },
  };
}
