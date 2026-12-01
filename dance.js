// Rightmare's dancer: when he sings one of the house songs he steps out of the frame onto a stick-figure body and rocks out.
// Two halves. beatTrack() finds the beat of a decoded song once, up front. makeDancer() builds the body and poses it each frame.

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const smooth = x => {x = clamp(x); return x * x * (3 - 2 * x);};
const lerp = (a, b, t) => a + (b - a) * t;

/* ------------------------------------------------------------------ the beat */
// chans: the song's channels (Float32Arrays); sr: its sample rate. Returns {bpm, beats: [seconds...], conf}.
// Method: a 100-per-second "something just hit" curve (rise in log energy, bass counted double), its autocorrelation for the
// tempo, a comb for the exact period and phase, then a walk along the song letting each beat lean toward the nearest hit so a
// band that drifts does not leave him dancing off the beat by the last chorus.
export function beatTrack(chans, sr) {
 const hop = Math.round(sr / 100), fps = sr / hop, n = chans[0].length, F = Math.floor(n / hop), L = chans[0], R = chans[1] || chans[0];
 if (F < 400) return null;
 const on = new Float32Array(F), kLow = 1 - Math.exp(-2 * Math.PI * 150 / sr);
 let lp = 0, pl = 0, pf = 0;
 for (let f = 0; f < F; f++) {
  let el = 0, ef = 0;
  for (let i = f * hop, e = i + hop; i < e; i++) {const s = (L[i] + R[i]) * 0.5; lp += (s - lp) * kLow; el += lp * lp; ef += s * s;}
  const ll = Math.log(1 + 4000 * el / hop), lf = Math.log(1 + 4000 * ef / hop);
  on[f] = Math.max(0, ll - pl) * 2 + Math.max(0, lf - pf); pl = ll; pf = lf;
 }
 // take away the local average so a loud section does not outvote a quiet one
 const W = Math.round(fps * 0.6), o = new Float32Array(F); let run = 0;
 for (let f = 0; f < F; f++) {run += on[f]; if (f >= W) run -= on[f - W]; o[f] = Math.max(0, on[f] - run / Math.min(W, f + 1));}
 let mean = 0; for (let f = 0; f < F; f++) mean += o[f]; mean /= F; if (mean < 1e-6) return null;
 // tempo by autocorrelation, with a mild preference for a walking-to-running pace
 const lo = Math.floor(fps * 60 / 185), hi = Math.ceil(fps * 60 / 68), ac = lag => {let s = 0; for (let f = lag; f < F; f++) s += o[f] * o[f - lag]; return s / (F - lag);};
 let best = lo, bs = -1;
 for (let lag = lo; lag <= hi; lag++) {
  const bpm = 60 * fps / lag, prior = Math.exp(-0.5 * (Math.log2(bpm / 118) / 0.55) ** 2);
  const s = (ac(lag) + 0.5 * ac(lag * 2) + 0.25 * ac(lag * 4)) * prior; if (s > bs) {bs = s; best = lag;}
 }
 // exact period and phase with a comb
 const at = x => {const i = Math.floor(x); return i < 0 || i + 1 >= F ? 0 : o[i] + (o[i + 1] - o[i]) * (x - i);};
 const sm = new Float32Array(F); for (let f = 2; f < F - 2; f++) sm[f] = (o[f - 2] + 2 * o[f - 1] + 3 * o[f] + 2 * o[f + 1] + o[f + 2]) / 9;
 const atS = x => {const i = Math.floor(x); return i < 0 || i + 1 >= F ? 0 : sm[i] + (sm[i + 1] - sm[i]) * (x - i);};
 let P = best, ph = 0; bs = -1;
 for (let p = best * 0.965; p <= best * 1.035; p += best * 0.0005) for (let q = 0; q < p; q += p / 48) {
  let s = 0, c = 0; for (let x = q; x < F; x += p) {s += atS(x); c++;} s /= c; if (s > bs) {bs = s; P = p; ph = q;}
 }
 // walk the beats, each one pulled a little toward the strongest hit near where it was expected
 const beats = []; let x = ph;
 while (x < F) {
  beats.push(x / fps);
  const want = x + P; let bx = want, bv = -1;
  for (let d = -0.1 * P; d <= 0.1 * P; d += 0.5) {const v = atS(want + d) * Math.exp(-0.5 * (d / (0.06 * P)) ** 2); if (v > bv) {bv = v; bx = want + d;}}
  x = want + (bv > mean * 1.5 ? 0.35 * (bx - want) : 0);
 }
 if (beats.length < 8) return null;
 return {bpm: 60 * fps / P, beats, conf: bs / mean};
}
// where in the beat we are at song time t: a running count of beats, fractional. st remembers the last index.
export function beatAt(bt, t, st) {
 const b = bt.beats, n = b.length; let i = st.i || 0;
 if (t < b[0]) return (t - b[0]) / (b[1] - b[0]);
 if (i >= n - 1 || b[i] > t) i = 0;
 while (i < n - 2 && b[i + 1] <= t) i++;
 st.i = i; return i + (t - b[i]) / (b[i + 1] - b[i]);
}

/* ------------------------------------------------------------------ the body */
// A chalk stick figure, drawn flat (in x and y) under the bust. Everything is placed by hand each frame. A "spec" says where
// the hips, chest, hands and feet are; elbows and knees come from two-bone reach, so feet stay planted and hands stay gripped.
const SPINE = 0.20, ARM = 0.15, LEG = 0.17, STANCE = 0.10, FOOT = 0.055, THICK = 0.0105, HEAD = 0.26;   // HEAD: from the spine's top up to the middle of his face
const PI = Math.PI, TAU = 2 * PI, D2R = PI / 180;
const hash = i => {const v = Math.sin(i * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v);};
const jerk = (u, n) => {u = clamp(u); const x = u * n, i = Math.min(n - 1, Math.floor(x)); return (i + smooth((x - i) * 2.2)) / n;};   // n lurches, each with a hold

// A move fills a pose: hips (hx, hy), the two halves of the spine (l1, l2: degrees off upright), how far the bust lolls (roll),
// nod and turn of the head, hands measured from their own shoulder (x outward, y up), feet from where they stand.
const ZERO = () => ({hx: 0, hy: 0, l1: 0, l2: 0, roll: 0, nod: 0, turn: 0, spin: 0, zoom: 1, grin: 0, hunch: 1, floor: 0, limp: 0,
 lhx: 0.04, lhy: -0.28, rhx: 0.04, rhy: -0.28, lfx: 0, lfy: 0, rfx: 0, rfy: 0});
// b: beats; u: 0..1 through this move's eight beats. Slow things run on a four-beat cycle (s4); the beat itself only nudges (dip).
const MOVES = [
 function slink(b, u, p) {const f = PI * b / 2, s4 = Math.sin(f), dip = (0.5 + 0.5 * Math.cos(TAU * b)) ** 2;    // a wave climbing the body, head arriving last
  p.hx = 0.075 * s4; p.hy = -0.07 - 0.02 * dip; p.l1 = -22 * s4; p.l2 = 11 * Math.sin(f - 0.9); p.roll = 13 * Math.sin(f - 1.7); p.nod = -6 + 4 * dip; p.turn = 10 * Math.sin(f - 2.3); p.grin = 0.5;
  p.lhx = 0.17 + 0.07 * Math.sin(f); p.lhy = -0.06 + 0.13 * Math.sin(f - 1.3); p.rhx = 0.17 + 0.07 * Math.sin(f + 1.4); p.rhy = -0.06 + 0.13 * Math.sin(f + 0.1);},
 function grind(b, u, p) {const th = PI * b, slow = 0.5 - 0.5 * Math.cos(PI * b / 4);                             // hips draw circles; one hand behind the head, one sliding down
  p.hx = 0.06 * Math.cos(th); p.hy = -0.085 + 0.035 * Math.sin(th); p.l1 = -16 * Math.cos(th); p.l2 = 6 * Math.cos(th - 1); p.roll = 8 * Math.cos(th - 1.8); p.nod = -10; p.turn = 14 * Math.sin(PI * b / 4); p.grin = 0.8;
  p.rhx = -0.06; p.rhy = 0.20; p.lhx = -0.10; p.lhy = -0.06 - 0.2 * slow; p.lfx = p.rfx = 0.04;},
 function creep(b, u, p) {const s2 = Math.sin(PI * b), tr = 0.008 * Math.sin(b * 41);                             // he comes closer, head on one side, hands up and trembling
  p.zoom = 1 + 0.16 * Math.sin(PI * u) ** 2; p.hy = -0.05; p.hx = 0.012 * s2; p.l1 = 3 * s2; p.l2 = -3 * s2; p.roll = 21 + 2 * s2; p.nod = 4; p.grin = 1;
  p.lfy = 0.03 * Math.max(0, s2); p.rfy = 0.03 * Math.max(0, -s2); p.rhx = 0.07 + tr; p.rhy = -0.02 - tr; p.lhx = 0.07 - tr; p.lhy = -0.02 + tr;},
 function marionette(b, u, p) {const s4 = Math.sin(PI * b / 2), sq = Math.sign(s4) * smooth(Math.abs(s4) * 1.6);   // folds to one side and hangs there, arms loose
  p.hx = 0.085 * sq; p.hy = -0.04; p.l1 = -24 * sq; p.l2 = -20 * sq; p.roll = -34 * sq + 3 * Math.sin(2 * TAU * b); p.nod = 8; p.turn = -8 * sq; p.limp = 1; p.grin = 0.3;},
 function spider(b, u, p) {const s4 = Math.sin(PI * b / 2), dip = (0.5 + 0.5 * Math.cos(TAU * b)) ** 2;            // down on all fours, looking up at you
  p.hy = -0.22 + 0.03 * dip; p.hunch = 0.55; p.floor = 1; p.lfx = p.rfx = 0.09; p.hx = 0.02 * s4; p.roll = 6 * s4; p.turn = 28 * s4; p.nod = -14; p.grin = 1;},
 function sidle(b, u, p) {const s2 = Math.sin(PI * b), f = PI * b, dip = (0.5 + 0.5 * Math.cos(TAU * b)) ** 2;     // slides sideways while a wave runs through his arms
  p.hx = 0.10 * Math.sin(PI * b / 4); p.hy = -0.05 - 0.015 * dip; p.l1 = 6 * s2; p.l2 = -6 * s2; p.roll = 9 * Math.sin(f - 1.2); p.nod = 3; p.turn = 16 * Math.sin(PI * b / 4 + 1.2); p.grin = 0.6;
  p.lfy = 0.03 * Math.max(0, s2); p.rfy = 0.03 * Math.max(0, -s2); p.lhx = p.rhx = 0.25; p.lhy = 0.02 + 0.09 * Math.sin(f); p.rhy = 0.02 + 0.09 * Math.sin(f - 2.2);}
];
const PER = 8, SPIDER = 4;
function poseAt(b, out) {
 // now and then he sticks for half a beat and then catches up, like film with frames missing
 const bi = Math.floor(b), fr = b - bi, bw = hash(bi) < 0.17 ? bi + (fr < 0.5 ? 0 : (fr - 0.5) * 2) : b;
 const seg = Math.floor(b / PER), u = b / PER - seg, n = MOVES.length, A = ZERO(), B = ZERO();
 MOVES[((seg % n) + n) % n](bw, u, A);
 const mix = smooth((u * PER - (PER - 1)) / 1);                 // pour into the next move over the last beat
 if (mix > 0) {MOVES[(((seg + 1) % n) + n) % n](bw, 0, B); for (const k in A) out[k] = lerp(A[k], B[k], mix);} else Object.assign(out, A);
 if (hash(bi + 0.5) < 0.13) {const d = Math.exp(-fr * 3); out.roll += (hash(bi + 0.25) < 0.5 ? -26 : 26) * d; out.turn += (hash(bi + 0.75) - 0.5) * 30 * d;}   // a twitch of the head
 const w = ((b % 32) + 32) % 32; if (w >= 26) out.spin = 360 * smooth((w - 26) / 6);        // every so often the bust turns all the way round on its stick, slowly
 return out;
}
// two-bone reach in the plane: from root r toward target t; the joint goes to the side that is further out (side = -1 left, +1 right)
function reach(rx, ry, tx, ty, l1, l2, side, o) {
 let dx = tx - rx, dy = ty - ry, d = Math.hypot(dx, dy) || 1e-5; const max = (l1 + l2) * 0.998;
 if (d > max) {dx *= max / d; dy *= max / d; d = max;}
 const a = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), base = Math.atan2(dy, dx);
 const x1 = rx + l1 * Math.cos(base + a), x2 = rx + l1 * Math.cos(base - a), s = (x1 - x2) * side >= 0 ? 1 : -1;
 o.jx = rx + l1 * Math.cos(base + s * a); o.jy = ry + l1 * Math.sin(base + s * a); o.ex = rx + dx; o.ey = ry + dy; return o;
}
export const DANCE_FIT = {h: 1.10, w: 0.94};                 // room the whole figure needs, in the bust's own units
const SPEC = () => ({hx: 0, hy: 0, mx: 0, my: 0, cx: 0, cy: 0, roll: 0, nod: 0, turn: 0, spin: 0, sc: 1, zoom: 1, grin: 0, lhx: 0, lhy: 0, rhx: 0, rhy: 0, lfx: 0, lfy: 0, rfx: 0, rfy: 0, gA: 1, gL: 1, gS: 1, limp: 0, shade: 1, thick: 1});
export const mixSpec = (a, b, t, out = SPEC()) => {for (const k in a) out[k] = lerp(a[k], b[k], t); return out;};

export function makeDancer(THREE) {
 const mat = new THREE.MeshBasicMaterial({color: 0xefe6d2, toneMapped: false});
 const group = new THREE.Group(); group.visible = false;
 const cyl = new THREE.CylinderGeometry(1, 1, 1, 10, 1), ball = new THREE.SphereGeometry(1, 14, 10);
 const seg = () => {const m = new THREE.Mesh(cyl, mat); group.add(m); return m;}, dot = () => {const m = new THREE.Mesh(ball, mat); group.add(m); return m;};
 const S = {sp1: seg(), sp2: seg(), la1: seg(), la2: seg(), ra1: seg(), ra2: seg(), ll1: seg(), ll2: seg(), rl1: seg(), rl2: seg(), lf: seg(), rf: seg()};
 const J = {hip: dot(), mid: dot(), le: dot(), re: dot(), lk: dot(), rk: dot(), la: dot(), ra: dot(), lh: dot(), rh: dot(), ls: dot(), rs: dot(), lt: dot(), rt: dot()};
 const fit = {ya: -0.285, zb: -0.075, sw: 0.14}, P = ZERO(), o = {}, res = {px: 0, py: 0, rz: 0, sc: 1, nod: 0, turn: 0, spin: 0, grin: 0};
 const lag = {lx: 0, ly: 0, rx: 0, ry: 0, on: false};
 let zm = 1, gx = 0, gy = 0, th = THICK;
 const X = x => gx + (x - gx) * zm, Y = y => gy + (y - gy) * zm;                       // "closer" is the whole figure grown from the floor up
 const put = (m, ax, ay, bx, by, w = 1) => {ax = X(ax); ay = Y(ay); bx = X(bx); by = Y(by); const len = Math.hypot(bx - ax, by - ay) || 1e-5; m.visible = w > 0.01; m.position.set((ax + bx) / 2, (ay + by) / 2, 0); m.rotation.z = Math.atan2(ax - bx, by - ay); m.scale.set(th * zm, len, th * zm);};
 const at = (m, x, y, r, w = 1) => {m.visible = w > 0.01; m.position.set(X(x), Y(y), 0); m.scale.setScalar(r * zm * Math.min(1, w * 3));};
 const ground = () => fit.ya - SPINE - 2 * LEG * 0.93;
 const shoulder = (s, side, q) => {const cb = Math.cos(s.roll), sb = Math.sin(s.roll), w = side * fit.sw * s.sc, h = 0.03 * s.sc; q.x = s.cx + w * cb + h * sb; q.y = s.cy - w * sb + h * cb; return q;};
 const q = {x: 0, y: 0};
 return {
  group, fit, ground, shoulder,
  // where a move puts him at beat b. amp: how big (0..1.2).
  pose(b, amp, s = SPEC()) {
   if (!this._fixed) poseAt(b, P); const a = amp, g0 = ground(), sp = SPINE * lerp(1, P.hunch, Math.min(1, a)) / 2;
   s.hx = P.hx * a; s.hy = fit.ya - SPINE + P.hy * a;
   s.mx = s.hx + sp * Math.sin(P.l1 * a * D2R); s.my = s.hy + sp * Math.cos(P.l1 * a * D2R); s.cx = s.mx + sp * Math.sin(P.l2 * a * D2R); s.cy = s.my + sp * Math.cos(P.l2 * a * D2R);
   s.roll = P.roll * a * D2R; s.nod = P.nod * a; s.turn = P.turn * a; s.spin = P.spin; s.sc = 1; s.zoom = lerp(1, P.zoom, Math.min(1, a)); s.grin = P.grin * Math.min(1, a); s.gA = s.gL = s.gS = 1; s.limp = P.limp * Math.min(1, a); s.shade = 1; s.thick = 1;
   const rest = 1 - Math.min(1, a), fl = P.floor * Math.min(1, a);
   for (const side of [-1, 1]) {
    const L = side < 0; shoulder(s, side, q);
    let hx = q.x + side * lerp(L ? P.lhx : P.rhx, 0.04, rest), hy = q.y + lerp(L ? P.lhy : P.rhy, -0.28, rest);
    hx = lerp(hx, side * 0.27, fl); hy = lerp(hy, g0 + 0.012, fl);                                              // hands on the floor
    if (L) {s.lhx = hx; s.lhy = hy; s.lfx = -(STANCE + P.lfx * a); s.lfy = g0 + P.lfy * a;} else {s.rhx = hx; s.rhy = hy; s.rfx = STANCE + P.rfx * a; s.rfy = g0 + P.rfy * a;}
   }
   return s;
  },
  // put the body where the spec says, and report where the bust has to go. dt feeds the slack in loose arms.
  draw(s, dt) {
   zm = s.zoom; gx = 0; gy = ground(); th = THICK * s.thick; mat.color.setRGB(0.94 * s.shade, 0.90 * s.shade, 0.82 * s.shade);
   group.position.z = fit.zb;
   put(S.sp1, s.hx, s.hy, s.mx, s.my, s.gS); put(S.sp2, s.mx, s.my, s.cx, s.cy, s.gS); at(J.hip, s.hx, s.hy, th * 1.25, s.gS); at(J.mid, s.mx, s.my, th, s.gS);
   const arm = ARM * Math.max(0.02, s.gA), leg = LEG * Math.max(0.02, s.gL), k = 1 - Math.exp(-dt / 0.28);
   for (const side of [-1, 1]) {
    const L = side < 0; shoulder(s, side, q);
    let tx = L ? s.lhx : s.rhx, ty = L ? s.lhy : s.rhy;
    // a loose arm hangs from the shoulder and arrives late
    const dx = q.x + side * 0.02, dy = q.y - 2 * arm * 0.97; if (!lag.on) {lag.lx = lag.rx = dx; lag.ly = lag.ry = dy;}
    if (L) {lag.lx += (dx - lag.lx) * k; lag.ly += (dy - lag.ly) * k; tx = lerp(tx, lag.lx, s.limp); ty = lerp(ty, lag.ly, s.limp);} else {lag.rx += (dx - lag.rx) * k; lag.ry += (dy - lag.ry) * k; tx = lerp(tx, lag.rx, s.limp); ty = lerp(ty, lag.ry, s.limp);}
    reach(q.x, q.y, tx, ty, arm, arm, side, o);
    put(L ? S.la1 : S.ra1, q.x, q.y, o.jx, o.jy, s.gA); put(L ? S.la2 : S.ra2, o.jx, o.jy, o.ex, o.ey, s.gA);
    at(L ? J.ls : J.rs, q.x, q.y, th, s.gA); at(L ? J.le : J.re, o.jx, o.jy, th, s.gA); at(L ? J.lh : J.rh, o.ex, o.ey, th * 2.1, s.gA);
    reach(s.hx, s.hy, L ? s.lfx : s.rfx, L ? s.lfy : s.rfy, leg, leg, side, o);
    put(L ? S.ll1 : S.rl1, s.hx, s.hy, o.jx, o.jy, s.gL); put(L ? S.ll2 : S.rl2, o.jx, o.jy, o.ex, o.ey, s.gL);
    at(L ? J.lk : J.rk, o.jx, o.jy, th, s.gL); at(L ? J.la : J.ra, o.ex, o.ey, th, s.gL);
    put(L ? S.lf : S.rf, o.ex, o.ey, o.ex + side * FOOT * s.gL, o.ey, s.gL); at(L ? J.lt : J.rt, o.ex + side * FOOT * s.gL, o.ey, th, s.gL);
   }
   lag.on = true;
   res.cx = X(s.cx); res.cy = Y(s.cy); res.sb = Math.sin(s.roll); res.cb = Math.cos(s.roll); res.rz = -s.roll; res.sc = s.sc * zm; res.nod = s.nod; res.turn = s.turn; res.spin = s.spin; res.grin = s.grin;
   return res;
  },
  reset() {lag.on = false;},
  // on all fours, where he lands and where the dance starts from
  crouch(s = SPEC()) {const keep = Object.assign({}, P); const z = ZERO(); MOVES[SPIDER](0.5, 0, z); Object.assign(P, z); this._fixed = true; const r = this.pose(0, 1, s); this._fixed = false; Object.assign(P, keep); return r;},
  // standing in the frame, body tucked away: where he starts and where he is put back
  rest(s = SPEC()) {s.hx = s.mx = s.cx = 0; s.hy = s.my = s.cy = fit.ya; s.lhx = s.rhx = s.lfx = s.rfx = 0; s.lhy = s.rhy = s.lfy = s.rfy = fit.ya; s.gA = s.gL = s.gS = 0; return s;},
  // The way out. He is not let out; he gets out. t: seconds since the song began. hole: the frame's opening where it now sits
  // {x, y, r} in the same units as the body. Returns the spec, how lit he is, and how far the camera and frame have let go (0..1).
  crawl(t, hole, landed, s = SPEC()) {
   const H = (u, v, q2) => {q2.x = hole.x + u * hole.r; q2.y = hole.y + v * hole.r; return q2;}, gL = {x: 0, y: 0}, gR = {x: 0, y: 0}, hc = {x: 0, y: 0};
   H(-0.76, -0.80, gL); H(0.76, -0.80, gR);                                       // where his hands take hold of the rim
   let sc, roll, light = 1, hl = 0, hr = 0, tremble = 0;
   if (t < CRAWL.dark) {const e = smooth(t / CRAWL.dark); sc = 1 - 0.2 * e; roll = 0; light = 1 - e; hc.x = 0; hc.y = fit.ya + HEAD * sc - 0.05 * e; s.gA = 0;}       // the light in the niche goes out
   else if (t < CRAWL.reach) {const u = (t - CRAWL.dark) / (CRAWL.reach - CRAWL.dark), uj = jerk(u, 3);                                                            // something comes up out of the dark, a lurch at a time
    sc = lerp(0.15, 0.5, uj ** 1.3); roll = 15 * D2R * Math.sin(PI * uj * 3); light = 0.8 * smooth(u * 1.5); H(0.16 * Math.sin(PI * uj * 3) * (1 - 0.3 * uj), -0.02 - 0.12 * uj, hc);
    hl = smooth((u - 0.12) / 0.25); hr = smooth((u - 0.48) / 0.25); s.gA = 1;}
   else if (t < CRAWL.haul) {const u = (t - CRAWL.reach) / (CRAWL.haul - CRAWL.reach); sc = 0.5; roll = lerp(0, -23, smooth(u)) * D2R; light = lerp(0.8, 1, u); H(0, -0.14, hc); hl = hr = 1; tremble = 1; s.gA = 1;}   // both hands on the rim. He looks at you
   else {const u = clamp((t - CRAWL.haul) / (CRAWL.out - CRAWL.haul)), uj = jerk(u, 2); sc = lerp(0.5, 0.92, uj); roll = lerp(-23, 12, uj) * D2R; H(0.05 * uj, lerp(-0.14, -0.62, uj), hc); hl = hr = 1; s.gA = 1;}         // and pulls himself through, face first
   if (tremble) hc.x += 0.012 * hole.r * Math.sin(t * 43);
   s.sc = sc; s.roll = roll; s.nod = t < CRAWL.reach ? 0 : -8; s.turn = 0; s.spin = 0; s.zoom = 1; s.grin = t < CRAWL.reach ? 0 : 1; s.limp = 0; s.shade = light; s.thick = 0.55; s.gS = s.gL = 0;
   s.cx = hc.x - Math.sin(roll) * HEAD * sc; s.cy = hc.y - Math.cos(roll) * HEAD * sc;                 // the spine's top, from where his face is
   s.hx = s.mx = hole.x; s.hy = s.my = hole.y + 0.1 * hole.r; s.lfx = hole.x - 0.15 * hole.r; s.rfx = hole.x + 0.15 * hole.r; s.lfy = s.rfy = hole.y + 0.3 * hole.r;   // the rest of him is still inside
   for (const side of [-1, 1]) {const L = side < 0, g = L ? gL : gR, w = L ? hl : hr; shoulder(s, side, q); const rx = q.x + side * 0.02, ry = q.y - 0.05 * sc;
    if (L) {s.lhx = lerp(rx, g.x, w); s.lhy = lerp(ry, g.y, w);} else {s.rhx = lerp(rx, g.x, w); s.rhy = lerp(ry, g.y, w);}}
   s.light = light;
   if (t >= CRAWL.out) {                                                             // over the edge: legs unfold out of the hole behind him and he lands on all fours
    const u = clamp((t - CRAWL.out) / (CRAWL.land - CRAWL.out)), e = smooth(u), from = Object.assign({}, s); delete from.light; mixSpec(from, landed, e, s);
    s.gS = s.gL = smooth(u / 0.6); s.gA = 1; s.cy -= 0.04 * Math.sin(PI * u); s.light = 1; s.shade = 1; s.grin = 1;
   }
   return s;
  }
 };
}
// the timetable of the escape, in seconds
export const CRAWL = {dark: 0.32, reach: 1.3, haul: 1.65, out: 2.35, land: 3.15, rise: 4.4, letGo: 2.1};
