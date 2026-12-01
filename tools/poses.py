"""Pick the face poses Rightmare speaks with, from the clips the Scultera takes were tracked from.
Each pose is one frame's morph weights (plus the lower-teeth offset), so the mouth shapes are
things the real face did: the yawn, the grin, the pucker. Writes models/poses.json."""
import json, sys, numpy as np
m2 = json.load(open(sys.argv[1])); m4 = json.load(open(sys.argv[2]))
def pose(inf, jaw=(0, 0, 0)): return {"inf": [round(float(x), 4) for x in inf], "jaw": [round(float(x), 5) for x in jaw]}
def t23(f, base=None):          # takes 2 and 3: morph 0 is the clip offset, then 12 motion shapes
    c = np.array(m2["coef"][f]); j = np.array(m2["jaw"][f])
    if base is None: return pose(np.r_[1.0, c], j)
    return pose(np.r_[0.0, c - np.array(m2["coef"][base])], j - np.array(m2["jaw"][base]))
def t4(f, base=None):
    c = np.array(m4["coef"][f]); j = np.array(m4["jaw"][f])
    if base is None: return pose(c, j)
    return pose(c - np.array(m4["coef"][base]), j - np.array(m4["jaw"][base]))
N1 = ['Smile', 'Grin', 'Crinkle', 'Beam', 'Laugh', 'Shout', 'Squint', 'Brows up', 'Blink']
def t1(**w): return pose([w.get(n.replace(' ', '_'), 0) for n in N1])
out = {
 "take1": {"morphs": 9, "poses": {"open": t1(Shout=1), "wide": t1(Grin=1), "smile": t1(Smile=1), "laugh": t1(Laugh=1),
           "brows": t1(Brows_up=1), "blink": t1(Blink=1), "squint": t1(Squint=1, Crinkle=.6)}},
 "take2": {"morphs": 13, "poses": {"open": t23(274), "wide": t23(357), "smile": t23(345), "laugh": t23(201), "brows": t23(129, 118),
           "blink": t23(303, 296), "press": t23(59), "calm": t23(36)}},
 "take4": {"morphs": 16, "poses": {"open": t4(854), "wide": t4(937), "smile": t4(937), "laugh": t4(907), "round": t4(1157), "press": t4(1315),
           "brows": t4(1073, 1060), "blink": t4(1091, 1083), "frown": t4(682), "calm": t4(1363)}},
}
out["take3"] = out["take2"]
json.dump(out, open(sys.argv[3], "w"), separators=(",", ":"))
print({k: list(v["poses"]) for k, v in out.items()})
