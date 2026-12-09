"""Original stereo score for the Resenha Awards rehearsal."""
import math
import wave

import numpy as np
from scipy import signal

RATE = 32000
TAU = 2 * np.pi


def fade(t, attack, release, length):
    return np.minimum(1, t / attack) * np.clip((length - t) / release, 0, 1)


class Score:
    def __init__(self, length, seed):
        self.length = length
        self.samples = np.zeros((int(length * RATE), 2))
        self.rng = np.random.default_rng(seed)

    def insert(self, at, clip, gain=1, pan=0):
        start = int(at * RATE)
        if start >= len(self.samples):
            return
        clip = clip[:len(self.samples) - start]
        angle = (pan + 1) * np.pi / 4
        self.samples[start:start + len(clip)] += clip[:, None] * gain * [np.cos(angle), np.sin(angle)]

    def tone(self, at, length, note, voice, gain, pan=0):
        t = np.arange(round(length * RATE)) / RATE
        hz = 440 * 2 ** ((note - 69) / 12)
        carrier = TAU * hz * t + .048 * np.sin(TAU * 4.9 * t)
        if voice == 'brass':
            bloom = np.minimum(t / .22, 1)
            sound = sum((bloom * .55 + .45) ** (n - 1) * np.sin(n * carrier) / n ** 1.45 for n in range(1, 8))
            body = sound * fade(t, min(.13, length / 3), min(.34, length * .4), length)
        elif voice == 'strings':
            body = sum(np.sin(TAU * hz * shift * t) * .30 + .11 * np.sin(2 * TAU * hz * shift * t)
                       for shift in (.9964, 1.0, 1.003)) * fade(t, min(.22, length / 4), min(.42, length * .65), length)
        elif voice == 'felt':
            body = sum(np.sin(carrier * n) * level * np.exp(-t * decay)
                       for n, level, decay in [(1, .84, 1.7), (2, .24, 3.7), (3.01, .09, 6.8), (4.04, .043, 9)])
            body *= fade(t, .014, min(.45, length * .5), length)
        elif voice == 'pad':
            sound = np.sin(carrier) + .30 * np.sin(carrier * 2.002) + .21 * np.sin(carrier * 3)
            body = sound * fade(t, min(1.3, length / 3), min(1.7, length / 3), length) * (.86 + .14 * np.sin(TAU * .31 * t))
        elif voice == 'pluck':
            body = np.sin(carrier + 1.4 * np.sin(carrier * 2) * np.exp(-t * 11))
            body *= np.exp(-t * 6) * fade(t, .008, min(.16, length / 3), length)
        else:
            body = (np.sin(carrier) + .27 * np.sin(carrier * 2) + .09 * np.sin(carrier * 3))
            body *= fade(t, .010, min(.09, length / 3), length)
        self.insert(at, body, gain, pan)

    def chord(self, at, length, notes, voice, gain, spread=.72):
        for i, note in enumerate(notes):
            self.tone(at + i * .012, length, note, voice, gain, spread * (2 * i / max(1, len(notes) - 1) - 1))

    def noise(self, t, lo, hi):
        filt = signal.butter(2, [lo, hi], fs=RATE, btype='bandpass', output='sos')
        return signal.sosfilt(filt, self.rng.normal(0, 1, len(t)))

    def drum(self, at, kind, gain=1, pan=0, hz=55):
        length = dict(kick=.42, tom=.57, snap=.24, hat=.12, cym=1.9)[kind]
        t = np.arange(int(length * RATE)) / RATE
        if kind in ('kick', 'tom'):
            base = np.sin(TAU * (hz * t + (95 if kind == 'kick' else 30) * .024 * (1 - np.exp(-t / .024))))
            body = base * np.exp(-t * (12 if kind == 'kick' else 8))
            body += self.noise(t, 700, 3800) * .20 * np.exp(-t * 48)
            if kind == 'tom':
                body += .22 * np.sin(TAU * hz * 1.59 * t) * np.exp(-t * 13)
        elif kind == 'snap':
            body = self.noise(t, 500, 4800) * np.exp(-t * 17) * .66 + .20 * np.sin(TAU * 178 * t) * np.exp(-t * 33)
        elif kind == 'hat':
            body = self.noise(t, 4200, 10500) * np.exp(-t * 37) * .49
        else:
            body = self.noise(t, 1900, 10500) * np.exp(-t * 2.6) * .44
        self.insert(at, body * fade(t, .003, .082 if kind == 'cym' else .028, length), gain, pan)

    def sweep(self, at, length, gain):
        t = np.arange(round(length * RATE)) / RATE
        progress = t / length
        body = self.noise(t, 320, 5000) * progress ** 2
        body += .20 * np.sin(TAU * (39 * t + 19 * t ** 2 / length)) * progress
        self.insert(at, body * fade(t, .32, .18, length), gain)

    def bounce(self, filename, peak, ambience=False):
        mix = self.samples.copy()
        # A small cross-fed room gives each hit a tail without flattening the transients.
        for delay, gain, swapped in [(0.039, .13, True), (.071, .10, False), (.119, .074, True),
                                     (.187, .054, False), (.264, .041, True), (.362, .026, True)]:
            frames = round(delay * RATE)
            source = self.samples[:-frames, ::-1] if swapped else self.samples[:-frames]
            mix[frames:] += gain * source
        mix = signal.sosfilt(signal.butter(2, 29, fs=RATE, btype='highpass', output='sos'), mix, axis=0)
        mix = np.tanh(mix / .78)
        t = np.arange(len(mix)) / RATE
        mix *= fade(t, .23 if ambience else .026, .88 if ambience else .24, self.length)[:, None]
        write(filename, mix, peak)


def write(filename, mix, peak):
    mix = mix * (peak / max(np.max(np.abs(mix)), 1e-8))
    with wave.open(str(filename), 'wb') as out:
        out.setparams((2, 2, RATE, 0, 'NONE', 'not compressed'))
        out.writeframes(np.round(mix * 32767).astype('<i2').tobytes())


def opening():
    score = Score(12, 223)
    # A four-note broadcast signature with an immediate hit and an answered second phrase.
    accents = [
        (.03, .57, [38, 50, 57, 62, 66, 69]),
        (.73, .26, [50, 57, 64, 69, 73]),
        (1.12, .33, [47, 59, 66, 71, 74]),
        (1.67, .82, [43, 55, 62, 67, 71]),
        (3.44, .49, [47, 54, 59, 66, 71, 74]),
        (4.04, .26, [43, 55, 62, 67, 71]),
        (4.48, .31, [40, 52, 59, 64, 67, 71]),
        (4.97, .88, [45, 57, 64, 69, 73]),
        (6.58, .52, [38, 50, 57, 62, 66, 74]),
        (7.30, .27, [43, 55, 62, 67, 71, 79]),
        (7.73, .31, [45, 57, 64, 69, 73, 81]),
        (8.42, 1.33, [38, 50, 57, 62, 66, 69, 74, 81]),
        (10.36, 1.38, [38, 50, 57, 62, 69, 74]),
    ]
    for at, length, notes in accents:
        score.chord(at, length, notes, 'brass', .121)
        score.chord(at + .018, length + .15, [n + 12 for n in notes[2:5]], 'strings', .084)
        score.tone(at, min(length, .44), notes[0] - 12, 'bass', .22)
    for at in [.025, 1.66, 3.43, 4.96, 6.57, 8.41, 10.35]:
        score.drum(at, 'kick', .73, hz=46)
        score.drum(at + .019, 'tom', .34, pan=-.14, hz=70)
    for at in [.04, 3.43, 6.57, 8.43, 10.37]:
        score.drum(at, 'cym', .36, pan=.23)
    for at, pan, hz in [(1.24, .38, 85), (1.43, -.32, 72), (2.62, -.43, 83), (2.84, .38, 76),
                        (3.05, -.14, 66), (4.71, .33, 83), (4.84, -.36, 72), (5.79, -.4, 87),
                        (6.01, .39, 79), (6.19, -.16, 60), (7.93, .33, 84), (8.16, -.32, 70)]:
        score.drum(at, 'tom', .43, pan=pan, hz=hz)
        score.drum(at + .012, 'snap', .20, pan=-pan)
    for at, note, length in [(.074, 74, .44), (.73, 78, .30), (1.11, 81, .35), (1.69, 86, .78),
                             (3.47, 83, .39), (4.08, 81, .29), (4.5, 79, .34), (5.01, 85, .69),
                             (6.64, 74, .45), (7.33, 79, .25), (7.77, 85, .32), (8.47, 86, 1.21)]:
        score.tone(at, length, note, 'brass', .176, .03)
        score.tone(at, min(.29, length), note + 12, 'felt', .064, -.25)
    score.sweep(7.70, .73, .24)
    return score


def nominees():
    score = Score(16, 31)
    beat = .512
    chords = [[45, 57, 60, 64, 69], [43, 55, 59, 62, 67], [41, 53, 57, 60, 65], [40, 52, 56, 59, 64]]
    for bar in range(7):
        start = bar * beat * 4
        notes = chords[bar % len(chords)]
        score.chord(start, beat * 3.92, notes[1:], 'strings', .10)
        score.chord(start, .29, notes, 'brass', .105)
        for kick in [0, 1.5, 2.75]:
            score.drum(start + kick * beat, 'kick', .50, hz=50)
        for snap in [1, 3]:
            score.drum(start + snap * beat, 'snap', .34)
        for step in range(8):
            score.drum(start + step * beat / 2, 'hat', .15 + .08 * (step % 2), pan=.29 if step % 2 else -.30)
        for step in [0, 1, 3, 4, 6, 7]:
            score.tone(start + step * beat / 2, .21, notes[(step + bar) % 4] + 12, 'pluck', .118, -.34 + .1 * step)
        score.tone(start + beat / 2, beat * 3.3, notes[0] - 12, 'bass', .19)
        if bar % 2 == 1:
            for step, hz in [(3.35, 85), (3.61, 74), (3.8, 62)]:
                score.drum(start + step * beat, 'tom', .33, pan=(step - 3.6) * 2, hz=hz)
    score.drum(14.47, 'kick', .48, hz=44)
    score.chord(14.49, 1.35, [45, 52, 57, 64, 69], 'brass', .135)
    return score


def reveal():
    score = Score(6, 82)
    score.drum(.05, 'cym', .26)
    score.drum(.07, 'tom', .44, hz=45)
    score.chord(.07, 1.40, [39, 51, 58, 63, 67], 'brass', .157)
    score.chord(.05, 1.68, [51, 60, 67, 70], 'strings', .174)
    score.tone(.53, 1.08, 70, 'brass', .116)
    score.chord(1.36, 1.24, [44, 56, 63, 67, 72], 'brass', .135)
    score.tone(1.41, 1.14, 72, 'strings', .15, .14)
    score.chord(2.45, 3.3, [39, 51, 58, 63, 67, 72, 77], 'strings', .125)
    score.chord(2.47, 2.92, [39, 51, 58, 63, 70], 'brass', .116)
    score.tone(2.48, 2.38, 75, 'brass', .147, -.12)
    return score


def ambience():
    score = Score(24, 46)
    chords = [[48, 55, 59, 62, 67], [45, 52, 55, 60, 64], [41, 48, 52, 55, 60], [43, 50, 53, 57, 62]]
    for i, notes in enumerate(chords):
        at = i * 6
        score.chord(at, 7.20, notes, 'pad', .105, .79)
        for delay, index, octave in [(.08, 0, 0), (.62, 2, 0), (1.25, 3, 0), (2.8, 4, 0), (4.55, 2, 12)]:
            score.tone(at + delay, 2.85, notes[index] + octave, 'felt', .13 if index > 0 else .114, (index - 2) / 6)
    return score


def closing():
    score = Score(20, 115)
    beat = 60 / 122
    chords = [[45, 57, 64, 67, 72], [41, 53, 60, 64, 69], [48, 60, 67, 71, 76], [43, 55, 62, 67, 74]]
    for bar in range(10):
        at = bar * beat * 4
        notes = chords[bar % 4]
        score.chord(at, beat * 4.44, notes[1:], 'pad', .127)
        for i in range(4):
            t = at + i * beat
            score.drum(t, 'kick', .78 if bar > 0 else .50, hz=49)
            score.drum(t + beat * .49, 'hat', .208, .29)
            score.tone(t + beat / 2, beat * .44, notes[0] - 12, 'bass', .357)
            if i % 2:
                score.drum(t + .009, 'snap', .35)
        for step in [0, 2, 3, 5, 6, 7]:
            n = notes[1 + ((step + 2 * bar) % 4)] + (12 if step in (2, 6) else 0)
            score.tone(at + step * beat / 2, .37, n, 'pluck', .162, .56 if step % 2 else -.49)
            score.tone(at + (step + .76) * beat / 2, .28, n, 'pluck', .046, -.5 if step % 2 else .51)
        if bar in (3, 7, 9):
            score.drum(at + beat * 3, 'cym', .25)
    score.chord(19.55, .43, [45, 52, 57, 60, 64, 69], 'strings', .12)
    return score


def generate(output):
    for name, composer, peak in [('abertura', opening, .88), ('finalistas', nominees, .83),
                                 ('revelacao', reveal, .73), ('ambiente', ambience, .31),
                                 ('encerramento', closing, .81)]:
        composer().bounce(output / (name + '.wav'), peak, ambience=name == 'ambiente')


def applause(source, output):
    from scipy.io.wavfile import read
    sample_rate, data = read(source)
    if sample_rate != RATE or data.ndim != 2 or data.shape[1] != 2:
        raise ValueError('Provide a stereo WAV decoded at 32 kHz from the official Freesound preview.')
    region = data[round(15.35 * RATE):round(22.35 * RATE)].astype(float) / 32768
    if len(region) != RATE * 7:
        raise ValueError('The audio excerpt is incomplete.')
    region = signal.sosfilt(signal.butter(2, [125, 6900], fs=RATE, btype='bandpass', output='sos'), region, axis=0)
    t = np.arange(len(region)) / RATE
    region = np.tanh(region / .095)
    region *= fade(t, .18, .77, 7)[:, None]
    write(output, region, .61)
