"""Packs the pictures that take.js and share.js left in tools/out/stills into img/."""
import glob, os
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
for f in sorted(glob.glob(ROOT + '/tools/out/stills/*.png')):
    name = os.path.basename(f)[:-4]
    im = Image.open(f).convert('RGB')
    if name == 'share':
        # 1200 x 630 is the shape that messages and posts expect, and some apps only read JPEG
        o = ROOT + '/img/share.jpg'
        im = im.resize((1200, 630), Image.LANCZOS)
        im.save(o, quality=86, optimize=True, progressive=True)
    else:
        o = ROOT + '/img/' + name + '.webp'
        im.save(o, quality=76, method=6)
    print(os.path.basename(o), im.size, os.path.getsize(o) // 1024, 'KB')
