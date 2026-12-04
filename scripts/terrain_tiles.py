"""
Turns Natural Earth's shaded relief (SR_HR.zip, or the SR_HR.tif in it) into the terrain the maps blend
into the land: square map tiles (the same tiles web maps use), in a terrain/ folder of the project.

    python3 scripts/terrain_tiles.py ~/Downloads/SR_HR.zip

Each tile keeps only the relief itself, as a small grey JPEG: middle grey (128) is flat ground and the sea,
lighter is a slope catching the light, darker is one in shadow. The map turns that into light and shadow
laid over the land, so its own colours stay as they are underneath. Tiles with nothing in them are not
written; terrain/index.json lists the rest.
Needs Python 3 with numpy and Pillow.
"""
import io
import json
import math
import os
import sys
import zipfile

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
MAX_ZOOM = 7
TILE = 256
FLAT = 206          # the shaded relief's value for flat ground (and the sea)
GAIN = 3.5          # grey levels per step away from flat in the relief (its steps run about -36 to +36)


def load(source):
    if source.lower().endswith('.zip'):
        with zipfile.ZipFile(source) as z:
            name = next(n for n in z.namelist() if n.lower().endswith('.tif'))
            data = z.read(name)
        image = Image.open(io.BytesIO(data))
    else:
        image = Image.open(source)
    return np.asarray(image.convert('L'), dtype=np.float32)


def pyramid(base):
    """The relief at full size, then halved again and again (each pixel the mean of four)."""
    levels = [base]
    while levels[-1].shape[1] > 600:
        a = levels[-1]
        h, w = a.shape[0] // 2 * 2, a.shape[1] // 2 * 2
        levels.append(a[:h, :w].reshape(h // 2, 2, w // 2, 2).mean(axis=(1, 3)))
    return levels


def sample(a, rows, cols):
    """Bilinear samples of `a` at fractional rows and columns (columns wrap around the world)."""
    h, w = a.shape
    r0 = np.clip(np.floor(rows).astype(int), 0, h - 1)
    r1 = np.clip(r0 + 1, 0, h - 1)
    fr = np.clip(rows - r0, 0, 1)[:, None]
    c0 = np.floor(cols).astype(int)
    fc = (cols - c0)[None, :]
    c1 = (c0 + 1) % w
    c0 = c0 % w
    top = a[r0][:, c0] * (1 - fc) + a[r0][:, c1] * fc
    bottom = a[r1][:, c0] * (1 - fc) + a[r1][:, c1] * fc
    return top * (1 - fr) + bottom * fr


def tile(levels, z, x, y):
    n = 2 ** z
    # Pick the halved relief nearest this zoom's own pixel size, so a zoomed-out tile is not grainy.
    world = TILE * n
    level = 0
    while level + 1 < len(levels) and levels[level + 1].shape[1] >= world * 0.75:
        level += 1
    a = levels[level]
    h, w = a.shape
    i = (np.arange(TILE) + 0.5) / TILE
    lon = (x + i) / n * 360 - 180
    merc = math.pi * (1 - 2 * (y + i) / n)
    lat = np.degrees(np.arctan(np.sinh(merc)))
    cols = (lon + 180) / 360 * w - 0.5
    rows = (90 - lat) / 180 * h - 0.5
    v = sample(a, rows, cols)
    grey = np.clip(np.round(128 + (v - FLAT) * GAIN), 0, 255).astype(np.uint8)
    if np.abs(grey.astype(int) - 128).max() < 3:
        return None
    return Image.fromarray(grey, 'L')


def main():
    source = os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else '~/Downloads/SR_HR.zip')
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'terrain')
    levels = pyramid(load(source))
    index = {}
    total = 0
    for z in range(MAX_ZOOM + 1):
        n = 2 ** z
        kept = []
        for x in range(n):
            for y in range(n):
                picture = tile(levels, z, x, y)
                if picture is None:
                    continue
                folder = os.path.join(out, str(z), str(x))
                os.makedirs(folder, exist_ok=True)
                path = os.path.join(folder, f'{y}.jpg')
                picture.save(path, 'JPEG', quality=80, optimize=True)
                total += os.path.getsize(path)
                kept.append(x * n + y)
        index[str(z)] = kept
        print(f'zoom {z}: {len(kept)} tiles', flush=True)
    with open(os.path.join(out, 'index.json'), 'w') as f:
        json.dump({'maxZoom': MAX_ZOOM, 'tileSize': TILE, 'tiles': index}, f, separators=(',', ':'))
    print(f'wrote {out} ({total // (1024 * 1024)} MB)')


if __name__ == '__main__':
    main()
