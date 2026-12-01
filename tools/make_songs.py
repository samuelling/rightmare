"""Write the bundled karaoke songs as UltraStar .txt files (songs/*.txt) plus songs/index.json.

All four are in the public domain (words and tunes published long before 1929); the transcriptions here are ours
and are released under CC0. Notation below: syllable:note:length-in-quarter-notes, '/' ends a lyric line,
'~' carries the previous syllable onto another note, a syllable starting with '_' begins a new word."""
import json, re, sys
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def pitch(n):                                   # UltraStar pitch: 0 is C4
    m = re.fullmatch(r'([A-G])([#b]?)(\d)', n); return NOTE[m[1]] + {'#': 1, 'b': -1, '': 0}[m[2]] + 12 * (int(m[3]) - 4)
SONGS = [
 dict(id='daisy', title='Daisy Bell', artist='Harry Dacre, 1892', bpm=126, body='''
  _Dai:G4:3 sy:E4:3 _Dai:C4:3 sy:G3:3 /
  _give:A3:1 _me:B3:1 _your:C4:1 _an:A3:2 swer:C4:1 _do:G3:5 R:1 /
  _I'm:D4:3 _half:G4:3 _cra:E4:3 zy:C4:3 /
  _all:A3:1 _for:B3:1 _the:C4:1 _love:D4:2 _of:E4:1 _you:D4:5 /
  _It:E4:1 _won't:F4:1 _be:E4:1 _a:D4:1 _sty:G4:2 lish:E4:1 _mar:D4:1 riage:C4:4 /
  _I:D4:1 _can't:E4:2 _af:C4:1 ford:A3:2 _a:C4:1 _car:A3:1 riage:G3:4 /
  _but:G3:1 _you'll:C4:2 _look:E4:1 _sweet:D4:2 _up:G3:1 on:C4:2 _the:E4:1 _seat:D4:1 _of:E4:1 _a:F4:1 /
  _bi:G4:1 cy:E4:1 cle:C4:1 _built:D4:2 _for:G3:1 _two:C4:5'''),
 dict(id='grace', title='Amazing Grace', artist='John Newton, 1779', bpm=84, body='''
  _A:D4:1 ma:G4:2 zing:B4:.5 ~:G4:.5 _grace:B4:2 _how:A4:1 _sweet:G4:2 _the:E4:1 _sound:D4:2 /
  _that:D4:1 _saved:G4:2 _a:B4:.5 ~:G4:.5 _wretch:B4:2 _like:A4:1 _me:D5:5 /
  _I:B4:1 _once:D5:1.5 ~:B4:.5 _was:D5:.5 ~:B4:.5 _lost:G4:2 _but:D4:1 _now:E4:1.5 ~:G4:.5 _am:G4:.5 ~:E4:.5 _found:D4:2 /
  _was:D4:1 _blind:G4:2 _but:B4:.5 ~:G4:.5 _now:B4:2 _I:A4:1 _see:G4:5'''),
 dict(id='row', title='Row, Row, Row Your Boat', artist='traditional, 1852', bpm=112, body='''
  _Row:C4:1.5 _row:C4:1.5 _row:C4:1 _your:D4:.5 _boat:E4:1.5 /
  _gent:E4:1 ly:D4:.5 _down:E4:1 _the:F4:.5 _stream:G4:3 /
  _mer:C5:.5 ri:C5:.5 ly:C5:.5 _mer:G4:.5 ri:G4:.5 ly:G4:.5 _mer:E4:.5 ri:E4:.5 ly:E4:.5 _mer:C4:.5 ri:C4:.5 ly:C4:.5 /
  _life:G4:1 _is:F4:.5 _but:E4:1 _a:D4:.5 _dream:C4:3'''),
 dict(id='twinkle', title='Twinkle, Twinkle, Little Star', artist='Jane Taylor, 1806', bpm=108, body='''
  _Twin:C4:1 kle:C4:1 _twin:G4:1 kle:G4:1 _lit:A4:1 tle:A4:1 _star:G4:2 /
  _how:F4:1 _I:F4:1 _won:E4:1 der:E4:1 _what:D4:1 _you:D4:1 _are:C4:2 /
  _Up:G4:1 _a:G4:1 bove:F4:1 _the:F4:1 _world:E4:1 _so:E4:1 _high:D4:2 /
  _like:G4:1 _a:G4:1 _dia:F4:1 mond:F4:1 _in:E4:1 _the:E4:1 _sky:D4:2 /
  _Twin:C4:1 kle:C4:1 _twin:G4:1 kle:G4:1 _lit:A4:1 tle:A4:1 _star:G4:2 /
  _how:F4:1 _I:F4:1 _won:E4:1 der:E4:1 _what:D4:1 _you:D4:1 _are:C4:2'''),
]
index = []
for s in SONGS:
    out = [f"#TITLE:{s['title']}", f"#ARTIST:{s['artist']}", "#LANGUAGE:English", "#CREATOR:Rightmare (transcription CC0)", f"#BPM:{s['bpm']}", "#GAP:0"]
    beat = 0
    for tok in s['body'].split():
        if tok == '/': out.append(f"- {beat}"); continue
        if tok.startswith('R:'): beat += round(float(tok[2:]) * 4); continue       # a rest
        syl, note, q = tok.split(':'); n = round(float(q) * 4)
        text = ' ' + syl[1:] if syl.startswith('_') else syl
        out.append(f": {beat} {max(1, n - (1 if n > 2 else 0))} {pitch(note)} {text}"); beat += n      # leave a breath before the next note
    out.append("E")
    open(f"songs/{s['id']}.txt", "w").write("\n".join(out) + "\n")
    index.append(dict(id=s['id'], title=s['title'], by=s['artist'], file=f"songs/{s['id']}.txt"))
json.dump(index, open("songs/index.json", "w"), indent=1)
print([i['id'] for i in index])
