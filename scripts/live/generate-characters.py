"""Generate original, meter-scale GLB pilots and optimized LODs without an external model library."""
import json
import math
from pathlib import Path
import struct
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'assets/live/characters'
SHEETS = ROOT / 'assets/CHARACTERS'

RIG = {
    'Hips': (None, (0, .91, 0)), 'Spine': ('Hips', (0, .18, 0)),
    'Head': ('Spine', (0, .43, 0)),
}
for suffix, side in [('L', -1), ('R', 1)]:
    RIG.update({
        'UpperArm_' + suffix: ('Spine', (side * .30, .25, 0)),
        'ForeArm_' + suffix: ('UpperArm_' + suffix, (0, -.255, 0)),
        'Hand_' + suffix: ('ForeArm_' + suffix, (0, -.22, 0)),
        'Thigh_' + suffix: ('Hips', (side * .123, -.025, 0)),
        'Shin_' + suffix: ('Thigh_' + suffix, (0, -.40, 0)),
        'Foot_' + suffix: ('Shin_' + suffix, (0, -.405, 0)),
    })
RIG['Grip_R'] = ('Hand_R', (0, -.04, -.055))
NAMES = list(RIG)
BIND = {}
for name, (parent, offset) in RIG.items():
    BIND[name] = tuple(a + b for a, b in zip(BIND.get(parent, (0, 0, 0)), offset))

DESIGNS = {
    'visitor': ('26334e', '39526d', '172235', '49a5dd', None),
    'digo': ('211e28', '393039', '242228', 'd0a54a', 'Digo - Ficha de personagem.png'),
    'thigas': ('24262e', '45444c', '202128', 'b42c3f', 'Ficha de Personagem Cyberpunk_ Thigas Mecânico.png'),
    'jota': ('194493', '285db2', '152944', '4f9dff', 'JOTA Cyberpunk Resenha Awards.png'),
    'presenter1': ('19274b', '2b3f61', '191f33', 'e9ba66', None),
    'presenter2': ('b7c9d8', 'd8e6eb', '283747', '51b9cc', None),
}
DURATIONS = dict(Idle=2400, Walk=760, Turn=360, SitDown=620, SeatedIdle=2600, StandUp=880,
                 Clap=2200, Wave=1700, Speaking=2800, Celebrate=2000,
                 TrophyOffer=950, TrophyReceive=950, Photo=2100)
for name in ('Clap', 'Wave', 'Celebrate'):
    DURATIONS['Seated' + name] = DURATIONS[name]


def color(hex_value):
    def linear(c):
        return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return tuple(round(255 * linear(int(hex_value[i:i + 2], 16) / 255)) for i in (0, 2, 4))


def shape(parts, bone, offset, dims, tint, exponent=.65):
    parts.append((NAMES.index(bone), tuple(a + b for a, b in zip(BIND[bone], offset)),
                  tuple(v / 2 for v in dims), color(tint), exponent))


def sculpt(design):
    base, coat, legs, neon, _ = DESIGNS[design]
    parts = []

    def add(bone, offset, dims, tint, exponent=.65):
        shape(parts, bone, offset, dims, tint, exponent)

    armored = design in ('visitor', 'thigas')
    presenter = design in ('presenter1', 'presenter2')
    add('Hips', (0, .015, .013), (.39, .25, .265), legs)
    add('Hips', (0, .106, -.009), (.405, .065, .29), '393139', .43)
    add('Hips', (0, .106, -.158), (.102, .055, .023), neon, .48)
    add('Spine', (0, .11, 0), (.52, .407, .30), base, .62)
    add('Spine', (0, .291, 0), (.17, .20, .17), 'ad7868' if design != 'visitor' else legs)
    if armored:
        add('Spine', (0, .16, -.135), (.41, .235, .085), coat, .44)
        add('Spine', (0, .18, -.183), (.18, .021, .018), neon, .55)
        add('Spine', (0, .12, .153), (.27, .29, .11), legs, .54)
    else:
        add('Spine', (0, .197, -.141), (.15, .232, .04), 'e1e1d7' if design in ('digo', 'presenter1') else '233450')
        for side in (-1, 1):
            add('Spine', (side * .116, .159, -.146), (.105, .27, .065), coat, .49)
            add('Spine', (side * .204, .057, -.11), (.105, .043, .04), neon, .45)
    if presenter:
        # Bow tie and a metallic lapel pin for the ceremony wardrobe.
        add('Spine', (0, .278, -.178), (.14, .050, .046), neon, .57)
        add('Spine', (-.14, .222, -.187), (.045, .045, .021), neon, .57)
    if design == 'visitor':
        add('Head', (0, .045, 0), (.37, .375, .335), coat, .54)
        add('Head', (0, .061, -.142), (.318, .134, .12), '122947', .45)
        add('Head', (0, .074, -.203), (.264, .024, .021), neon, .49)
    else:
        skin = {'digo': 'c48466', 'thigas': 'be8c70', 'jota': 'aa7155', 'presenter1': 'ba795c', 'presenter2': '884f41'}[design]
        hair = {'digo': '322130', 'thigas': '654333', 'jota': '28202c', 'presenter1': '241d2b', 'presenter2': '392c33'}[design]
        add('Head', (0, .023, 0), (.292, .322, .291), skin, .71)
        add('Head', (0, .131, .021), (.313, .168, .293), hair, .63)
        add('Head', (.032, .119, -.102), (.251, .104, .133), hair, .57)
        add('Head', (0, .019, -.147), (.053, .076, .044), skin, .76)
        add('Head', (0, -.078, -.127), (.12, .028, .039), '5a3638', .74)
        for side in (-1, 1):
            add('Head', (side * .070, .053, -.137), (.065, .024, .023), 'ded5c4', .74)
            add('Head', (side * .065, .052, -.151), (.025, .024, .014), legs, .74)
            add('Head', (side * .147, .012, .005), (.048, .088, .065), skin, .74)
        if design == 'thigas':
            add('Head', (0, .066, -.154), (.275, .077, .064), '272434', .43)
            add('Head', (0, .068, -.187), (.204, .015, .013), neon, .48)
        if design == 'presenter2':
            add('Head', (0, .15, .088), (.326, .176, .227), hair, .89)
            add('Head', (0, .025, -.15), (.101, .016, .02), '283747', .48)
    for suffix, side in [('L', -1), ('R', 1)]:
        add('UpperArm_' + suffix, (side * .019, -.105, 0), (.209, .287, .204), coat)
        add('UpperArm_' + suffix, (side * .03, -.016, .008), (.227, .137, .243), base if armored else coat, .53)
        add('ForeArm_' + suffix, (0, -.103, -.005), (.173, .232, .176), coat if armored else base)
        add('ForeArm_' + suffix, (0, -.188, -.025), (.181, .046, .18), neon if armored or design == 'jota' else coat, .53)
        add('Hand_' + suffix, (0, -.044, -.012), (.132, .138, .119), legs if armored else 'bc856d', .82)
        add('Thigh_' + suffix, (0, -.187, .004), (.228, .414, .231), legs)
        add('Shin_' + suffix, (0, -.19, .006), (.186, .393, .204), legs)
        if armored:
            add('Shin_' + suffix, (0, -.041, -.098), (.18, .143, .076), coat, .50)
        add('Foot_' + suffix, (0, -.018, -.064), (.206, .119, .297), legs, .55)
        add('Foot_' + suffix, (0, -.057, -.064), (.210, .039, .303), '4b5366', .53)
    if presenter:
        # Grip_R follows the hand through the existing skeletal tracks.
        add('Grip_R', (0, -.028, 0), (.063, .19, .063), '262a35', .44)
        add('Grip_R', (0, -.101, 0), (.072, .027, .072), neon, .48)
        add('Grip_R', (0, -.139, 0), (.086, .071, .086), '969ca9', .85)
    return parts


def mesh(parts, lite):
    positions, normals, colors, joints, weights, indices = [], [], [], [], [], []
    for bone, center, radius, tint, exponent in parts:
        # The LOD retains the silhouette and all joints while removing small face and costume pieces.
        if lite and bone != NAMES.index('Grip_R') and min(radius) < .037 and max(radius) < .17:
            continue
        rings, slices = (4, 6) if lite else (8, 12)
        start = len(positions)
        for row in range(rings + 1):
            phi = math.pi * row / rings
            for col in range(slices):
                theta = 2 * math.pi * col / slices
                u = (math.sin(phi) * math.cos(theta), math.cos(phi), math.sin(phi) * math.sin(theta))
                p = [math.copysign(abs(v) ** exponent, v) for v in u]
                n = [math.copysign(abs(v) ** (2 - exponent) / r, v) for v, r in zip(u, radius)]
                length = math.sqrt(sum(v * v for v in n))
                positions.append(tuple(c + r * d for c, r, d in zip(center, radius, p)))
                normals.append(tuple(v / length for v in n))
                colors.append(tint + (255,))
                joints.append((bone, 0, 0, 0))
                weights.append((255, 0, 0, 0))
        for row in range(rings):
            for col in range(slices):
                a, b = start + row * slices + col, start + row * slices + (col + 1) % slices
                c, d = a + slices, b + slices
                if row: indices.extend((a, b, c))
                if row < rings - 1: indices.extend((b, d, c))
    return positions, normals, colors, joints, weights, indices


def quaternion(x, y, z):
    a, b, c, d, e, f = math.cos(x / 2), math.sin(x / 2), math.cos(y / 2), math.sin(y / 2), math.cos(z / 2), math.sin(z / 2)
    return (b * c * e + a * d * f, a * d * e - b * c * f, a * c * f + b * d * e, a * c * e - b * d * f)


def pose(clip, t, presenter=False):
    rot = {name: (0, 0, 0) for name in NAMES}
    base = RIG['Hips'][1][1]
    wave = math.sin(2 * math.pi * t)
    ease = t * t * (3 - 2 * t)
    seated = 1 if clip.startswith('Seated') else ease if clip == 'SitDown' else 1 - ease if clip == 'StandUp' else 0
    height = base - .40 * seated
    rot['Spine'] = (.10 * seated + wave * .024, 0, 0)
    rot['Head'] = (-.06 * seated, wave * .10, 0)
    for suffix, side in [('L', -1), ('R', 1)]:
        rot['UpperArm_' + suffix] = (-.23 * seated, 0, side * .11)
        rot['ForeArm_' + suffix] = (.69 * seated, 0, 0)
        rot['Thigh_' + suffix] = (1.53 * seated, 0, 0)
        rot['Shin_' + suffix] = (-1.59 * seated, 0, 0)
        rot['Foot_' + suffix] = (.06 * seated, 0, 0)
        if clip == 'Walk':
            height = base + abs(wave) * .032
            rot['Thigh_' + suffix] = (side * wave * .59, 0, 0)
            rot['Shin_' + suffix] = (-max(0, side * wave) * .46, 0, 0)
            rot['UpperArm_' + suffix] = (-side * wave * .48, 0, side * .08)
            rot['ForeArm_' + suffix] = (.14 + abs(wave) * .17, 0, 0)
        if clip == 'Turn':
            rot['Thigh_' + suffix] = (max(0, side * wave) * .26, 0, 0)
    if clip in ('Clap', 'SeatedClap'):
        ramp = min(1, t * 8, (1 - t) * 8)
        for suffix, side in [('L', -1), ('R', 1)]:
            rot['UpperArm_' + suffix] = ((.98 + .29 * seated) * ramp, side * (.10 + .23 * math.cos(t * math.tau * 4)) * ramp, side * .08)
            rot['ForeArm_' + suffix] = ((1.10 + .1 * seated) * ramp, 0, side * .28 * ramp)
    if clip in ('Wave', 'SeatedWave'):
        ramp = min(1, t * 7, (1 - t) * 7)
        rot['UpperArm_R'] = (.44 * ramp, .13 * ramp, .12 + 1.68 * ramp)
        rot['ForeArm_R'] = (.7 * ramp, 0, (.68 + .35 * math.sin(t * math.tau * 4)) * ramp)
    if clip in ('Celebrate', 'SeatedCelebrate'):
        ramp = min(1, t * 6, (1 - t) * 6)
        for suffix, side in [('L', -1), ('R', 1)]:
            rot['UpperArm_' + suffix] = (.6 * ramp, 0, side * (.11 + 2.0 * ramp))
            rot['ForeArm_' + suffix] = ((.8 + .19 * math.cos(t * math.tau * 3)) * ramp, 0, 0)
    if clip == 'Speaking':
        rot['UpperArm_R'] = (.44 + wave * .30, 0, .37)
        rot['ForeArm_R'] = (.66 + wave * .32, 0, .14)
        rot['UpperArm_L'] = (.25 + wave * .10, 0, -.25)
        rot['ForeArm_L'] = (.53 - wave * .20, 0, -.12)
        rot['Head'] = (wave * .075, wave * .16, 0)
        if presenter:
            rot['UpperArm_R'] = (.79 + wave * .045, .34, -.05)
            rot['ForeArm_R'] = (1.52 + wave * .036, .05, -.34)
            rot['Hand_R'] = (.67, -.24, -.4)
    if clip in ('TrophyOffer', 'TrophyReceive', 'Photo'):
        raise_arm = (.6 + .4 * math.sin(math.pi * t)) if clip != 'Photo' else 1
        side = 'L' if clip == 'TrophyOffer' else 'R'
        rot['UpperArm_' + side] = (.86 * raise_arm, 0, -.11 if side == 'L' else .05)
        rot['ForeArm_' + side] = ((.72 if clip != 'Photo' else 1.05) * raise_arm, 0, .14 if side == 'L' else -.14)
        rot['Head'] = (.03, wave * .04, 0)
    return rot, height


class Binary:
    def __init__(self):
        self.data = bytearray()
        self.views, self.accessors = [], []

    def add(self, rows, code, kind, fmt, normalized=False, bounds=False):
        if isinstance(rows[0], (int, float)):
            rows = [(v,) for v in rows]
        self.data.extend(bytes((-len(self.data)) % 4))
        offset = len(self.data)
        for row in rows:
            self.data.extend(struct.pack('<' + fmt * len(row), *row))
        index = len(self.views)
        self.views.append(dict(buffer=0, byteOffset=offset, byteLength=len(self.data) - offset))
        accessor = dict(bufferView=index, componentType=code, count=len(rows), type=kind)
        if bounds:
            accessor.update(min=list(map(min, zip(*rows))), max=list(map(max, zip(*rows))))
        if normalized:
            accessor['normalized'] = True
        self.accessors.append(accessor)
        return index


def write_glb(design, lite):
    buf = Binary()
    verts, norm, paint, joints, weights, indices = mesh(sculpt(design), lite)
    attrs = dict(POSITION=buf.add(verts, 5126, 'VEC3', 'f', bounds=True),
                 NORMAL=buf.add(norm, 5126, 'VEC3', 'f'), COLOR_0=buf.add(paint, 5121, 'VEC4', 'B', True),
                 JOINTS_0=buf.add(joints, 5121, 'VEC4', 'B'), WEIGHTS_0=buf.add(weights, 5121, 'VEC4', 'B', True))
    idx = buf.add(indices, 5123, 'SCALAR', 'H')
    identity = (1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0)
    bind = buf.add([identity + (-x, -y, -z, 1) for x,y,z in BIND.values()], 5126, 'MAT4', 'f')
    nodes = [dict(name=name, translation=offset, children=[i for i, (p, _) in enumerate(RIG.values()) if p == name])
             for name, (_, offset) in RIG.items()]
    nodes.append(dict(name='Costume', mesh=0, skin=0))
    animations = []
    for clip, duration in DURATIONS.items():
        steps = 20 if clip in ('Clap', 'SeatedClap', 'Wave', 'SeatedWave') else 12
        poses = [pose(clip, step / steps, design.startswith('presenter')) for step in range(steps + 1)]
        time = buf.add([step * duration / (1000 * steps) for step in range(steps + 1)], 5126, 'SCALAR', 'f', bounds=True)
        samples, channels = [], []
        tracks = [(i, 'rotation', [quaternion(*rotation[name]) for rotation, _ in poses], 'VEC4')
                  for i,name in enumerate(NAMES) if name != 'Grip_R']
        tracks.append((0, 'translation', [(0, height, 0) for _, height in poses], 'VEC3'))
        for node, prop, values, kind in tracks:
            output = buf.add(values, 5126, kind, 'f')
            channels.append(dict(sampler=len(samples), target=dict(node=node, path=prop)))
            samples.append(dict(input=time, output=output, interpolation='LINEAR'))
        animations.append(dict(name=clip, channels=channels, samplers=samples))
    buf.data.extend(bytes((-len(buf.data)) % 4))
    doc = dict(asset=dict(version='2.0', generator='Resenha Awards LIVE-04'), scene=0,
               scenes=[dict(nodes=[0, len(NAMES)])], nodes=nodes,
               meshes=[dict(primitives=[dict(attributes=attrs, indices=idx, material=0)])],
               materials=[dict(name='Costume', pbrMetallicRoughness=dict(metallicFactor=.12, roughnessFactor=.64))],
               skins=[dict(joints=list(range(len(NAMES))), inverseBindMatrices=bind, skeleton=0)],
               animations=animations, buffers=[dict(byteLength=len(buf.data))],
               bufferViews=buf.views, accessors=buf.accessors)
    data = json.dumps(doc, separators=(',', ':')).encode()
    data += b' ' * ((-len(data)) % 4)
    filename = design + ('-lod' if lite else '') + '.glb'
    (OUT / filename).write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(data) + len(buf.data)) +
                                 struct.pack('<I4s', len(data), b'JSON') + data +
                                 struct.pack('<I4s', len(buf.data), b'BIN\0') + buf.data)
    return len(indices) // 3


def portraits():
    from PIL import ImageDraw
    size = (144, 144)
    for design, (_, _, _, neon, sheet) in DESIGNS.items():
        if sheet:
            im = Image.open(SHEETS / sheet).convert('RGB')
            w, h = im.size
            # These pilot sheets place the illustrated full pose in the left column.
            x = int(w * {'digo': .20, 'thigas': .195, 'jota': .25}[design])
            y = int(h * .21)
            d = int(min(w * .235, h * .23))
            im = im.crop((x - d // 2, y - d // 2, x + d // 2, y + d // 2)).resize(size, Image.Resampling.LANCZOS)
        else:
            im = Image.new('RGB', size, '#14182a')
            draw = ImageDraw.Draw(im)
            if design.startswith('presenter'):
                draw.ellipse((51, 20, 94, 68), fill='#ba795c' if design == 'presenter1' else '#884f41')
                draw.rounded_rectangle((26, 71, 117, 130), radius=17, fill='#2b3f61' if design == 'presenter1' else '#d8e6eb')
                draw.rounded_rectangle((95, 43, 106, 101), radius=5, fill='#969ca9')
                draw.rectangle((95, 70, 106, 76), fill='#' + neon)
                im.save(OUT / (design + '.webp'), quality=85, method=6)
                continue
            draw.rounded_rectangle((31, 25, 113, 121), radius=25, fill='#39526d')
            draw.rounded_rectangle((37, 62, 107, 89), radius=8, fill='#122947')
            draw.rounded_rectangle((43, 72, 101, 79), radius=3, fill='#' + neon)
        im.save(OUT / (design + '.webp'), quality=85, method=6)


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for character in DESIGNS:
        print(character, write_glb(character, False), write_glb(character, True))
    portraits()
