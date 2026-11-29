"""Sound of the "last day" film (lastday.html): same instruments as sfx.py,
a 128 BPM pulse from the first slam to the end card, a drone under it.

    python3 sfx_lastday.py '<json events>' duration out.wav
"""
import json, sys, wave
import numpy as np
import sfx

def main():
    events = json.loads(sys.argv[1]); dur = float(sys.argv[2]); out = sys.argv[3]
    p0, p1 = (float(sys.argv[4]), float(sys.argv[5])) if len(sys.argv) > 5 else (0.45, 9.0)
    n = int(dur * sfx.SR)
    music = np.zeros(n); fx = np.zeros(n)
    beat = 60 / 128
    t = p0
    while t < p1:
        sfx.add(music, t, sfx.kick(0.55, 0.35))
        sfx.add(music, t + beat / 2, sfx.noise_burst(0.06, 0.012, hp=2) * 0.18)
        t += beat
    tt = np.arange(int(2.5 * sfx.SR)) / sfx.SR
    drone = (np.sin(2 * np.pi * 55 * tt) + 0.5 * np.sin(2 * np.pi * 82.5 * tt)) * 0.12 * np.minimum(1, tt / 0.3)
    sfx.add(music, p1, drone)
    for t, kind in events:
        sfx.add(fx, t, sfx.SOUNDS[kind]())
    mix = music * 0.8 + fx
    fade = int(0.03 * sfx.SR)
    mix[:fade] *= np.linspace(0, 1, fade)
    mix[-int(0.6 * sfx.SR):] *= np.linspace(1, 0, int(0.6 * sfx.SR))
    mix = np.tanh(mix * 1.3) / np.tanh(1.3)
    mix *= 0.89 / (np.max(np.abs(mix)) + 1e-9)
    data = (np.stack([mix, mix], axis=1) * 32767).astype(np.int16)
    with wave.open(out, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(sfx.SR); w.writeframes(data.tobytes())

if __name__ == '__main__':
    main()
