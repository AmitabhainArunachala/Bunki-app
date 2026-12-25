import type { Return } from '../../core/types';
import type { Host, Room } from '../../host/types';
import { manifest } from './manifest';
import { MAX_SETTINGS, SPANS, keptLine, type MeReads } from './record';

export { manifest } from './manifest';
export { MAX_SETTINGS, SPANS, keptLine } from './record';
export type { After, Exported, Kept, MeReads, Setting } from './record';

/** What you know, what you still knew later, your record to take away, and a few settings. */
export function createMe(reads: MeReads): Room {
  let root: HTMLElement | null = null;

  const exit = (): Return => ({
    room: manifest.id,
    scroll: root?.scrollTop ?? 0,
    phase: 'reading',
  });

  return {
    manifest,
    exit,
    async enter(host: Host, at: HTMLElement, back?: Return) {
      const doc = at.ownerDocument;
      root = at;
      const el = (tag: string, text: string, mark: [string, string]) => {
        const node = doc.createElement(tag);
        node.textContent = text;
        node.setAttribute(`data-${mark[0]}`, mark[1]);
        if (tag === 'button') node.setAttribute('type', 'button');
        return node;
      };

      const home = el('button', 'Back · 戻る', ['act', 'back']);
      home.addEventListener('click', () => host.leave(exit()));

      const { eye, ear } = reads.known();
      const known = el(
        'p',
        `You know ${eye} by reading and ${ear} by ear. · 読んで分かる ${eye}、聞いて分かる ${ear}`,
        ['say', 'known'],
      );

      const kept = reads.kept();
      const later = SPANS.map((after) =>
        el(
          'p',
          keptLine(
            after,
            kept.find((k) => k.after === after),
          ),
          ['kept', after],
        ),
      );

      const said = el('p', '', ['say', 'export']);
      said.hidden = true;
      const take = el('button', 'Export my record · 記録を書き出す', ['act', 'export']);
      take.addEventListener('click', () => {
        void reads.exportAll().then(
          (done) => {
            said.textContent = `Saved ${done.name}: ${done.notes} notes. · ${done.name} に ${done.notes} 件を保存しました。`;
            said.hidden = false;
          },
          () => {
            said.textContent =
              'The export did not finish. Your record is untouched. · 書き出しは完了しませんでした。記録はそのままです。';
            said.hidden = false;
          },
        );
      });

      const settings = reads
        .settings()
        .slice(0, MAX_SETTINGS)
        .map((s) => {
          let value = s.value;
          const line = el('button', '', ['set', s.id]);
          const show = () => (line.textContent = `${s.name.en} · ${s.name.ja}: ${value}`);
          line.addEventListener('click', () => {
            const next = s.choices[(s.choices.indexOf(value) + 1) % s.choices.length];
            if (next === undefined || next === value) return;
            value = next;
            reads.choose(s.id, value);
            show();
          });
          show();
          return line;
        });

      at.replaceChildren(home, known, ...later, take, said, ...settings);
      if (back) at.scrollTop = back.scroll;
    },
  };
}
