"""Turn the flat drawing from hero.py into a coloured pencil picture.

python3 tools/hero.py hero.svg
rsvg-convert -w 2560 hero.svg | magick - rgb:- | python3 tools/pencil.py 2560 900 | \
  magick -size 2560x900 -depth 8 rgb:- -quality 86 images/hero.jpg
"""
import sys
import numpy as np
from scipy import ndimage as nd

W, H = int(sys.argv[1]), int(sys.argv[2])
img = np.frombuffer(sys.stdin.buffer.read(), np.uint8).reshape(H, W, 3)
rng = np.random.default_rng(4)
PAPER, INK = np.array([252, 246, 232.]), np.array([0x3b, 0x2a, 0x20])


def noise(shape, sigma):
    """Even noise from 0 to 1."""
    n = nd.gaussian_filter(rng.standard_normal(shape).astype(np.float32), sigma, mode='wrap')
    return nd.uniform_filter(0.5 + 0.5 * np.tanh(n / n.std() * 0.9), 1)


yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
tooth = noise((H, W), 0.9)                       # paper grain
press = noise((H, W), 45)                        # the hand pressing harder and softer
wob = lambda s, amp: [(noise((H, W), s) - 0.5) * 2 * amp for _ in range(2)]


def shifted(a, d, order):
    return nd.map_coordinates(a, [yy + d[0], xx + d[1]], order=order, mode='nearest')


ink = (np.abs(img.astype(int) - INK).sum(2) < 12)
# Colour under the lines, so fills reach the middle of each outline.
near = nd.distance_transform_edt(ink, return_distances=False, return_indices=True)
flat = img[near[0], near[1]]
edge = nd.distance_transform_edt(~ink).astype(np.float32)

T = 2048
strokes = [noise((T, T), (1.5, 60)), noise((T, T), (2.1, 46))]


def hatch(k, angle):
    c, s = np.cos(angle), np.sin(angle)
    u, v = xx * c + yy * s, -xx * s + yy * c
    v = v + 5 * np.sin(u / 170 + k)              # strokes from a wrist are slightly curved
    return strokes[k][(v.astype(int)) % T, (u.astype(int)) % T]


key = (flat[..., 0].astype(int) << 16) | (flat[..., 1].astype(int) << 8) | flat[..., 2]
cover = np.zeros((H, W), np.float32)
for i, col in enumerate(np.unique(key)):
    m = key == col
    if col == 0xffffff: continue
    a = np.radians(-52 + (i * 37) % 34)
    light = {0xcfe6ee: 0.12, 0x5f4133: -0.13}.get(int(col), 0)   # light sky, dark rooms
    grain = 0.56 * hatch(0, a) + 0.22 * hatch(1, a + 0.9) + 0.34 * tooth + 0.22 * press
    grain += 0.16 * np.exp(-edge / 7) - light
    c = 1 / (1 + np.exp(-(grain - 0.47) / 0.085))
    cover[m] = (0.16 + 0.80 * c)[m]

# Ragged edge, where the pencil turns round.
b = np.minimum.reduce([xx, W - 1 - xx, yy, H - 1 - yy]) - 14 - 34 * (hatch(0, np.radians(-48)) - 0.3)
cover *= np.clip(b / 7, 0, 1)

d = wob(16, 2.2)
rich = flat.astype(np.float32)
mean = rich.mean(2, keepdims=True)
rich = np.clip((mean + (rich - mean) * 1.32) * (0.93 + 0.1 * press[..., None]) - 5, 0, 255)
rich = np.stack([shifted(rich[..., k], d, 0) for k in range(3)], 2)
cover = shifted(cover, d, 1)[..., None]
out = PAPER * (1 - cover) + rich * cover

# Outlines drawn twice, never quite in the same place.
line = nd.gaussian_filter(ink.astype(np.float32), 0.8)
one, two = shifted(line, wob(22, 3.0), 1), shifted(line, wob(30, 5.0), 1)
alpha = np.clip(np.maximum(one, 0.55 * two) * (0.50 + 0.75 * tooth), 0, 0.93)
alpha *= np.clip((np.minimum.reduce([xx, W - 1 - xx, yy, H - 1 - yy]) - 16) / 10, 0, 1)
out = out * (1 - alpha[..., None]) + np.array([58, 44, 40.]) * alpha[..., None]
out += (tooth[..., None] - 0.5) * 7
sys.stdout.buffer.write(np.clip(out, 0, 255).astype(np.uint8).tobytes())
