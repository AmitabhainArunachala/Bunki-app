import {vocabularyOccurrence} from './passage-reading-evidence.mjs';
/** A registry-only row has no passage to assess. Full vocabulary goes
 * through the same eligibility check on queue, attempt and restore. */
export function contentReady(entry) {
 if(entry?.contentReady!==true&&entry?.translationVerified!==true)return false;
 if(entry.contractId!=='vocabulary.read.v1'||entry.manual)return true;
 if(entry.ja==null&&entry.form==null&&entry.term==null)return true;
 return !!vocabularyOccurrence(entry).span;
}
