/**
 * One public, local lookup service. A reader or study view supplies a
 * dictionary request. Only a verified package index can nominate a body.
 */
import { createWordExamples } from './word-examples.mjs';
import { publicArticle } from './article-source.mjs';
import { calendarAllowsWord, calendarPlan, bankAllowsWord } from './calendar-context.mjs';
import { exampleEnglish } from './further-english.mjs';

export function createPublicExamples({
  dictionary, generation, permitted, passage, discoverable, hydrate, indexedBody, openArchive,
  fetchFile, mark, label, creditLabel, inflate,
  openLibrary = () => import('./example-library.mjs'),
}) {
  let library;
  const article = id => {
    if (!permitted()) return null;
    const p = passage(id);
    return p?.id === id && publicArticle(p) && !p.libraryCandidate && discoverable(p) === true ? p : null;
  };
  const eligible = (id, {pool,archive}) => {
    const p = article(id);
    return !!p && p.pool === pool && typeof p.file === 'string' && p.file.startsWith('archive/') === archive;
  };
  // The library passes a separate token stream per authenticated article.
  // A bank occurrence has no passage id and always supplies its complete row.
  const plans = new WeakMap();
  function allowToken(tokens,index,id) {
    if (!permitted()) return false;
    if (id === undefined) return bankAllowsWord(tokens,index);
    const p = article(id);
    if (!p?.tokens || p.tokens.length !== tokens.length) return false;
    let bound = plans.get(tokens);
    if (!bound || bound.p !== p || bound.text !== p.text || bound.paras !== p.paras ||
        bound.rubySource !== p.rubySource) {
      const {text,paras,rubySource} = p;
      bound = {p,text,paras,rubySource,plan:calendarPlan({tokens,text,paras,rubySource})};
      plans.set(tokens,bound);
    }
    return calendarAllowsWord(bound.plan,index);
  }
  const access = {
    async loadText(path) {
      if (!permitted()) throw new Error('Examples unavailable');
      const response = await fetchFile('data/' + path);
      if (!response.ok || !permitted()) throw new Error('Examples unavailable');
      return response.text();
    },
    eligible, indexedBody,
    async loadArticle(id, options) {
      if (!eligible(id, options)) return null;
      const p = article(id);
      const loaded = await hydrate(p);
      return p === loaded && article(id) === p && eligible(id, options) ? p : null;
    },
    beginShelf: () => permitted() ? openArchive() : false,
    label, creditLabel, inflate, permitted, allowToken, translate: exampleEnglish,
  };
  return createWordExamples({
    defaultEntry(id,node) {
      const entry = dictionary(id,node?.seq ?? node?.sense?.seq,node?.reading,node?.matchedGloss);
      return entry && {reading:entry.r,seq:entry.seq,pos:entry.p};
    },
    generation, allowed:permitted, article, mark,
    async resolve(query,live) {
      if (!library) {
        const {createExampleLibrary} = await openLibrary();
        if (!live()) throw new Error('Example request expired');
        library ||= createExampleLibrary(access);
      }
      return library.resolve(query,{signal:{get aborted() { return !live(); }}});
    },
  });
}
