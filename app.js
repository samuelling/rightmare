// Rightmare: a sculpted bust of Sam says what you type.
// The mouth is driven by a handful of real frames from the Scultera clips (the yawn, the grin, the pucker),
// blended per letter and pushed past where his face actually stopped.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import SamJs from './vendor/sam.js?v=1';
import './vendor/invisible-hands.js?v=1';
import {parseUltraStar, layoutSong, samSing} from './karaoke.js?v=1';
import {analyse, newState} from './listen.js?v=2';
import {beatTrack, beatAt, makeDancer, mixSpec, DANCE_FIT, CRAWL} from './dance.js?v=2';
import './wreath.js?v=1';                                        // hangs the wreath, in season, before anything below looks for the frame's parts

const QS = new URLSearchParams(location.search);
const RELAY = (QS.get('relay') || 'https://rightmare-relay.samuelling.workers.dev').replace(/\/$/, '');
const MAXLEN = 240;
const $ = id => document.getElementById(id);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const rad = THREE.MathUtils.degToRad;
const store = {get(k) {try {return localStorage.getItem('rightmare.' + k);} catch {return null;}}, set(k, v) {try {v == null ? localStorage.removeItem('rightmare.' + k) : localStorage.setItem('rightmare.' + k, v);} catch {}}};

/* ------------------------------------------------------------------ takes */
const smooth = x => {x = clamp(x); return x * x * (3 - 2 * x);};
const TAKES = [
 {id: 1, file: 'take1.glb', poses: 'take1', sub: 'nine photos', roman: 'I', src: 'SCULPTED FROM NINE PHOTOS', pivot: [0, -0.10, -0.06], neck: y => Math.pow(clamp((y + 0.16) / 0.10), 1.5), maxOpen: 1.75, cam: [0, -0.028, -0.02, 0.80]},
 {id: 2, file: 'take2.glb', poses: 'take2', sub: '12 s selfie', roman: 'II', src: 'SCULPTED FROM A SELFIE CLIP', pivot: [0, -0.10, -0.08], neck: y => smooth((y + 0.19) / 0.07), clay: 0.38, maxOpen: 1.9, cam: [0, -0.034, -0.05, 0.85]},
 {id: 3, file: 'take3.glb', poses: 'take3', sub: 'chair spin', roman: 'III', src: 'SCULPTED FROM A CHAIR SPIN', pivot: [0, -0.10, -0.08], neck: y => smooth((y + 0.19) / 0.07), clay: 0.38, maxOpen: 1.9, cam: [0, -0.034, -0.05, 0.85]},
 {id: 4, file: 'take4.glb', poses: 'take4', tex: 'take4_texture.jpg', sub: 'every frame', roman: 'IV', src: 'SCULPTED FROM VIDEO', pivot: [0, -0.10, -0.08], neck: y => smooth((y + 0.19) / 0.07), clay: 0.5, maxOpen: 1.75, cam: [0, -0.038, -0.06, 0.86]},
];
// poses a take does not have are built from the ones it does
const FALLBACK = {round: {open: 0.2, wide: -0.4}, press: {wide: -0.12, open: -0.06}, smile: {wide: 0.7}, laugh: {open: 0.5, wide: 0.6}, frown: {wide: -0.45}, squint: {}, calm: {}, brows: {}, blink: {}};

/* ------------------------------------------------------------------ scene */
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({canvas, antialias: true, alpha: true, powerPreference: 'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.15;
const BG = new THREE.Color(0x070910), scene = new THREE.Scene(); scene.background = BG;
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(24, 1, 0.05, 10);
const key = new THREE.DirectionalLight(0xfff0dc, 1.3); key.position.set(-0.7, 0.7, 0.9); scene.add(key);
const rim = new THREE.DirectionalLight(0xbfd0ff, 0.7); rim.position.set(0.6, 0.4, -0.8); scene.add(rim);
const under = new THREE.PointLight(0xff2a0c, 0, 1.2, 1.6); under.position.set(0, -0.3, 0.32); scene.add(under);
const throat = new THREE.PointLight(0xff5a1e, 0, 0.085, 1.4); scene.add(throat);
// the niche: the inside of a glazed dish behind the bust
const dishMat = new THREE.MeshStandardMaterial({color: 0x0a1230, roughness: 0.3, metalness: 0.0, side: THREE.BackSide});
const dish = new THREE.Mesh(new THREE.SphereGeometry(0.47, 64, 40), dishMat); dish.position.set(0, -0.03, -0.02); dish.scale.set(1, 1, 0.62); scene.add(dish);

const U = {q: {value: new THREE.Vector4(0, 0, 0, 1)}, glow: {value: 0}, glowC: {value: new THREE.Color(1.0, 0.16, 0.03)}, dbg: {value: QS.get('debug') === 'mouth' ? 1 : 0}};
const CW = new THREE.Vector3(0, 0, -0.08);
function patch(mat, o, kind, T) {
 const inv = o.userData.inv;
 const u = {uHeadQ: U.q, uPivot: {value: T.pivotV.clone().applyMatrix4(inv)}, uGazeQ: {value: new THREE.Vector4(0, 0, 0, 1)}, uEyeC: {value: new THREE.Vector3()}, uJaw: {value: new THREE.Vector3()},
  uRestM: {value: o.userData.rest}, uCw: {value: CW}, uTex: {value: T.texture || null}, uHasTex: {value: T.texture ? 1 : 0}, uGlow: U.glow, uGlowC: U.glowC, uDbg: U.dbg};
 if (kind === 'eye' && T.eyeC[o.name]) u.uEyeC.value.copy(T.eyeC[o.name]).applyMatrix4(inv);
 o.userData.u = u;
 mat.onBeforeCompile = sh => {
  Object.assign(sh.uniforms, u);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute float headW; attribute float mouthW; uniform vec4 uHeadQ; uniform vec3 uPivot; uniform vec4 uGazeQ; uniform vec3 uEyeC; uniform vec3 uJaw; uniform mat4 uRestM; uniform vec3 uCw; varying vec3 vDir; varying float vMouth;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0*cross(q.xyz, cross(q.xyz, v) + q.w*v); }`)
   .replace('#include <defaultnormal_vertex>', `objectNormal = qrot(uGazeQ, objectNormal); objectNormal = normalize(mix(objectNormal, qrot(uHeadQ, objectNormal), headW));
#include <defaultnormal_vertex>`)
   .replace('#include <project_vertex>', `vDir = (uRestM * vec4(position,1.0)).xyz - uCw; vMouth = mouthW;
transformed = qrot(uGazeQ, transformed - uEyeC) + uEyeC + uJaw;
transformed = mix(transformed, qrot(uHeadQ, transformed - uPivot) + uPivot, headW);
#include <project_vertex>`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uTex; uniform float uHasTex; uniform float uGlow; uniform vec3 uGlowC; uniform float uDbg; varying vec3 vDir; varying float vMouth;`)
   .replace('#include <color_fragment>', `#if defined( USE_COLOR_ALPHA )
 vec3 dd = normalize(vDir); vec2 tuv = vec2(atan(dd.x, dd.z)*0.15915494+0.5, asin(clamp(dd.y,-1.0,1.0))*0.31830989+0.5);
 diffuseColor.rgb *= uHasTex > 0.5 ? mix(vColor.rgb, texture2D(uTex, tuv).rgb, vColor.a) : vColor.rgb;
#elif defined( USE_COLOR )
 diffuseColor.rgb *= vColor;
#endif
 diffuseColor.rgb *= 1.0 - 0.93 * vMouth;`)
   .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
 totalEmissiveRadiance += uGlowC * (vMouth * uGlow * 0.12) + vec3(0.0, uDbg * vMouth, 0.0);`);
 };
 mat.customProgramCacheKey = () => 'rm' + T.id + kind; mat.needsUpdate = true;
}

const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const loadGLB = f => new Promise((res, rej) => loader.load('models/' + f, res, undefined, rej));
const loadTex = f => new Promise((res, rej) => new THREE.TextureLoader().load('models/' + f, res, undefined, rej));
let POSES = null;
const posesReady = fetch('models/poses.json?v=1').then(r => r.json()).then(j => (POSES = j));

async function buildTake(T) {
 if (T.ready) return T;
 const [g, tx] = await Promise.all([loadGLB(T.file), T.tex ? loadTex(T.tex) : null, posesReady]);
 if (tx) {tx.colorSpace = THREE.SRGBColorSpace; tx.generateMipmaps = false; tx.minFilter = tx.magFilter = THREE.LinearFilter; tx.wrapS = THREE.RepeatWrapping; tx.needsUpdate = true; T.texture = tx;}
 T.pivotV = new THREE.Vector3(...T.pivot); T.eyeC = {}; T.lib = POSES[T.poses].poses; T.nMorph = POSES[T.poses].morphs;
 const ex = g.parser.json.extras || {};
 if (ex.eyeR_c) {T.eyeC.eyeR = new THREE.Vector3(...ex.eyeR_c); T.eyeC.eyeL = new THREE.Vector3(...ex.eyeL_c);}
 T.spin = new THREE.Group(); T.spin.position.copy(T.pivotV); T.morphed = []; T.eyes = []; T.teethL = null; T.parts = []; T.hasPaint = false;
 g.scene.updateMatrixWorld(true);
 const meshes = []; g.scene.traverse(o => {if (o.isMesh) meshes.push(o);});
 // where the mouth is: the teeth
 const box = new THREE.Box3(); let anyTeeth = false;
 meshes.forEach(o => {if (/teeth/i.test(o.name)) {o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)); anyTeeth = true;}});
 T.mouthC = anyTeeth ? box.getCenter(new THREE.Vector3()) : new THREE.Vector3(0, -0.055, 0.0);
 const cav = T.mouthC.clone().add(new THREE.Vector3(0, 0, -0.014));
 const v = new THREE.Vector3(), nv = new THREE.Vector3(), d = new THREE.Vector3(), nm3 = new THREE.Matrix3();
 for (const o of meshes) {
  if (o.name.startsWith('eye')) o.name = o.name.slice(0, 4);
  const lname = o.name.toLowerCase(), isTeeth = lname.includes('teeth');
  const kind = lname.startsWith('eye') ? 'eye' : (o.name === 'teethL' ? 'jaw' : 'head');
  o.userData.rest = o.matrixWorld.clone(); o.userData.inv = o.matrixWorld.clone().invert(); nm3.getNormalMatrix(o.matrixWorld);
  const m = o.material.clone(); o.material = m; m.metalness = 0;
  const isMouthMat = (m.name || '').startsWith('Mouth');
  const pos = o.geometry.attributes.position, nor = o.geometry.attributes.normal, n = pos.count, w = new Float32Array(n), mw = new Float32Array(n);
  for (let i = 0; i < n; i++) {
   v.fromBufferAttribute(pos, i).applyMatrix4(o.userData.rest);
   w[i] = isTeeth && T.id === 1 ? 1 : T.neck(v.y);
   if (isTeeth) mw[i] = 0.10;
   else if (isMouthMat) mw[i] = 1;
   else if (kind === 'head' && nor) {
    d.copy(cav).sub(v); const dist = d.length();
    if (dist < 0.042 && Math.abs(d.y) < 0.03) {nv.fromBufferAttribute(nor, i).applyMatrix3(nm3).normalize(); const f = nv.dot(d.normalize()); mw[i] = smooth((f - 0.05) / 0.5) * smooth((0.042 - dist) / 0.012);}
   }
  }
  o.geometry.setAttribute('headW', new THREE.BufferAttribute(w, 1)); o.geometry.setAttribute('mouthW', new THREE.BufferAttribute(mw, 1));
  if (m.name === 'Clay') {m.color.setRGB(0.50, 0.41, 0.34); m.roughness = 0.62;}
  else if (isMouthMat) {m.color.setRGB(0.03, 0.012, 0.012); m.roughness = 0.9; m.envMapIntensity = 0.2;}
  else m.roughness = Math.max(m.roughness, T.tex ? 0.8 : 0.6);
  const ca = o.geometry.attributes._clay, col = o.geometry.attributes.color;
  if (col && ca) {
   const k = col.itemSize, f = new Float32Array(n * k);
   for (let i = 0; i < n; i++) {f[i * k] = ca.getX(i) * T.clay; f[i * k + 1] = ca.getY(i) * T.clay; f[i * k + 2] = ca.getZ(i) * T.clay; if (k === 4) f[i * k + 3] = 0;}
   o.userData.paint = col; o.userData.clay = new THREE.BufferAttribute(f, k); T.hasPaint = true;
  }
  patch(m, o, kind, T); o.frustumCulled = false; T.parts.push(o);
  if (o.morphTargetInfluences) T.morphed.push(o);
  if (kind === 'eye') T.eyes.push(o);
  if (kind === 'jaw') T.teethL = o;
 }
 // a throat: without one you can see straight through the open mouth and out the back of the head
 const cg = new THREE.SphereGeometry(1, 28, 18), cp = cg.attributes.position, cc = new Float32Array(cp.count * 3);
 for (let i = 0; i < cp.count; i++) {const depth = smooth((0.75 - cp.getZ(i)) / 1.6); cc[i * 3] = cc[i * 3 + 1] = cc[i * 3 + 2] = 0.04 + 0.96 * depth * depth;}
 cg.setAttribute('color', new THREE.BufferAttribute(cc, 3));
 T.cav = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.BackSide})); T.cavC = T.mouthC.clone().add(new THREE.Vector3(0, -0.004, -0.05));
 T.cav.frustumCulled = false; g.scene.add(T.cav);
 g.scene.position.copy(T.pivotV).multiplyScalar(-1); T.spin.add(g.scene); T.spin.visible = false; scene.add(T.spin);
 T.box = new THREE.Box3(); T.spin.updateMatrixWorld(true);                       // how big the bust is, for the body that goes under it when he dances
 T.spin.traverse(o => {if (o.isMesh && o !== T.cav) {if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); T.box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));}});
 T.ready = true; return T;
}

/* ------------------------------------------------------------------ pose engine */
const POSE_NAMES = ['open', 'wide', 'round', 'press', 'smile', 'laugh', 'brows', 'blink', 'frown', 'squint'];
const Wt = Object.fromEntries(POSE_NAMES.map(n => [n, 0]));   // smoothed weights
let cur = null;                                                  // current take
const infBuf = new Float32Array(32), jawBuf = [0, 0, 0];
function addPose(T, name, w, depth = 0) {
 if (!w) return;
 const p = T.lib[name];
 if (p) {for (let k = 0; k < p.inf.length; k++) infBuf[k] += p.inf[k] * w; jawBuf[0] += p.jaw[0] * w; jawBuf[1] += p.jaw[1] * w; jawBuf[2] += p.jaw[2] * w; return;}
 const fb = FALLBACK[name]; if (fb && depth < 2) for (const k in fb) addPose(T, k, fb[k] * w, depth + 1);
}
const v4 = new THREE.Vector4();
function applyPoses(T) {
 infBuf.fill(0); jawBuf[0] = jawBuf[1] = jawBuf[2] = 0;
 for (const n of POSE_NAMES) addPose(T, n, Wt[n]);
 for (const o of T.morphed) {const inf = o.morphTargetInfluences; for (let k = 0; k < inf.length; k++) inf[k] = infBuf[k];}
 if (T.teethL) {v4.set(jawBuf[0], jawBuf[1], jawBuf[2], 0).applyMatrix4(T.teethL.userData.inv); T.teethL.userData.u.uJaw.value.set(v4.x, v4.y, v4.z);}
}

/* ------------------------------------------------------------------ text to mouth shapes */
// one mouth shape per letter: crude, but it is driven by the real timing of each character
const VIS = {
 _: {}, A: {open: 0.92}, E: {open: 0.50, wide: 0.45}, I: {wide: 0.85, open: 0.18}, O: {open: 0.62, round: 0.7}, U: {round: 1.0, open: 0.10},
 M: {press: 1.0}, F: {press: 0.45, wide: 0.2, open: 0.05}, L: {open: 0.30, wide: 0.2}, S: {wide: 0.5, open: 0.07}, R: {round: 0.55, open: 0.18},
 K: {open: 0.30}, C: {round: 0.65, open: 0.18}, T: {open: 0.16, wide: 0.16},
};
const DI = {th: 'TT', sh: 'CC', ch: 'CC', ph: 'FF', oo: 'UU', ou: 'OU', ow: 'OU', ee: 'II', ea: 'II', ai: 'EE', ay: 'EE', oa: 'OO', wh: 'UU', qu: 'KU', ng: 'KK', ck: 'KK', ie: 'II', oi: 'OI', oy: 'OI', au: 'AO', aw: 'AO'};
const ONE = {a: 'A', e: 'E', i: 'I', o: 'O', u: 'U', y: 'I', w: 'U', m: 'M', b: 'M', p: 'M', f: 'F', v: 'F', l: 'L', n: 'T', d: 'T', t: 'T', s: 'S', z: 'S', x: 'S', r: 'R', k: 'K', g: 'K', h: 'K', c: 'K', q: 'K', j: 'C'};
const isLetter = c => /\p{L}|\p{N}/u.test(c);
function visemes(text) {
 const s = text.toLowerCase(), out = new Array(s.length).fill('_');
 for (let i = 0; i < s.length; i++) {
  const two = s.slice(i, i + 2);
  if (DI[two]) {out[i] = DI[two][0]; out[i + 1] = DI[two][1]; i++; continue;}
  const c = s[i];
  if (ONE[c]) out[i] = ONE[c]; else if (isLetter(c)) out[i] = 'A';
  if (c === 'e' && i > 1 && ONE[s[i - 1]] && !'aeiou'.includes(s[i - 1]) && !isLetter(s[i + 1] || ' ') && isLetter(s[i - 2])) out[i] = out[i - 1]; // silent final e
 }
 return out;
}
function estimate(text, rate = 1) {          // character timings when the voice gives none
 const t0 = [], t1 = []; let t = 0.08;
 for (const c of text) {
  let d = 0.058; const l = c.toLowerCase();
  if ('aeiouy'.includes(l)) d = 0.082; else if (c === ' ') d = 0.045; else if (',;:'.includes(c)) d = 0.18; else if ('.!?…'.includes(c)) d = 0.30; else if (c === '\n') d = 0.4; else if (/\d/.test(c)) d = 0.32;
  d /= rate; t0.push(t); t += d; t1.push(t);
 }
 return {t0, t1};
}
function buildTimeline(text, align, rate = 1) {
 let chars = [...text], t0, t1;
 if (align && align.characters && align.characters.length) {chars = align.characters.map(c => c[0] || ' '); t0 = align.character_start_times_seconds; t1 = align.character_end_times_seconds;}
 else ({t0, t1} = estimate(chars.join(''), rate));
 const str = chars.join(''), vis = visemes(str), n = chars.length;
 const emph = new Uint8Array(n), ask = new Uint8Array(n), wordStart = new Uint8Array(n);
 // sentences ending in ! are shouted; ALL CAPS words are shouted; the end of a question lifts the brows
 let s0 = 0;
 for (let i = 0; i <= n; i++) {
  if (i === n || '.!?\n'.includes(str[i])) {
   if (str[i] === '!') emph.fill(1, s0, i);
   if (str[i] === '?') {let j = i - 1; while (j > s0 && str[j] !== ' ') j--; ask.fill(1, Math.max(s0, j), i);}
   s0 = i + 1;
  }
 }
 for (const m of str.matchAll(/[\p{L}\p{N}'’]+/gu)) {wordStart[m.index] = 1; if (m[0].length > 1 && m[0] === m[0].toUpperCase() && /\p{L}/u.test(m[0])) emph.fill(1, m.index, m.index + m[0].length);}
 return {str, vis, t0, t1, emph, ask, wordStart, n, dur: n ? t1[n - 1] + 0.25 : 0, i: 0};
}
function charAt(tl, t) {                      // index of the character being spoken at time t
 let i = tl.i; if (i >= tl.n) i = tl.n - 1; if (i < 0) return -1;
 while (i > 0 && t < tl.t0[i]) i--;
 while (i < tl.n - 1 && t >= tl.t1[i]) i++;
 tl.i = i; return i;
}

/* ------------------------------------------------------------------ SAM, the 1982 talking computer */
// pitch is the length of the glottal period, so bigger is lower. "mouth" scales the first formant, "throat" the second.
const SAM_VOICES = [
 {id: 'sam', name: 'SAM', tag: 'the 1982 original', pitch: 64, speed: 72, mouth: 128, throat: 128},
 {id: 'deep', name: 'Deep SAM', tag: 'lower and slower', pitch: 104, speed: 84, mouth: 128, throat: 112},
 {id: 'old', name: 'The Old One', tag: 'from under the floor', pitch: 150, speed: 104, mouth: 140, throat: 96},
 {id: 'robot', name: 'Little Robot', tag: '1982 preset', pitch: 60, speed: 92, mouth: 190, throat: 190},
 {id: 'elf', name: 'Elf', tag: '1982 preset', pitch: 64, speed: 72, mouth: 160, throat: 110},
 {id: 'stuffy', name: 'Stuffy Guy', tag: '1982 preset', pitch: 72, speed: 82, mouth: 105, throat: 110},
 {id: 'lady', name: 'Little Old Lady', tag: '1982 preset', pitch: 32, speed: 82, mouth: 145, throat: 145},
 {id: 'et', name: 'Extra-Terrestrial', tag: '1982 preset', pitch: 64, speed: 100, mouth: 200, throat: 150},
];
const SAM_SR = 22050, samSolo = new Map();
// Renders the line phrase by phrase. Returns the audio, a start and end time for every character
// (words share out each phrase by how long SAM takes to say them alone), and SAM's formant frames.
function samRender(text, v) {
 const clean = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'").replace(/[^A-Za-z0-9 .,!?;:'-]/g, ' ').replace(/\s+/g, ' ').trim();
 if (!/[A-Za-z0-9]/.test(clean)) return null;
 const sam = new SamJs({pitch: v.pitch, speed: v.speed, mouth: v.mouth, throat: v.throat});
 const say = t => {try {const b = sam.buf32(t); return b && b.length ? b : null;} catch {return null;}};
 const solo = w => {const k = v.id + '|' + w.toLowerCase(); if (!samSolo.has(k)) {const b = say(w); samSolo.set(k, b ? b.length / SAM_SR : 0.07 * w.length);} return samSolo.get(k);};
 const parts = [], F = {f1: [], f2: [], a: [], fl: [], at: []}, t0 = new Array(clean.length).fill(0), t1 = new Array(clean.length).fill(0);
 let total = 0, spoke = false;
 for (const m of clean.matchAll(/[^.!?,;:]+[.!?,;:]*\s*|[.!?,;:]+\s*/g)) {
  const chunk = m[0], base = total / SAM_SR; let buf = /[A-Za-z0-9]/.test(chunk) ? say(chunk.trim()) : null;
  if (buf) {
   const L = SamJs.last; let last = 0; spoke = true;
   for (let i = 0; i < L.n; i++) {if (L.marks[i] >= 0) last = L.marks[i]; F.f1.push(L.f1[i]); F.f2.push(L.f2[i]); F.a.push(L.a1[i] & 15); F.fl.push(L.flags[i]); F.at.push(total + last);}
  } else buf = new Float32Array(Math.round(0.12 * SAM_SR));
  parts.push(buf); total += buf.length;
  const dur = buf.length / SAM_SR, words = [...chunk.matchAll(/[A-Za-z0-9'-]+/g)], ds = words.map(w => solo(w[0])), sum = ds.reduce((a, b) => a + b, 0) || 1, k = Math.min(dur, sum) / sum;
  let cur = base, wi = 0;
  for (let c = 0; c < chunk.length; c++) {
   const g = m.index + c, w = words[wi];
   if (w && c >= w.index && c < w.index + w[0].length) {const span = ds[wi] * k / w[0].length; t0[g] = cur; cur += span; t1[g] = cur; if (c === w.index + w[0].length - 1) wi++;}
   else {t0[g] = cur; t1[g] = cur;}
  }
  t1[m.index + chunk.length - 1] = base + dur;      // the pause after the phrase belongs to its last character
 }
 if (!spoke) return null;
 const audio = new Float32Array(total); let o = 0; for (const b of parts) {audio.set(b, o); o += b.length;}
 return {clean, audio, align: {characters: [...clean], character_start_times_seconds: t0, character_end_times_seconds: t1}, frames: {...F, n: F.at.length, k: 0, total, mS: v.mouth / 128, tS: v.throat / 128}};
}
// SAM builds speech from formants, so the mouth can read them directly: the first formant is how far the jaw is open,
// the second is where the lips are (high: spread, low: rounded).
const fshape = {open: 0, wide: 0, round: 0, press: 0};
function formantShape(fr, t) {
 const s = t * SAM_SR; fshape.open = fshape.wide = fshape.round = fshape.press = 0;
 if (s < 0 || s >= fr.total || !fr.n) return fshape;
 let k = fr.k; while (k < fr.n - 1 && fr.at[k + 1] <= s) k++; while (k > 0 && fr.at[k] > s) k--; fr.k = k;
 const a = fr.a[k] / 15, f1 = fr.f1[k] / fr.mS, f2 = fr.f2[k] / fr.tS;
 if (fr.fl[k] & 248) {if (f2 < 40) {fshape.press = 0.45; fshape.wide = 0.2;} else if (f1 > 10) fshape.open = 0.28; else {fshape.wide = 0.5; fshape.open = 0.08;} return fshape;}   // hissing consonants
 if (f1 <= 7 && f2 < 50 && (a >= 0.25 ? f2 >= 40 : f2 < 32)) {fshape.press = 1; return fshape;}                      // m, and the closure of b and p
 if (a < 0.1) return fshape;
 const open = clamp((f1 - 8) / 17) * Math.sqrt(a);
 fshape.open = open * 1.05; fshape.wide = clamp((f2 - 60) / 26) * (1 - 0.5 * open) * (0.4 + 0.6 * a);
 fshape.round = clamp((44 - f2) / 16) * clamp((22 - f1) / 6) * (1 - 0.3 * open);
 return fshape;
}

/* ------------------------------------------------------------------ audio */
let ctx = null, analyser = null, dryG = null, wetG = null, shifter = null, tdBuf = null, voiceOut = null, dgChain = null;
function audio() {
 if (!ctx) {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  analyser = ctx.createAnalyser(); analyser.fftSize = 1024; tdBuf = new Float32Array(analyser.fftSize);
  dryG = ctx.createGain(); wetG = ctx.createGain(); wetG.gain.value = 0; if (QS.has('quiet')) dryG.gain.value = 0;
  voiceOut = ctx.createGain();               // everything he says or sings meets here, then goes through the dongles
  analyser.connect(dryG).connect(voiceOut);
  shifter = pitchDown(ctx, 0.62);            // about eight semitones down
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
  analyser.connect(shifter.input); shifter.output.connect(lp).connect(wetG).connect(voiceOut);
  if (dgChain) dgChain.connect(ctx, voiceOut, ctx.destination); else voiceOut.connect(ctx.destination);
 }
 if (ctx.state === 'suspended') ctx.resume();
 return ctx;
}
// delay-line pitch shifter: two crossfading delays whose length keeps growing, so the sound arrives stretched
function pitchDown(ac, ratio) {
 const sr = ac.sampleRate, active = 0.1, fade = 0.05, L1 = Math.round(active * sr), L2 = Math.round((active - 2 * fade) * sr), len = L1 + L2, F = Math.round(fade * sr);
 const ramp = ac.createBuffer(1, len, sr), win = ac.createBuffer(1, len, sr), r = ramp.getChannelData(0), wn = win.getChannelData(0);
 for (let i = 0; i < L1; i++) {r[i] = i / L1; wn[i] = i < F ? Math.sqrt(i / F) : i >= L1 - F ? Math.sqrt(1 - (i - (L1 - F)) / F) : 1;}
 const input = ac.createGain(), output = ac.createGain(), t = ac.currentTime + 0.05;
 [0, 1].forEach(k => {
  const delay = ac.createDelay(1), mod = ac.createBufferSource(), depth = ac.createGain(), fadeSrc = ac.createBufferSource(), mix = ac.createGain();
  mod.buffer = ramp; mod.loop = true; depth.gain.value = (1 - ratio) * active; mod.connect(depth).connect(delay.delayTime);
  fadeSrc.buffer = win; fadeSrc.loop = true; mix.gain.value = 0; fadeSrc.connect(mix.gain);
  input.connect(delay).connect(mix).connect(output);
  const at = t + k * (active - fade); mod.start(at); fadeSrc.start(at);
 });
 return {input, output};
}
let level = 0, peak = 0.08;
function loudness() {                          // 0..1, how loud the voice is right now
 if (!analyser) return 0;
 analyser.getFloatTimeDomainData(tdBuf); let s = 0; for (let i = 0; i < tdBuf.length; i++) s += tdBuf[i] * tdBuf[i];
 const rms = Math.sqrt(s / tdBuf.length); peak = Math.max(peak * 0.9995, rms, 0.03);
 const x = clamp(rms / peak * 1.25); level += (x - level) * (x > level ? 0.6 : 0.25); return level;
}

/* ------------------------------------------------------------------ voices */
const S = {elVoices: [], devVoices: [], elVia: null, speaking: null, pending: null};
const ownKey = () => ($('key').value || '').trim();
async function fetchEleven() {
 S.elVoices = []; S.elVia = null;
 const k = ownKey();
 try {
  if (k) {
   const r = await fetch('https://api.elevenlabs.io/v2/voices?page_size=100&voice_type=default', {headers: {'xi-api-key': k}});
   if (!r.ok) throw new Error('key rejected');
   const j = await r.json(); S.elVoices = (j.voices || []).map(v => ({id: v.voice_id, name: v.name, tags: Object.values(v.labels || {}).filter(x => typeof x === 'string').slice(0, 3)})); S.elVia = 'key';
  } else if (!QS.has('mute')) {
   const ac = new AbortController(), to = setTimeout(() => ac.abort(), 5000);
   const r = await fetch(RELAY + '/voices', {signal: ac.signal}); clearTimeout(to);
   if (!r.ok) throw new Error('relay ' + r.status);
   const j = await r.json(); S.elVoices = j.voices || []; if (S.elVoices.length) S.elVia = 'relay';
  }
 } catch (e) {S.elVia = null; if (k) S.keyError = true;}
 fillVoices();
}
const ODD = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Kathy|Ralph|Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b/;
const DEVICE = /iPhone/.test(navigator.userAgent) ? 'This iPhone' : /iPad/.test(navigator.userAgent) ? 'This iPad' : /Macintosh/.test(navigator.userAgent) ? 'This Mac' : 'This device';
function fillVoices() {
 const sel = $('voice'), keep = store.get('voice2') || sel.value; sel.textContent = '';
 const grp = (label, items) => {if (!items.length) return; const g = document.createElement('optgroup'); g.label = label; items.forEach(([v, t]) => {const o = document.createElement('option'); o.value = v; o.textContent = t; g.appendChild(o);}); sel.appendChild(g);};
 grp('SAM · the 1982 talking computer', SAM_VOICES.map(v => ['sam:' + v.id, v.name + ' · ' + v.tag]));
 const lang = (navigator.language || 'en').slice(0, 2);
 const dv = [...S.devVoices].sort((a, b) => (b.lang.startsWith(lang) - a.lang.startsWith(lang)) || (b.default - a.default) || a.name.localeCompare(b.name));
 const odd = dv.filter(v => ODD.test(v.name) && (v.lang.startsWith(lang) || v.lang.startsWith('en')));
 const short = v => v.name.replace(/\s*\(.*$/, ''), seen = {}; odd.forEach(v => {seen[short(v)] = (seen[short(v)] || 0) + 1;});
 grp(DEVICE + "'s odd voices", odd.map(v => ['dev:' + v.voiceURI, short(v) + (seen[short(v)] > 1 ? ' · ' + v.lang : '')]));
 grp('ElevenLabs', S.elVoices.map(v => ['el:' + v.id, v.name.split(' - ')[0] + (v.tags && v.tags.length ? ' · ' + v.tags.join(', ') : '')]));
 grp(DEVICE + "'s other voices", dv.filter(v => !odd.includes(v)).map(v => ['dev:' + v.voiceURI, v.name + ' · ' + v.lang]));
 if ([...sel.options].some(o => o.value === keep)) sel.value = keep;
 voiceNote();
}
function voiceNote() {
 const c = $('voice').value, note = $('vnote'); note.className = 'note';
 if (c.startsWith('sam:')) note.textContent = 'SAM runs inside the page, so he sounds the same on every device. The jaw follows SAM\'s first formant and the lips its second.';
 else if (c.startsWith('el:')) note.textContent = S.elVia === 'key' ? 'ElevenLabs, on your own key. Each letter is timed.' : 'ElevenLabs. Each letter is timed, so the mouth follows the audio.';
 else note.textContent = DEVICE + '\'s own voice. The browser will not share its sound, so the mouth is timed word by word.';
 if (S.keyError) {note.className = 'note warn'; note.textContent = 'ElevenLabs did not accept that key.';}
}
function loadDeviceVoices() {if (!('speechSynthesis' in window)) return; S.devVoices = speechSynthesis.getVoices() || []; fillVoices();}

/* ------------------------------------------------------------------ speaking */
const cap = $('cap'), goBtn = $('go'), statusEl = $('status');
const esc = s => s.replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[c]));
function setStatus(t, warn) {statusEl.textContent = t || ''; statusEl.className = 'note' + (warn ? ' warn' : '');}
let mode = 'say';
function busy(b, label) {goBtn.classList.toggle('busy', b); goBtn.textContent = label || (b ? 'Stop' : mode === 'sing' ? 'Sing' : mode === 'listen' ? 'Listen' : 'Speak');}
function stopSpeaking() {
 const sp = S.speaking; if (!sp) return; S.speaking = null;
 try {sp.src && sp.src.stop();} catch {}
 if (sp.live) liveStop();
 if (sp.utter) {sp.utter.onend = sp.utter.onerror = null; try {speechSynthesis.cancel();} catch {}}
 after.t = 0; busy(false); showCaption(sp.tl, sp.tl.n, true);
}
let capShown = -2;
function showCaption(tl, i, done) {
 let a = 0, b = tl.n;
 if (tl.lines) {const L = tl.lines.find(l => i < l[1]) || tl.lines[tl.lines.length - 1]; if (L) [a, b] = L; while (a < b && /\s/.test(tl.str[a])) a++;}
 if (done && tl.live) {capShown = -2; cap.innerHTML = '<span class="idle">He has stopped listening.</span>'; return;}
 if (done) {capShown = -2; cap.innerHTML = tl.lines ? `<span class="idle">♪ ${esc(tl.title || 'the end')}</span>` : esc(tl.str); cap.scrollTop = 0; return;}
 let j = a; if (i >= a) {j = Math.min(b, i + 1); while (j < b && !/\s/.test(tl.str[j])) j++;}
 const key = a * 100000 + j; if (key === capShown) return; capShown = key;
 cap.innerHTML = `<span class="said">${esc(tl.str.slice(a, j))}</span><i></i>${esc(tl.str.slice(j, b))}`;
 const mk = cap.querySelector('i'); cap.scrollTop = mk ? Math.max(0, mk.offsetTop - mk.offsetHeight * 0.2 - parseFloat(getComputedStyle(cap).lineHeight)) : 0;   // two lines, following the word
}
const SLOW = +(QS.get('slow') || 1);   // test aid: run the mouth in slow motion
function begin(tl, clock0, extra) {const clock = SLOW === 1 ? clock0 : () => clock0() * SLOW; S.speaking = {tl, clock, lastWord: -1, ...extra}; capShown = -2; showCaption(tl, -1); busy(true);}

async function elevenSpeak(text, voiceId) {
 let r;
 const body = {text, voice: voiceId};
 if (S.elVia === 'key') {
  r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=mp3_44100_64`, {method: 'POST', headers: {'content-type': 'application/json', 'xi-api-key': ownKey()}, body: JSON.stringify({text, model_id: 'eleven_flash_v2_5'})});
  if (!r.ok) throw new Error('ElevenLabs said no (' + r.status + ').');
  const j = await r.json(); return {b64: j.audio_base64, align: j.alignment};
 }
 r = await fetch(RELAY + '/speak', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body)});
 const j = await r.json().catch(() => ({}));
 if (!r.ok) throw new Error(j.error || 'The voice relay said no (' + r.status + ').');
 return {b64: j.audio, align: j.alignment};
}
function b64buf(b64) {const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer;}

/* ------------------------------------------------------------------ horror karaoke */
let SONGS = [];
function songTimeline(lay, title) {
 const tl = buildTimeline(lay.str, {characters: lay.str.split(''), character_start_times_seconds: lay.t0, character_end_times_seconds: lay.t1});
 tl.lines = lay.lines; tl.pitch = lay.pitchOf; tl.title = title; return tl;
}
async function sing(id) {
 if (goBtn.classList.contains('busy')) {S.cancel = true; if (S.speaking) stopSpeaking(); else busy(false); return;}
 setStatus(''); S.cancel = false; bringIntoView();
 const ac = audio(), pick = id || $('song').value;
 try {
  let text, music = null;
  if (pick === 'own') {
   const f = $('ustxt').files[0]; if (!f) {setStatus('Choose an UltraStar .txt song file first.', true); return;}
   text = await f.text(); music = $('usaudio').files[0] || null;
  } else {
   const sg = SONGS.find(x => x.id === pick) || SONGS[0]; if (!sg) {setStatus('The songs did not load.', true); return;}
   text = await (await fetch(sg.file)).text();
  }
  const song = parseUltraStar(text), title = song.title + (song.artist ? ' · ' + song.artist : '');
  busy(true, 'Wait');
  if (music) {                                             // their recording plays; he mouths the words on their notes
   const buf = await ac.decodeAudioData(await music.arrayBuffer()); if (S.cancel) {busy(false); return;}
   const tl = songTimeline(layoutSong(song, 0), title); tl.dur = buf.duration;
   const src = ac.createBufferSource(); src.buffer = buf; src.connect(analyser);
   const at = ac.currentTime + 0.08; src.start(at); src.onended = () => {if (S.speaking && S.speaking.src === src) finish();};
   begin(tl, () => ac.currentTime - at, {src, heard: true});
  } else {                                                 // no recording: SAM sings the notes himself
   await new Promise(r => setTimeout(r, 30)); if (S.cancel) {busy(false); return;}
   const c = $('voice').value, r = samSing(SamJs, song, SAM_VOICES.find(v => 'sam:' + v.id === c) || SAM_VOICES[0]);
   const ab = ac.createBuffer(1, r.audio.length, SAM_SR); ab.copyToChannel(r.audio, 0);
   const tl = songTimeline(r.lay, title); tl.dur = ab.duration;
   const src = ac.createBufferSource(); src.buffer = ab; src.connect(analyser);
   const at = ac.currentTime + 0.08; src.start(at); src.onended = () => {if (S.speaking && S.speaking.src === src) finish();};
   begin(tl, () => ac.currentTime - at, {src, heard: true, frames: r.frames});
  }
 } catch (e) {busy(false); setStatus(e.message || 'Could not read that song.', true);}
}
function songNote() {
 const own = $('song').value === 'own'; $('own').hidden = !own;
 $('songNote').textContent = own ? 'With the music file he mouths along to it. Without one, SAM sings the notes. Your files stay on this device.' : 'SAM sings it himself, an octave or two down, with a reed organ for company.';
}
function setMode(m) {
 if (goBtn.classList.contains('busy')) {S.cancel = true; if (S.speaking) stopSpeaking();}
 mode = m; document.querySelectorAll('#mode button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m));
 $('sayBox').hidden = m !== 'say'; $('singBox').hidden = m !== 'sing'; $('listenBox').hidden = m !== 'listen'; $('sayRow').hidden = m !== 'say';
 $('stepLabel').textContent = m === 'sing' ? 'What he sings' : m === 'listen' ? 'What he hears' : 'What he says'; busy(false); setStatus(''); if (m === 'listen') hearNote();
}

/* ------------------------------------------------------------------ listening: lip-sync to live sound */
const live = {st: newState(), aV: null, aS: null, td: null, tdS: null, nodes: [], stream: null};
// what he listens through: a band of 180 to 4200 Hz, where voices live. For a stereo song, the middle (where the singer
// usually is) goes to one analyser and the sides to another, so sound that is all at the sides can be discounted.
function liveChain(ac, input, stereo) {
 const sink = ac.createGain(); sink.gain.value = 0; sink.connect(ac.destination); live.nodes.push(sink);
 const band = () => {const hp = ac.createBiquadFilter(), lp = ac.createBiquadFilter(), an = ac.createAnalyser(); hp.type = 'highpass'; hp.frequency.value = 180; lp.type = 'lowpass'; lp.frequency.value = 4200; an.fftSize = 2048; hp.connect(lp).connect(an).connect(sink); live.nodes.push(hp, lp, an); return {inp: hp, an};};
 const g = v => {const n = ac.createGain(); n.gain.value = v; live.nodes.push(n); return n;};
 const V = band(); live.aV = V.an; live.td = new Float32Array(2048); live.aS = null; live.st = newState();
 if (!stereo) {input.connect(V.inp); return;}
 const sp = ac.createChannelSplitter(2), Sd = band(), l1 = g(0.5), r1 = g(0.5), l2 = g(0.5), r2 = g(-0.5); live.nodes.push(sp);
 input.connect(sp); sp.connect(l1, 0); sp.connect(r1, 1); l1.connect(V.inp); r1.connect(V.inp); sp.connect(l2, 0); sp.connect(r2, 1); l2.connect(Sd.inp); r2.connect(Sd.inp);
 live.aS = Sd.an; live.tdS = new Float32Array(2048);
}
function liveStop() {
 live.nodes.forEach(n => {try {n.disconnect();} catch {}}); live.nodes = []; live.aV = live.aS = null; dance.tgt = 0;
 if (live.stream) {live.stream.getTracks().forEach(t => t.stop()); live.stream = null;}
}
function liveShape() {
 if (!live.aV) return VIS._;
 live.aV.getFloatTimeDomainData(live.td); if (live.aS) live.aS.getFloatTimeDomainData(live.tdS);
 return analyse(live.td, ctx.sampleRate, live.st, live.aS ? live.tdS : null);
}
/* ------------------------------------------------------------------ the dance: he gets out of the frame */
const dance = {tgt: 0, live: false, out: false, t: 0, x: 0, bt: null, st: {}, clock: null, E: 0, lay: null, b: 0, last: null, light: 1, ec: 0}, dancer = makeDancer(THREE); scene.add(dancer.group);
const NOD = {px: 0, py: 0, rz: 0, sc: 1, nod: 0, turn: 0, spin: 0, grin: 0}, camP = new THREE.Vector3(), camL = new THREE.Vector3(), camP2 = new THREE.Vector3(), camL2 = new THREE.Vector3(), ray = new THREE.Vector3();
const beatCache = new WeakMap(), ringEls = [...document.querySelectorAll('#tondo svg, #tondo .shade, #tondo .hole')], LIGHTS = [[key, 1.3], [rim, 0.7]];
const danceOn = () => $('danceBtn').getAttribute('aria-pressed') === 'true';
function beatsOf(buf) {
 if (!beatCache.has(buf)) {const ch = [buf.getChannelData(0)]; if (buf.numberOfChannels > 1) ch.push(buf.getChannelData(1)); let bt = null; try {bt = beatTrack(ch, buf.sampleRate);} catch {} beatCache.set(buf, bt);}
 return beatCache.get(buf);
}
// The canvas stops being a porthole: it covers the page from the title down to the caption, see-through, so there is room for legs.
function danceLayout() {
 const td = $('tondo').getBoundingClientRect(), st = document.querySelector('.stage').getBoundingClientRect(), cp = cap.getBoundingClientRect();
 const w = st.width, h = Math.max(120, cp.top - st.top);
 Object.assign(canvas.style, {left: (st.left - td.left) + 'px', top: (st.top - td.top) + 'px', width: w + 'px', height: h + 'px'});
 const fr = document.querySelector('.frame').getBoundingClientRect(), keep = Math.min((fr.top - st.top) * 0.75, h * 0.2);        // leave the title alone if there is room
 const dx = td.left + td.width / 2 - (st.left + w / 2), dy = td.top + td.height / 2 - (st.top + h / 2), rs = 0.44, rr = td.width / 2 * rs * (document.documentElement.dataset.season ? 1.14 : 1);   // a wreath makes the frame bigger
 // once he is out the frame hangs small in the top corner: tx, ty is how far it moves to get there
 dance.lay = {W: w, H: h, S: td.width, keep, hc: td.width * 0.83, dx, dy, rs, tx: -dx - w / 2 + Math.max(0.2 * w, rr + 6), ty: -dy - h / 2 + keep + rr + 4};
 resize();
}
function danceEnter() {dance.out = true; $('tondo').classList.add('out'); scene.background = null; renderer.setClearColor(0x000000, 0); dish.visible = false; dancer.group.visible = true; dancer.reset(); look.yawT = 0; danceLayout();}
function danceExit() {
 dance.live = dance.out = false; dance.bt = null; dance.lay = null; dance.last = null; dance.t = dance.x = dance.ec = 0; Object.assign(NOD, {px: 0, py: 0, rz: 0, sc: 1, nod: 0, turn: 0, spin: 0, grin: 0});
 $('tondo').classList.remove('out'); canvas.style.left = canvas.style.top = canvas.style.width = canvas.style.height = ''; ringEls.forEach(el => {el.style.transform = el.style.opacity = '';});
 scene.background = BG; dish.visible = true; dancer.group.visible = false; danceLight(1); resize(); if (cur) frameCam(cur);
}
function danceLight(L) {dance.light = L; for (const [l, v] of LIGHTS) l.intensity = v * L; scene.environmentIntensity = L;}
function frameCam(T) {camera.position.set(T.cam[0], T.cam[1] + 0.012, T.cam[2] + T.cam[3]); camera.lookAt(T.cam[0], T.cam[1], T.cam[2]);}
function danceStart(bt, clock) {if (dance.live && dance.tgt) return; dance.bt = bt; dance.clock = clock; dance.st = {}; dance.tgt = 1; dance.live = true; dance.t = dance.x = 0; if (dance.out) dance.t = CRAWL.land;}
addEventListener('resize', () => {if (dance.lay) danceLayout();});
// a point on the canvas (pixels from its middle, y down) to the spot on the body's plane that it shows
function onPlane(px, py, z, out) {const lay = dance.lay; ray.set(px / (lay.W / 2), -py / (lay.H / 2), 0.5).unproject(camera).sub(camera.position); const k = (z - camera.position.z) / ray.z; out.x = camera.position.x + ray.x * k; out.y = camera.position.y + ray.y * k; return out;}
const hole = {x: 0, y: 0, r: 0.18}, hp = {x: 0, y: 0}, specA = {}, specB = {};
// once a frame: where the bust goes, how the body stands, where the camera is. Returns the offsets the head and bust take.
function danceTick(dt, T) {
 if (!dance.live) return NOD;
 const fit = dancer.fit, c = T.cam, HT = Math.tan(rad(12)), pv = T.pivotV; fit.ya = T.box.min.y + 0.02; fit.zb = (T.box.min.z + T.box.max.z) / 2; fit.sw = Math.min(0.15, T.box.max.x * 0.84);
 if (dance.tgt) {dance.t += dt; if (dance.t >= CRAWL.dark && !dance.out) danceEnter();} else {dance.x += dt / 0.8; if (dance.x >= 1 || !dance.last) {danceExit(); return NOD;}}
 const back = 1 - smooth(dance.x), t = dance.t, lay = dance.lay;
 dance.E += (clamp(live.st.level * 1.4) - dance.E) * (1 - Math.exp(-dt * 3));
 if (dance.tgt && dance.bt && dance.clock) dance.b = beatAt(dance.bt, dance.clock(), dance.st); else dance.b += dt * 2.2;
 let spec;
 if (dance.out) {
  // camera: from exactly where the porthole had him, out to where the whole figure fits; the frame shrinks into the corner as it goes
  const e = dance.ec = smooth((t - CRAWL.letGo) / (CRAWL.land - CRAWL.letGo)) * back, ground = dancer.ground();
  const s = lay.H / lay.hc, ppu = lay.hc / (2 * c[3] * HT), top = T.box.max.y + 0.06, mid = (top + ground) / 2;
  camL.set(c[0] - lay.dx / ppu, c[1] + lay.dy / ppu, c[2]); camP.set(camL.x, camL.y + 0.012 * s, c[2] + c[3] * s);
  const He = lay.H - lay.keep, dd = Math.max(DANCE_FIT.h, top - ground + 0.12, DANCE_FIT.w / (lay.W / He)) / (2 * HT) * (lay.H / He), up = lay.keep / 2 / (lay.H / (2 * dd * HT));
  camL2.set(0, mid + up, fit.zb); camP2.set(0, mid + up + 0.03, fit.zb + dd);
  camera.position.lerpVectors(camP, camP2, e); camL.lerp(camL2, e); camera.lookAt(camL); camera.updateMatrixWorld();
  const rs = 1 + (lay.rs - 1) * e, rx = lay.tx * e, ry = lay.ty * e, tf = `translate(${rx.toFixed(1)}px,${ry.toFixed(1)}px) scale(${rs.toFixed(4)})`;
  ringEls.forEach(el => {el.style.transform = tf; el.style.opacity = 1 - 0.4 * e;});
  onPlane(lay.dx + rx, lay.dy + ry, fit.zb, hp); hole.x = hp.x; hole.y = hp.y; onPlane(lay.dx + rx + 0.415 * lay.S * rs, lay.dy + ry, fit.zb, hp); hole.r = Math.abs(hp.x - hole.x);
 }
 if (!dance.tgt) {spec = mixSpec(dance.last, dancer.rest(Object.assign(specB, dance.last, {roll: 0, nod: 0, turn: 0, spin: 0, sc: 1, zoom: 1, grin: 0, limp: 0, shade: 1, thick: 1})), smooth(dance.x), specA); danceLight(dance.light + (1 - dance.light) * smooth(dance.x));}
 else if (t < CRAWL.land) {spec = dancer.crawl(t, hole, dancer.crouch()); danceLight(spec.light);}
 else {const amp = 0.6 + 0.55 * dance.E, r = smooth((t - CRAWL.land) / (CRAWL.rise - CRAWL.land)); spec = dancer.pose(dance.b, amp); if (r < 1) spec = mixSpec(dancer.crouch(), spec, r, specA); danceLight(1);}
 if (dance.tgt) dance.last = Object.assign(dance.last || {}, spec);
 const r = dancer.draw(spec, dt), ay = fit.ya - pv.y;      // ay: from the neck pivot down to where the spine joins
 NOD.sc = r.sc; NOD.px = r.cx - ay * r.sb * r.sc; NOD.py = r.cy - ay * r.cb * r.sc - pv.y; NOD.rz = r.rz; NOD.nod = r.nod; NOD.turn = r.turn; NOD.spin = r.spin; NOD.grin = r.grin;
 return NOD;
}

// The house song for Listen mode: made by Jan, bundled with his permission. Fetched when Listen is first opened, decoded once.
const HOUSE = {bytes: {}, id: null, buf: null};                 // compressed bytes are kept per song; only the last one played stays decoded
const isHouse = v => /^song-[a-f]$/.test(v), houseTitle = v => 'Song ' + v.slice(-1).toUpperCase();
function houseFetch(id) {return HOUSE.bytes[id] || (HOUSE.bytes[id] = fetch(`./songs/${id}.mp3`).then(r => {if (!r.ok) throw new Error('He could not find that song.'); return r.arrayBuffer();}).catch(e => {delete HOUSE.bytes[id]; throw e;}));}
async function houseSong(ac, id) {
 if (HOUSE.id !== id) {HOUSE.id = null; HOUSE.buf = null; const buf = await ac.decodeAudioData((await houseFetch(id)).slice(0)); HOUSE.buf = buf; HOUSE.id = id;}
 return HOUSE.buf;
}
async function listen() {
 if (goBtn.classList.contains('busy')) {S.cancel = true; if (S.speaking) stopSpeaking(); else busy(false); return;}
 setStatus(''); S.cancel = false; bringIntoView();
 const ac = audio(), tl = buildTimeline(' ', null); tl.t1[0] = 1e9; tl.dur = 1e9; tl.live = true;
 try {
  if ($('hearSrc').value === 'mic') {
   if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('This browser will not share a microphone with the page.');
   busy(true, 'Wait');
   const stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: false, noiseSuppression: false, autoGainControl: true}});
   if (S.cancel) {stream.getTracks().forEach(t => t.stop()); busy(false); return;}
   live.stream = stream; const node = ac.createMediaStreamSource(stream); live.nodes.push(node); liveChain(ac, node, false);
   const t0 = performance.now(); begin(tl, () => (performance.now() - t0) / 1000, {live: true, heard: true, mic: true});
   cap.innerHTML = '<span class="idle">He is listening. Talk or sing at him.</span>';
  } else {
   const hv = $('hearSrc').value, house = isHouse(hv), f = house ? null : $('hearFile').files[0]; if (!house && !f) {setStatus('Choose a song first.', true); return;}
   busy(true, 'Wait');
   const buf = house ? await houseSong(ac, hv) : await ac.decodeAudioData(await f.arrayBuffer()); if (S.cancel) {busy(false); return;}
   const src = ac.createBufferSource(), hold = ac.createDelay(0.5); src.buffer = buf; hold.delayTime.value = 0.07;      // the sound waits 70 ms for the mouth
   src.connect(hold).connect(analyser); live.nodes.push(hold); liveChain(ac, src, buf.numberOfChannels > 1);
   const at = ac.currentTime + 0.08; src.start(at); src.onended = () => {if (S.speaking && S.speaking.src === src) finish();};
   begin(tl, () => ac.currentTime - at, {src, live: true, heard: true});
   const bt = danceOn() ? beatsOf(buf) : null; if (bt) danceStart(bt, () => ac.currentTime - at - 0.07 - (ac.outputLatency || 0));
   cap.innerHTML = `<span class="idle">♪ ${house ? houseTitle(hv) + ' · Jan' : esc(f.name.replace(/\.[^.]+$/, ''))}</span>`;
  }
 } catch (e) {liveStop(); busy(false); setStatus(e && e.name === 'NotAllowedError' ? 'He needs permission to use the microphone.' : e && e.name === 'EncodingError' ? 'That file is not audio he can read.' : (e && e.message) || 'That did not work.', true);}
}
function hearNote() {
 const v = $('hearSrc').value, mic = v === 'mic'; $('hearOwn').hidden = v !== 'file'; $('danceBtn').hidden = mic;
 if (isHouse(v) && mode === 'listen') houseFetch(v).catch(() => {});
 $('hearNote').textContent = isHouse(v) ? 'Jan made these. With Dance on he steps out of the frame to sing them. Or use your microphone or your own song.' : mic ? 'He copies your mouth as you talk or sing, a beat behind. Nothing is recorded or sent, and the mic goes off when you press Stop or leave the page.' : 'He picks the voice out of the middle of the mix and mouths along. Drums sometimes fool him. The file stays on this device.';
}
document.addEventListener('visibilitychange', () => {if (document.hidden && S.speaking && S.speaking.mic) stopSpeaking();});   // never listen from a hidden page

async function speak() {
 if (goBtn.classList.contains('busy')) {S.cancel = true; if (S.pending) {S.pending.onend = S.pending.onerror = null; S.pending = null; try {speechSynthesis.cancel();} catch {}} if (S.speaking) stopSpeaking(); else busy(false); return;}
 const text = $('text').value.replace(/\s+/g, ' ').trim().slice(0, MAXLEN);
 if (!text) {setStatus('Type something first.'); $('text').focus(); return;}
 setStatus(''); S.cancel = false; $('text').blur(); bringIntoView();
 const choice = $('voice').value; store.set('voice2', choice);
 if (choice.startsWith('sam:')) {
  const ac = audio(), r = samRender(text, SAM_VOICES.find(v => 'sam:' + v.id === choice) || SAM_VOICES[0]);
  if (!r) {setStatus('SAM has no way to say that. He reads plain letters and numbers.', true); return;}
  const ab = ac.createBuffer(1, r.audio.length, SAM_SR); ab.copyToChannel(r.audio, 0);
  const src = ac.createBufferSource(); src.buffer = ab; src.connect(analyser);
  const tl = buildTimeline(r.clean, r.align); tl.dur = Math.max(tl.dur, ab.duration);
  const at = ac.currentTime + 0.06; src.start(at); src.onended = () => {if (S.speaking && S.speaking.src === src) finish();};
  begin(tl, () => ac.currentTime - at, {src, heard: true, frames: r.frames});
  return;
 }
 if (choice.startsWith('el:')) {
  const ac = audio(); busy(true, 'Wait');
  try {
   const {b64, align} = await elevenSpeak(text, choice.slice(3));
   const buf = await ac.decodeAudioData(b64buf(b64));
   if (S.cancel) {busy(false); return;}
   const src = ac.createBufferSource(); src.buffer = buf; src.connect(analyser);
   const tl = buildTimeline(text, align); tl.dur = Math.max(tl.dur, buf.duration);
   const at = ac.currentTime + 0.06; src.start(at); src.onended = () => {if (S.speaking && S.speaking.src === src) finish();};
   begin(tl, () => ac.currentTime - at, {src, heard: true});
  } catch (e) {busy(false); setStatus(e.message || 'That did not work.', true);}
  return;
 }
 const rate = 0.95, tl = buildTimeline(text, null, rate * 1.05);
 if (choice.startsWith('dev:') && 'speechSynthesis' in window) {
  const u = new SpeechSynthesisUtterance(text), v = S.devVoices.find(x => 'dev:' + x.voiceURI === choice);
  if (v) {u.voice = v; u.lang = v.lang;} u.rate = rate; u.pitch = clamp(1 - 0.55 * poss(), 0.2, 2); if (QS.has('quiet')) u.volume = 0;
  // the start event can run half a second ahead of the sound, so the mouth waits for the first word event (or 0.7 s)
  let t0 = 0, tStart = 0, started = false, synced = false;
  const start = silent => {
   if (started || S.pending !== u) return; started = true; S.pending = null; tStart = t0 = performance.now(); if (silent) synced = true;
   begin(tl, () => {const now = performance.now(); if (!synced) {if (now - tStart < 700) return -1; synced = true; t0 = tStart + 250;} return (now - t0) / 1000;}, {utter: silent ? null : u, silent});
   if (silent) setStatus('This device would not speak, so he is mouthing it.', true);
  };
  u.onstart = () => start(false);
  u.onboundary = e => {if (started && e.charIndex != null && e.charIndex < tl.n) {synced = true; t0 = performance.now() - tl.t0[e.charIndex] * 1000;}};   // re-sync on every word
  u.onend = () => {if (S.speaking && S.speaking.utter === u) finish(); else if (S.pending === u) start(true);};
  u.onerror = () => {if (S.pending === u) start(true);};
  S.pending = u; busy(true, 'Wait');
  try {speechSynthesis.cancel(); speechSynthesis.speak(u);} catch {start(true);}
  setTimeout(() => {if (S.pending === u) {if (speechSynthesis.speaking && !speechSynthesis.pending) start(false); else {u.onend = u.onerror = null; try {speechSynthesis.cancel();} catch {} start(true);}}}, 1400);
  return;
 }
 const t0 = performance.now(); begin(tl, () => (performance.now() - t0) / 1000, {silent: true});
}
const after = {t: 0};
function bringIntoView() {const r = $('tondo').getBoundingClientRect(); if (r.top < -20 || r.bottom > innerHeight + 20) $('tondo').scrollIntoView({behavior: 'smooth', block: r.height > innerHeight * 0.9 ? 'start' : 'center'});}
function finish() {const sp = S.speaking; if (!sp) return; S.speaking = null; if (sp.live) liveStop(); busy(false); showCaption(sp.tl, sp.tl.n, true); after.t = 1.6;}

/* ------------------------------------------------------------------ dials */
const dial = (id, fmt) => {const el = $(id), out = $(id + 'O'); const up = () => {out.textContent = fmt(+el.value);}; el.addEventListener('input', up); up(); return () => +el.value;};
const possV = dial('poss', v => v), gapeV = dial('gape', v => v + '%'), glowV = dial('glow', v => v + '%'), twitchV = dial('twitch', v => v + '%'), subV = dial('sub', v => v + '%');
const poss = () => possV() / 100;
$('sub').addEventListener('input', () => {if (wetG) wetG.gain.setTargetAtTime(subV() / 100 * 1.4, ctx.currentTime, 0.05);});
let finishMode = 'paint';
function setFinish(f) {
 finishMode = f; document.querySelectorAll('#finish button').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === f));
 if (!cur) return; const paint = f === 'paint' && cur.hasPaint;
 cur.parts.forEach(o => {if (o.userData.paint) o.geometry.setAttribute('color', paint ? o.userData.paint : o.userData.clay);});
 scene.environmentIntensity = paint ? 0.95 : 0.5; key.intensity = paint ? 1.2 : 2.5; rim.intensity = paint ? 0.7 : 1.3;
}
document.querySelectorAll('#finish button').forEach(b => b.onclick = () => setFinish(b.dataset.f));
const emote = {yawn: 0, grin: 0, nextYawn: 14 + Math.random() * 14};
$('yawn').onclick = () => {emote.yawn = 2.6;}; $('grin').onclick = () => {emote.grin = 2.4;};

/* ------------------------------------------------------------------ take picker */
const takesEl = $('takes');
TAKES.forEach(T => {const b = document.createElement('button'); b.innerHTML = `Take ${T.id}<small>${T.sub}</small>`; b.setAttribute('aria-pressed', 'false'); b.onclick = () => chooseTake(T.id); T.btn = b; takesEl.appendChild(b);});
let loadingTake = 0;
async function chooseTake(id) {
 const T = TAKES.find(t => t.id === id) || TAKES[3]; loadingTake = T.id;
 TAKES.forEach(t => t.btn.setAttribute('aria-pressed', t === T));
 const ld = $('load'); if (!T.ready) {ld.textContent = `waking take ${T.id}…`; ld.style.opacity = 1;}
 try {await buildTake(T);} catch (e) {ld.textContent = 'could not load take ' + T.id; ld.style.opacity = 1; return;}
 if (loadingTake !== T.id) return;
 if (cur) cur.spin.visible = false; if (cur && cur !== T) bringIntoView(); cur = T; T.spin.visible = true; ld.style.opacity = 0; store.set('take', String(T.id));
 frameCam(T);
 $('inscr').textContent = `RIGHTMARE ✦ IT SAYS WHAT YOU TYPE ✦ SAM · ${T.src} ✦ TAKE ${T.roman} ✦`;
 document.querySelector('#finish [data-f=paint]').disabled = !T.hasPaint; setFinish(finishMode);
}

/* ------------------------------------------------------------------ pointer: turn him, and he watches you */
const look = {x: 0, y: 0, yaw: 0, yawT: 0, drag: null, idle: 9, moved: -99};
addEventListener('pointermove', e => {look.moved = tAll; const r = canvas.getBoundingClientRect(); look.x = clamp(((e.clientX - r.left) / r.width - 0.5) * 2, -2.5, 2.5); look.y = clamp(((e.clientY - r.top) / r.height - 0.5) * 2, -2.5, 2.5);
 if (look.drag != null) {look.yawT = clamp(look.yawT + (e.clientX - look.drag) * 0.45, -85, 85); look.drag = e.clientX; look.idle = 0;}}, {passive: true});
canvas.addEventListener('pointerdown', e => {look.drag = e.clientX; look.idle = 0;});
addEventListener('pointerup', () => {look.drag = null;}); addEventListener('pointercancel', () => {look.drag = null;});

/* ------------------------------------------------------------------ the loop */
function resize() {const w = canvas.clientWidth, h = canvas.clientHeight; if (!w) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();}
addEventListener('resize', resize); new ResizeObserver(resize).observe(canvas); resize();
let visible = true; new IntersectionObserver(e => {visible = e[0].isIntersecting;}, {rootMargin: '150px'}).observe(canvas);
const head = {nod: 0, turn: 0, tilt: 0, nodT: 0, turnT: 0, tiltT: 0, snap: 0}, gaze = {yaw: 0, pitch: 0, roll: 0};
const qH = new THREE.Quaternion(), eH = new THREE.Euler(), qx = new THREE.Quaternion(), qy = new THREE.Quaternion(), XA = new THREE.Vector3(1, 0, 0), YA = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3();
const blink = {t: -1, next: 2.5, dur: 0.2, amp: 1}, STILL = QS.has('still'), HOLD = QS.get('pose');
/* idle life: what he does while nobody is making him talk. Nothing big; just enough that he is never quite still. */
const rnd = (a, b) => a + Math.random() * (b - a), pick = o => {let r = Math.random() * Object.values(o).reduce((a, b) => a + b, 0); for (const k in o) if ((r -= o[k]) < 0) return k; return Object.keys(o)[0];};
const life = {
 sac: {yaw: 0, pitch: 0, yawT: 0, pitchT: 0, next: 1, back: 0},   // where his eyes go when they leave you
 stare: 0,                                                         // seconds of not blinking and not looking away
 micro: [],                                                        // brief flickers of expression
 nextMicro: rnd(1.5, 4),
 move: {turn: 0, tilt: 0, nod: 0, turnT: 0, tiltT: 0, nodT: 0, next: rnd(2, 5), rate: 1.5},
 nextJolt: rnd(18, 40),
};
function microFlick(name, w, a, h, r) {life.micro.push({name, w, a, h, r, t: 0});}
function lifeTick(dt, p, tw, idle, T) {
 const lv = 0.75 + 0.9 * p;                                     // possession makes him busier
 // eyes: tiny drifts around you, now and then a glance away and back, sometimes a long stare
 const S_ = life.sac; S_.next -= dt * (idle ? 1 : 0.35);
 if (life.stare > 0) {life.stare -= dt; S_.yawT = S_.pitchT = 0; if (life.stare <= 0) {blink.t = 0; blink.dur = 0.55; blink.amp = 1; blink.next = rnd(1.5, 3);}}
 else if (S_.back > 0) {S_.back -= dt; if (S_.back <= 0) {S_.yawT = rnd(-1, 1); S_.pitchT = rnd(-0.8, 0.8); S_.next = rnd(0.5, 1.6);}}
 else if (S_.next < 0) {
  const still = tAll - look.moved > 1.2;
  const kind = idle ? pick({micro: 6, away: still ? 2.2 : 0.8, down: still ? 1 : 0.3, stare: 0.1 * lv}) : 'micro';
  if (kind === 'micro') {S_.yawT = rnd(-1.6, 1.6); S_.pitchT = rnd(-1.2, 1.2); S_.next = rnd(0.35, 1.8);}
  else if (kind === 'stare') {life.stare = rnd(6, 10); blink.next = 99;}
  else {
   S_.yawT = (Math.random() < 0.5 ? -1 : 1) * rnd(kind === 'away' ? 9 : 2, kind === 'away' ? 24 : 7);
   S_.pitchT = kind === 'down' ? rnd(-12, -7) : rnd(-5, 7);
   S_.back = rnd(0.35, 1.4) * (kind === 'down' ? 1.4 : 1);
   if (Math.random() < 0.45 && blink.t < 0) {blink.t = 0; blink.dur = 0.16; blink.amp = 1;}   // a glance often comes with a blink
  }
 }
 const sr = 1 - Math.exp(-dt * 38); S_.yaw += (S_.yawT - S_.yaw) * sr; S_.pitch += (S_.pitchT - S_.pitch) * sr;   // saccades are fast

 // head: settles into a new slightly-off position every few seconds, slowly, then holds
 const M = life.move; M.next -= dt;
 if (M.next < 0 && idle) {
  M.turnT = rnd(-5, 5) * (0.6 + 0.6 * tw); M.tiltT = rnd(-4, 4) * (0.6 + 0.6 * tw); M.nodT = rnd(-2.5, 2);
  M.rate = Math.random() < 0.15 * lv ? rnd(5, 8) : rnd(0.8, 2);                     // now and then the move is a little too quick
  M.next = rnd(2.5, 7) / lv;
 }
 if (!idle) {M.turnT *= 0.98; M.tiltT *= 0.98; M.nodT *= 0.98;}
 const mr = 1 - Math.exp(-dt * M.rate); M.turn += (M.turnT - M.turn) * mr; M.tilt += (M.tiltT - M.tilt) * mr; M.nod += (M.nodT - M.nod) * mr;

 // a rare tic: a tiny jerk of the head that comes back at once
 life.nextJolt -= dt * lv * (0.4 + tw);
 if (life.nextJolt < 0 && idle) {life.nextJolt = rnd(15, 40); head.snap = 0.11; if (Math.random() < 0.5) head.tiltT = (Math.random() < 0.5 ? -1 : 1) * rnd(1.2, 3) * tw; else head.turnT = (Math.random() < 0.5 ? -1 : 1) * rnd(1.2, 2.8) * tw;
  if (Math.random() < 0.5) microFlick('brows', rnd(0.15, 0.3), 0.05, 0.08, 0.3);}

 // micro-expressions. Small enough that you are not sure you saw them; natural in shape (quick on, slow off, the parts of
 // the face that go together going together); wrong in when they come, how long they stay, and what they are paired with.
 life.nextMicro -= dt * lv;
 if (life.nextMicro < 0 && idle && !emote.yawn && !emote.grin) {
  life.nextMicro = rnd(1.8, 5.5);
  const odd = Math.random() < 0.12 + 0.3 * p;                    // possession does not make them bigger, it makes them wrong
  const smileP = T.lib.smile ? 'smile' : 'wide', sq = T.lib.squint ? ['squint', 1] : ['blink', 0.45];
  const k = pick({brow: 3, corner: 2.4, lips: 2, part: 1.4, knit: 1.3, lids: 1.4, creep: 0.7, echo: 0.5, flash: 0.35 + 0.5 * p});
  if (k === 'brow') microFlick('brows', rnd(0.1, 0.26), rnd(0.07, 0.14), rnd(0.05, 0.35), rnd(0.3, 0.7));                    // a brow flick, as when someone recognises you
  else if (k === 'corner') {                                                                                                // the corners of the mouth, barely
   const w = rnd(0.07, 0.17); microFlick(smileP, w, rnd(0.12, 0.3), rnd(0.1, 0.5), rnd(0.5, 1.1));
   if (!odd) microFlick(sq[0], rnd(0.1, 0.2) * sq[1], 0.2, 0.3, 0.7);                                                        // a real smile reaches the eyes...
   else microFlick('frown', w * 0.9, 0.3, 0.4, 0.9);                                                                         // ...this one meets a frown instead
  }
  else if (k === 'lips') {microFlick('press', rnd(0.14, 0.3), 0.09, rnd(0.15, 0.4), 0.35); if (Math.random() < 0.35) life.micro.push({name: 'press', w: 0.22, a: 0.07, h: 0.1, r: 0.25, t: -0.55});}   // lips press, a swallow
  else if (k === 'part') {microFlick('open', rnd(0.035, 0.085), rnd(0.3, 0.6), odd ? rnd(2.5, 5) : rnd(0.5, 1.4), rnd(0.35, 0.7)); microFlick('brows', 0.08, 0.3, 0.4, 0.6);}   // he almost says something (and sometimes stays that way)
  else if (k === 'knit') microFlick('frown', rnd(0.1, 0.22), rnd(0.1, 0.2), rnd(0.15, 0.5), rnd(0.4, 0.8));
  else if (k === 'lids') microFlick(sq[0], rnd(0.14, 0.3) * sq[1], rnd(0.12, 0.25), rnd(0.3, 1.2), 0.5);                      // the lower lids tighten: he is looking harder
  else if (k === 'creep') {microFlick(smileP, rnd(0.1, 0.19), rnd(3, 5.5), rnd(1.5, 4), rnd(0.25, 0.6)); life.nextMicro += 4;}   // a smile that arrives too slowly to see arriving, then drops
  else if (k === 'echo') {const w = rnd(0.12, 0.2), g = rnd(0.7, 1.1); for (let j = 0; j < (odd ? 3 : 2); j++) life.micro.push({name: 'brows', w, a: 0.08, h: 0.06, r: 0.3, t: -j * g});}   // the same flick again, exactly the same
  else microFlick(Math.random() < 0.5 ? 'laugh' : smileP, rnd(0.12, 0.22), 0.03, 0.05, 0.1);                                 // a twelfth of a second of something else
 }
 // muscle tone: nothing on a living face holds perfectly still, and neither does his
 if (idle) {
  tgt.smile = (tgt.smile || 0) + 0.035 * Math.sin(tAll * 0.23 + 1.3) * Math.sin(tAll * 0.071);
  tgt.brows = (tgt.brows || 0) + 0.04 * Math.sin(tAll * 0.17) * Math.sin(tAll * 0.053 + 2);
  tgt.open += 0.012 * Math.max(0, Math.sin(tAll * 0.7 - 0.6));                                                               // breath, in step with the sway of his head
 }
 for (let i = life.micro.length - 1; i >= 0; i--) {
  const m = life.micro[i]; m.t += dt; const {a, h, r} = m; if (m.t < 0) continue;
  const e = m.t < a ? smooth(m.t / a) : m.t < a + h ? 1 : (1 - smooth((m.t - a - h) / r)) ** 1.6;
  if (m.t > a + h + r) {life.micro.splice(i, 1); continue;}
  tgt[m.name] = (tgt[m.name] || 0) + m.w * e;
 }
}
const clock = new THREE.Clock(); let tAll = 0;
const tgt = {};
renderer.setAnimationLoop(() => {
 const dt = Math.min(0.05, clock.getDelta()); tAll += dt;
 if (!visible || !cur) return;
 const T = cur, p = poss(), G = gapeV() / 100 * (1 + 1.1 * p), tw = twitchV() / 100;
 for (const n of POSE_NAMES) tgt[n] = 0;
 let talking = 0, shout = 0;
 const sp = S.speaking;
 if (sp) {
  const t = sp.clock(), tl = sp.tl;
  if (t > tl.dur + 0.6 && !sp.heard) finish();
  else if (t >= 0) {
   const i = charAt(tl, t + 0.05), amp = sp.heard ? loudness() : 0.75 + 0.25 * Math.sin(t * 23);
   const inside = t + 0.05 >= tl.t0[i] && t + 0.05 < tl.t1[i] + 0.06;
   const v = sp.live ? liveShape() : sp.frames ? formantShape(sp.frames, t + 0.04) : inside ? VIS[tl.vis[i]] : VIS._; shout = tl.emph[i] ? 1 : 0;
   const drive = sp.live || sp.frames ? 1 : sp.heard ? clamp(0.25 + amp * 1.1, 0, 1.25) : amp;
   for (const k in v) tgt[k] += v[k] * (k === 'press' ? 1 : drive);
   sp.jaw = Math.max(v.open || 0, (sp.jaw || 0) * Math.exp(-dt * 4.5)); if (!sp.frames && (!inside || tl.str[i] === ' ')) sp.jaw *= Math.exp(-dt * 14);
   if ((inside || sp.frames) && !v.press) tgt.open = Math.max(tgt.open, sp.jaw * 0.55 * drive);                 // the jaw does not shut between vowels
   tgt.open *= G * (1 + 0.35 * shout); tgt.wide *= 1 + 0.6 * p; tgt.round *= 1 + 0.3 * p;
   if (sp.heard && !sp.frames && !sp.live && amp > 0.12 && inside) tgt.open = Math.max(tgt.open, amp * 0.16 * G);    // any sound at all parts the lips
   tgt.brows += (tl.ask[i] ? 0.9 : 0) + shout * 0.7 * (0.4 + p);
   talking = sp.live ? clamp(live.st.level * 2.5) : 1;
   if ((inside && tl.wordStart[i] && sp.lastWord !== i) || (sp.live && live.st.onset)) {            // each word nudges the head
    sp.lastWord = i; const a = tw * (0.5 + p) * (1 + shout);
    if (!tl.pitch) head.nodT = (2.2 + Math.random() * 3) * a; head.turnT = (Math.random() - 0.5) * 9 * a; head.tiltT = (Math.random() - 0.5) * 7 * a;
    if (Math.random() < 0.07 * p * tw + 0.1 * shout * p) {head.snap = 0.16; head.tiltT = (Math.random() < 0.5 ? -1 : 1) * (10 + 12 * p) * tw;}
   }
   if (tl.pitch) {head.nodT = -8 * tl.pitch[i] * tw * (0.5 + p) * (inside ? 1 : 0.5); if (inside) tgt.brows += Math.max(0, tl.pitch[i]) * 0.55;}   // high notes: chin up, brows up
   if (!sp.live) showCaption(tl, inside ? i : i - 1);
  }
 } else {
  head.nodT *= 0.9; head.turnT *= 0.95; head.tiltT *= 0.95;
  if (after.t > 0) {after.t -= dt; tgt.wide += smooth(after.t / 0.5) * smooth((1.6 - after.t) / 0.35) * (0.55 + 0.6 * p);}   // he is pleased with himself
  if (!STILL) {emote.nextYawn -= dt; if (emote.nextYawn < 0) {emote.nextYawn = 22 + Math.random() * 30; if (Math.random() < 0.6) emote.yawn = 2.6; else emote.grin = 2.4;}}
 }
 const D = danceTick(dt, T);
 if (D.grin > 0) {tgt.wide += 0.5 * D.grin; tgt.brows += 0.3 * D.grin; blink.next = Math.max(blink.next, 1.2);}       // out of the frame he smiles and does not blink
 if (emote.yawn > 0) {emote.yawn -= dt; const u = 1 - emote.yawn / 2.6, e = Math.sin(Math.PI * clamp(u)) ** 1.5; tgt.open += e * G * 0.95; tgt.brows += e * 0.3; head.nodT = -6 * e;}
 if (emote.grin > 0) {emote.grin -= dt; const u = 1 - emote.grin / 2.4, e = smooth(u / 0.3) * smooth((1 - u) / 0.3); tgt.wide += e * (0.9 + 0.7 * p);}
 if (!STILL && !HOLD) lifeTick(dt, p, tw, !sp, T);
 tgt.open = clamp(tgt.open, -0.2, T.maxOpen); tgt.wide = clamp(tgt.wide, -0.6, 1.7);
 if (!STILL && life.stare <= 0) {blink.next -= dt; if (blink.next < 0) {
  blink.t = 0; const k = Math.random(); blink.dur = k < 0.12 ? rnd(0.4, 0.6) : rnd(0.16, 0.24); blink.amp = k > 0.9 ? rnd(0.45, 0.65) : 1;   // mostly ordinary; some slow, some only half-way
  blink.next = Math.random() < 0.12 ? 0.28 : 1.6 + Math.random() * 4.8;}}   // the odd double blink
 if (blink.t >= 0) {blink.t += dt; const u = blink.t / blink.dur; tgt.blink = blink.amp * (u < 0.4 ? u / 0.4 : Math.max(0, 1 - (u - 0.4) / 0.6)); if (u > 1) blink.t = -1;}
 if (HOLD) {for (const n of POSE_NAMES) tgt[n] = 0; HOLD.split(',').forEach(s => {const [n, w] = s.split(':'); tgt[n] = +(w || QS.get('w') || 1);});}
 const fast = 1 - Math.exp(-dt * 24), slow = 1 - Math.exp(-dt * 9);
 for (const n of POSE_NAMES) Wt[n] += (tgt[n] - Wt[n]) * (n === 'open' || n === 'wide' || n === 'round' || n === 'press' || n === 'blink' ? fast : slow);
 applyPoses(T);

 // head: breathing sway, plus whatever the words did to it
 const hr = 1 - Math.exp(-dt * (head.snap > 0 ? 34 : 7)); head.snap -= dt;
 head.nod += (head.nodT - head.nod) * hr; head.turn += (head.turnT - head.turn) * hr; head.tilt += (head.tiltT - head.tilt) * hr;
 const sway = STILL ? 0 : 1, jit = talking * p * tw;
 const LM = life.move;
 eH.set(rad(head.nod + D.nod + LM.nod * sway + Math.sin(tAll * 0.7) * 0.9 * sway + Math.sin(tAll * 31) * 0.5 * jit - 1.5), rad(head.turn + D.turn + LM.turn * sway + Math.sin(tAll * 0.43) * 1.8 * sway + look.x * 3 * sway), rad(head.tilt + LM.tilt * sway + Math.sin(tAll * 0.31) * 1.0 * sway + Math.sin(tAll * 37) * 0.4 * jit), 'YXZ');
 qH.setFromEuler(eH); U.q.value.set(qH.x, qH.y, qH.z, qH.w);
 look.idle += dt; if (look.drag == null && look.idle > 3) look.yawT *= Math.exp(-dt * 1.2);
 look.yaw += (look.yawT - look.yaw) * (1 - Math.exp(-dt * 8)); T.spin.rotation.y = rad(look.yaw + D.spin); T.spin.rotation.z = D.rz; T.spin.scale.setScalar(D.sc); T.spin.position.set(T.pivotV.x + D.px, T.pivotV.y + D.py, T.pivotV.z);

 // eyes: on you, until he gets loud
 const roll = talking * shout * p; gaze.roll += (roll - gaze.roll) * (1 - Math.exp(-dt * 6));
 const gy = clamp(look.x * 16 - look.yaw * 0.5 - LM.turn * 0.85, -30, 30) * (STILL ? 0 : 1), gp = clamp(-look.y * 11 + LM.nod * 0.85, -16, 18) * (STILL ? 0 : 1) + gaze.roll * 26;   // his eyes stay on you while his head wanders
 gaze.yaw += (gy - gaze.yaw) * (1 - Math.exp(-dt * 12)); gaze.pitch += (gp - gaze.pitch) * (1 - Math.exp(-dt * 12));
 const gY = gaze.yaw + (STILL ? 0 : life.sac.yaw), gP = gaze.pitch + (STILL ? 0 : life.sac.pitch);
 T.eyes.forEach((o, k) => {qy.setFromAxisAngle(YA, rad(gY + (k ? 1 : -1) * gaze.roll * 9)); qx.setFromAxisAngle(XA, rad(-gP)); qx.multiply(qy); o.userData.u.uGazeQ.value.set(qx.x, qx.y, qx.z, qx.w);});

 // the light in the throat
 const openAmt = clamp(Wt.open / 1.0, 0, 1.6), fl = 0.82 + 0.18 * Math.sin(tAll * 19) * Math.sin(tAll * 7.3);
 const glow = openAmt * (glowV() / 100) * (0.15 + 1.1 * p) * fl;
 U.glow.value = glow * 2.2;
 const stretch = 0.034 * clamp(Wt.open, 0, 2);
 T.cav.scale.set(0.036, 0.042 + stretch * 0.5, 0.046); tmp.copy(T.cavC); tmp.y -= stretch * 0.5; T.cav.position.copy(tmp.sub(T.pivotV).applyQuaternion(qH).add(T.pivotV)); T.cav.quaternion.copy(qH);
 T.cav.material.color.setRGB(0.05 + glow * 5.5, 0.006 + glow * 1.25, 0.004 + glow * 0.16);
 tmp.copy(T.mouthC); tmp.y -= 0.004; tmp.z += 0.012; tmp.sub(T.pivotV).applyQuaternion(qH).applyAxisAngle(YA, rad(look.yaw + D.spin)).multiplyScalar(D.sc).add(T.pivotV); tmp.x += D.px; tmp.y += D.py;
 throat.position.copy(tmp); throat.intensity = glow * 0.07;
 under.intensity = (talking * 0.2 + openAmt * 0.25) * p * (glowV() / 100) * fl * 0.1;
 dishMat.emissive.setRGB(0.5, 0.04, 0.015).multiplyScalar(glow * 0.012);
 renderer.render(scene, camera);
});

/* ------------------------------------------------------------------ wiring */
const LINES = ['Good evening. I am a normal bust.', 'Reviewer two has concerns.', 'I have ALWAYS been inside the wall!', 'Please rate your experience from one to teeth.', 'Is that your real face?', 'The yawn is coming from inside the house.', 'Mmm. Papa bought my mouth at a yard sale.', 'Your abstract was received. It is in my mouth now.'];
const linesEl = $('lines'); let lineI = Math.floor(Math.random() * LINES.length);
{const b = document.createElement('button'); b.textContent = 'Give him a line'; b.onclick = () => {lineI = (lineI + 1) % LINES.length; $('text').value = LINES[lineI]; count();}; linesEl.appendChild(b);}
function count() {$('count').textContent = `${$('text').value.length} / ${MAXLEN}`;}
$('text').addEventListener('input', count);
let readT = -99;
$('text').addEventListener('input', () => {              // he reads what you are typing: a glance down at the box, now and then
 if (STILL || S.speaking || tAll - readT < rnd(2.5, 6) || life.stare > 0) return; readT = tAll;
 const S_ = life.sac; S_.yawT = rnd(-3, 3); S_.pitchT = rnd(-11, -7); S_.back = rnd(0.3, 0.8);
 if (Math.random() < 0.4) microFlick('brows', rnd(0.1, 0.2), 0.1, 0.15, 0.5);
});
$('text').addEventListener('keydown', e => {if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {e.preventDefault(); speak();}});
goBtn.onclick = () => (mode === 'sing' ? sing() : mode === 'listen' ? listen() : speak());
$('hearSrc').addEventListener('change', hearNote); hearNote();
if (store.get('dance') === '0') $('danceBtn').setAttribute('aria-pressed', 'false');
$('danceBtn').onclick = () => {const on = !danceOn(); $('danceBtn').setAttribute('aria-pressed', on); store.set('dance', on ? '1' : '0'); if (!on) dance.tgt = 0; else if (S.speaking && S.speaking.src && S.speaking.live && S.speaking.src.buffer) {const bt = beatsOf(S.speaking.src.buffer), c = S.speaking.clock; if (bt) danceStart(bt, () => c() - 0.07);}};
$('hearFile').addEventListener('change', () => {const f = $('hearFile').files[0]; $('hearFileName').textContent = f ? f.name : 'Choose a song'; $('hearFileName').parentElement.classList.toggle('set', !!f);});
document.querySelectorAll('#mode button').forEach(b => b.onclick = () => setMode(b.dataset.m));
$('song').addEventListener('change', songNote);
for (const [inp, lab, empty] of [['ustxt', 'ustxtName', 'Song file (.txt)'], ['usaudio', 'usaudioName', 'Music (optional)']]) $(inp).addEventListener('change', () => {const f = $(inp).files[0]; $(lab).textContent = f ? f.name : empty; $(lab).parentElement.classList.toggle('set', !!f);});
fetch('songs/index.json?v=1').then(r => r.json()).then(list => {
 SONGS = list; const sel = $('song'), g = document.createElement('optgroup'); g.label = 'Old songs, sung by SAM';
 list.forEach(x => {const o = document.createElement('option'); o.value = x.id; o.textContent = x.title + ' · ' + x.by; g.appendChild(o);}); sel.appendChild(g);
 const o = document.createElement('option'); o.value = 'own'; o.textContent = 'Your own UltraStar file…'; sel.appendChild(o); songNote();
 if (QS.get('mode') === 'sing') setMode('sing');
}).catch(() => {});
$('key').value = store.get('key') || '';
$('key').addEventListener('change', () => {store.set('key', ownKey() || null); S.keyError = false; fetchEleven();});
$('voice').addEventListener('change', () => {store.set('voice2', $('voice').value); voiceNote();});
if ('speechSynthesis' in window) {loadDeviceVoices(); speechSynthesis.addEventListener('voiceschanged', loadDeviceVoices);}
fetchEleven();
$('text').value = QS.get('say') || ''; count();
if (!QS.has('say') && matchMedia('(hover: hover) and (pointer: fine)').matches) $('text').focus({preventScroll: true});   // on a computer, start with the real cursor in the box
chooseTake(+(QS.get('take') || store.get('take') || 4));

/* ------------------------------------------------------------------ Invisible Hands: let other apps turn his dials */
const lin = (v, lo, hi) => lo + clamp(v) * (hi - lo), unlin = (x, lo, hi) => clamp((x - lo) / (hi - lo));
function slider(id, lo, hi, label) {          // a Workshop slider, as a knob others can turn
 const el = $(id);
 return {id, label, get: () => unlin(+el.value, lo, hi), set: v => {el.value = Math.round(lin(v, lo, hi)); el.dispatchEvent(new Event('input'));}};
}
/* ------------------------------------------------------------------ Invisible Dongles: his voice through other apps' sound */
// Sealed dongles from the Invisible Dongles site (same origin on linglab.org; ?dongles=<base> to point elsewhere).
// The mouth reads the voice before the chain, so it keeps its timing whatever the dongles do to the sound.
const DG_BASE = new URL(QS.get('dongles') || '/invisibledongles/', location.href).href;
const DG_OFFER = [['crest', 'Adult, narrow'], ['pitch', 'Deep'], ['vocoder', 'Low drone'], ['scratch', 'Hands off']];
const addScript = src => new Promise((ok, no) => {const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s);});
const dgLoad = Promise.race([
 (async () => {
  if (!globalThis.InvisibleDongles) await addScript(DG_BASE + 'invisible-dongles.js');
  return Promise.all(DG_OFFER.map(([id, pre]) => InvisibleDongles.load(null, `${DG_BASE}dongles/${id}/dongle.json`, {preset: pre, sealedOnly: true})));
 })(),
 new Promise((_, no) => setTimeout(() => no(new Error('dongles took too long')), 8000)),
]).catch(err => {console.warn('dongles', err); $('dgNote').textContent = 'The dongles did not load. He sounds as he always does.'; return [];});

let hands = null;
dgLoad.then(ds => {
 startHands(ds);
 if (!ds.length) return;
 const fx = (QS.get('fx') ?? store.get('fx') ?? '').split(',').filter(Boolean);
 dgChain = InvisibleDongles.chain({dongles: ds, order: fx, empty: 'pass', label: 'What his voice goes through', hands, onchange: o => store.set('fx', o.join(','))});
 $('dongles').append(dgChain.el); $('dgNote').textContent = 'Plug his voice into sound engines from other apps, in any order. They change what you hear, not how his mouth moves. Not for the device\'s own voices, which the browser keeps to itself.';
 if (ctx) {try {voiceOut.disconnect(ctx.destination);} catch {} dgChain.connect(ctx, voiceOut, ctx.destination);}
});
function startHands(ds) {
hands = globalThis.InvisibleHands ? InvisibleHands.create({
 app: 'rightmare', name: 'Rightmare',
 params: [
  slider('poss', 0, 100, 'Possession'), slider('gape', 50, 200, 'Jaw travel'), slider('glow', 0, 200, 'Throat light'),
  slider('twitch', 0, 200, 'Head twitch'), slider('sub', 0, 100, 'Voice from below'),
  {id: 'turn', label: 'Turn his head', get: () => unlin(look.yawT, -60, 60), set: v => {look.yawT = lin(v, -60, 60); look.idle = 0;}},
  {id: 'yawn', label: 'Yawn', kind: 'trig', get: () => 0, set: v => {if (v > 0.5 && emote.yawn <= 0) emote.yawn = 2.6;}},
  {id: 'grin', label: 'Grin', kind: 'trig', get: () => 0, set: v => {if (v > 0.5 && emote.grin <= 0) emote.grin = 2.4;}},
  {id: 'blink', label: 'Blink', kind: 'trig', get: () => 0, set: v => {if (v > 0.5 && blink.t < 0) {blink.t = 0; blink.dur = 0.2; blink.amp = 1;}}},
  {id: 'stare', label: 'Stare', kind: 'trig', get: () => 0, set: v => {if (v > 0.5 && life.stare <= 0) {life.stare = 7; blink.next = 99;}}},
  ...ds.flatMap(d => d.handsParams()),
 ],
 outs: [
  {id: 'mouth', label: 'Mouth open', get: () => clamp(Wt.open / 1.4)},
  {id: 'grin', label: 'Grin', get: () => clamp((Wt.wide + Wt.smile) / 1.2)},
  {id: 'speaking', label: 'Speaking', get: () => S.speaking ? 1 : 0},
  {id: 'eyes', label: 'Eyes (left to right)', get: () => clamp(0.5 + (gaze.yaw + life.sac.yaw) / 60)},
 ],
}) : null;
if (hands) {
 for (const id of ['poss', 'gape', 'glow', 'twitch', 'sub']) {
  $(id).addEventListener('input', e => {if (e.isTrusted) hands.recenter(id);});    // your own hand wins; a running swing follows it
  $(id).parentElement.querySelector('span').append(' ', hands.tag(id));
 }
 canvas.addEventListener('pointerdown', () => hands.recenter('turn'));
 $('yawn').append(' ', hands.tag('yawn')); $('grin').append(' ', hands.tag('grin'));
 const box = document.createElement('div'); box.className = 'hands-box';
 const h = document.createElement('p'); h.className = 'note'; h.textContent = 'Invisible Hands: let another app, or someone in another tab or country, turn these dials, make him yawn, grin, blink or stare, and turn his head. His mouth and eyes come out as signals they can use.';
 box.append(h, hands.panel()); $('workshop').append(box);
 if (new URLSearchParams(location.search).has('room')) $('workshop').open = true;
}
}
let fpsN = 0, fpsT = performance.now(); (function tick() {fpsN++; requestAnimationFrame(tick);})();
window.RM = {sing, setMode, listen, live, dance, dancer, camera, samRender, formantShape, SAM_VOICES, fps() {const n = fpsN / ((performance.now() - fpsT) / 1000); fpsN = 0; fpsT = performance.now(); return Math.round(n);}, TAKES, scene, speak, say(t) {$('text').value = t; count(); return speak();}, take: chooseTake, emote, life, lifeTick, get hands() {return hands;}, get dongles() {return dgChain;}, dgLoad, get audio() {return {ctx, voiceOut};}, get cur() {return cur;}, weights: Wt, state: S, yaw(d) {look.yawT = d; look.idle = -1e9;}, buildTimeline, visemes};
