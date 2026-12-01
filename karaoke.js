// Horror karaoke for Rightmare: read an UltraStar song, lay its syllables out in time, and have SAM sing it.
// UltraStar .txt is the karaoke format of UltraStar Deluxe, Vocaluxe and Performous: one line per note,
//   ": startBeat length pitch text"   (pitch 0 is middle C; a beat is a quarter of the #BPM beat; "-" ends a lyric line)

const num = s => parseFloat(String(s).replace(',', '.'));

export function parseUltraStar(text) {
 const head = {}, notes = []; let rel = 0, player = 1, br = false, relative = false;
 for (const raw of text.replace(/^﻿/, '').split(/\r?\n/)) {
  const line = raw.replace(/\s+$/, m => (m.includes(' ') ? ' ' : ''));        // keep one trailing space: it can mark the end of a word
  let m;
  if ((m = /^#([A-Za-z0-9_]+):(.*)$/.exec(raw))) {head[m[1].toUpperCase()] = m[2].trim(); if (m[1].toUpperCase() === 'RELATIVE') relative = /yes/i.test(m[2]); continue;}
  if (/^E\s*$/.test(raw)) break;
  if ((m = /^P\s*(\d)/.exec(raw))) {player = +m[1]; rel = 0; continue;}
  if (player > 1) continue;                                                    // duets: the first voice only
  if ((m = /^-\s*(-?\d+)(?:\s+(-?\d+))?/.exec(raw))) {br = true; if (relative) rel += +(m[2] ?? m[1]); continue;}
  if ((m = /^([:*FRG])\s*(-?\d+)\s+(\d+)\s+(-?\d+)(?: (.*))?$/.exec(line))) {
   notes.push({type: m[1], beat: +m[2] + rel, len: +m[3], pitch: +m[4], text: m[5] ?? '', br}); br = false;
  }
 }
 const bpm = num(head.BPM), gap = num(head.GAP || 0) / 1000;
 if (!(bpm > 0) || !notes.length) throw new Error('That does not look like an UltraStar song file.');
 const spb = 60 / (bpm * 4);
 notes.sort((a, b) => a.beat - b.beat);
 for (const n of notes) {n.t = gap + n.beat * spb; n.d = Math.max(0.04, n.len * spb); n.rap = n.type === 'R' || n.type === 'G';}
 return {title: head.TITLE || 'Untitled', artist: head.ARTIST || '', audioName: head.AUDIO || head.MP3 || '', bpm, gap, notes};
}

const VOWEL = /[aeiouyäöüàáâãåæçèéêëìíîïòóôõøùúûœ]/i;
// Lay the lyric out as one string with a start and end time for every character. Sung words sit on their vowel:
// consonants get a few hundredths of a second at each end of the note and the vowel holds the rest.
export function layoutSong(song, tOff = 0) {
 let str = ''; const N = song.notes, t0 = [], t1 = [], pitchOf = [];
 const ps = N.filter(n => !n.rap).map(n => n.pitch).sort((a, b) => a - b), mid = ps.length ? ps[ps.length >> 1] : 0, half = Math.max(3, ps.length ? (ps[ps.length - 1] - ps[0]) / 2 : 3);
 let prev = null;
 for (const n of N) {
  let txt = n.text.replace(/~/g, '');
  if (n.br && str) {str = str.replace(/\s+$/, '') + '\n'; txt = txt.replace(/^\s+/, '');}
  n.mel = !txt.trim() && !!prev;                                              // a "~" note: the previous syllable carried to a new pitch
  if (n.mel) {prev.end = n.t + n.d; prev.chain.push(n); n.a = n.b = str.length; continue;}
  n.a = str.length; str += txt; n.b = str.length; n.end = n.t + n.d; n.chain = []; prev = n;
 }
 for (let i = 0; i < str.length; i++) {t0.push(0); t1.push(0); pitchOf.push(0);}
 let cursor = 0;
 for (const n of N) {
  if (n.mel) continue;
  const start = n.t - tOff, D = n.end - n.t, idx = []; for (let i = n.a; i < n.b; i++) if (/\S/.test(str[i])) idx.push(i);
  for (let i = n.a; i < n.b; i++) {t0[i] = t1[i] = start; pitchOf[i] = Math.max(-1, Math.min(1, (n.pitch - mid) / half));}
  let v0 = idx.findIndex(i => VOWEL.test(str[i])), v1 = v0; if (v0 >= 0) while (v1 < idx.length && VOWEL.test(str[idx[v1]])) v1++;
  const nCons = v0 < 0 ? 0 : idx.length - (v1 - v0), c = v0 < 0 ? D / Math.max(1, idx.length) : Math.min(0.07, 0.4 * D / Math.max(1, nCons)), vd = v0 < 0 ? 0 : (D - c * nCons) / (v1 - v0);
  let t = start;
  idx.forEach((i, k) => {const d = v0 >= 0 && k >= v0 && k < v1 ? vd : c; t0[i] = t; t += d; t1[i] = t;});
  for (let i = n.a; i < n.b; i++) if (!/\S/.test(str[i])) {t0[i] = t1[i] = i < (idx[0] ?? n.b) ? start : t;}
  cursor = t;
 }
 for (let i = 0; i < str.length; i++) if (str[i] === '\n') {t0[i] = t1[i] = i ? t1[i - 1] : 0;}
 const lines = []; let a = 0; for (let i = 0; i <= str.length; i++) if (i === str.length || str[i] === '\n') {if (i > a) lines.push([a, i]); a = i + 1;}
 const words = []; for (const m of str.matchAll(/\S+/g)) words.push({a: m.index, b: m.index + m[0].length, notes: []});
 let w = 0; for (const n of N) {if (n.mel) continue; let f = n.a; while (f < n.b && !/\S/.test(str[f])) f++; while (w < words.length - 1 && f >= words[w].b) w++; if (words[w]) words[w].notes.push(n);}
 return {str, t0, t1, pitchOf, lines, words, end: cursor};
}

/* ------------------------------------------------------------------ SAM sings */
const TWO = ['IY', 'IH', 'EH', 'AE', 'AA', 'AH', 'AO', 'OH', 'UH', 'UX', 'ER', 'AX', 'IX', 'EY', 'AY', 'OY', 'AW', 'OW', 'UW', 'UL', 'UM', 'UN', 'WH', 'NX', 'ZH', 'DH', 'SH', 'TH', 'CH', '/H', 'YX', 'WX', 'RX', 'LX', '/X', 'DX'];
const NUCLEI = new Set(TWO.slice(0, 22));
const HOLD = {EY: 'EH', AY: 'AA', OY: 'AO', AW: 'AA', OW: 'OH', UW: 'UX', UL: 'AX', UM: 'AX', UN: 'AX'};   // what to sustain before a gliding vowel
function tokens(ph) {
 const out = []; ph = ph.replace(/[0-9\s]/g, '');
 for (let i = 0; i < ph.length;) {const two = ph.slice(i, i + 2); if (TWO.includes(two)) {out.push(two); i += 2;} else {if (/[A-Z]/.test(ph[i])) out.push(ph[i]); i++;}}
 return out;
}
// split a word's phonemes into one group per sung note
function syllables(tok, n) {
 const groups = []; let onset = [];
 const nuc = tok.map((t, i) => (NUCLEI.has(t) ? i : -1)).filter(i => i >= 0);
 if (!nuc.length) return Array.from({length: n}, (_, k) => (k ? {onset: [], v: 'AX', coda: []} : {onset: tok, v: null, coda: []}));
 onset = tok.slice(0, nuc[0]);
 nuc.forEach((ni, k) => {
  const next = nuc[k + 1], between = tok.slice(ni + 1, next ?? tok.length);
  if (next == null) {groups.push({onset, v: tok[ni], coda: between}); return;}
  const keep = between.length >= 2 ? between.length - 1 : 0;
  groups.push({onset, v: tok[ni], coda: between.slice(0, keep)}); onset = between.slice(keep);
 });
 while (groups.length > n && groups.length > 1) {const g = groups.pop(), p = groups[groups.length - 1]; p.coda = [...p.coda, ...g.onset, g.v, ...g.coda];}   // more vowels than notes
 while (groups.length < n) {const p = groups[groups.length - 1]; groups.push({onset: [], v: p.v, coda: p.coda}); p.coda = [];}                                 // more notes than vowels
 return groups;
}

export function samSing(SamJs, song, voice = {}, opts = {}) {
 const SR = 22050, K = 6810, lead = 0.45, N = song.notes, tOff = N[0].t - lead, lay = layoutSong(song, tOff);
 const mouth = voice.mouth || 128, throat = voice.throat || 128;
 // SAM's pitch is a whole-number period, so he is only in tune low down: move the song by octaves until its top note is at or under G3
 const top = Math.max(...N.filter(n => !n.rap).map(n => 60 + n.pitch), 48); let shift = 0; while (top + shift > 55) shift -= 12; while (top + shift < 44) shift += 12;
 const total = Math.ceil((lay.end + 0.8) * SR), audio = new Float32Array(total), F = {f1: [], f2: [], a: [], fl: [], at: []};
 const lenCache = new Map();
 const render = (ph, p, sp) => {try {const b = new SamJs({pitch: p, speed: sp, mouth, throat, singmode: true}).buf32(ph, true); return b && b.length ? b : null;} catch {return null;}};
 const len = (ph, p, sp) => {const k = ph + '|' + p + '|' + sp; if (!lenCache.has(k)) {const b = render(ph, p, sp); lenCache.set(k, b ? b.length / SR : 0);} return lenCache.get(k);};
 const clean = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’‘]/g, "'").replace(/[^A-Za-z0-9']/g, '');
 const pieces = [];                                                             // {t, d, midi, onset, v, coda}
 let lastMidi = 50;
 for (const w of lay.words) {
  if (!w.notes.length) continue;
  const word = clean(lay.str.slice(w.a, w.b)); let ph = null; try {ph = word && SamJs.convert(word);} catch {}
  const groups = syllables(ph ? tokens(ph) : [], w.notes.length);
  w.notes.forEach((n, k) => {
   const g = groups[k], chain = [n, ...n.chain];
   chain.forEach((c, j) => {
    const midi = c.rap ? lastMidi : 60 + c.pitch + shift; lastMidi = midi;
    pieces.push({t: c.t - tOff, d: c.d, midi, onset: j === 0 ? g.onset : [], v: g.v || (j ? 'AX' : null), coda: j === chain.length - 1 ? g.coda : []});
   });
  });
 }
 pieces.sort((a, b) => a.t - b.t);
 pieces.forEach((pc, i) => {
  const f = 440 * 2 ** ((pc.midi - 69) / 12), p = Math.max(20, Math.min(255, Math.round(K / f))), r = f / (K / p);      // r: resample to land exactly on the note
  const start = Math.round(pc.t * SR), slotEnd = Math.min(total, i + 1 < pieces.length ? Math.round(pieces[i + 1].t * SR) : total);
  const on = pc.onset.join(''), co = pc.coda.join(''), hold = pc.v ? HOLD[pc.v] || pc.v : '';
  const phon = k => (pc.v ? on + hold.repeat(Math.max(0, k - 1)) + pc.v + co : on + co) || 'AX';
  let k = 1, sp = 72;
  if (pc.v) {const L1 = len(phon(1), p, 72), L2 = len(phon(2), p, 72), dv = L2 - L1; if (L1 && dv > 0.005) k = Math.max(1, Math.min(60, Math.round((pc.d * 0.95 * r - L1) / dv) + 1));}
  const Lk = len(phon(k), p, 72); if (Lk) sp = Math.max(48, Math.min(120, Math.round(72 * pc.d * 0.97 * r / Lk)));
  const buf = render(phon(k), p, sp); if (!buf) return;
  const L = SamJs.last, outLen = Math.min(Math.floor(buf.length / r), slotEnd - start), fade = Math.min(200, outLen >> 2);
  for (let j = 0; j < outLen; j++) {const x = j * r, x0 = x | 0, s = buf[x0] + ((buf[x0 + 1] ?? buf[x0]) - buf[x0]) * (x - x0); audio[start + j] += s * (j > outLen - fade ? (outLen - j) / fade : 1);}
  let last = 0;
  for (let j = 0; j < L.n; j++) {if (L.marks[j] >= 0) last = L.marks[j]; const at = start + Math.round(last / r); if (at >= start + outLen) break; F.f1.push(L.f1[j]); F.f2.push(L.f2[j]); F.a.push(L.a1[j] & 15); F.fl.push(L.flags[j]); F.at.push(at);}
  F.f1.push(0); F.f2.push(0); F.a.push(0); F.fl.push(0); F.at.push(start + outLen);                                    // and the mouth shuts between notes
  if (opts.organ !== false) {                                                    // a soft reed organ doubling the tune an octave up, so the pitch is easy to hear
   const fo = f * 2, n = Math.min(Math.round(pc.d * SR), total - start), att = 0.02 * SR, rel = 0.09 * SR;
   for (let j = 0; j < n; j++) {const ph = 2 * Math.PI * fo * j / SR, env = Math.min(1, j / att, (n - j) / rel); audio[start + j] += 0.045 * env * (Math.sin(ph) + 0.35 * Math.sin(2 * ph) + 0.15 * Math.sin(3 * ph));}
  }
 });
 return {audio, lay, tOff, shift, frames: {...F, n: F.at.length, k: 0, total, mS: mouth / 128, tS: throat / 128}};
}
