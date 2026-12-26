"""fonts.py <data folder> <brush font.ttf> : the page fonts cut down to the letters the built pages use. Needs fontTools and brotli."""
import concurrent.futures as cf, pathlib, subprocess, sys
OUT = pathlib.Path(sys.argv[1]) / 'dictionary'; SITE = OUT / 'site'; SRC = pathlib.Path(__file__).resolve().parent.parent / 'fonts'
KANA = 'ぁあぃいぅうぇえぉおかがきぎくぐけげこごさざしじすずせぜそぞただちぢっつづてでとどなにぬねのはばぱひびぴふぶぷへべぺほぼぽまみむめもゃやゅゆょよらりるれろわをんァアィイゥウェエォオカガキギクグケゲコゴサザシジスズセゼソゾタダチヂッツヅテデトドナニヌネノハバパヒビピフブプヘベペホボポマミムメモャヤュユョヨラリルレロワヲンー、。「」？！'
letters = set(KANA) | set(map(chr, range(32, 127))) | set(''.join(p.read_text() for p in SITE.glob('*/index.html')))
(SITE / 'fonts').mkdir(exist_ok=True); names = OUT / 'letters.txt'; names.write_text(''.join(sorted(letters)))
def cut(f, to): subprocess.run([sys.executable, '-m', 'fontTools.subset', str(f), f'--text-file={names}', '--flavor=woff2', '--layout-features=*', f'--output-file={SITE}/fonts/{to}.woff2'], check=True)
with cf.ThreadPoolExecutor(4) as ex: list(ex.map(lambda a: cut(*a), [(f, f.stem) for f in SRC.glob('*.woff2')] + [(pathlib.Path(sys.argv[2]), 'boku')]))
print(len(letters), 'letters,', sum(f.stat().st_size for f in (SITE / 'fonts').iterdir()) // 1024, 'KB')
