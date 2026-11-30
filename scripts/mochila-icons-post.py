#!/usr/bin/env python3
"""Raw 1024px PNG icons -> 96x96 transparent WebP in assets/mochila/.
usage: post.py <rawdir> <outdir>"""
import sys, glob, os
import numpy as np
from PIL import Image, ImageFilter

raw, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
S, FILL = 96, 80  # canvas, longest side of the object in px
for p in sorted(glob.glob(raw + '/*.png')):
    id_ = os.path.basename(p)[:-4]
    im = Image.open(p).convert('RGBA')
    a = np.array(im.getchannel('A').resize((256, 256), Image.BILINEAR)) > 40
    lab = np.zeros(a.shape, int); n = 0; sizes = {}
    for y0, x0 in zip(*np.nonzero(a)):
        if lab[y0, x0]:
            continue
        n += 1; lab[y0, x0] = n; st = [(y0, x0)]; c = 0
        while st:
            y, x = st.pop(); c += 1
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    yy, xx = y + dy, x + dx
                    if 0 <= yy < 256 and 0 <= xx < 256 and a[yy, xx] and not lab[yy, xx]:
                        lab[yy, xx] = n; st.append((yy, xx))
        sizes[n] = c
    if n == 0:
        print('EMPTY', id_); continue
    big = max(sizes.values())
    keep = [i for i, s in sizes.items() if s >= 0.01 * big]
    m = Image.fromarray((np.isin(lab, keep) * 255).astype('uint8')).resize(im.size, Image.BILINEAR)
    m = m.filter(ImageFilter.MaxFilter(31))
    mask = np.array(m) > 100
    arr = np.array(im)
    arr[:, :, 3] = np.where(mask, arr[:, :, 3], 0)
    arr[:, :, 3][arr[:, :, 3] < 12] = 0
    im = Image.fromarray(arr)
    im = im.crop(im.getbbox())
    w, h = im.size
    k = FILL / max(w, h)
    im = im.resize((max(1, round(w * k)), max(1, round(h * k))), Image.LANCZOS)
    cv = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    cv.paste(im, ((S - im.width) // 2, (S - im.height) // 2), im)
    dst = f'{out}/{id_}.webp'
    for q in (90, 80, 70, 60, 50, 40):
        cv.save(dst, 'WEBP', quality=q, alpha_quality=80, method=6)
        if os.path.getsize(dst) <= 3000:
            break
    print(id_, os.path.getsize(dst), 'q', q)
