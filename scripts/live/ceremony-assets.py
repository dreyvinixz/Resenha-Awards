"""Generate the rehearsal sounds and separable GIF strips from local project assets."""
import argparse
import math
from pathlib import Path
import random
import struct
import wave
from PIL import Image, ImageOps
from ceremony_score import applause, generate, opening_excerpt

ROOT = Path(__file__).resolve().parents[2]
LIVE = ROOT / 'assets/live'
CEREMONY = LIVE / 'ceremony'
AUDIO = CEREMONY / 'audio'
RATE = 22050
PATTERNS = {
    'suspense': (8, [38, 45, 50, 52], .5, .18),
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
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--opening-excerpt', type=Path, help='The official Uprising MP3 excerpt at 121.8 s, decoded to a 30 s stereo 32 kHz WAV')
    parser.add_argument('--applause-source', type=Path, help='Official Freesound preview decoded to a stereo 32 kHz WAV')
    args = parser.parse_args()
    AUDIO.mkdir(parents=True, exist_ok=True)
    for name, settings in PATTERNS.items():
        render_sound(name, *settings)
    generate(AUDIO)
    if args.opening_excerpt:
        opening_excerpt(args.opening_excerpt, AUDIO / 'abertura.wav')
    if args.applause_source:
        applause(args.applause_source, AUDIO / 'aplausos.wav')
    print({key: strip(key, name) for key, name in GIFS.items()})
