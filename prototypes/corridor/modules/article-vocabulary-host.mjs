import { createArticleVocabulary } from './article-vocabulary.mjs';
import { calendarPlan } from './calendar-context.mjs';
import exclusions from './article-vocabulary-index.mjs';

export const articleVocabulary = createArticleVocabulary(calendarPlan, exclusions);
