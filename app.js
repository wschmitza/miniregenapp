// Miniregen – ein Bildschirm: Ort und Wetter, Regenansage, Radarkarte.
// Regeln und Wortlaut der Ansage entsprechen der Regenzeit-App.
import { fetchRadar, pointSeries, minuteSeries, analyze, intensity, insideGrid, RAIN_MIN } from './radar.js';
import { weatherSymbol } from './wetter-symbol.js';
import { createMap } from './karte.js';

const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem('miniregen.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('miniregen.' + k, JSON.stringify(v)); } catch { /* privater Modus */ } },
};
const MIN = 60e3;
const round2 = (v) => Math.round(v * 100) / 100;
const fmtTime = (t) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const fmtDur = (m) => (m < 60 ? `${m} Min` : `${Math.floor(m / 60)} Std${m % 60 ? ` ${m % 60} Min` : ''}`);
const ADJ = { light: 'Leichter', moderate: 'Mäßiger', heavy: 'Starker', extreme: 'Heftiger', none: 'Leichter' };
const WORD = { rain: 'Regen', sleet: 'Schneeregen', snow: 'Schneefall' };
const LONG = { rain: 'Dauerregen – kein Ende in Sicht.', sleet: 'Schneeregen hält an – kein Ende in Sicht.', snow: 'Schneefall hält an – kein Ende in Sicht.' };
const put = (id, s) => { if ($(id).textContent !== s) $(id).textContent = s; };

// loc: lat/lon auf 0,01° (≈ 1 km) gerundet – nur diese Werte gehen ins Netz.
//      exact: genaue GPS-Position, bleibt auf dem Gerät und setzt nur den Punkt auf der Karte.
let loc = store.get('loc', null);
let radar = null, points = [], analysis = null, temp = null, icon = null, hours = [];
let mapRadar = null, frames = [], frame = 0, nowIdx = 0, follow = true, timer = 0;
let ctrl = null, lastLoad = 0, failed = false;

const map = createMap($('map'), { onMoveEnd: () => mapMoved() });

// --- Laden -------------------------------------------------------------------------------------
async function json(url, signal) {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`${r.status} ${new URL(url).host}`);
  return r.json();
}
async function loadWeather({ lat, lon }, signal) {
  const w = (await json(`https://api.brightsky.dev/current_weather?lat=${lat}&lon=${lon}`, signal)).weather || {};
  if (signal.aborted) return;
  temp = typeof w.temperature === 'number' ? w.temperature : null;
  icon = typeof w.icon === 'string' ? w.icon : null;
}
// Das Radar misst nur die Menge; ob Regen, Schneeregen oder Schnee fällt, sagt die stündliche Vorhersage.
async function loadHours({ lat, lon }, signal) {
  const iso = (h) => encodeURIComponent(new Date(Date.now() + h * 60 * MIN).toISOString());
  const j = await json(`https://api.brightsky.dev/weather?lat=${lat}&lon=${lon}&date=${iso(-1)}&last_date=${iso(4)}`, signal);
  if (!signal.aborted) hours = (j.weather || []).map((w) => ({ t: Date.parse(w.timestamp), cond: w.condition, temp: w.temperature }));
}
async function load() {
  if (!loc) return;
  ctrl?.abort();
  const mine = (ctrl = new AbortController()), { signal } = mine, at = loc;
  if (!insideGrid(at.lat, at.lon)) {
    points = []; analysis = null; radar = null; setMapRadar(null); header();
    say('Hmm.', 'Zu weit weg.', 'Das Radar deckt Deutschland und die Nachbarregionen ab.', true);
    return;
  }
  const extra = [loadWeather(at, signal), loadHours(at, signal)].map((p) => p.catch((e) => { if (!signal.aborted) console.warn(e); }));
  try {
    const r = await fetchRadar(at.lat, at.lon, { signal });
    // Kopfzeile und Niederschlagsart sind Beiwerk: Die Ansage wartet höchstens kurz darauf.
    await Promise.race([Promise.all(extra), new Promise((ok) => setTimeout(ok, 1500))]);
    if (signal.aborted) return;
    radar = r;
    points = pointSeries(r);
    lastLoad = Date.now();
    failed = false;
    render();
    mapMoved(true);
    Promise.all(extra).then(() => { if (!signal.aborted) render(); });
  } catch (e) {
    if (signal.aborted) return;
    console.error(e);
    failed = true;
    render();
  }
}

// --- Ansage ------------------------------------------------------------------------------------
function precipAt(t) {
  const h = hours.find((x) => x.t >= t && x.t - t <= 60 * MIN);   // Zeitstempel = Ende der Stunde
  if (h?.cond === 'snow' || h?.cond === 'sleet') return h.cond;
  if (['rain', 'hail', 'thunderstorm'].includes(h?.cond)) return 'rain';
  const c = typeof h?.temp === 'number' ? h.temp : temp;
  return typeof c !== 'number' || c > 2 ? 'rain' : c <= 0 ? 'snow' : 'sleet';
}
function say(kicker, big, sub, word = false) {
  put('kicker', kicker); put('big', big); put('sub', sub);
  $('big').classList.toggle('word', word);
  document.querySelector('.say').classList.toggle('wait', big === '–:–');
}
function render() {
  const series = minuteSeries(points);
  // Reicht die letzte Vorhersage nicht mehr weit genug, ist „kein Regen“ nicht mehr belegt.
  analysis = series.length > 10 ? analyze(series) : null;
  const a = analysis;
  if (!a) {
    if (failed) say('Funkloch?', 'Kein Radar.', 'Die Radardaten kommen gerade nicht durch.', true);
    else say('Radar wird geladen', '–:–', '');
  } else {
    const wet = a.kind === 'raining' || a.kind === 'raining-long';
    const kind = WORD[wet ? precipAt(Date.now()) : precipAt(a.startTime)];
    const adj = ADJ[intensity(wet ? a.now : a.peak ?? 0).key];
    if (a.kind === 'dry') say('Kein Regen bis mindestens', fmtTime(a.horizon), '');
    else if (a.kind === 'coming') say(`${adj} ${kind} ab`, fmtTime(a.startTime), `in ${fmtDur(a.startIn)} · ${a.openEnd ? 'hält danach an' : `etwa ${fmtDur(a.duration)} lang`}`);
    else if (a.kind === 'raining') say(`${adj} ${kind} bis`, fmtTime(a.endTime), `noch ${fmtDur(a.endIn)}`);
    else say(`${adj} ${kind} bis mindestens`, fmtTime(a.horizon), LONG[precipAt(Date.now())]);
  }
  const old = lastLoad && failed;
  $('note').hidden = !failed;
  $('note').querySelector('span').textContent = old && a ? `Stand ${fmtTime(lastLoad)} Uhr, Aktualisieren hat nicht geklappt.` : '';
  header();
}
function header() {
  put('name', loc?.name || 'Ort wählen');
  let i = icon;
  const a = analysis;
  // Fürs „Regnet es gerade?“ zählt das Radar am Ort, nicht die Station einige Kilometer weiter.
  if (a?.kind.startsWith('raining')) { if (i !== 'thunderstorm' && i !== 'hail') i = precipAt(Date.now()); }
  else if (a && (i === 'rain' || i === 'sleet')) i = 'cloudy';
  const wx = loc && weatherSymbol(i, { lat: loc.lat, lon: loc.lon });
  const t = typeof temp === 'number' ? `${Math.round(temp)}°`.replace('-', '−') : '';
  $('wx').innerHTML = (wx?.svg || '') + t;
  $('loc').setAttribute('aria-label', loc ? [loc.name, wx?.label, typeof temp === 'number' && `${Math.round(temp)} Grad`, 'Ort ändern'].filter(Boolean).join(', ') : 'Ort wählen');
}

// --- Karte und Zeitregler ------------------------------------------------------------------------
const km = (a, b) => Math.hypot((a.lat - b.lat) * 111, (a.lon - b.lon) * 111 * Math.cos((a.lat * Math.PI) / 180));
const RADIUS = 200;                                   // km um den Ort, die load() holt
const covers = (r) => { const v = map.view(); return km(v, r.center) + v.radius * 0.9 <= (r.radius || RADIUS); };
let mapCtrl = null;
/** Karte verschoben oder verkleinert: Reicht das Radar am eigenen Ort noch? Sonst passenden Ausschnitt holen. */
async function mapMoved(force = false) {
  if (!radar) return;
  const v = map.view();
  if (covers(radar) || !insideGrid(v.lat, v.lon)) { mapCtrl?.abort(); if (mapRadar?.id !== radar.fetchedAt) setMapRadar(radar); return; }
  if (!force && mapRadar && covers(mapRadar)) return;
  mapCtrl?.abort();
  const { signal } = (mapCtrl = new AbortController());
  const radius = Math.min(700, Math.max(RADIUS, Math.ceil(v.radius * 1.5)));
  try {
    const r = await fetchRadar(round2(v.lat), round2(v.lon), { signal, distance: radius * 1000 });
    if (!signal.aborted) setMapRadar({ ...r, radius });
  } catch (e) { if (!signal.aborted) console.warn(e); }
}
function setMapRadar(r) {
  const had = frames[frame]?.time;
  const now = Date.now();
  mapRadar = r && { ...r, id: r.fetchedAt, frames: r.frames.filter((f) => f.time >= now - 62 * MIN) };
  frames = mapRadar?.frames || [];
  map.setRadar(frames.length ? mapRadar : null);
  const on = frames.length > 1;
  $('play').disabled = $('scrub').disabled = !on;
  $('time').hidden = !on;
  if (!on) { stop(); for (const m of ['m0', 'mn', 'm1']) put(m, ''); drawGroove(); return; }
  $('scrub').max = frames.length - 1;
  put('m0', fmtTime(frames[0].time)); put('m1', fmtTime(frames[frames.length - 1].time)); put('mn', 'Jetzt');
  tick();
  let i = follow ? nowIdx : frames.findIndex((f) => f.time >= had);
  show(i < 0 ? nowIdx : i);
}
const span = () => frames[frames.length - 1].time - frames[0].time;
function tick() {   // „Jetzt“ wandert mit der Uhr
  if (frames.length < 2) return;
  const now = Date.now();
  nowIdx = Math.max(0, frames.findLastIndex((f) => f.time <= now));
  $('mn').style.left = `${Math.max(0, Math.min(100, ((now - frames[0].time) / span()) * 100))}%`;
  drawGroove();
  if (follow && !timer && frame !== nowIdx) show(nowIdx);
  else label();
}
function label() {
  const f = frames[frame];
  if (!f) return;
  const m = Math.round((f.time - Date.now()) / MIN);
  const rel = frame === nowIdx ? 'Jetzt' : m < 0 ? `vor ${fmtDur(-m)}` : `in ${fmtDur(Math.max(1, m))}`;
  put('t', fmtTime(f.time)); put('rel', rel);
  $('scrub').setAttribute('aria-valuetext', `${fmtTime(f.time)}, ${rel}`);
}
function show(i) {
  frame = i;
  $('scrub').value = i;
  map.showFrame(i);
  label();
}
function drawGroove() {   // Regen am eigenen Ort in der Schiene des Reglers
  const c = $('groove'), r = devicePixelRatio || 1, w = (c.width = Math.round(c.clientWidth * r)), h = (c.height = Math.round(c.clientHeight * r));
  if (frames.length < 2 || !w) return;
  const g = c.getContext('2d'), css = getComputedStyle(document.documentElement), col = css.getPropertyValue('--rain').trim();
  const fill = g.createLinearGradient(0, 0, w, 0), t0 = frames[0].time;
  for (const p of points) {
    const k = (p.time - t0) / span();
    if (k >= 0 && k <= 1) fill.addColorStop(k, col + (p.mmh < RAIN_MIN ? '00' : p.mmh < 2.5 ? '80' : p.mmh < 10 ? 'cc' : 'ff'));
  }
  g.fillStyle = fill; g.fillRect(0, 0, w, h);
  g.globalAlpha = 0.55; g.fillStyle = css.getPropertyValue('--ink');
  g.fillRect(((Date.now() - t0) / span()) * w - r, 0, 2 * r, h);
}
function stop() { clearInterval(timer); timer = 0; $('play').classList.remove('on'); $('play').setAttribute('aria-label', 'Abspielen'); }
function play() {
  $('play').classList.add('on');
  $('play').setAttribute('aria-label', 'Stoppen, zurück zu Jetzt');
  follow = false;
  if (frame >= frames.length - 1) show(0);
  let hold = 0;
  timer = setInterval(() => {
    if (frame < frames.length - 1) show(frame + 1);
    else if (++hold > 4) { hold = 0; show(0); }
  }, 260);
}
// Stoppen führt zurück zu Jetzt; wer eine bestimmte Zeit sehen will, zieht den Regler.
$('play').onclick = () => { if (!timer) return play(); stop(); follow = true; show(nowIdx); };
// Haptischer Tick. Das iPhone kennt navigator.vibrate nicht, tickt aber, wenn ein echter Fingertipp einen Schalter umlegt
// (nicht bei einem Klick per Skript). Darum liegt über dem Knopf ein unsichtbares Label, das zu einem versteckten Schalter
// gehört; der Tipp selbst läuft normal zum Knopf weiter. Gleiche Lösung wie in Regenzeit.
function haptic(btn) {
  const label = document.createElement('label'), box = document.createElement('input');
  label.className = 'haptic'; label.setAttribute('aria-hidden', 'true');
  box.type = 'checkbox'; box.setAttribute('switch', ''); box.tabIndex = -1;
  box.addEventListener('click', (e) => e.stopPropagation());   // sonst löste der Schalter den Knopf ein zweites Mal aus
  label.append(box); btn.append(label);
  if (navigator.vibrate) btn.addEventListener('click', () => navigator.vibrate(10));
}
haptic($('play')); haptic($('theme'));
$('scrub').oninput = (e) => { stop(); show(+e.target.value); follow = frame === nowIdx; };
new ResizeObserver(drawGroove).observe($('groove'));
document.addEventListener('themechange', drawGroove);

// iOS färbt die Leiste mit Uhr und Akku nach dem .tint-Streifen am oberen Rand (Regeln: styles.css), liest ihn
// aber nur neu, wenn ein fest stehendes Element dazukommt oder verschwindet. Darum hier austauschen.
function tintStatusBar() {
  for (const strip of document.querySelectorAll('.tint')) strip.replaceWith(strip.cloneNode());
}
document.addEventListener('themechange', tintStatusBar);

// --- Darstellung: automatisch, hell, dunkel ------------------------------------------------------
const isDark = () => document.documentElement.dataset.theme === 'dark';
const showTheme = () => $('theme').setAttribute('aria-checked', isDark());
document.addEventListener('themechange', showTheme); showTheme();
$('theme').onclick = () => { window.themeChoice = isDark() ? 'light' : 'dark'; store.set('theme', window.themeChoice); window.applyTheme(); };

// --- Ort ---------------------------------------------------------------------------------------
const spot = (l) => ({ lat: l.exact?.lat ?? l.lat, lon: l.exact?.lon ?? l.lon, name: l.name });
function setLoc(l) {
  loc = l;
  store.set('loc', l);
  radar = null; points = []; temp = icon = null; hours = []; failed = false; lastLoad = 0; follow = true;
  mapCtrl?.abort();
  stop();
  map.setHome(spot(l));
  setMapRadar(null);
  render();
  load();
}
function locate(asked) {
  const fail = (text) => { if (asked) { $('msg').textContent = text; if (!$('sheet').open) openSheet(text); } };
  if (!navigator.geolocation) return fail('Dieses Gerät liefert keinen Standort. Such dir einen Ort aus.');
  if (asked) $('msg').textContent = 'Standort wird gesucht …';
  const started = loc;
  navigator.geolocation.getCurrentPosition(async ({ coords }) => {
    if (loc !== started) return;                    // inzwischen anderen Ort gewählt
    const exact = { lat: +coords.latitude.toFixed(5), lon: +coords.longitude.toFixed(5) };
    const next = { lat: round2(exact.lat), lon: round2(exact.lon), exact, gps: true };
    const same = loc?.gps && km(loc, next) < 0.6;
    next.name = loc?.gps ? loc.name : 'Mein Standort';
    if (same) { loc = next; store.set('loc', loc); map.setHome(spot(loc), false); } else setLoc(next);
    if (asked) $('sheet').close();
    try {
      const j = await json(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${next.lat}&longitude=${next.lon}&localityLanguage=de`);
      const name = j.city || j.locality || j.principalSubdivision;
      if (name && loc === next) { loc.name = name; store.set('loc', loc); map.setHome(spot(loc), false); header(); }
    } catch (e) { console.warn(e); }
  }, (e) => fail(e.code === 1 ? 'Der Standort ist nicht freigegeben. Erlaube ihn in den Einstellungen oder such dir einen Ort aus.' : 'Der Standort lässt sich gerade nicht bestimmen.'),
  { enableHighAccuracy: false, maximumAge: 5 * MIN, timeout: 12e3 });
}

const recent = () => store.get('recent', []);
function choose(p) {
  store.set('recent', [p, ...recent().filter((r) => r.lat !== p.lat || r.lon !== p.lon)].slice(0, 6));
  $('sheet').close();
  setLoc({ ...p });
}
function rows(list) {
  $('list').replaceChildren(...list.map((p) => {
    const li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('small');
    s.textContent = p.sub || '';
    b.append(p.name, s);
    b.onclick = () => choose(p);
    li.append(b);
    return li;
  }));
}
function showRecent() { const r = recent(); $('listhead').hidden = !r.length; rows(r); }
function openSheet(text = '') {
  $('q').value = '';
  $('msg').textContent = typeof text === 'string' ? text : '';
  showRecent();
  $('sheet').showModal();
  $('sheet').scrollTop = 0;
  $('sheetTitle').focus();
}
let qTimer, qCtrl;
function search() {
  clearTimeout(qTimer);
  qCtrl?.abort();
  const q = $('q').value.trim();
  $('msg').textContent = '';
  if (q.length < 2) return showRecent();
  qTimer = setTimeout(async () => {
    const { signal } = (qCtrl = new AbortController());
    try {
      const j = await json(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=20&language=de&format=json`, signal);
      const list = (j.results || []).filter((p) => insideGrid(p.latitude, p.longitude) && /^PPL/.test(p.feature_code || 'PPL')).slice(0, 8);
      $('listhead').hidden = true;
      rows(list.map((p) => ({ lat: round2(p.latitude), lon: round2(p.longitude), name: p.name,
        sub: [p.admin3 !== p.name && p.admin3, p.admin1 !== p.name && p.admin1, p.country_code !== 'DE' && p.country].filter(Boolean).join(', ') })));
      if (!list.length) $('msg').textContent = `„${q}“ liegt nicht im Radargebiet oder ist unbekannt.`;
    } catch (e) { if (!signal.aborted) { console.warn(e); $('msg').textContent = 'Die Ortssuche antwortet gerade nicht.'; } }
  }, 280);
}
$('loc').onclick = openSheet;
$('done').onclick = () => $('sheet').close();
$('gps').onclick = () => locate(true);
$('q').oninput = search;
$('q').onkeydown = (e) => { if (e.key === 'Enter') { $('q').blur(); } };
$('clear').onclick = () => { store.set('recent', []); showRecent(); };
$('sheet').onclick = (e) => { if (e.target === $('sheet')) { const b = $('sheet').getBoundingClientRect(); if (e.clientY < b.top || e.clientX < b.left || e.clientX > b.right || e.clientY > b.bottom) $('sheet').close(); } };
// Blatt nach unten wegwischen wie in iOS: Steht der Inhalt ganz oben, zieht ein Wisch nach unten das ganze Blatt mit, sonst
// scrollt er normal. Entschieden wird bei der ersten Bewegung, danach lässt iOS das Scrollen nicht mehr abfangen. Aus Regenzeit.
{
  const d = $('sheet');
  let x0, y0, t0, dy, mode = 'scroll', closing = 0;   // mode: '' = offen, 'drag' = Blatt zieht, 'scroll' = Inhalt scrollt
  d.addEventListener('touchstart', (e) => {
    mode = closing || e.touches.length > 1 || e.target.closest('#theme') ? 'scroll' : '';
    ({ clientX: x0, clientY: y0 } = e.touches[0]); t0 = e.timeStamp; dy = 0;
  }, { passive: true });
  d.addEventListener('touchmove', (e) => {
    if (mode === 'scroll') return;
    const x = e.touches[0].clientX - x0, y = e.touches[0].clientY - y0;
    if (!mode) {
      if (!x && !y) return;
      if (y <= 0 || y < Math.abs(x) || d.scrollTop > 0 || !e.cancelable) { mode = 'scroll'; return; }
      mode = 'drag'; d.classList.add('drag');
    }
    e.preventDefault();
    dy = Math.max(0, y); d.style.transform = `translateY(${dy}px)`;
  }, { passive: false });
  const end = (e) => {
    if (mode !== 'drag') return;
    mode = 'scroll'; d.classList.remove('drag');
    const flick = dy > 30 && dy / Math.max(1, e.timeStamp - t0) > 0.6;
    if (e.type !== 'touchend' || (dy <= 120 && !flick)) { d.style.transform = ''; return; }   // federt zurück
    d.classList.add('closing'); d.style.transform = '';
    closing = setTimeout(() => d.close(), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 240);
  };
  d.addEventListener('touchend', end); d.addEventListener('touchcancel', end);
  d.addEventListener('close', () => { clearTimeout(closing); closing = 0; mode = 'scroll'; d.classList.remove('closing', 'drag'); d.style.transform = ''; });
}
$('sheet').onclose = () => { clearTimeout(qTimer); qCtrl?.abort(); scrollTo(0, 0); tintStatusBar(); };   // iOS lässt die Seite nach der Tastatur sonst verschoben stehen
$('retry').onclick = () => { $('note').hidden = true; load(); };

// --- Start und Auffrischen -----------------------------------------------------------------------
if (loc) {
  map.setHome(spot(loc));
  render();
  load();
  if (loc.gps) locate(false);
} else {
  say('Wann regnet es?', 'Wo bist du?', 'Wähle deinen Ort, dann geht es los.', true);
  openSheet();
}
setInterval(() => {
  if (document.hidden || !loc) return;
  if (Date.now() - lastLoad > 5 * MIN) load();
  if (points.length) { render(); tick(); }
}, 30e3);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { stop(); return; }
  if (!loc) return;
  if (points.length) { render(); tick(); }
  if (Date.now() - lastLoad > 2 * MIN) load();
  if (loc.gps) locate(false);
});
addEventListener('online', load);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((e) => console.warn(e));
