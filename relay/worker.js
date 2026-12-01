// Rightmare voice relay. Holds the ElevenLabs key so the page never sees it.
// GET  /voices            -> {voices:[{id,name,tags}], max}
// POST /speak {text,voice} -> {audio (base64 mp3), alignment (per-character times)}
// It only speaks short lines, only in ElevenLabs' stock voices, and stops for the day at a character ceiling.
const ORIGINS = ['https://linglab.org', 'https://www.linglab.org', 'https://samuelling.github.io'];
const EL = 'https://api.elevenlabs.io';

function cors(req) {
  const o = req.headers.get('origin') || '';
  const ok = ORIGINS.includes(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
  return {'access-control-allow-origin': ok ? o : ORIGINS[0], 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', vary: 'origin'};
}
const json = (req, body, status = 200, extra = {}) => new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json', ...cors(req), ...extra}});

async function voices(env, ctx) {
  const cache = caches.default, keyReq = new Request('https://rightmare.internal/voices-v1');
  const hit = await cache.match(keyReq);
  if (hit) return hit.json();
  const r = await fetch(`${EL}/v2/voices?page_size=100&voice_type=default`, {headers: {'xi-api-key': env.ELEVENLABS_API_KEY}});
  if (!r.ok) throw new Error('voices ' + r.status);
  const only = (env.VOICES || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  const list = ((await r.json()).voices || [])
    .filter(v => v.category === 'premade')                       // never the account's own cloned or designed voices
    .filter(v => !only.length || only.includes(v.voice_id.toLowerCase()) || only.includes(v.name.split(' - ')[0].toLowerCase()))
    .map(v => ({id: v.voice_id, name: v.name, tags: ['gender', 'accent', 'descriptive', 'description'].map(k => v.labels && v.labels[k]).filter(x => typeof x === 'string').slice(0, 3)}));
  ctx.waitUntil(cache.put(keyReq, new Response(JSON.stringify(list), {headers: {'content-type': 'application/json', 'cache-control': 'max-age=21600'}})));
  return list;
}

async function sha(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].slice(0, 9).map(b => b.toString(16).padStart(2, '0')).join('');
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors(req)});
    if (url.pathname === '/' || url.pathname === '/status') return json(req, {ok: true, configured: !!env.ELEVENLABS_API_KEY});
    if (!env.ELEVENLABS_API_KEY) return json(req, {error: 'The relay has no ElevenLabs key yet.'}, 503);
    const MAX = +(env.MAX_CHARS || 240);

    if (url.pathname === '/voices' && req.method === 'GET') {
      try {return json(req, {voices: await voices(env, ctx), max: MAX}, 200, {'cache-control': 'public, max-age=600'});}
      catch (e) {return json(req, {error: 'Could not list voices.'}, 502);}
    }

    if (url.pathname === '/speak' && req.method === 'POST') {
      let body; try {body = await req.json();} catch {return json(req, {error: 'Bad request.'}, 400);}
      const text = String(body.text || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (!text) return json(req, {error: 'Nothing to say.'}, 400);
      if (text.length > MAX) return json(req, {error: `Keep it under ${MAX} characters.`}, 413);
      let list; try {list = await voices(env, ctx);} catch {return json(req, {error: 'Could not list voices.'}, 502);}
      const voice = list.find(v => v.id === body.voice);
      if (!voice) return json(req, {error: 'That voice is not on the list.'}, 400);

      // limits: a few lines per visitor per ten minutes, and a ceiling on characters per day for everyone together
      const now = new Date(), day = now.toISOString().slice(0, 10), bucket = Math.floor(now.getTime() / 600000);
      const who = await sha((req.headers.get('cf-connecting-ip') || 'x') + day);
      const kIp = `ip:${who}:${bucket}`, kDay = `day:${day}`;
      const [nIp, nDay] = (await Promise.all([env.KV.get(kIp), env.KV.get(kDay)])).map(x => +(x || 0));
      if (nIp >= +(env.PER_IP_10MIN || 8)) return json(req, {error: 'He needs to rest his jaw. Try again in a few minutes.'}, 429);
      if (nDay + text.length > +(env.DAILY_CHARS || 12000)) return json(req, {error: 'He has said enough for today. The device voice still works.'}, 429);
      ctx.waitUntil(Promise.all([env.KV.put(kIp, String(nIp + 1), {expirationTtl: 1500}), env.KV.put(kDay, String(nDay + text.length), {expirationTtl: 172800})]));

      const r = await fetch(`${EL}/v1/text-to-speech/${encodeURIComponent(voice.id)}/with-timestamps?output_format=mp3_44100_64`, {
        method: 'POST', headers: {'content-type': 'application/json', 'xi-api-key': env.ELEVENLABS_API_KEY},
        body: JSON.stringify({text, model_id: env.MODEL || 'eleven_flash_v2_5'}),
      });
      if (!r.ok) return json(req, {error: r.status === 401 ? 'The relay\'s ElevenLabs key was refused.' : r.status === 429 ? 'ElevenLabs is busy or out of credits.' : 'ElevenLabs could not make that line.'}, 502);
      const j = await r.json();
      return json(req, {audio: j.audio_base64, alignment: j.alignment || j.normalized_alignment || null});
    }
    return json(req, {error: 'Not found.'}, 404);
  },
};
