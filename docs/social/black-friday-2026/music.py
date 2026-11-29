"""Music bed of the last-day film v2 (explainer.html): a clean, warm track
instead of hits and alarms. 120 BPM, Am F C G, soft pad, plucked arpeggio,
sub bass, light kick and hats; two deep booms on BLACK and FRIDAY.
Everything synthesised (numpy), no samples, no rights.

    python3 music.py duration out.wav [start]
"""
import sys, wave
import numpy as np

SR = 48000
rng = np.random.default_rng(3)


def hz(n):  # MIDI note -> Hz
    return 440.0 * 2 ** ((n - 69) / 12)


def tone(f, dur, harm=6, tilt=1.5, detune=0.0):
    t = np.arange(int(dur * SR)) / SR
    out = np.zeros_like(t)
    for d in ([0.0] if not detune else [-detune, detune]):
        for k in range(1, harm + 1):
            out += np.sin(2 * np.pi * f * (1 + d) * k * t + k) / k ** tilt
    return out / (np.max(np.abs(out)) + 1e-9)


def adsr(n, a, r):
    e = np.ones(n)
    a, r = int(a * SR), int(r * SR)
    if a: e[:a] = np.linspace(0, 1, a)
    if r: e[-r:] *= np.linspace(1, 0, r)
    return e


def add(buf, t, x, g=1.0):
    i = int(t * SR)
    if i >= len(buf): return
    j = min(len(buf), i + len(x))
    buf[i:j] += x[: j - i] * g


def boom():
    n = int(1.4 * SR); t = np.arange(n) / SR
    f = 38 + 60 * np.exp(-t * 9)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.6)


def kick():
    n = int(0.3 * SR); t = np.arange(n) / SR
    f = 48 + 70 * np.exp(-t * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 14)


def hat():
    n = int(0.05 * SR)
    x = rng.standard_normal(n); x = x - np.convolve(x, np.ones(3) / 3, 'same')
    return x * np.exp(-np.arange(n) / (0.01 * SR))


def pluck(f):
    d = 0.35; t = np.arange(int(d * SR)) / SR
    return tone(f, d, harm=4, tilt=1.8) * np.exp(-t * 9)


CHORDS = [  # Am, F, C, G (one bar each)
    (45, [57, 60, 64, 69]),
    (41, [53, 57, 60, 65]),
    (48, [55, 60, 64, 67]),
    (43, [55, 59, 62, 67]),
]


def main():
    dur = float(sys.argv[1]); out = sys.argv[2]
    start = float(sys.argv[3]) if len(sys.argv) > 3 else 0.0
    drums_from = 2.0
    n = int(dur * SR)
    pad, arp, bass, drums, fx = (np.zeros(n) for _ in range(5))
    beat = 0.5; bar = 4 * beat
    add(fx, 0.02, boom(), 0.5)
    end_drums = dur - 3.2
    b = 0; t = start
    while t < dur:
        root, notes = CHORDS[b % 4]
        for m in notes:
            add(pad, t, tone(hz(m), bar + 0.3, harm=7, tilt=1.6, detune=0.0025) * adsr(int((bar + 0.3) * SR), 0.25, 0.5), 0.22)
        for s in range(8):
            add(arp, t + s * beat / 2, pluck(hz(notes[[0, 2, 1, 3, 2, 1, 3, 2][s]] + 12)), 0.16)
        if drums_from <= t < end_drums:
            for q in range(4):
                add(bass, t + q * beat, tone(hz(root - 12), 0.42, harm=3, tilt=2) * adsr(int(0.42 * SR), 0.01, 0.2), 0.5)
                add(drums, t + q * beat, kick(), 0.55)
                add(drums, t + q * beat + beat / 2, hat(), 0.12)
        b += 1; t += bar
    mix = pad + arp + bass + drums + fx
    fi = int(0.02 * SR); mix[:fi] *= np.linspace(0, 1, fi)
    fo = int(1.2 * SR); mix[-fo:] *= np.linspace(1, 0, fo)
    mix = np.tanh(mix * 1.1) / np.tanh(1.1)
    mix *= 0.8 / (np.max(np.abs(mix)) + 1e-9)
    data = (np.stack([mix, mix], 1) * 32767).astype(np.int16)
    with wave.open(out, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(data.tobytes())


if __name__ == '__main__':
    main()
