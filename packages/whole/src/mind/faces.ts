import type { Words } from '../core/types';
import type { FaceId } from '../host/types';

export interface Face {
  id: FaceId;
  name: Words;
  knows: Words;
  /** four speak, three only write */
  speaks: boolean;
  /** every face says that it is a program */
  is: 'a program';
}

const face = (
  id: FaceId,
  en: string,
  ja: string,
  knowsEn: string,
  knowsJa: string,
  speaks: boolean,
): Face => ({ id, name: { en, ja }, knows: { en: knowsEn, ja: knowsJa }, speaks, is: 'a program' });

/** One mind, seven faces. Each asks the same mind something else. */
export const FACES: readonly Face[] = [
  face('sakura', 'Sakura', 'さくら', 'politeness and old grammar', '敬語と古い文法', true),
  face('asahi', 'Asahi', 'あさひ', 'slang and speed', '俗語と速さ', true),
  face('aki', 'Aki', 'あき', 'the words you read and never say', '読めるのに言わない言葉', true),
  face('takumi', 'Takumi', 'たくみ', 'sound and melody', '音と高低', true),
  face('sumi', 'Sumi', '墨', 'kanji, stroke by stroke', '漢字の一画一画', false),
  face('yohaku', 'The margin', '余白', 'the app and how learning works', 'アプリと学び方', false),
  face('buchi', 'Buchi', 'ブチ', 'idioms, taken at their word', '慣用句をそのまま信じる猫', false),
];

/** One switch in one place: the faces, the voices or both. */
export interface FaceSwitch {
  faces: boolean;
  voices: boolean;
}

/** Who answers and whether aloud. With the faces off it's the margin, which has no voice. */
export function whoAnswers(wanted: FaceId, sw: FaceSwitch): { face: Face; aloud: boolean } {
  const margin = FACES.find((f) => f.id === 'yohaku');
  const found = sw.faces ? FACES.find((f) => f.id === wanted) : margin;
  const chosen = found ?? margin;
  if (!chosen) throw new Error('the margin is missing from the faces');
  return { face: chosen, aloud: sw.voices && chosen.speaks };
}
