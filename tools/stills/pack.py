"""Packs the start-screen pictures that take.js left in tools/out/stills into img/."""
import glob, os
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
for f in sorted(glob.glob(ROOT + '/tools/out/stills/*.png')):
    o = ROOT + '/img/' + os.path.basename(f)[:-4] + '.webp'
    im = Image.open(f).convert('RGB')
    im.save(o, quality=76, method=6)
    print(os.path.basename(o), im.size, os.path.getsize(o) // 1024, 'KB')
