// One example route for all served surfaces. The key represents the learner's
// request. The warm state of the reader and the current screen are not evidence.
const clone = value => JSON.parse(JSON.stringify(value));
const none = () => ({exact:[], alternate:[], complete:false});
const clean = x => !x?.private && !x?.personal && !x?.personalHost && !x?.imported &&
  !x?.userGenerated && !x?.hidden && x?.published !== false && !x?.libraryCandidate;
const positive = s => (typeof s === 'string' || Number.isSafeInteger(s)) && /^[1-9][0-9]*$/u.test(String(s));
const index = i => Number.isSafeInteger(i) && i >= 0;
const exampleHira = s => typeof s === 'string' ? s.normalize('NFC').replace(/[ァ-ヶ]/gu,
  c=>String.fromCharCode(c.charCodeAt(0)-96)) : '';
const valid = s => /^[ぁ-ゖー]+$/u.test(s);
const tokenProof = t => [t.s,t.b,t.r,t.p,t.c,t.f,t.seq,t.sense,t.senseBase];
const sourceProof = (article,row) => JSON.stringify([article.id,article.file,article.title,article.pool,
  article.source,article.attribution,article.url,article.licence,
  article.tokens.slice(row.start,row.start+row.tokens.length).map(tokenProof)]);
const line = row => row.tokens.map(t=>t.s).join('');

function shape(query) {
  const {form,reading,seq,sense,preferred,purpose}=query;
  if (typeof form !== 'string' || !form || !valid(reading) || seq != null && !positive(seq) ||
      sense != null && (!index(sense) || !seq) || (purpose==='sense' && sense == null)) return null;
  return {form,reading,seq:seq == null ? null : String(seq),sense,preferred,purpose,
    pos:typeof query.pos==='string'?query.pos:null};
}

// Only unsolicited examples. A direct request for an article or an exact
// return to a captured context is independent of these editorial choices.
// A shortlist of strong signals is not a safety certification.
export function discoveryArticle(p) {
  return !!p && clean(p) && p.by !== 'sensei' && !p.sourceContext && !p.sourceContextRef &&
    !String(p.file || '').startsWith('library-candidates/');
}
export function automaticExampleLine(ja, en = '', after = '') {
  if (typeof ja !== 'string' || !ja.trim() || typeof en !== 'string') return false;
  // The first noun of a news outlet in an attribution need not have its ordinary sense.
  // Match from the target's exact end, never an unrelated byline elsewhere in the line.
  const outlet = /^(?:新聞|放送|通信|テレビ)/u.test(after);
  if (outlet && (/^(?:新聞|放送|通信|テレビ)(?:社|によると|によれば|の報道|の社説|が報じ|は報じ)/u.test(after) ||
      /発行の|発刊の|朝刊|夕刊/u.test(ja) || /\b(?:shimbun|shinbun|gazette|broadcasting corporation)\b/iu.test(en))) return false;
  const s = ja.normalize('NFKC').replace(/[\s\u200b\u200c\u200d\ufeff]/gu, '');
  // Include instructions and insults spanning several tokens. A conditional
  // such as 死ねば and an ordinary compound such as 必死 are different forms.
  if (/(?:^|[、。!?「『])死ね(?:よ|や)?(?:[!。?」』]|$)|くたばれ|殺すぞ|殺してやる|(?:くそ|クソ|糞)(?:くらえ|食らえ|喰らえ|ったれ)/u.test(s)) return false;
  if (/自殺|自傷|命を絶|殺人|殺害|殺して(?:くれ|ほしい|ください)|死因|窒息死|射殺|刺殺|絞殺|虐殺|惨殺|戦死|即死|死亡|遺体|死体|虐待|性暴力|性的暴行|強姦|(?<!グ)レイプ|わいせつ|ポルノ|(?<!ユニ)(?<!インター)セックス|性行為/u.test(s)) return false;
  if (/(?:銃|ライフル|ピストル|銃口)を.{0,12}(?:向け|むけ|狙|ねら|撃|あわせ|合わせ)/u.test(s)) return false;
  // Never veto a line for a single isolated 'kill', 'dead' or 'naked'.
  return !/\b(?:suicide|pornography|raped|raping|sexual abuse|sexual assault|sexual intercourse|shot to death|killed (?:in|by|on)|kill (?:you|him|her|yourself)|murdered|fuck(?:ing)?|bastard)\b/iu.test(en.normalize('NFKC'));
}
export function automaticExample(row) {
  if (!Array.isArray(row?.tokens) || !row.tokens.every(t => typeof t?.s === 'string')) return false;
  const after = row.sense == null && index(row.targetOffset)
    ? row.tokens.slice(row.targetOffset + 1, row.targetOffset + 9).map(t => t.s).join('') : '';
  return automaticExampleLine(line(row), row.en ?? '', after);
}

// A single, short, complete scene makes a better introduction than a tag,
// a fragment of a quotation, or an isolated dictionary form.
export function exampleQuality(row) {
  const s=line(row).trim(), stack=[];
  const pairs={'「':'」','『':'』','（':'）','【':'】','(':')','〈':'〉','“':'”'};
  const closing=new Set(Object.values(pairs));
  let broken=false;
  for(const char of s) {
    if(Object.hasOwn(pairs,char))stack.push(pairs[char]);
    else if(closing.has(char) && stack.pop()!==char)broken=true;
  }
  const count=Array.from(s).length;
  const whole=!broken && !stack.length && /[。！？][」』）】)〉”]*$/u.test(s);
  const target=row.tokens[row.targetOffset]?.s || '';
  const single=!!target && s.split(target).length===2;
  const content=row.tokens.some((t,i)=>i!==row.targetOffset && /[ぁ-んァ-ヶ\p{Unified_Ideograph}]/u.test(t.s));
  return (whole?72:0)+(single?8:0)+(content?36:0)+(row.en?18:0)+
    (count>=7 && count<=32?18:0)-Math.min(42,Math.max(0,count-22));
}

export function createWordExamples({
  defaultEntry, generation, allowed, article, mark, resolve, now=Date.now,
}) {
  const answered=new WeakMap();
  const cache=new Map(), jobs=new Map();
  let version=generation();
  function current() {
    const next=generation();
    if (next!==version) { cache.clear(); jobs.clear(); version=next; }
    return version;
  }
  function forAnswer(matches,answer) {
    if (typeof matches!=='function') throw new TypeError('Expected a token test');
    // Do not retain a saved record, translation, gloss, card or prose.
    answered.set(matches,answer?.status==='available' && clean(answer) ?
      {reading:answer.reading,seq:answer.seq ?? null} : null);
    return matches;
  }
  function request(id,node=null,matches=null) {
    if (!allowed() || !clean(node)||!clean(node?.from)||!clean(node?.sense)||
        node?.id!=null&&node.id!==id || node?.unresolved || node?.readerChoice&&!node.seq) return null;
    const bound=!!matches&&answered.has(matches), pin=bound?answered.get(matches):null;
    if (bound&&!pin) return null;
    const hint=defaultEntry(id,node);
    if (!clean(hint)) return null;
    const reading=exampleHira(pin ? pin.reading : node?.reading || hint?.reading);
    const sense=node?.sense?.k ?? node?.sense ?? null;
    const seq=pin ? pin.seq : node?.seq ?? node?.sense?.seq ?? hint?.seq ?? null;
    if (node?.sense?.seq != null && String(seq)!==String(node.sense.seq) ||
        node?.senseBase!=null&&node.senseBase!==0 ||
        node?.sense?.senseBase!=null&&node.sense.senseBase!==0) return null;
    const from=node?.from;
    let preferred=null;
    // Either coordinate is a claim about an occurrence. Never downgrade a
    // partial, malformed or retired claim to the spelling-only cache.
    if (from != null && (Object.hasOwn(from,'passage') || Object.hasOwn(from,'index'))) {
      if(typeof from.passage!=='string' || !from.passage.trim() ||
          from.passage!==from.passage.trim() || !index(from.index))return null;
      const p=article(from.passage);
      if (!p || !clean(p) || p.id!==from.passage ||
          (Array.isArray(p.tokens) && from.index>=p.tokens.length)) return null;
      preferred={passage:from.passage,index:from.index};
    }
    const purpose=sense!=null?'sense':matches?'reading':'example';
    return shape({form:id,reading,seq,sense,preferred,purpose,pos:hint?.pos});
  }
  function cursor(id,node,matches) {
    const epoch=current(), query=request(id,node,matches);
    return query ? {epoch,query,key:JSON.stringify(query)} : null;
  }
  function attach(row,query,other=false) {
    if(!row?.tokens?.length || !index(row.targetOffset) || row.targetOffset>=row.tokens.length ||
        !valid(row.reading) || (row.reading===query.reading)===other ||
        query.seq!=null&&String(row.seq)!==query.seq || query.sense!=null&&row.sense!==query.sense ||
        row.fit!==(other?'alternate':'exact') || other&&query.purpose!=='example') return null;
    if (row.bank) return {row};
    const p=article(row.passage);
    if (!p?.tokens || !clean(p) || !index(row.start) || !index(row.targetOffset) ||
        row.index!==row.start+row.targetOffset || row.targetOffset>=row.tokens.length ||
        JSON.stringify(p.tokens.slice(row.start,row.start+row.tokens.length).map(tokenProof))!==JSON.stringify(row.tokens.map(tokenProof))) return null;
    return {row,origin:p,proof:sourceProof(p,row)};
  }
  function alive(item) {
    if (item.row.bank) return true;
    const p=article(item.row.passage);
    return !!p?.tokens && clean(p) && p===item.origin && sourceProof(p,item.row)===item.proof;
  }
  function remember(key,rec) {
    cache.delete(key);cache.set(key,rec);
    if(cache.size>40)cache.delete(cache.keys().next().value);
  }
  function contents(cur) {
    if (!cur || cur.epoch!==current() || !allowed()) return null;
    const record=cache.get(cur.key);
    if (!record) return null;
    if (!record.exact.every(alive)||!record.alternate.every(alive)) {
      cache.delete(cur.key);
      return null;
    }
    return record;
  }
  function ready(id,node,matches) {
    const cur=cursor(id,node,matches);
    if(!cur)return true;
    const rec=contents(cur);
    return !!rec&&(rec.complete||now()<rec.retry);
  }
  function result(cur,limit,matches,other=false,locked=null) {
    const entry=contents(cur);
    if(!entry||!index(limit)||!limit||other&&cur.query.purpose!=='example')return [];
    const rows=other?entry.alternate:entry.exact;
    const chosen=[];
    for(const item of rows) {
      const row=clone(item.row);
      if (!row.bank) mark?.(row,item.origin);
      if (matches && !matches(row.tokens[row.targetOffset])) continue;
      if (item.origin && !discoveryArticle(item.origin)) continue;
      if (!automaticExample(row) && !(locked && locked(row) === true)) continue;
      chosen.push(row);
      if(chosen.length===limit)break;
    }
    return chosen;
  }
  async function ensure(id,node,matches) {
    const cur=cursor(id,node,matches);
    if(!cur)return [];
    const {epoch,key,query}=cur;
    if(!ready(id,node,matches)) {
      if (!jobs.has(key)) {
        const live=()=>current()===epoch&&allowed()&&jobs.get(key)===job&&cursor(id,node,matches)?.key===key;
        const job=Promise.resolve().then(async()=>{
          if(!live())return;
          const value=await resolve({...query},live);
          if(!live())return;
          // A completed assessment is independent of optional exploration.
          // Sort both eligible pools before applying display limits.
          const extra=query.purpose==='example'?value.alternate:[];
          const rank=(a,b)=>exampleQuality(b.row)-exampleQuality(a.row);
          const exact=value.exact.map(row=>attach(row,query)).filter(Boolean).sort(rank);
          const alternate=extra.map(row=>attach(row,query,true)).filter(Boolean).sort(rank);
          if(!live())return;
          const complete=value.complete===true&&value.exact.length===exact.length&&alternate.length===extra.length;
          remember(key,{exact,alternate,complete,retry:now()+6000});
        }).catch(()=>{
          if(live())remember(key,{...none(),retry:now()+6000});
        }).finally(()=>{if(jobs.get(key)===job)jobs.delete(key);});
        jobs.set(key,job);
      }
      await jobs.get(key);
    }
    if (cursor(id,node,matches)?.key!==key) return [];
    return result(cur,14,matches).concat(result(cur,2,matches,true));
  }
  function find(id,limit,node,matches,locked=null) {
    // An interrupted cloze may only restore its exact pre-existing fingerprint.
    // No bypass for ordinary lookups, alternating readings or unbound matchers.
    const resume = !node && typeof locked === 'function' && answered.get(matches) ? locked : null;
    return result(cursor(id,node,matches),limit,matches,false,resume);
  }
  function alternate(id,node) { return result(cursor(id,node),2,null,true); }
  function status(id,node,matches) {
    const cur=cursor(id,node,matches);
    if(!cur)return 'unavailable';
    if(jobs.has(cur.key))return 'pending';
    const rec=contents(cur);
    return !rec?'cold':rec.complete?'ready':'partial';
  }
  function retry(id,node,matches) {
    const cur=cursor(id,node,matches);
    const rec=contents(cur);
    if(rec&&!rec.complete)cache.delete(cur.key);
    return ensure(id,node,matches);
  }
  function hasBankLine(id,text) {
    current();
    if(!allowed())return false;
    for(const [key,rec] of cache) {
      if(JSON.parse(key).form===id&&rec.exact.some(({row})=>row.bank&&line(row)===text))return true;
    }
    return false;
  }
  return Object.freeze({forAnswer,ensure,ready,find,alternate,status,retry,hasBankLine});
}
