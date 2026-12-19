import { createArticleVocabulary } from './article-vocabulary.mjs';
import { calendarPlan } from './calendar-context.mjs';
import { articleVocabularyIndex } from './article-vocabulary-index.mjs';

export const articleVocabulary = createArticleVocabulary(calendarPlan, articleVocabularyIndex);
