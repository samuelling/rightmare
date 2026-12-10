# Rightmare

Type a line and a sculpted bust of Sam says it, in a round frame, with a mouth that opens further than his does.

Live at https://linglab.org/rightmare/

## How it works

- **The head** is one of the four Sam sculpts from [Scultera](https://linglab.org/scultera/sam.html) (`models/take1.glb` to `take4.glb`). You pick which.
- **The mouth shapes** are real frames from the videos those sculpts were tracked from: the widest yawn, the broadest grin, a pucker, a blink, raised brows. `tools/poses.py` picks the frames and writes `models/poses.json`.
- **The default voice is SAM** (Software Automatic Mouth, 1982), running in the page, so it sounds the same on every device. SAM builds speech from three formants, and Rightmare reads them frame by frame: the first formant sets how far the jaw opens (the yawn), the second sets the lips (high is the grin, low is the pucker), and a low first formant with sound still coming out is an `m`. The Possession dial pushes the yawn past where his jaw stopped.
- **Device voices** (the phone's or computer's own, including Apple's novelty voices) are listed too. The browser does not share their audio, so letters are mapped to poses (`a` is mostly yawn, `ee` is mostly grin, `m` presses the lips) and re-timed at each word.
- **ElevenLabs voices** appear once the relay below is deployed. ElevenLabs returns the start and end time of every character with the audio, and the loudness of the audio scales the mouth.
- **Idle life.** When nobody is making him talk he is still never quite still (`lifeTick` in `app.js`). His eyes make small drifts around you, glance away and come back, and now and then lock on and stop blinking for several seconds. His head settles into a new slightly-off position every few seconds while his eyes stay on you. Blinks vary: some slow, some half-way, the odd double. Micro-expressions are kept small enough that you are not sure you saw them (a brow flick, the corners of the mouth, lips pressing, lids tightening, lips parting as if to speak), natural in shape but wrong in timing: a smile that meets a frown, a flick repeated exactly, a smile that arrives too slowly to see arriving. He glances down at the box while you type. The Possession dial makes these more frequent and more wrong, not bigger. `?still` turns all of it off.
- **The throat** is a dark shell inside the head that lights up as the jaw opens. Without it you would see through the mouth and out the back of his skull.

## Invisible Hands

Rightmare has [Invisible Hands](https://linglab.org/invisiblehands/) in it (`vendor/invisible-hands.js`; the panel is at the bottom of the Workshop). Anyone in the same room can turn Possession, Jaw travel, Throat light, Head twitch and Voice from below, turn his head, and make him yawn, grin, blink or stare. He publishes four outputs others can plug in: Mouth open, Grin, Speaking, and Eyes (left to right). Nothing that speaks, loads a take, or touches the ElevenLabs key is exposed. `?room=<code>` joins a room and opens the Workshop.

## Invisible Dongles

Under **Whose voice**, his voice can go through sealed [Invisible Dongles](https://linglab.org/invisibledongles/) from other apps: Jan's dinosaur crest, the newsroom pitch shifter, the robot voice, and the scratcher, in any order (← → × on each, + to add). They load from `/invisibledongles/` on the same site (`?dongles=<base>` points elsewhere), only sealed ones are accepted, and if they don't load he sounds as before. Everything he says, sings or plays in Listen mode meets in one bus (`voiceOut`) after the Voice-from-below mix and goes through the chain; the mouth reads the sound before the chain, so its timing doesn't change. The device's own voices never reach Web Audio, so they skip the chain. The order is remembered in the browser; `?fx=crest,pitch` sets it in a link. The dongles' knobs are on Invisible Hands as `crest-…`, `pitch-…`, `vocoder-…`, `scratch-…`.

## Sing mode (horror karaoke)

Sing mode reads songs in the UltraStar `.txt` karaoke format (the format of UltraStar Deluxe, Vocaluxe and Performous: one line per note with a start beat, a length, a pitch and a syllable). `karaoke.js` holds the parser and the singer.

- **Bundled songs** (`songs/`): Daisy Bell (1892), Amazing Grace (1779), Row, Row, Row Your Boat (1852) and Twinkle, Twinkle, Little Star (1806). Words and tunes are in the public domain; the transcriptions are ours (`tools/make_songs.py`), released under CC0. There are no recordings: SAM sings them.
- **How SAM sings:** each word goes through SAM's own text-to-phoneme rules and is split into one group of phonemes per note. The vowel is repeated until the syllable fills the note, SAM's pitch is set to the nearest whole-number period, and the result is resampled by a percent or two to land on the note. SAM is only in tune low down, so songs are moved down by whole octaves until the top note is at or under G3. A soft reed organ doubles the tune an octave up.
- **Your own song:** choose an UltraStar `.txt`, and optionally the music file. With music, the recording plays and he mouths each syllable on its note, holding the vowel, with the loudness of the recording setting how far the jaw drops. Without music, SAM sings the notes. Files are read in the browser and are not uploaded anywhere.
- High notes tip his chin and brows up.

## Listen mode (live lip-sync)

The third switch, **Listen**, drives the mouth from live sound instead of from text. Three sources:

- **Jan's songs.** Six songs made by Jan (`songs/song-a.mp3` to `song-f.mp3`, listed as Song A to Song F), included with his permission. Song A is the default. They are his work, not public domain: ask before reusing them.
- **Your microphone.** He copies your mouth as you talk or sing. The mic turns off on Stop and whenever the page is hidden.
- **A song from your device.** Any audio file the browser can decode. It plays locally; the mouth follows the singer.

How it works (`listen.js`): every animation frame a 2048-sample block is band-limited to the voice range (180 Hz to 4.2 kHz), decimated to about 11 kHz, and fitted with a 12-pole linear-prediction filter (autocorrelation + Levinson-Durbin). The two lowest peaks of that filter's envelope are the vowel formants: F1 opens the jaw, F2 spreads or rounds the lips, the same mapping the SAM voice uses. A high zero-crossing rate means a hiss (s, sh, f), which bares the teeth instead.

Picking the vocals out of a full mix uses the cheap studio trick, not a neural separator: lead vocals are almost always panned dead centre, so the analysis runs on mid, (L+R)/2, and is scaled down when the side, (L-R)/2, is as loud as the middle. Good with a clear lead vocal; a loud centred snare or guitar solo will still move his mouth. Because a full mix never goes quiet, loudness is measured above a floor that drops at once to any quiet moment and creeps up over a few seconds, so the mouth follows syllables instead of the bed they sit on. Playback of a file is delayed 70 ms so sound and mouth line up.

Nothing is recorded, stored or uploaded from the microphone or from your own files. For word-accurate singing, use Sing mode with an UltraStar file instead.

## The dance

Jan's idea. With **Dance** on (the default, next to the song menu in Listen mode), a song lets him out. It works for Jan's songs and for your own files; not for the microphone. Stop, the end of the song, or turning Dance off puts him back in the frame.

**Getting out** (about three seconds, `CRAWL` in `dance.js`): the light in the niche goes out. Something small comes up out of the dark in three lurches, on arms that are too long. A hand takes hold of the rim, then the other. He looks at you with his head on one side, then pulls himself through face first. The legs unfold out of the hole behind him and he lands on all fours while the frame shrinks away into the top corner. Then he stands up, slowly.

**The dancing** is meant to be a creepy man dancing to music, not a happy one:

- Slow things run on a four-beat cycle, so the beat only nudges him. The spine is in two halves, which lets a wave climb the body: hips, then ribs, then the head arriving last.
- Six moves, eight beats each: a slink, a hip grind with one hand behind his head, a creep toward you with his head on one side and his hands up, a marionette fold with loose arms that arrive late, a spider squat looking up at you, and a sideways sidle with a wave running through his arms.
- Now and then he sticks for half a beat and catches up, like film with frames missing, or his head twitches to one side. Every 32 beats the bust turns all the way round on its stick.
- He smiles and does not blink.

How it works (`dance.js`):

- **The beat** is found once, when the song is decoded: a 100-per-second onset curve (rise in log energy, bass counted double), its autocorrelation for the tempo, a comb for the exact period and phase, then a walk along the song that lets each beat lean toward the nearest hit so a drifting band does not leave him off the beat by the end. Under 100 ms for a two-minute song.
- **The body** is a flat chalk stick figure placed by hand every frame from a "spec": where the hips, chest, hands and feet are. Elbows and knees come from two-bone reach, so feet stay planted and hands stay on the rim. The crawl, the landing and the dance are all specs, so one blends into the next.
- **The frame** is still the page's SVG ring. While he is out the canvas covers the page from the title to the caption, see-through; script moves the ring, and the same numbers say where the hole is in the body's own units, which is how his hands find the rim.
- **The camera** starts exactly where the porthole had him (same pixels, bigger canvas) and pulls back until the whole figure fits. Moves get bigger when the song is loud.

## In season

In December a wreath hangs round the frame, with berries, a bow and a string of lights that twinkle (`wreath.js`, drawn as SVG from a fixed seed so it is the same wreath every time). During Hanukkah the lights are blue; the wreath also goes up for any day of Hanukkah that falls outside December. Hanukkah is worked out from the browser's own Hebrew calendar (eight days from 25 Kislev, starting at 4 pm the evening before), so there is no table of dates to keep up. The frame shrinks by about a tenth while the wreath is up so it fits where the frame was, and when he climbs out to dance the wreath goes with the frame.

Test with `?season=xmas`, `?season=hanukkah`, `?season=none` or `?date=2027-12-25`.

## The voice relay

`relay/` is a small Cloudflare Worker that holds the ElevenLabs key. It speaks lines of up to 240 characters, only in ElevenLabs' stock voices (never voices cloned or designed on the account), a few lines per visitor per ten minutes, with a daily character ceiling. The limits are in `relay/wrangler.toml`. It does not store what people type.

It deploys from GitHub Actions (`Deploy voice relay`) once the repository has two secrets:

- `CLOUDFLARE_API_TOKEN`: a Cloudflare token from the "Edit Cloudflare Workers" template
- `ELEVENLABS_API_KEY`: an ElevenLabs API key with text-to-speech and voices-read permission

The page expects the Worker at `https://rightmare-relay.samuelling.workers.dev`; `?relay=<url>` overrides it.

## Test aids

`?take=2`, `?pose=open:1.5,wide:0.4` (hold a pose), `?still` (no idle motion), `?mute` (skip the relay), `?slow=0.2` (slow-motion mouth), `?debug=mouth` (show the throat mask).

## Third-party code

- three.js is vendored under `vendor/` (MIT).
- `vendor/sam.js` is [sam-js](https://github.com/discordier/sam) by Christian Schiffler, a JavaScript port of SAM, with three small changes applied by `tools/build_sam.py` so the page can read SAM's formant frames. Its author publishes it without an open-source licence, because it descends from a reverse-engineered copy of the original program. It is included here on that understanding.
