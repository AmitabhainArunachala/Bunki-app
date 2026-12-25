/** Fixture: the core may take the one fingerprint the storage package has. */
// @ts-expect-error nothing lies there in the fixture; the check reads the path
import { sha256Hex } from '../../../persistence/src/hash';

export const print: unknown = sha256Hex;
