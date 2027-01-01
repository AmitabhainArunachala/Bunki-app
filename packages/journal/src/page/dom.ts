type Child = Node | string | null;
type Made<K extends keyof HTMLElementTagNameMap> = Partial<
  Pick<HTMLElement, 'className' | 'id' | 'hidden' | 'lang' | 'title'>
> & {
  on?: Partial<{ [E in keyof HTMLElementEventMap]: (e: HTMLElementEventMap[E]) => void }>;
  set?: Partial<HTMLElementTagNameMap[K]>;
  attr?: Record<string, string>;
};

/** A button or form may still have a queued event when a different book takes its place. */
let current = () => true;
export function beforeAction(check: () => boolean): void {
  current = check;
}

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
  const check = current;
  for (const [k, f] of Object.entries(on ?? {})) {
    const handle = f as EventListener;
    if (k === 'click' || k === 'submit')
      e.addEventListener(k, (event) => {
        if (check !== current || !check()) return event.preventDefault();
        handle(event);
      });
    else e.addEventListener(k, handle);
  }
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
