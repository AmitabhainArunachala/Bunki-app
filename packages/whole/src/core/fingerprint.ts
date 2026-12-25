import { sha256Hex } from '../../../persistence/src/hash';

/** SHA-256 of a text, in small hex letters. The one way a text or a note gets its fingerprint. It's the one the app
 *  already has: it answers at once and asks nothing of the platform. */
export function fingerprint(text: string): string {
  return sha256Hex(text);
}
