import type { Id, Words } from '../core/types';

export interface Learner {
  id: Id;
  name: Words;
  /** the shell starts with nobody real */
  invented: true;
}

export const inventedLearner: Learner = {
  id: 'learner:invented-hoshi',
  name: { en: 'Hoshi, an invented learner', ja: '星さん（架空の学習者）' },
  invented: true,
};
