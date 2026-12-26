/** The Japanese definition of a grammar point, on the back of its Study Room cards: between the pattern and the English
 * meaning, as on a word's card. The study engine draws the back and stays as it is delivered; this adds one line to it.
 *
 * data/grammar-definitions-ja.json: { label, rows: { [grammar guid]: { pattern, text: [[surface, reading?]] } } }. The
 * surfaces in a row are the definition, and a surface in kanji has its reading. The words cannot be pressed: the study
 * dictionary answers only for the texts it was built with, and these are not among them. A point without a row, or whose
 * pattern is no longer the one its definition was written for, shows its back as before. */
const DATA = new URL('../data/grammar-definitions-ja.json', import.meta.url);

export async function loadGrammarDefinitions(fetcher = globalThis.fetch) {
  const response = await fetcher(DATA);
  if (!response.ok) throw Error('grammar-definitions-unavailable');
  const { rows } = await response.json();
  return new Map(Object.entries(rows));
}

function definitionLine(document, text) {
  const make = (tag, className, ...children) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children);
    return node;
  };
  const line = make('p', 'definition grammar-definition');
  line.lang = 'ja';
  for (const [surface, reading] of text) {
    if (reading) {
      line.append(make('ruby', '', surface, make('rt', '', make('span', 'ruby-reading', reading))));
      continue;
    }
    // a second and a third use begin on a line of their own
    surface.split(/(?=[②③])/u).forEach((part, at) => {
      if (at) line.append(document.createElement('br'));
      line.append(part);
    });
  }
  return line;
}

/** The engine's grammar renderer, with the definition on its back. Everything else is the engine's own. */
export function withGrammarDefinitions(grammar, definitions) {
  return {
    ...grammar,
    renderGrammarBack(document, record, ...rest) {
      const back = grammar.renderGrammarBack(document, record, ...rest);
      const row = definitions.get(record.guid);
      if (row?.pattern === record.pattern)
        back.querySelector('.meaning')?.before(definitionLine(document, row.text));
      return back;
    },
  };
}
