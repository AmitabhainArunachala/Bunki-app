/** Planted offender: the study part helps itself to the storage package. */
// @ts-expect-error nothing lies there in the fixture; the check reads the path
import { sha256Hex } from '../../../persistence/src/hash';

export const print: unknown = sha256Hex;
