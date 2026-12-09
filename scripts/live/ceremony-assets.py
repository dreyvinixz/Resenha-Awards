"""Generate the rehearsal sounds and separable GIF strips from local project assets."""
import math
from pathlib import Path
import random
import shutil
import struct
import wave
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[2]
LIVE = ROOT / 'assets/live'
CEREMONY = LIVE / 'ceremony'
AUDIO = CEREMONY / 'audio'
RATE = 22050
PATTERNS = {
    'abertura': (12, [48, 55, 60, 63, 48, 55, 65, 67], .24, .37),
    'finalistas': (16, [50, 57, 62, 65, 48, 55, 60, 64], .30, .25),
    'suspense': (8, [38, 45, 50, 52], .5, .18),
    'revelacao': (6, [48, 55, 60, 64, 67, 72, 76, 79], .19, .43),
    'encerramento': (12, [60, 64, 67, 72, 57, 60, 64, 69], .35, .27),
}
GIFS = {
    2: 'caption.a18091a9.gif', 3: 'caption.gif',
    4: '20261116_125250.gif', 5: 'explaining-explicando.gif',
}


def render_sound(name, duration, notes, beat, level):
    rng = random.Random(name)
    data = bytearray()
    for i in range(int(RATE * duration)):
        t = i / RATE
        a = 0
        for carry in (0, 1, 2):
            index = int(t / beat) - carry
            if index < 0:
                continue
            age = t - beat * index
            frequency = 440 * 2 ** ((notes[index % len(notes)] - 69) / 12)
            env = min(1, age * 80) * math.exp(-age * (4.6 if name == 'suspense' else 4))
            a += env * (math.sin(math.tau * frequency * age) + .22 * math.sin(math.tau * frequency * 2 * age)) * .23
        bass = 55 if name != 'suspense' else 40
        a += .11 * math.sin(math.tau * bass * t) * (.6 + .4 * math.cos(t * math.pi / beat))
        a += .024 * rng.uniform(-1, 1) * math.exp(-18 * (t % (2 * beat)))
        envelope = max(0, min(1, t * 9, (duration - t) * (2 if name == 'revelacao' else 8)))
        data.extend(struct.pack('<h', int(32767 * a * envelope * level)))
    with wave.open(str(AUDIO / (name + '.wav')), 'wb') as out:
        out.setparams((1, 2, RATE, 0, 'NONE', 'not compressed'))
        out.writeframes(data)


def strip(index, filename):
    gif = Image.open(ROOT / 'assets/gifs' / filename)
    cells = []
    for step in range(0, gif.n_frames, max(1, (gif.n_frames + 23) // 24)):
        gif.seek(step)
        cells.append(ImageOps.contain(gif.convert('RGB'), (200, 142)))
    out = Image.new('RGB', (200 * 6, 142 * ((len(cells) + 5) // 6)), '#101524')
    for index_in_strip, frame in enumerate(cells):
        x, y = index_in_strip % 6 * 200, index_in_strip // 6 * 142
        out.paste(frame, (x + (200 - frame.width) // 2, y + (142 - frame.height) // 2))
    out.save(CEREMONY / ('gif-' + str(index) + '.webp'), quality=84)
    return len(cells)


if __name__ == '__main__':
    AUDIO.mkdir(parents=True, exist_ok=True)
    for name, args in PATTERNS.items():
        render_sound(name, *args)
    shutil.copyfile(LIVE / 'show-aplausos.wav', AUDIO / 'aplausos.wav')
    shutil.copyfile(LIVE / 'show-ambiente.wav', AUDIO / 'ambiente.wav')
    print({key: strip(key, name) for key, name in GIFS.items()})
