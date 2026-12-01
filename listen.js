// Lip-sync from live sound, for Rightmare's Listen mode.
// Each frame of audio is reduced to the same two numbers SAM hands over for free: the first formant (how far the jaw
// is open) and the second (where the lips are). They are read off a linear-prediction fit of the spectrum.

const P = 12, N = 512;                                   // prediction order; samples per frame after slowing to about 11 kHz
const x = new Float32Array(N), y = new Float32Array(N), r = new Float64Array(P + 1), a = new Float64Array(P + 1), tmp = new Float64Array(P + 1);
const HAM = Float32Array.from({length: N}, (_, i) => 0.54 - 0.46 * Math.cos(2 * Math.PI * i / (N - 1)));
const RISE = 0.006, DUCK = 0.85;                          // how fast the loudness floor creeps up per frame; how much of it is taken away
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

export function newState() {return {f1: 500, f2: 1500, level: 0, peak: 0.02, floor: 0, onset: false, open: 0, wide: 0, round: 0, press: 0, hiss: 0};}

// td: the newest block of samples (any length of at least 4 * N); side: the same block of the stereo "side" signal, or null.
// Updates st.open / wide / round (0..1) and st.level, st.onset.
export function analyse(td, sr, st, side = null) {
 const D = Math.max(1, Math.round(sr / 11025)), n = Math.min(N, (td.length / D) | 0), off = td.length - n * D, fs = sr / D;
 let e = 0, zc = 0, prev = 0;
 for (let i = 0; i < n; i++) {let s = 0; for (let k = 0; k < D; k++) s += td[off + i * D + k]; s /= D; x[i] = s; e += s * s; if (i && (s > 0) !== (prev > 0)) zc++; prev = s;}
 const rms = Math.sqrt(e / n);
 // a voice in a stereo mix sits in the middle, so sound that is as strong at the sides as in the middle is probably the band
 let pres = 1;
 if (side) {let es = 0, em = 0; for (let i = off; i < td.length; i += 2) {es += side[i] * side[i]; em += td[i] * td[i];} pres = clamp((Math.sqrt(em) - Math.sqrt(es)) / (Math.sqrt(em) + 1e-7) * 1.6);}
 st.peak = Math.max(st.peak * 0.9993, rms, 0.008);
 // In a full mix the band never stops, so loudness alone would hold his mouth open. Keep a floor that drops at once to any quiet
 // moment and creeps up over a few seconds, and count only what rises above it: syllables, not the bed they sit on.
 st.floor = rms < st.floor ? rms : st.floor + (rms - st.floor) * RISE;
 const base = st.floor * DUCK, lv = clamp((rms - base) / (st.peak - base + 1e-6) * 1.3) * pres;
 st.onset = lv > 0.3 && st.level < 0.16;
 st.level += (lv - st.level) * (lv > st.level ? 0.6 : 0.22);
 st.open = st.wide = st.round = st.press = 0; st.hiss = 0;
 if (st.level < 0.07 || n < N) return st;
 if (zc / n > 0.36) {st.hiss = 1; st.wide = 0.5 * st.level; st.open = 0.08; return st;}        // s, sh, f: teeth together
 // linear prediction: pre-emphasis, window, autocorrelation, Levinson-Durbin
 y[0] = x[0] * HAM[0]; for (let i = 1; i < n; i++) y[i] = (x[i] - 0.95 * x[i - 1]) * HAM[i];
 for (let k = 0; k <= P; k++) {let s = 0; for (let i = k; i < n; i++) s += y[i] * y[i - k]; r[k] = s;}
 if (r[0] < 1e-12) return st;
 a.fill(0); a[0] = 1; let err = r[0] * 1.0001;
 for (let i = 1; i <= P; i++) {
  let acc = r[i]; for (let j = 1; j < i; j++) acc += a[j] * r[i - j];
  const k = -acc / err; for (let j = 1; j < i; j++) tmp[j] = a[j] + k * a[i - j]; for (let j = 1; j < i; j++) a[j] = tmp[j]; a[i] = k; err *= 1 - k * k; if (err <= 0) break;
 }
 // peaks of the fitted envelope are the formants
 let F1 = 0, F2 = 0, p2 = 0, p1 = 0, f = 160;
 const env = fr => {const w = 2 * Math.PI * fr / fs; let re = 0, im = 0; for (let k = 0; k <= P; k++) {re += a[k] * Math.cos(w * k); im -= a[k] * Math.sin(w * k);} return 1 / (re * re + im * im);};
 p2 = env(f - 40); p1 = env(f);
 for (f = 200; f <= 3400; f += 40) {
  const p0 = env(f);
  if (p1 > p2 && p1 >= p0) {const pk = f - 40; if (!F1 && pk >= 240 && pk <= 1000) F1 = pk; else if (F1 && !F2 && pk >= F1 + 240 && pk <= 3000) {F2 = pk; break;}}
  p2 = p1; p1 = p0;
 }
 if (F1) st.f1 += (F1 - st.f1) * 0.5; if (F2) st.f2 += (F2 - st.f2) * 0.5;
 const open = clamp((st.f1 - 320) / 430), drive = clamp(0.15 + 1.1 * st.level, 0, 1.1);
 st.open = open * drive * 0.9 + 0.1 * st.level;
 st.wide = clamp((st.f2 - 1500) / 800) * (1 - 0.5 * open) * (0.4 + 0.6 * st.level);
 st.round = clamp((1250 - st.f2) / 450) * clamp((650 - st.f1) / 200) * (1 - 0.3 * open) * Math.sqrt(st.level);
 return st;
}
