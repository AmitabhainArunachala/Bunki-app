/** Which factory-delivered cards this device's study record already holds.
 *
 * Nihongo Study's engine admits added cards only against the exact registry the record was last
 * opened with (client/app/corpus-inventory.mjs: "Exact previous registry snapshot required").
 * The release's frozen identities never change and come with the content; the rows a factory
 * delivery added are kept here, per learner and installation, each time the record opens. */
import {frozenRegistry} from './shared-study-content.mjs';

const FORMAT = 'bunki-shared-content-history/v1';
const FIELDS = [['tasks','taskKey'],['notes','noteGuid'],['passages','passageId']];

export function createContentHistory({content, identity, storage}) {
  const {learner,environment,installation} = identity ?? {};
  if (![learner,environment,installation].every(value=>typeof value==='string'&&value)) throw Error('shared-host-identity-required');
  const key = `bunki-shared-study:content-history:v1:${environment}:${learner}:${installation}`;
  const base = frozenRegistry(content);
  const kept = () => {
    let value = null;
    try { value = JSON.parse(storage?.getItem(key) ?? 'null'); } catch { /* an unreadable note is no note */ }
    if (value === null) return null;
    if (value?.format !== FORMAT || FIELDS.some(([field])=>!Array.isArray(value[field]))) throw Error('shared-content-history-unreadable');
    return value;
  };
  return {
    /** The registry this record was last opened with: the frozen release, plus what was added since.
     * When the note is lost, unwritten or ahead of the record, the rows come from this content for the cards the record holds. */
    async readPreviousRegistry(store) {
      let added = null;
      try { added = kept(); } catch { /* rebuilt below */ }
      const saved = added ? Object.fromEntries(FIELDS.map(([field])=>[field,[...base[field],...added[field]]])) : base;
      const tasks = (await store?.readState?.())?.projection?.tasks;
      if (!tasks) return saved;
      const listed = new Set(content.registry.tasks.map(task=>task.taskKey));
      const held = new Set(Object.keys(tasks).filter(key=>listed.has(key)));
      if (saved.tasks.length === held.size && saved.tasks.every(task=>held.has(task.taskKey))) return saved;
      const frozen = new Set(base.tasks.map(task=>task.taskKey));
      const extra = content.registry.tasks.filter(task=>!frozen.has(task.taskKey) && held.has(task.taskKey));
      return Object.fromEntries(FIELDS.map(([field,id])=>{
        const mine = new Set(field === 'tasks' ? [] : extra.map(task=>task[id])), known = new Set(base[field].map(row=>row[id]));
        return [field,[...base[field],...(field === 'tasks' ? extra : content.registry[field].filter(row=>mine.has(row[id]) && !known.has(row[id])))]];
      }));
    },
    /** Call once the record has opened with this content. */
    record() {
      const added = Object.fromEntries(FIELDS.map(([field,id])=>{
        const frozen = new Set(base[field].map(row=>row[id]));
        return [field,content.registry[field].filter(row=>!frozen.has(row[id]))];
      }));
      try {
        if (added.tasks.length) storage?.setItem(key,JSON.stringify({format:FORMAT,...added}));
        else storage?.removeItem(key);
      } catch { /* without storage the next delivery asks for the history again, and is refused */ }
    },
  };
}
