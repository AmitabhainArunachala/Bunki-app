/** The one place where words meets the names of packages/domain (identity). Nothing here makes a second form. */
import { entryId, kanjiId, partId, senseId } from '../../../../domain/src/identity/index';
import type { Of } from '../target';

/** `entry:<number>:<spelling>|<reading>#s<n>`, made by the domain's own two functions */
export function wordId(
  entry: { seq: string | number; spelling: string; reading: string },
  sense = 1,
): Of<'word'>['id'] {
  return senseId({ entry: entryId(entry), index: sense });
}
export const kanjiName = (sign: string): Of<'kanji'>['id'] => kanjiId(sign);
export const partName = (sign: string): Of<'part'>['id'] => partId(sign);
