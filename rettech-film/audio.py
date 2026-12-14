"""Original score + sound design for the RetTech film (86 s, 48 kHz stereo).
120 BPM (1 bar = 2 s); every picture cut lands on a beat."""
import numpy as np
from scipy import signal
from scipy.io import wavfile

SR = 48000
DUR = 86.0
N = int(SR * DUR)
rs = np.random.default_rng(7)
dry = np.zeros((N, 2))
wet = np.zeros((N, 2))  # reverb send


def note(n):  # MIDI -> Hz
    return 440.0 * 2 ** ((n - 69) / 12)


def place(buf, t, x, gain=1.0, pan=0.0):
    i = int(t * SR)
    if i >= N:
        return
    x = x[: N - i]
    if x.ndim == 1:
        l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        buf[i : i + len(x), 0] += x * gain * l * 1.414
        buf[i : i + len(x), 1] += x * gain * r * 1.414
    else:
        buf[i : i + len(x)] += x * gain


def env_adsr(n, a, d, s, r, sus_len):
    a, d, r = int(a * SR), int(d * SR), int(r * SR)
    sl = max(0, int(sus_len * SR) - a - d)
    e = np.concatenate([np.linspace(0, 1, a, False), np.linspace(1, s, d, False), np.full(sl, s), np.linspace(s, 0, r)])
    return e[:n] if len(e) >= n else np.pad(e, (0, n - len(e)))


def lp(x, fc, order=2):
    b, a = signal.butter(order, min(fc, SR / 2.2) / (SR / 2), 'low')
    return signal.lfilter(b, a, x, axis=0)


def hp(x, fc, order=2):
    b, a = signal.butter(order, fc / (SR / 2), 'high')
    return signal.lfilter(b, a, x, axis=0)


def bp(x, lo, hi):
    b, a = signal.butter(2, [lo / (SR / 2), min(hi, SR / 2.2) / (SR / 2)], 'band')
    return signal.lfilter(b, a, x, axis=0)


def sweep_filter(x, f0, f1, kind='low', chunk=1024):
    """time-varying filter by processing in chunks with carried state"""
    out = np.zeros_like(x)
    n = len(x)
    zi = None
    for s in range(0, n, chunk):
        k = s / max(1, n - 1)
        fc = f0 * (f1 / f0) ** k
        b, a = signal.butter(2, np.clip(fc, 20, SR / 2.3) / (SR / 2), kind)
        if zi is None:
            zi = np.zeros((2,) + x.shape[1:])
        out[s : s + chunk], zi = signal.lfilter(b, a, x[s : s + chunk], axis=0, zi=zi)
    return out


def saw_stack(f, dur, detune=(-7, 0, 7), harm=14):
    t = np.arange(int(dur * SR)) / SR
    y = np.zeros_like(t)
    for c in detune:
        ff = f * 2 ** (c / 1200)
        ph = rs.random() * 2 * np.pi
        for h in range(1, harm + 1):
            if ff * h > 9000:
                break
            y += np.sin(2 * np.pi * ff * h * t + ph * h) / h
    return y / len(detune)


# ---------------- elements ----------------
def kick(dec=0.45, f0=110, f1=42, gain=1.0):
    n = int(0.9 * SR)
    t = np.arange(n) / SR
    f = f1 + (f0 - f1) * np.exp(-t * 28)
    ph = 2 * np.pi * np.cumsum(f) / SR
    y = np.sin(ph) * np.exp(-t / dec)
    y[: int(0.004 * SR)] += rs.normal(0, 0.4, int(0.004 * SR)) * np.linspace(1, 0, int(0.004 * SR))
    return np.tanh(y * 1.6) * gain


def impact(t0, gain=1.0, length=4.0):
    n = int(length * SR)
    t = np.arange(n) / SR
    f = 28 + 70 * np.exp(-t * 6)
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 1.4)
    nz = lp(rs.normal(0, 1, n), 900) * np.exp(-t / 0.35) * 0.8
    crack = hp(rs.normal(0, 1, n), 3000) * np.exp(-t / 0.05) * 0.25
    y = np.tanh((sub + nz + crack) * 1.4)
    place(dry, t0, y, 0.9 * gain)
    place(wet, t0, y, 0.5 * gain)


def whoosh(t_peak, length=1.2, gain=0.5, up=True):
    n = int(length * SR)
    x = rs.normal(0, 1, (n, 2))
    y = sweep_filter(x, 300 if up else 6000, 6000 if up else 300, 'low')
    y = sweep_filter(y, 80, 900, 'high') if up else y
    t = np.linspace(0, 1, n)
    e = (t ** 2.5) if up else ((1 - t) ** 2)
    if up:
        e = np.where(t < 0.85, (t / 0.85) ** 2.5, np.exp(-(t - 0.85) * 25))
    y *= e[:, None]
    place(dry, t_peak - length * (0.85 if up else 0), y, gain)
    place(wet, t_peak - length * (0.85 if up else 0), y, gain * 0.5)


def riser(t0, t1, gain=0.4):
    n = int((t1 - t0) * SR)
    t = np.arange(n) / SR
    k = t / t[-1]
    f = 200 * (8 ** k)
    tone = signal.sawtooth(2 * np.pi * np.cumsum(f) / SR) * 0.25
    nz = sweep_filter(rs.normal(0, 1, n), 400, 9000, 'high') * 0.6
    y = (tone + nz) * k ** 2
    place(dry, t0, y, gain)
    place(wet, t0, y, gain * 0.6)


def blip(t0, f=2400, gain=0.12, pan=0.0):
    n = int(0.16 * SR)
    t = np.arange(n) / SR
    y = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.03) + 0.4 * np.sin(2 * np.pi * f * 1.5 * t) * np.exp(-t / 0.015)
    place(dry, t0, y, gain, pan)
    place(wet, t0, y, gain * 0.8, pan)


def shimmer(t0, dur, root=74, gain=0.08):
    n = int(dur * SR)
    t = np.arange(n) / SR
    y = np.zeros(n)
    for i, iv in enumerate([0, 7, 12, 19, 24]):
        y += np.sin(2 * np.pi * note(root + iv) * t + i) * (0.6 + 0.4 * np.sin(2 * np.pi * (3 + i) * t))
    y *= np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 2
    place(wet, t0, y, gain)
    place(dry, t0, y, gain * 0.3)


def hat(t0, gain=0.05, dec=0.03, pan=0.0):
    n = int(0.12 * SR)
    t = np.arange(n) / SR
    y = hp(rs.normal(0, 1, n), 7000) * np.exp(-t / dec)
    place(dry, t0, y, gain, pan)


def tick(t0, gain=0.06, pan=0.0):
    n = int(0.03 * SR)
    t = np.arange(n) / SR
    y = hp(rs.normal(0, 1, n), 4000) * np.exp(-t / 0.004) + np.sin(2 * np.pi * 5200 * t) * np.exp(-t / 0.006) * 0.5
    place(dry, t0, y, gain, pan)
    place(wet, t0, y, gain * 0.5, pan)


def pluck(t0, n_, gain=0.08, dec=0.25, cutoff=2500, pan=0.0):
    dur = dec * 4
    y = saw_stack(note(n_), dur, detune=(-4, 4), harm=10)
    t = np.arange(len(y)) / SR
    y = lp(y * np.exp(-t / dec), cutoff)
    place(dry, t0, y, gain, pan)
    place(wet, t0, y, gain * 0.7, pan)


def pad(t0, dur, notes, gain=0.1, cutoff=1200, att=1.5, rel=1.5):
    y = sum(saw_stack(note(n), dur + rel) for n in notes) / len(notes)
    y = lp(y, cutoff, 2)
    e = env_adsr(len(y), att, 0.5, 0.85, rel, dur)
    y *= e
    st = np.stack([y, np.roll(y, int(0.011 * SR))], 1)
    place(dry, t0, st, gain)
    place(wet, t0, st, gain * 0.9)


def sub_note(t0, dur, n_, gain=0.25):
    m = int(dur * SR)
    t = np.arange(m) / SR
    y = np.sin(2 * np.pi * note(n_) * t) + 0.25 * np.sin(4 * np.pi * note(n_) * t)
    y *= env_adsr(m, 0.02, 0.1, 0.8, 0.15, dur - 0.15)
    place(dry, t0, y, gain)


# ---------------- arrangement ----------------
D2, F2, A2, Bb1, C2 = 38, 41, 45, 34, 36
CH = {  # pad voicings
    'Dm': [50, 57, 62, 65, 69], 'Bb': [46, 53, 58, 62, 65], 'F': [53, 57, 60, 65, 69], 'C': [48, 55, 60, 64, 67],
    'Gm': [43, 55, 58, 62, 67], 'Dsus': [50, 57, 62, 64, 69],
}
BASS = {'Dm': D2, 'Bb': Bb1, 'F': F2 - 12, 'C': C2, 'Gm': 31 + 12, 'Dsus': D2}
prog = ['Dm', 'Bb', 'F', 'C']

# low air tone in the darkness
m = int(6 * SR)
air = lp(rs.normal(0, 1, (m, 2)), 400) * np.linspace(0, 1, m)[:, None] ** 2
place(dry, 0, air, 0.05)

# 1. opening reveal
impact(1.6, 0.8)
shimmer(1.7, 4.5, 74, 0.07)
whoosh(2.4, 2.0, 0.18)
pad(1.6, 4.6, CH['Dsus'], 0.06, 700, 2.0, 1.5)
whoosh(6.0, 1.0, 0.25)

# 2. brand / sunrise (6-12)
pad(6.0, 6.0, CH['Dm'], 0.11, 900, 2.5, 1.2)
sub_note(6.0, 6.0, D2 - 12, 0.22)
shimmer(7.0, 5, 81, 0.06)
blip(7.05, 1800, 0.06)

# 3. AI (12-22): arpeggio emerges
for bar in range(5):
    t0 = 12 + bar * 2
    ch = prog[bar % 4]
    pad(t0, 2.0, CH[ch], 0.11, 1000 + bar * 250, 0.6, 0.8)
    sub_note(t0, 2.0, BASS[ch] - 12 if BASS[ch] > 40 else BASS[ch], 0.2)
    tones = CH[ch][1:] + [CH[ch][2] + 12]
    for s in range(16):
        t = t0 + s * 0.125
        n_ = tones[(s * 3) % len(tones)] + 12
        pluck(t, n_, 0.07 + 0.012 * bar, 0.12, 1700 + bar * 500, pan=0.35 * np.sin(s))
whoosh(12.0, 0.8, 0.2)
whoosh(17.0, 0.8, 0.2)
for i, tt in enumerate([17.3, 17.48, 17.66, 17.84, 17.9, 18.1, 18.3, 18.5]):
    blip(tt, 1800 + i * 220, 0.07, pan=(-0.6 + i * 0.17))

# 4-9. Products & innovation (22-47): driving pulse
for b in range(int((47 - 22) / 0.5)):
    t = 22 + b * 0.5
    dry_k = kick(0.35 if t < 34 else 0.42, gain=0.55 if t < 34 else 0.65)
    place(dry, t, dry_k, 1.0)
    if t >= 34:
        hat(t + 0.25, 0.05)
    hat(t + 0.125, 0.025, pan=0.3)
    hat(t + 0.375, 0.025, pan=-0.3)
for bar in range(12):
    t0 = 22 + bar * 2
    if t0 >= 47:
        break
    ch = prog[bar % 4] if bar < 6 else ['Gm', 'Bb', 'F', 'C'][bar % 4]
    pad(t0, 2.0, CH[ch], 0.085, 1300 + bar * 120, 0.3, 0.6)
    for s in range(8):  # pumping bass eighths
        sub_note(t0 + s * 0.25, 0.22, BASS[ch], 0.17)
    tones = CH[ch][1:]
    for s in range(16):
        pluck(t0 + s * 0.125, tones[(s * 5) % len(tones)] + 12, 0.045, 0.09, 2600, pan=0.4 * np.cos(s * 1.3))
for tcut in [22, 26, 30, 34, 39, 43, 47]:
    whoosh(tcut, 0.9, 0.28)
    impact(tcut, 0.35, 2.5)
for tcut in [22.1, 26.1, 30.1]:
    shimmer(tcut + 0.2, 3, 86, 0.03)
# robot wakes (35.6) / headset seam / chip energises
for i in range(3):
    blip(35.6 + i * 0.07, 900 + i * 400, 0.08)
blip(35.82, 3200, 0.1)
shimmer(39.3, 3.5, 79, 0.05)
for i in range(10):
    tick(43.5 + i * 0.09, 0.07, pan=np.sin(i))

# 10. Ecosystem (47-55): lifted groove, connection pings
for b in range(16):
    t = 47 + b * 0.5
    place(dry, t, kick(0.4, gain=0.6), 1.0)
    hat(t + 0.25, 0.06)
    hat(t + 0.125, 0.03, pan=0.3)
    hat(t + 0.375, 0.03, pan=-0.3)
for bar, ch in enumerate(['F', 'C', 'Dm', 'Bb']):
    t0 = 47 + bar * 2
    pad(t0, 2.0, [n + 12 if i > 2 else n for i, n in enumerate(CH[ch])], 0.09, 2200, 0.3, 0.8)
    for s in range(8):
        sub_note(t0 + s * 0.25, 0.22, BASS[ch], 0.17)
    tones = CH[ch][1:] + [CH[ch][1] + 12]
    for s in range(16):
        pluck(t0 + s * 0.125, tones[(s * 3) % len(tones)] + 24, 0.04, 0.1, 4000, pan=0.5 * np.sin(s * 0.9))
for i in range(5):
    tt = 47 + 2.2 + i * 0.25
    blip(tt, 2600 + i * 300, 0.09, pan=-0.7 + i * 0.35)
    shimmer(tt, 1.2, 86 + (i % 3) * 2, 0.02)

# 11-12. Macro (55-63): breath — drone + precision ticks
whoosh(55.0, 1.4, 0.3)
pad(55.0, 8.0, [38, 45, 50, 57, 62], 0.24, 900, 1.0, 1.0)
sub_note(55.0, 8.0, 26, 0.16)
shimmer(55.5, 7.5, 86, 0.035)
for i in range(64):
    t = 55.25 + i * 0.125
    if t > 62.8:
        break
    tick(t, 0.06 + (0.05 if i % 4 == 0 else 0), pan=0.4 * np.sin(i * 0.7))
for tcut in [59, 61]:
    whoosh(tcut, 0.5, 0.15)
    blip(tcut, 1400, 0.05)

# 13. Vision (63-71): emotional lift
impact(63.0, 0.6)
for bar, ch in enumerate(['Bb', 'F', 'C', 'Dsus']):
    t0 = 63 + bar * 2
    pad(t0, 2.0, CH[ch] + [CH[ch][2] + 12], 0.11, 2400 + bar * 400, 0.4, 1.2)
    sub_note(t0, 2.0, BASS[ch], 0.22)
    if bar >= 1:
        for b in range(4):
            place(dry, t0 + b * 0.5, kick(0.45, gain=0.55), 1.0)
            hat(t0 + b * 0.5 + 0.25, 0.05)
    tones = CH[ch][2:] + [CH[ch][2] + 12]
    for s in range(8):
        pluck(t0 + s * 0.25, tones[s % len(tones)] + 12, 0.05, 0.35, 3000, pan=0.5 * np.sin(s))
shimmer(64.0, 7, 81, 0.05)

# 14-15. Montage + converge (71-76)
riser(69.0, 76.0, 0.55)
seg = 2.5 / 7
for i in range(7):
    t = 71 + i * seg
    place(dry, t, kick(0.25, 160, 50, 0.75), 1.0)
    whoosh(t, 0.25, 0.12)
    tick(t, 0.06)
pad(71.0, 5.0, CH['Dsus'], 0.09, 1200, 0.2, 0.2)
whoosh(73.5, 1.0, 0.25, up=False)
for i in range(20):  # particles gathering: rising pings
    blip(73.6 + i * 0.11, 1200 * 2 ** (i / 14), 0.035, pan=np.sin(i * 1.7) * 0.8)

# 16. Closing (76-86)
impact(76.0, 1.3, 6.0)
pad(76.0, 8.0, [38, 50, 57, 62, 64, 69, 74], 0.13, 1800, 0.05, 2.5)
sub_note(76.0, 7.5, 26, 0.3)
shimmer(76.2, 8.5, 86, 0.06)
shimmer(79.0, 6.0, 93, 0.035)
blip(77.0, 2000, 0.05)
blip(79.0, 2600, 0.05)

# ---------------- reverb + master ----------------
L = int(3.2 * SR)
tt = np.arange(L) / SR
ir = np.stack([rs.normal(0, 1, L), rs.normal(0, 1, L)], 1) * np.exp(-tt / 0.75)[:, None]
ir = lp(ir, 6000)
ir[: int(0.02 * SR)] *= np.linspace(0, 1, int(0.02 * SR))[:, None]
ir /= np.sqrt((ir ** 2).sum(0))
rev = np.stack([signal.fftconvolve(wet[:, c], ir[:, c])[:N] for c in range(2)], 1)
mix = dry + rev * 0.55
mix = hp(mix, 25)
# gentle glue + limiter-ish soft clip
mix /= np.max(np.abs(mix)) + 1e-9
mix = np.tanh(mix * 1.6) / np.tanh(1.6)
# final fades
f_in = int(0.05 * SR)
mix[:f_in] *= np.linspace(0, 1, f_in)[:, None]
fo0, fo1 = int(84.4 * SR), N
mix[fo0:fo1] *= np.linspace(1, 0, fo1 - fo0)[:, None] ** 1.5
mix *= 10 ** (-1.0 / 20) / (np.max(np.abs(mix)) + 1e-9)
wavfile.write('build/soundtrack.wav', SR, (mix * 32767).astype(np.int16))
print('rms dBFS', 20 * np.log10(np.sqrt((mix ** 2).mean())))
