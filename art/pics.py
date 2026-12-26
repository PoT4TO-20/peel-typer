"""The finished renders → the game's pictures (public/art/*.webp). Run in the folder that holds out/:
  blender -b --factory-startup -P games-src/peel-typer/art/pics.py -- <games-src/peel-typer/public/art>"""
import bpy, os, sys
import numpy as np
TO = os.path.abspath(sys.argv[sys.argv.index('--') + 1])
os.makedirs(TO, exist_ok=True)


def arr(f):
    im = bpy.data.images.load(os.path.abspath(f'out/{f}.png'))
    im.colorspace_settings.name, im.alpha_mode = 'Non-Color', 'CHANNEL_PACKED'
    w, h = im.size
    return np.array(im.pixels[:], np.float32).reshape(h, w, 4)


def save(a, name, q):
    h, w = a.shape[:2]
    o = bpy.data.images.new('o', w, h, alpha=True)
    o.colorspace_settings.name, o.alpha_mode = 'Non-Color', 'CHANNEL_PACKED'
    o.pixels = a.ravel().tolist()
    o.filepath_raw, o.file_format = f'{TO}/{name}.webp', 'WEBP'
    o.save(quality=q)
    print('PIC', name, (w, h), os.path.getsize(f'{TO}/{name}.webp') // 1024, 'KB')


k = arr('kitchen')
k[..., 3] = 1
save(k, 'kitchen', 74)
h, w = k.shape[:2]
save(k[:, (w - 1000) // 2:(w + 1000) // 2].copy(), 'kitchen-m', 68)  # phones: the middle of it

# the potato's 13 pictures on one sheet, five across, from the top left (rows run upwards in Blender)
frames = [arr(f'peel-{n:02d}') for n in range(13)]
h, w = frames[0].shape[:2]
edge = np.minimum(1, np.minimum(np.arange(w), np.arange(w)[::-1]) / 40)[None, :] * np.minimum(1, (np.arange(h)[::-1]) / 40)[:, None]
sheet = np.zeros((h * 3, w * 5, 4), np.float32)
for n, f in enumerate(frames + [frames[-1].copy(), frames[-1].copy()]):
    solid = f[..., 3] > 0.97  # the board and the potato keep their edges; only the shadow fades out
    f[..., 3] *= np.where(solid, 1, edge)
    r, c = divmod(n, 5)
    sheet[(2 - r) * h:(3 - r) * h, c * w:(c + 1) * w] = f
save(sheet, 'peel', 72)
