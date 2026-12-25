/** The one stand-in for a browser's page: enough of it for the shell and for every room. An event climbs to the top the
 *  way it stood when it was fired, tags read in capitals, and what was taken away hears nothing more. */
type Heard = (event: Record<string, unknown>) => void;
type Which = string | ((el: StandInElement) => boolean);

export interface StandInPage {
  /** every tag a room asked for, as it asked for it */
  made: string[];
  activeElement: StandInElement | null;
  body: StandInElement;
  createElement(tag: string): StandInElement;
  addEventListener(type: string, heard: Heard): void;
}

export class StandInElement {
  children: StandInElement[] = [];
  parent: StandInElement | null = null;
  value = '';
  hidden = false;
  scrollTop = 0;
  private own = '';
  private attrs = new Map<string, string>();
  private heard = new Map<string, Heard[]>();

  constructor(
    readonly tagName: string,
    readonly ownerDocument: StandInPage,
  ) {}

  get textContent(): string {
    return this.own + this.children.map((kid) => kid.textContent).join('');
  }
  set textContent(text: string) {
    for (const kid of this.children) kid.parent = null;
    this.children = [];
    this.own = text;
  }
  get lang(): string {
    return this.getAttribute('lang') ?? '';
  }
  set lang(value: string) {
    this.setAttribute('lang', value);
  }
  append(...kids: (StandInElement | string)[]): void {
    for (const kid of kids) {
      const node = typeof kid === 'string' ? new StandInElement('#text', this.ownerDocument) : kid;
      if (typeof kid === 'string') node.textContent = kid;
      node.remove();
      node.parent = this;
      this.children.push(node);
    }
  }
  replaceChildren(...kids: (StandInElement | string)[]): void {
    this.textContent = '';
    this.append(...kids);
  }
  remove(): void {
    if (this.parent) this.parent.children = this.parent.children.filter((kid) => kid !== this);
    this.parent = null;
  }
  focus(): void {
    this.ownerDocument.activeElement = this;
  }
  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }
  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }
  removeAttribute(name: string): void {
    this.attrs.delete(name);
  }
  addEventListener(type: string, heard: Heard): void {
    this.heard.set(type, [...(this.heard.get(type) ?? []), heard]);
  }

  /** a finger or a key */
  fire(type: string, more: Record<string, unknown> = {}): void {
    const event = { type, target: this, preventDefault() {}, ...more };
    for (const el of this.wayUp()) for (const heard of el.heard.get(type) ?? []) heard(event);
  }
  private wayUp(): StandInElement[] {
    return [this, ...(this.parent?.wayUp() ?? [])];
  }
  click(): void {
    this.fire('click');
  }
  /** everything under this one; by its tag, or by a question asked of each */
  all(which: Which = () => true): StandInElement[] {
    const fits = typeof which === 'string' ? (el: StandInElement) => el.tagName === which : which;
    return this.children.flatMap((kid) => [...(fits(kid) ? [kid] : []), ...kid.all(which)]);
  }
  one(which: Which): StandInElement {
    const [first] = this.all(which);
    if (!first) throw new Error('nothing like that on the page');
    return first;
  }
  find(attribute: string, value?: string): StandInElement | undefined {
    return this.all((el) => {
      const has = el.getAttribute(attribute);
      return has !== null && (value === undefined || has === value);
    })[0];
  }
  /** what stands on this one and on everything under it, as `name=value` */
  attributes(): string[] {
    return [this as StandInElement, ...this.all()].flatMap((el) =>
      [...el.attrs].map(([name, value]) => `${name}=${value}`),
    );
  }
}

/** finds what was marked with data-<name>="<value>" */
export const data =
  (name: string, value: string) =>
  (el: StandInElement): boolean =>
    el.getAttribute(`data-${name}`) === value;

export function standInDocument(): { body: StandInElement; page: StandInPage; document: Document } {
  const page = { made: [] as string[], activeElement: null } as unknown as StandInPage;
  const top = new StandInElement('#document', page);
  page.body = new StandInElement('BODY', page);
  page.createElement = (tag) => {
    page.made.push(tag);
    return new StandInElement(tag.toUpperCase(), page);
  };
  page.addEventListener = (type, heard) => top.addEventListener(type, heard);
  top.append(page.body);
  return { body: page.body, page, document: page as unknown as Document };
}

/** the sheet a room draws on, on a page of its own */
export function sheet(): { at: HTMLElement; root: StandInElement; page: StandInPage } {
  const { body, page } = standInDocument();
  const root = new StandInElement('MAIN', page);
  body.append(root);
  return { at: root as unknown as HTMLElement, root, page };
}
