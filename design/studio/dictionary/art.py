"""art.py <data folder> <folder of scans> [<folder of scans> ...]
Cuts every picture named in words/<slug>/crops.json into <data>/dictionary/art/<slug>/, and makes the whole work, uncropped, for the
close-up view in <data>/dictionary/site/works/. Needs Pillow. A picture already newer than its scan and crops.json is left alone."""
import concurrent.futures as cf, json, os, pathlib, sys
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
HERE = pathlib.Path(__file__).resolve().parent; OUT = pathlib.Path(sys.argv[1]) / 'dictionary'; SCANS = [pathlib.Path(p) for p in sys.argv[2:]]
LONG = 2600
def scan(i):
    for s in SCANS:
        if (s / f'{i}.jpg').exists(): return s / f'{i}.jpg'
    raise SystemExit(f'no scan of {i}')
def crop(a):
    slug, name, c, rules = a; to = OUT / 'art' / slug / f'{name}.webp'; src = scan(c['id'])
    if not to.exists() or to.stat().st_mtime < max(src.stat().st_mtime, rules.stat().st_mtime):
        im = Image.open(src).convert('RGB'); W, H = im.size; x0, y0, x1, y1 = c['box']; im = im.crop((round(x0 * W), round(y0 * H), round(x1 * W), round(y1 * H)))
        u = c.get('u', 390); k = min(1, u * 3 / im.width); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS); im.save(to, quality=c.get('q', 80), method=5)
def whole(i):
    to = OUT / 'site/works' / f'{i}.webp'; src = scan(i)
    if not to.exists() or to.stat().st_mtime < src.stat().st_mtime:
        im = Image.open(src).convert('RGB'); k = min(1, LONG / max(im.size)); im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS).save(to, quality=80, method=5)
    im = Image.open(to); return i, {'w': im.width, 'h': im.height}
if __name__ == '__main__':
    (OUT / 'site/works').mkdir(parents=True, exist_ok=True); jobs = []; ids = set()
    for d in sorted((HERE / 'words').iterdir()):
        if not (d / 'notes.json').exists(): continue
        (OUT / 'art' / d.name).mkdir(parents=True, exist_ok=True); ids |= {p['work'] for p in json.loads((d / 'notes.json').read_text())['pictures'].values()}
        jobs += [(d.name, n, c, d / 'crops.json') for n, c in json.loads((d / 'crops.json').read_text()).items()]
    with cf.ProcessPoolExecutor(6) as ex:
        list(ex.map(crop, jobs)); sizes = dict(ex.map(whole, sorted(ids)))
    (OUT / 'works.json').write_text(json.dumps(sizes, indent=1))
    for d in (OUT / 'art').iterdir(): (d / 'sizes.json').write_text(json.dumps({f.stem: Image.open(f).size for f in sorted(d.glob('*.webp'))}))
    print(len(jobs), 'crops,', len(sizes), 'whole works,', sum(f.stat().st_size for f in (OUT / 'site/works').iterdir()) // 1024 // 1024, 'MB')
