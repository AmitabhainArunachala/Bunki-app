/**
 * The entry's styles are written as for a page of their own. Inside a shadow root there is no html or body, the window is
 * not the measure, and fonts are declared by the document. This turns the one into the other.
 */
const rules = (css, fn) => css.replace(/([^{}]+)\{([^{}]*)\}/gu, (_, sel, body) => fn(sel, body));

export const fontsOf = (css) => (css.match(/@font-face\s*\{[^}]*\}/gu) ?? []).join('\n');

export function toShadow(css) {
  const plain = css.replace(/\/\*[\s\S]*?\*\//gu, '').replace(/@font-face\s*\{[^}]*\}/gu, '');
  const inside = plain
    .replace(/@media (\((?:min|max)-width: [\d.]+px\)(?: and \(orientation: \w+\))?)/gu, '@container hall $1')
    .replace(/env\((safe-area-inset-\w+)\)/gu, 'var(--$1, 0px)');
  return rules(inside, (sel, body) => {
    const s = sel
      .replace(/\bhtml:not\(\.one\)/gu, '.hall:not(.one)')
      .replace(/\bhtml\.entry-open\b/gu, '.entry-open .wall')
      .replace(/\.drag body\b/gu, '.hall.drag')
      .replace(/\bhtml, body\b/gu, '.hall')
      .replace(/(^|[\s,;])(:root|body)(?=\s*(?:,|$))/gu, '$1.hall')
      .replace(/(^|[\s,;])html(?=\s*(?:,|$))/gu, '$1.wall');
    // the uncropped picture lies over the whole window, whatever holds the entry
    if (/\.closer/u.test(sel)) return `${s}{${body}}`;
    const b = body.replace(/(-?\d*\.?\d+)d?v([wh])\b/gu, 'calc($1*var(--v$2))').replace(/position:\s*fixed/gu, 'position: absolute');
    return `${s}{${b}}`;
  });
}
