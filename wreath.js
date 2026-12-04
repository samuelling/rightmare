// Rightmare in season. In December (and on any day of Hanukkah, whenever that falls) a wreath hangs round the frame with a
// string of lights on it. The lights are many-coloured, except during Hanukkah, when they are blue.
// Test with ?season=xmas, ?season=hanukkah or ?season=none, or ?date=2027-12-25.
const NS = 'http://www.w3.org/2000/svg', Q = new URLSearchParams(location.search);

// Hanukkah is eight days from 25 Kislev. The browser knows the Hebrew calendar; a Hebrew day starts at the sunset before,
// so the first candle is lit on the evening before the civil date that reads 25 Kislev.
export function isHanukkah(now = new Date()) {
 try {
  const f = new Intl.DateTimeFormat('en-u-ca-hebrew', {month: 'long', day: 'numeric'});
  const is25 = d => {const p = Object.fromEntries(f.formatToParts(d).map(x => [x.type, x.value])); return /^kislev/i.test(p.month) && +p.day === 25;};
  const at = k => new Date(now.getFullYear(), now.getMonth(), now.getDate() - k, 12);
  for (let k = 0; k < 8; k++) if (is25(at(k))) return true;
  return now.getHours() >= 16 && is25(at(-1));
 } catch {return false;}
}
export function season(now = new Date()) {
 const s = Q.get('season'); if (s) return s === 'none' ? null : s;
 const d = Q.get('date'); if (d && !isNaN(new Date(d + 'T18:00'))) now = new Date(d + 'T18:00');
 return isHanukkah(now) ? 'hanukkah' : now.getMonth() === 11 ? 'xmas' : null;
}

const PALETTE = {xmas: ['#ff3b30', '#ffd23f', '#35d04f', '#3aa0ff', '#ff8a1f'], hanukkah: ['#2f6bff', '#63a8ff', '#1c4be6', '#9ccdff']};
function rng(seed) {return () => {seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296;};}
const el = (name, attrs, parent) => {const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e;};

// Everything is drawn with the frame's middle at 0,0 and its outer edge at 500.
export function hangWreath(tondo, kind) {
 const R = 518, r = rng(1225), svg = el('svg', {viewBox: '-600 -600 1200 1200', class: 'wreath', 'aria-hidden': 'true'});
 const lights = el('svg', {viewBox: '-600 -600 1200 1200', class: 'wreath lights', 'aria-hidden': 'true'}), defs = el('defs', {}, lights);   // the glow is its own layer, so twinkling repaints 26 circles and not the whole wreath
 PALETTE[kind].forEach((c, i) => {const g = el('radialGradient', {id: 'wl' + i}, defs); el('stop', {offset: 0, 'stop-color': c, 'stop-opacity': 0.95}, g); el('stop', {offset: 0.35, 'stop-color': c, 'stop-opacity': 0.42}, g); el('stop', {offset: 1, 'stop-color': c, 'stop-opacity': 0}, g);});
 el('circle', {r: R + 3, cy: 7, fill: 'none', stroke: '#000', 'stroke-width': 84, opacity: 0.32}, svg); el('circle', {r: R, fill: 'none', stroke: '#0a2713', 'stroke-width': 60}, svg);
 // a fir sprig: a stem with needles, lying along +x
 let sprig = 'M0 0L58 0'; for (let x = 5; x < 54; x += 7) {const h = 14 - x * 0.13; sprig += `M${x} 0l11 ${-h.toFixed(1)}M${x} 0l11 ${h.toFixed(1)}`;}
 const layer = (n, colours, spread, wob, s0, s1, w) => {
  const g = el('g', {fill: 'none', 'stroke-linecap': 'round', 'stroke-width': w}, svg);
  for (let i = 0; i < n; i++) {
   const a = (i + r()) / n * 360, rad = R - 6 + (r() - 0.5) * spread, turn = a + 90 + (r() - 0.5) * wob, s = s0 + r() * (s1 - s0);
   el('path', {d: sprig, stroke: colours[Math.floor(r() * colours.length)], transform: `rotate(${a.toFixed(1)}) translate(${rad.toFixed(1)} 0) rotate(${(turn - a).toFixed(1)}) scale(${s.toFixed(2)}) translate(-26 0)`}, g);
  }
 };
 layer(84, ['#0d3319', '#11401f'], 50, 90, 0.95, 1.25, 3.6);
 layer(96, ['#17512a', '#1c5e2f', '#14492a'], 46, 120, 0.85, 1.15, 3.2);
 layer(70, ['#2a7a3b', '#34904a', '#226b36'], 40, 130, 0.65, 0.95, 2.8);
 // berries, away from the bow at the bottom
 const berries = el('g', {}, svg);
 for (let i = 0; i < 11; i++) {
  const a = (-90 + (i + 0.5 + (r() - 0.5) * 0.6) / 11 * 320 - 160) * Math.PI / 180 + Math.PI, cx = Math.cos(a) * (R + (r() - 0.5) * 30), cy = Math.sin(a) * (R + (r() - 0.5) * 30);
  for (let k = 0; k < 3; k++) {const x = cx + (r() - 0.5) * 24, y = cy + (r() - 0.5) * 24, q = 7.5 + r() * 3; el('circle', {cx: x.toFixed(1), cy: y.toFixed(1), r: q.toFixed(1), fill: k ? '#b5121f' : '#8e0d18'}, berries); el('circle', {cx: (x - q * 0.3).toFixed(1), cy: (y - q * 0.35).toFixed(1), r: (q * 0.28).toFixed(1), fill: '#fff', opacity: 0.45}, berries);}
 }
 // the string of lights: a wire that wanders through the greenery, a bulb every so often
 const N = 26, wave = a => R + 19 * Math.sin(a * 13 + 0.6); let wire = '';
 for (let i = 0; i <= 180; i++) {const a = i / 180 * 2 * Math.PI, q = wave(a); wire += (i ? 'L' : 'M') + (Math.cos(a) * q).toFixed(1) + ' ' + (Math.sin(a) * q).toFixed(1);}
 el('path', {d: wire, fill: 'none', stroke: '#051109', 'stroke-width': 3.2}, svg);
 const glows = el('g', {class: 'glows'}, lights), bulbs = el('g', {}, svg), pal = PALETTE[kind];
 for (let i = 0; i < N; i++) {
  const a = (i + 0.2 + r() * 0.6) / N * 2 * Math.PI, q = wave(a), x = Math.cos(a) * q, y = Math.sin(a) * q, ci = (i + (r() < 0.25 ? 1 : 0)) % pal.length, tilt = a * 180 / Math.PI + 90 + (r() - 0.5) * 70;
  el('circle', {cx: x.toFixed(1), cy: y.toFixed(1), r: 46, fill: `url(#wl${ci})`, style: `animation-duration:${(0.9 + r() * 1.9).toFixed(2)}s;animation-delay:${(-r() * 3).toFixed(2)}s`}, glows);
  const b = el('g', {transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${tilt.toFixed(0)})`}, bulbs);
  el('rect', {x: -4.5, y: 6, width: 9, height: 8, rx: 1.5, fill: '#0c1f12'}, b); el('ellipse', {cx: 0, cy: -3, rx: 8.5, ry: 12.5, fill: pal[ci]}, b); el('ellipse', {cx: -2, cy: -6, rx: 3.2, ry: 5.5, fill: '#fff', opacity: 0.75}, b);
 }
 // the bow
 const bow = el('g', {transform: `translate(0 ${R + 4})`}, svg), loop = 'M0 0C-28 -44 -96 -44 -90 2C-86 38 -30 26 0 0Z', inner = 'M-10 -2C-34 -26 -74 -28 -72 0C-70 20 -36 14 -10 -2Z', tail = 'M-8 6C-22 30 -40 48 -58 62L-38 64L-34 80C-18 58 -2 34 6 8Z';
 for (const sx of [1, -1]) {const g = el('g', {transform: `scale(${sx} 1)`}, bow); el('path', {d: tail, fill: '#9a0f1b'}, g); el('path', {d: loop, fill: '#c2152a'}, g); el('path', {d: inner, fill: '#7c0b15'}, g); el('path', {d: 'M-20 -22C-44 -34 -74 -30 -82 -8', fill: 'none', stroke: '#ee5a68', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.6}, g);}
 el('ellipse', {rx: 15, ry: 13, fill: '#d21a30'}, bow); el('ellipse', {cx: -4, cy: -4, rx: 6, ry: 4, fill: '#f0707c', opacity: 0.6}, bow);
 tondo.appendChild(svg); tondo.appendChild(lights); tondo.closest('.frame')?.classList.add('festive'); document.documentElement.dataset.season = kind;
 return svg;
}
const kind = season(), tondo = document.getElementById('tondo');
if (kind && tondo) hangWreath(tondo, kind === 'hanukkah' ? 'hanukkah' : 'xmas');
