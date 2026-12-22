import json
import math
import sys
from pathlib import Path
from random import Random

from PIL import Image, ImageDraw

HALF = 400.0
GROUND = (-275.0, -125.0, 190.0, 335.0)
MIRROR = (-300.0, -160.0, 230.0, 370.0)
ATLAS = 2048
PITCH_SCALE = 0.56
GAP = 6


def crop(image, rect):
    k = image.width / (2 * HALF)
    return image.crop(tuple(round((v + HALF) * k) for v in rect))


def leaf_shape(x, y, angle, length, width):
    c, s = math.cos(angle), math.sin(angle)
    outline = [(0, 0), (0.22, 0.75), (0.5, 1), (0.78, 0.62), (1, 0), (0.78, -0.62), (0.5, -1), (0.22, -0.75)]
    return [(x + u * length * c - v * width * s, y + u * length * s + v * width * c) for u, v in outline]


def draw_spray(draw, random, box, twigs, length, width, spread):
    x0, y0, size = box
    for ax, ay, bx, by, count in twigs:
        a, b = (x0 + ax * size, y0 + ay * size), (x0 + bx * size, y0 + by * size)
        draw.line([a, b], fill=(120, 104, 84, 255), width=max(2, round(size * 0.007)))
        heading = math.atan2(b[1] - a[1], b[0] - a[0])
        for i in range(count):
            k = (i + random.uniform(0.1, 0.9)) / count
            side = 1 if i % 2 else -1
            tone = random.uniform(0.62, 1.0)
            shade = tuple(round(255 * tone * random.uniform(0.94, 1.0)) for _ in range(3))
            x, y = a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k
            angle = heading + side * random.uniform(*spread)
            long = size * length * random.uniform(0.7, 1.2)
            draw.polygon(leaf_shape(x, y, angle, long, size * width * random.uniform(0.8, 1.15)), fill=(*shade, 255))
            tip = (x + math.cos(angle) * long * 0.9, y + math.sin(angle) * long * 0.9)
            draw.line([(x, y), tip], fill=(*[round(v * 0.78) for v in shade], 255), width=2)


def leaf_atlas():
    big = 2048
    random = Random(20261222)
    atlas = Image.new("RGBA", (big * 2, big), (150, 150, 150, 0))
    draw = ImageDraw.Draw(atlas)
    broad = [(0.5, 0.98, 0.5, 0.12, 15), (0.5, 0.78, 0.17, 0.5, 9), (0.5, 0.72, 0.84, 0.46, 9), (0.5, 0.48, 0.24, 0.2, 8), (0.5, 0.42, 0.77, 0.16, 8)]
    draw_spray(draw, random, (0, 0, big), broad, 0.135, 0.036, (0.5, 1.15))
    hanging = [(0.3, 0.02, 0.27, 0.97, 25), (0.52, 0.02, 0.55, 0.98, 25), (0.74, 0.02, 0.71, 0.94, 25)]
    draw_spray(draw, random, (big, 0, big), hanging, 0.15, 0.013, (0.18, 0.55))
    return atlas.resize((1024, 512), Image.LANCZOS)


def main(source, out):
    textures = source / "assets/textures"
    crop(Image.open(textures / "ground.jpg").convert("RGB"), GROUND).resize((2048, 2048), Image.LANCZOS).save(out / "ground.jpg", quality=80, optimize=True, progressive=True)

    mirror = crop(Image.open(textures / "mirror.png").convert("RGBA"), MIRROR).resize((512, 512), Image.LANCZOS)
    mirror.convert("RGB").save(out / "mirror.jpg", quality=82, optimize=True)
    mirror.getchannel("A").save(out / "mirror-height.png", optimize=True)

    leaf_atlas().save(out / "leaf.png", optimize=True)
    Image.open(textures / "mesh.png").save(out / "mesh.png", optimize=True)

    depth = crop(Image.open(source / "assets/height.png").convert("L"), GROUND).resize((466, 461), Image.LANCZOS)
    depth.save(out / "depth.png", optimize=True)

    pitches = json.loads((source / "assets/scene.json").read_text())["pitches"]
    images = {}
    for pitch in pitches:
        image = Image.open(textures / f"pitch_{pitch['id']}.png").convert("RGB")
        if min(image.size) < 32:
            image = image.resize((32, 32), Image.NEAREST)
        else:
            image = image.resize(tuple(round(v * PITCH_SCALE) for v in image.size), Image.LANCZOS)
        images[pitch["id"]] = image
    atlas = Image.new("RGB", (ATLAS, ATLAS), (60, 100, 60))
    boxes = {}
    x = y = shelf = 0
    for key, image in sorted(images.items(), key=lambda item: -item[1].height):
        if x + image.width + GAP > ATLAS:
            x, y, shelf = 0, y + shelf + GAP, 0
        if y + image.height > ATLAS:
            sys.exit("the pitch atlas is full")
        atlas.paste(image, (x, y))
        boxes[key] = [v / ATLAS for v in (x + 1, y + 1, x + image.width - 1, y + image.height - 1)]
        x += image.width + GAP
        shelf = max(shelf, image.height)
    used = y + shelf
    atlas.quantize(128).save(out / "pitches.png", optimize=True)
    print(json.dumps({"boxes": boxes, "ground": GROUND, "mirror": MIRROR, "depth": [466, 461], "used": used}))


main(Path(sys.argv[1]), Path(sys.argv[2]))
