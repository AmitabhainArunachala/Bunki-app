/** Planted offender: the core looks at the page. A field that happens to be called `document` is no offence. */
export const title = (): string => globalThis.document.title;
export const wide = (box: HTMLElement): number => box.clientWidth;
export const kind = (entry: { document: string }): string => entry.document;
