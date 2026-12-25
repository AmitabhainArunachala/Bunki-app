"""art.py <data folder> <folder of scans> [<folder of scans> ...]
Cuts every picture named in words/<slug>/crops.json into <data>/dictionary/art/<slug>/, and makes the whole work, uncropped, for the
close-up view in <data>/dictionary/site/works/. Needs Pillow. A picture already newer than its scan and crops.json is left alone."""
import concurrent.futures as cf, io, json, pathlib, sys
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
HERE = pathlib.Path(__file__).resolve().parent; OUT = pathlib.Path(sys.argv[1]) / 'dictionary'; SCANS = [pathlib.Path(p) for p in sys.argv[2:]]
LONG = 2600
def scan(i):
    for s in SCANS:
        if (s / f'{i}.jpg').exists(): return s / f'{i}.jpg'
    raise SystemExit(f'no scan of {i}')
# a word's pictures together stay under BUDGET, so an entry opens quickly on a phone and the app does not swell. The first
# step that fits is taken for all of them: dots per unit of the 390-wide page, then the quality.
BUDGET = 1_330_000; STEPS = [(3, 80), (3, 74), (3, 68), (2.7, 70), (2.7, 64), (2.5, 66), (2.4, 64), (2.3, 64), (2.2, 66), (2.2, 62), (2, 60)]
# a picture is cut from its scan (id, box), or taken from a finished card (file)
def source(c): return (HERE / 'words' / 'x' / c['file']).resolve() if 'file' in c else scan(c['id'])
def crop(a):
    c, (dots, q) = a; src = source(c)
    if 'file' in c and src.stat().st_size < 40_000: return src.read_bytes()  # letters cut out of a print, see-through around them
    im = Image.open(src).convert('RGB'); W, H = im.size; x0, y0, x1, y1 = c.get('box', (0, 0, 1, 1)); im = im.crop((round(x0 * W), round(y0 * H), round(x1 * W), round(y1 * H)))
    u = c.get('u', 390); k = min(1, u * (dots if u <= 390 else 2) / im.width); b = io.BytesIO(); im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS).save(b, 'WEBP', quality=min(q, c.get('q', 80)), method=6); return b.getvalue()
def cut(ex, slug, crops, rules):
    to = OUT / 'art' / slug; files = {n: to / f'{n}.webp' for n in crops}; newest = max([rules.stat().st_mtime, *(source(c).stat().st_mtime for c in crops.values())])
    if all(f.exists() and f.stat().st_mtime > newest for f in files.values()) and sum(f.stat().st_size for f in files.values()) <= BUDGET: return
    for step in STEPS:
        done = dict(zip(crops, ex.map(crop, [(c, step) for c in crops.values()])))
        if sum(map(len, done.values())) <= BUDGET: break
    else: raise SystemExit(f'{slug}: {len(crops)} pictures do not fit in {BUDGET // 1000} KB')
    for n, b in done.items(): files[n].write_bytes(b)
    print(f'{slug}: {len(done)} pictures, {sum(map(len, done.values())) // 1000} KB, {step[0]} dots, quality {step[1]}')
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
        jobs.append((d.name, json.loads((d / 'crops.json').read_text()), d / 'crops.json'))
    with cf.ProcessPoolExecutor(6) as ex:
        for j in jobs: cut(ex, *j)
        sizes = dict(ex.map(whole, sorted(ids)))
    (OUT / 'works.json').write_text(json.dumps(sizes, indent=1))
    for d in (OUT / 'art').iterdir(): (d / 'sizes.json').write_text(json.dumps({f.stem: Image.open(f).size for f in sorted(d.glob('*.webp'))}))
    print(len(jobs), 'words,', len(sizes), 'whole works,', sum(f.stat().st_size for f in (OUT / 'site/works').iterdir()) // 1024 // 1024, 'MB')
