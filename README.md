# Rightmare

Type a line and a sculpted bust of Sam Ling says it, in a round frame, with a mouth that opens further than his does.

Live at https://linglab.org/rightmare/

## How it works

- **The head** is one of the four Sam sculpts from [Scultera](https://linglab.org/scultera/sam.html) (`models/take1.glb` to `take4.glb`). You pick which.
- **The mouth shapes** are real frames from the videos those sculpts were tracked from: the widest yawn, the broadest grin, a pucker, a blink, raised brows. `tools/poses.py` picks the frames and writes `models/poses.json`.
- **Speech** comes from ElevenLabs, which returns the start and end time of every character along with the audio. Each letter is mapped to a blend of those poses (`a` is mostly yawn, `ee` is mostly grin, `m` presses the lips), the loudness of the audio scales it, and the Possession dial pushes the yawn past where his jaw stopped.
- **The throat** is a dark shell inside the head that lights up as the jaw opens. Without it you would see through the mouth and out the back of his skull.
- If the ElevenLabs relay is not available, the page uses the device's built-in voice and estimates the timing.

## The voice relay

`relay/` is a small Cloudflare Worker that holds the ElevenLabs key. It speaks lines of up to 240 characters, only in ElevenLabs' stock voices (never voices cloned or designed on the account), a few lines per visitor per ten minutes, with a daily character ceiling. The limits are in `relay/wrangler.toml`. It does not store what people type.

It deploys from GitHub Actions (`Deploy voice relay`) once the repository has two secrets:

- `CLOUDFLARE_API_TOKEN`: a Cloudflare token from the "Edit Cloudflare Workers" template
- `ELEVENLABS_API_KEY`: an ElevenLabs API key with text-to-speech and voices-read permission

The page expects the Worker at `https://rightmare-relay.samuelling.workers.dev`; `?relay=<url>` overrides it.

## Test aids

`?take=2`, `?pose=open:1.5,wide:0.4` (hold a pose), `?still` (no idle motion), `?mute` (skip the relay), `?slow=0.2` (slow-motion mouth), `?debug=mouth` (show the throat mask).

three.js is vendored under `vendor/` (MIT).
