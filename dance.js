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
// A chalk stick figure, drawn flat (in x and y) under the bust. Everything is placed by hand each frame: hips and chest by the
// move, hands and feet by where the move wants them, elbows and knees by two-bone reach so the feet stay planted when he bounces.
const SPINE = 0.20, ARM = 0.15, LEG = 0.17, STANCE = 0.10, FOOT = 0.055, THICK = 0.0105;
const PI = Math.PI, TAU = 2 * PI, D2R = PI / 180;
const ZERO = () => ({hx: 0, hy: 0, lean: 0, bl: 0, nod: 0, turn: 0, lhx: 0.05, lhy: -0.27, rhx: 0.05, rhy: -0.27, lfx: 0, lfy: 0, rfx: 0, rfy: 0, spin: 0});
// The moves. b is the beat count; each fills a pose. Hands are measured from their own shoulder, x outward and y up;
// feet from where they stand, x outward and y off the floor. c1 is 1 on every beat, c2 swings +1, -1 on alternate beats.
const MOVES = [
 function pump(b, p, c1, c2, dip) {p.hx = 0.02 * c2; p.hy = -0.045 * dip; p.lean = 3 * c2; p.bl = 4 * c2; p.nod = 9 * dip; p.rhx = 0.07; p.rhy = 0.22 + 0.09 * dip; p.lhx = 0.07 + 0.01 * c2; p.lhy = -0.17;},
 function wave(b, p, c1, c2, dip) {p.hx = -0.05 * c2; p.hy = -0.03 * dip; p.lean = 7 * c2; p.bl = 6 * c2; p.nod = 4 * dip; p.turn = 8 * c2; p.rhx = 0.08 + 0.13 * c2; p.lhx = 0.08 - 0.13 * c2; p.rhy = p.lhy = 0.26 + 0.02 * dip;},
 function stepTouch(b, p, c1, c2, dip) {const s = Math.sin(PI * b); p.hx = 0.06 * c2; p.hy = -0.03 * dip; p.lean = -3 * c2; p.bl = 5 * c2; p.nod = 6 * dip; p.turn = 10 * c2; p.lfx = -0.05 * Math.max(0, c2); p.rfx = -0.05 * Math.max(0, -c2); p.lfy = 0.035 * Math.max(0, s); p.rfy = 0.035 * Math.max(0, -s); p.rhx = p.lhx = 0.10; p.rhy = -0.08 + 0.07 * c2; p.lhy = -0.08 - 0.07 * c2;},
 function airGuitar(b, p, c1, c2, dip) {const st = Math.sin(2 * TAU * b); p.hy = -0.02 - 0.05 * dip; p.lean = -5; p.bl = -7 + 3 * c1; p.nod = 20 * dip; p.turn = -12; p.lfx = p.rfx = 0.06; p.lhx = 0.24; p.lhy = 0.06 + 0.015 * st; p.rhx = -0.10; p.rhy = -0.16 + 0.07 * st;},
 function monkey(b, p, c1, c2, dip) {p.hx = 0.03 * Math.sin(TAU * b); p.hy = -0.04 * dip; p.lean = 4 * c2; p.bl = -6 * c2; p.nod = 8 * dip; p.turn = 14 * c2; p.rhx = p.lhx = 0.12; p.rhy = 0.02 + 0.16 * c2; p.lhy = 0.02 - 0.16 * c2;},
 function headbang(b, p, c1, c2, dip) {p.hy = -0.06 * dip; p.bl = 2 * c2; p.nod = 26 * dip - 4; p.lfx = p.rfx = 0.04; p.rhx = p.lhx = 0.17; p.rhy = p.lhy = 0.20 + 0.03 * dip;}
];
const PER = 8;                                              // beats per move; every sixteenth beat ends in a spin
function poseAt(b, out) {
 const c1 = Math.cos(TAU * b), c2 = Math.cos(PI * b), dip = 0.5 + 0.5 * c1, seg = Math.floor(b / PER), u = b / PER - seg, n = MOVES.length;
 const A = ZERO(), B = ZERO(); MOVES[((seg % n) + n) % n](b, A, c1, c2, dip);
 const mix = smooth((u * PER - (PER - 0.5)) / 0.5);            // slide into the next move over the last half beat
 if (mix > 0) {MOVES[(((seg + 1) % n) + n) % n](b, B, c1, c2, dip); for (const k in A) out[k] = lerp(A[k], B[k], mix);} else Object.assign(out, A);
 const w = ((b % 16) + 16) % 16;
 if (w >= 14) {const s = (w - 14) / 2, f = smooth(s * 4) * smooth((1 - s) * 4);   // the spin: arms out, one full turn, a small hop
  out.spin = 360 * smooth(s); out.hx *= 1 - f; out.lean *= 1 - f; out.bl *= 1 - f; out.turn *= 1 - f;
  out.rhx = lerp(out.rhx, 0.27, f); out.lhx = lerp(out.lhx, 0.27, f); out.rhy = lerp(out.rhy, 0.03, f); out.lhy = lerp(out.lhy, 0.03, f); out.hy += 0.04 * Math.sin(PI * s) * f;}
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

export function makeDancer(THREE) {
 const mat = new THREE.MeshBasicMaterial({color: 0xefe6d2, toneMapped: false});
 const group = new THREE.Group(); group.visible = false;
 const cyl = new THREE.CylinderGeometry(1, 1, 1, 10, 1), ball = new THREE.SphereGeometry(1, 14, 10);
 const seg = () => {const m = new THREE.Mesh(cyl, mat); group.add(m); return m;}, dot = () => {const m = new THREE.Mesh(ball, mat); group.add(m); return m;};
 const S = {spine: seg(), la1: seg(), la2: seg(), ra1: seg(), ra2: seg(), ll1: seg(), ll2: seg(), rl1: seg(), rl2: seg(), lf: seg(), rf: seg()};
 const J = {hip: dot(), le: dot(), re: dot(), lk: dot(), rk: dot(), la: dot(), ra: dot(), lh: dot(), rh: dot(), ls: dot(), rs: dot(), lt: dot(), rt: dot()};
 let grow = 1;
 const put = (m, ax, ay, bx, by) => {const len = Math.hypot(bx - ax, by - ay) || 1e-5; m.position.set((ax + bx) / 2, (ay + by) / 2, 0); m.rotation.z = Math.atan2(ax - bx, by - ay); m.scale.set(THICK * grow, len, THICK * grow);};
 const at = (m, x, y, r) => {m.position.set(x, y, 0); m.scale.setScalar(r * grow);};
 const fit = {ya: -0.285, zb: -0.075, sw: 0.14}, P = ZERO(), o = {}, res = {px: 0, py: 0, rz: 0, nod: 0, turn: 0, spin: 0, ground: 0};
 return {
  group, fit,
  // b: beat count; amp: how big the moves are (0..1.2); g: how far the body has grown out of the bust (0..1, may overshoot)
  update(b, amp, g) {
   grow = Math.min(1, Math.max(0.001, g)); poseAt(b, P);
   const spine = SPINE * g, arm = ARM * g, leg = LEG * g, a = amp;
   const hipY0 = fit.ya - spine, ground = hipY0 - 2 * leg * 0.93, hx = P.hx * a, hy = hipY0 + P.hy * a;
   const th = (P.lean * a) * D2R, cx = hx + spine * Math.sin(th), cy = hy + spine * Math.cos(th);            // chest: top of the spine
   const tb = ((P.lean + P.bl) * a) * D2R, cb = Math.cos(tb), sb = Math.sin(tb);                              // the bust leans a little further than the spine
   res.rz = -tb; res.nod = P.nod * a; res.turn = P.turn * a; res.spin = P.spin; res.ground = ground; res.cx = cx; res.cy = cy; res.sb = sb; res.cb = cb;
   group.position.z = fit.zb; group.rotation.y = P.spin * D2R;
   put(S.spine, hx, hy, cx, cy); at(J.hip, hx, hy, THICK * 1.25);
   for (const side of [-1, 1]) {
    const L = side < 0, sx = cx + (side * fit.sw) * cb + 0.03 * sb, sy = cy - (side * fit.sw) * sb + 0.03 * cb;   // shoulder, riding on the bust
    const hxo = L ? P.lhx : P.rhx, hyo = L ? P.lhy : P.rhy, rest = 1 - Math.min(1, a);                      // when calm the arms just hang
    reach(sx, sy, sx + side * lerp(hxo, 0.05, rest) * g, sy + lerp(hyo, -0.27, rest) * g, arm, arm, side, o);
    put(L ? S.la1 : S.ra1, sx, sy, o.jx, o.jy); put(L ? S.la2 : S.ra2, o.jx, o.jy, o.ex, o.ey);
    at(L ? J.ls : J.rs, sx, sy, THICK); at(L ? J.le : J.re, o.jx, o.jy, THICK); at(L ? J.lh : J.rh, o.ex, o.ey, THICK * 2.1);
    const fx = side * (STANCE + (L ? P.lfx : P.rfx) * a) * g, fy = ground + (L ? P.lfy : P.rfy) * a * g;
    reach(hx, hy, fx, fy, leg, leg, side, o);
    put(L ? S.ll1 : S.rl1, hx, hy, o.jx, o.jy); put(L ? S.ll2 : S.rl2, o.jx, o.jy, o.ex, o.ey);
    at(L ? J.lk : J.rk, o.jx, o.jy, THICK); at(L ? J.la : J.ra, o.ex, o.ey, THICK);
    put(L ? S.lf : S.rf, o.ex, o.ey, o.ex + side * FOOT * g, o.ey); at(L ? J.lt : J.rt, o.ex + side * FOOT * g, o.ey, THICK);
   }
   return res;
  }
 };
}
