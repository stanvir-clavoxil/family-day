"""Makes the raffle sounds from scratch (no samples, so no copyright). Needs numpy and ffmpeg.
python scripts/make-sound.py   ->  public/sound/count.mp3 (4.5 s countdown, then the reveal), public/sound/loop.mp3 (12 s beat, looped)"""
import subprocess, sys, wave
from pathlib import Path
import numpy as np
SR = 44100; B = .375; rng = np.random.default_rng(7)          # 160 beats a minute; one count = two beats
n_ = lambda s: int(round(s * SR)); T = lambda s: np.arange(n_(s)) / SR
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def band(x, lo, hi):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X *= 1 / (1 + (lo / np.maximum(f, 1)) ** 6) / (1 + (f / hi) ** 6); return np.fft.irfft(X, len(x))
def saw(f, s, cut=6000, det=(-.12, 0, .11)):
    t = T(s); return band(sum(2 * ((hz(f + d) * t + rng.random()) % 1) - 1 for d in det) / len(det), 30, cut)
def env(x, a=.004, d=.3): t = np.arange(len(x)) / SR; return x * np.minimum(1, t / a) * np.exp(-t / d) * np.minimum(1, (len(x) / SR - t) / .01)
def kick(): t = T(.34); return np.tanh(2.2 * np.sin(2 * np.pi * (48 * t + 7.5 * (1 - np.exp(-t * 26)))) * np.exp(-t / .13)) + .25 * env(band(rng.normal(size=len(t)), 2000, 9000), .001, .006)
def clap(): t = T(.3); x = band(rng.normal(size=len(t)), 900, 7000); e = np.exp(-t / .09) + sum((t > k) * np.exp(-np.maximum(t - k, 0) / .008) for k in (0, .011, .022)); return x * e * .55
def hat(d=.03): return env(band(rng.normal(size=n_(.12)), 7500, 16000), .001, d) * .8
def snare(): t = T(.16); return env(band(rng.normal(size=len(t)), 1200, 9000), .001, .05) + .5 * np.sin(2 * np.pi * 190 * t) * np.exp(-t / .04)
def crash(s=2.6): return env(band(rng.normal(size=n_(s)), 3500, 15000), .001, .75)
class Mix:
    def __init__(s, sec, wrap=False): s.a = np.zeros((n_(sec), 2)); s.wrap = wrap
    def put(s, x, at, g=1., pan=0.):
        i = n_(at); L = len(s.a); idx = np.arange(i, i + len(x))
        if s.wrap: idx %= L
        else: k = idx < L; idx, x = idx[k], x[k]
        s.a[idx, 0] += x * g * (1 - max(pan, 0)); s.a[idx, 1] += x * g * (1 + min(pan, 0))
def duck(sec, start=0.): t = (T(sec) - start) % B; return np.clip(t / .2, 0, 1)[:, None] ** .7 * .8 + .2
def out(a, name, peak=.89):
    a = np.tanh(a * 1.15); a *= peak / np.abs(a).max(); w = Path(sys.argv[1] if len(sys.argv) > 1 else 'test-output') / (name + '.wav')
    with wave.open(str(w), 'wb') as f: f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR); f.writeframes((a * 32767).astype('<i2').tobytes())
    Path('public/sound').mkdir(exist_ok=True); subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(w), '-b:a', '128k', f'public/sound/{name}.mp3'], check=True)
# ---- countdown: six counts that climb, then the reveal at 4.5 s
END = 6 * 2 * B; dr = Mix(9.5); mu = Mix(9.5)
for i, m in enumerate((64, 67, 69, 71, 74, 76)):
    at = i * 2 * B
    for k in (0, 12, 19): dr.put(env(saw(m + k, .5, 5000), .003, .16), at, .34)
    dr.put(env(np.sin(2 * np.pi * hz(m + 24) * T(.5)), .002, .12), at, .3); dr.put(clap(), at, .5)
    for b in range(2 if i < 4 else 4): dr.put(kick(), at + b * (B if i < 4 else B / 2), .8)
for i in range(24): dr.put(hat(), i * B / 2 + B / 4, .22, .3 * (-1) ** i)
t = 0.
while t < END - .12: dr.put(snare(), t, .08 + .42 * (t / END) ** 2); t += B if t < 1.5 else B / 2 if t < 3 else B / 4
u = T(END - .08); r = u / END; rise = rng.normal(size=len(u)); mu.put(sum(band(rise, lo, lo * 3) * np.clip(1 - abs(r * 4 - k), 0, 1) for k, lo in enumerate((400, 900, 1800, 3400, 5500))) * (.08 + .5 * r ** 2), 0, .5)
ph = np.cumsum(hz(40 + 24 * r)) / SR; mu.put(band(2 * (ph % 1) - 1, 60, 5000) * r ** 1.5, 0, .28)
for i in range(24): mu.put(env(saw(40, B / 2, 900), .003, .1), i * B / 2, .4)
t = T(1.4); dr.put(np.tanh(2.5 * np.sin(2 * np.pi * (38 * t + 9 * (1 - np.exp(-t * 9)))) * np.exp(-t / .45)), END, .8); dr.put(crash(), END, .7); dr.put(clap(), END, .6)
for at, ch, d in ((0, (55, 62, 67, 71, 74), .22), (B / 2, (55, 62, 67, 71, 74), .16), (B, (57, 64, 69, 72, 76), .2), (2 * B, (59, 67, 71, 74, 79), 1.1)):
    for k, m in enumerate(ch): dr.put(env(saw(m, min(2.4, d * 3), 4500), .01, d), END + at, .26, (-.4, .4, 0, -.3, .3)[k])
c = T(4.6); w = band(rng.normal(size=len(c)), 500, 3200) * (1 + .35 * band(rng.normal(size=len(c)), 1, 9) * 25); mu.put(w * np.minimum(1, c / .25) * np.exp(-c / 1.9), END, .75)
for _ in range(420): mu.put(env(band(rng.normal(size=600), 900, 5000), .0005, .004), END + .1 + rng.random() ** 1.5 * 3.6, .7 * rng.random(), rng.uniform(-.7, .7))
fade = np.minimum(1, (9.5 - T(9.5)) / 1.2)[:, None]; out((dr.a + mu.a) * fade, 'count')
# ---- loop: 8 bars, Em C G D
L = 32 * B; dr = Mix(L, True); mu = Mix(L, True)
for b in range(32):
    dr.put(kick(), b * B, .95); dr.put(hat(.045), (b + .5) * B, .4); [dr.put(hat(), (b + q) * B, .16, .4) for q in (.25, .75)]
    if b % 2: dr.put(clap(), b * B, .6)
for q in range(8): dr.put(snare(), (30 + q / 4) * B, .1 + .04 * q)
dr.put(crash(2), 0, .3)
for c, (root, ch) in enumerate(((40, (64, 67, 71)), (36, (64, 67, 72)), (43, (62, 67, 71)), (38, (62, 66, 69)))):
    for e in range(16):
        at = (c * 8 + e / 2) * B; mu.put(env(saw(root + (12 if e % 4 == 3 else 0), B / 2, 1100), .003, .14), at, .62)
        if e % 8 in (0, 3, 6): [mu.put(env(saw(m, .5, 5200), .004, .17), at, .3, p) for m, p in zip(ch, (-.5, 0, .5))]
    for s in range(32): m = (ch[0], ch[1], ch[2], ch[0] + 12)[(s * 3) % 4] + 12; mu.put(env(np.sign(np.sin(2 * np.pi * hz(m) * T(.18))) * .5, .002, .05), (c * 8 + s / 4) * B, .13, .5 * (-1) ** s)
a = dr.a + mu.a * duck(L); out(np.concatenate([a, a[:n_(1)]]), 'loop')
