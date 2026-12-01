"""Build vendor/sam.js from the sam-js npm package (discordier/sam, v0.3.1, dist/samjs.esm.js).

Three small changes, so Rightmare can drive the mouth from SAM's own formants:
  1. silence the development build's console logging;
  2. let the output buffer report its write position;
  3. after each render, leave the per-frame formant data and each frame's sample position on SamJs.last.
Usage: python3 tools/build_sam.py path/to/samjs.esm.js vendor/sam.js
"""
import sys
s = open(sys.argv[1]).read()
def rep(a, b):
    global s
    assert s.count(a) == 1, (a[:50], s.count(a)); s = s.replace(a, b)
rep("let matchesBitmask = ", "const console = {log() {}};   // Rightmare: no debug chatter\nlet __marks = null;           // Rightmare: sample position at which each frame starts\nlet matchesBitmask = ")
rep("  writer.get = () => {\n    return buffer.slice(0, bufferpos / 50 | 0);\n  };\n  return writer;",
    "  writer.get = () => {\n    return buffer.slice(0, bufferpos / 50 | 0);\n  };\n  writer.pos = () => bufferpos / 50 | 0;   // Rightmare\n  return writer;")
rep("  let mem38 = glottal_pulse * .75 | 0;\n  while (frameCount) {\n    let flags = sampledConsonantFlag[pos];\n",
    "  let mem38 = glottal_pulse * .75 | 0;\n  __marks = new Array(frameCount + 4).fill(-1);   // Rightmare\n  while (frameCount) {\n    if (__marks[pos] < 0) __marks[pos] = Output.pos();   // Rightmare\n    let flags = sampledConsonantFlag[pos];\n")
rep("  ProcessFrames(Output, t, speed, frequency, pitches, amplitude, sampledConsonantFlag);\n  return Output.get();",
    "  ProcessFrames(Output, t, speed, frequency, pitches, amplitude, sampledConsonantFlag);\n  SamJs.last = {n: t, f1: frequency[0], f2: frequency[1], a1: amplitude[0], a2: amplitude[1], flags: sampledConsonantFlag, marks: __marks, samples: Output.pos()};   // Rightmare\n  return Output.get();")
s = "// SAM (Software Automatic Mouth, 1982) in JavaScript: sam-js by Christian Schiffler, https://github.com/discordier/sam\n// Its author publishes it without an open-source licence (it is a reverse-engineered port); see that repository.\n// Modified for Rightmare by tools/build_sam.py: the lines marked 'Rightmare'.\n" + s
open(sys.argv[2], "w").write(s)
print("wrote", sys.argv[2], len(s))
