type Child = Node | string | null;
type Made<K extends keyof HTMLElementTagNameMap> = Partial<
  Pick<HTMLElement, 'className' | 'id' | 'hidden' | 'lang' | 'title'>
> & {
  on?: Partial<{ [E in keyof HTMLElementEventMap]: (e: HTMLElementEventMap[E]) => void }>;
  set?: Partial<HTMLElementTagNameMap[K]>;
  attr?: Record<string, string>;
};

/** Text goes in as text. There is no way here to put markup into the page. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  made: Made<K> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  const { on, set, attr, ...plain } = made;
  Object.assign(e, plain, set);
  for (const [k, v] of Object.entries(attr ?? {})) e.setAttribute(k, v);
  for (const [k, f] of Object.entries(on ?? {})) e.addEventListener(k, f as EventListener);
  e.append(...children.filter((c) => c !== null));
  return e;
}

/** A label in Japanese with its English small beneath it. */
export const both = (ja: string, en: string): HTMLElement =>
  el(
    'span',
    { className: 'both' },
    el('span', { lang: 'ja' }, ja),
    el('small', { lang: 'en' }, en),
  );
