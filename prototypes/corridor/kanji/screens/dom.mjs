/** Small helpers for building a screen. Nothing here knows what a kanji is, except how to write a reading above it. */
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(props ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    if (name.startsWith('on')) el.addEventListener(name.slice(2), value);
    else if (name === 'style') el.style.cssText = value;
    else el.setAttribute(name, value === true ? '' : value);
  }
  el.append(...kids.flat(3).filter((kid) => kid !== null && kid !== undefined && kid !== false));
  return el;
}

/** Japanese with its readings above: parts are [text, reading or null]; `mark` puts one part in the colour of the thing studied */
export const jp = (parts, { mark = -1, bare = -1 } = {}) =>
  parts.map(([text, reading], i) => {
    const body = reading && i !== bare ? h('ruby', {}, text, h('rt', {}, reading)) : text;
    return i === mark ? h('b', { class: 'hot' }, body) : body;
  });

const SMALL = /(?<=\S )(Of|The|A|An|To|And|Or|In|On|For|By|With|From|At)(?= )/gu;
/** the dictionary writes every word of a meaning with a capital: 'Day Of The Week' */
export const plainLabel = (label) => label.replace(SMALL, (word) => word.toLowerCase());
export const count = (n, one, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
