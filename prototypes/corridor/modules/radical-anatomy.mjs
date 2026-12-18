/**
 * Zero-import Radical Visual-Structural Anatomy Leaf.
 *
 * Supplies five pure capabilities for the Radical Detail Page without touching
 * learner records or adding module cycles:
 *   1. KanjiVG stroke highlighting (`radicalStrokeIndices`, `radicalHeroStrokes`)
 *   2. Historical glyph stages & confusable twins (`radicalOriginStages`, `radicalConfusableTwins`)
 *   3. Structural member grouping (`groupRadicalMembers`)
 *   4. Progressive semantic component equations (`kanjiSemanticEquation`)
 *   5. Read-only learner lens classification (`isCoreN5ToN3`, `savedWordsByKanji`)
 *
 * Stroke path data in `NON_JOYO_RADICAL_PATHS` is copied verbatim from the
 * repository's bundled KanjiVG parts graph (`data/share_alike/parts-graph/graph.json`,
 * KanjiVG CC BY-SA 3.0).
 */

/* ============================================================================
 * 1. Verbatim KanjiVG Paths for Non-Joyo Radical Glyphs (viewBox 0 0 109 109)
 * ============================================================================ */

const NON_JOYO_RADICAL_PATHS = Object.freeze({
  厂: [
    'M22.63,18.23c1.52,0.54,4.3,0.61,5.82,0.54c17.8-0.77,38.3-4.02,58.11-4.23c2.53-0.03,4.05,0.26,5.31,0.53',
    'M27.5,21c0.04,1.7,0.08,4.38-0.07,6.81C26.53,42.17,24.5,77,14.81,92.47',
  ],
  广: [
    'M52.31,11.63c0.76,0.38,2.36,2.88,2.51,3.65c0.15,0.77,0.08,4.65-0.07,9.46',
    'M21.63,27.23c1.52,0.54,4.3,0.63,5.82,0.54c15.8-0.91,38.3-4.02,58.11-4.23c2.53-0.03,4.05,0.26,5.31,0.53',
    'M26.49,30c0.04,1.59,0.09,4.1-0.09,6.38c-1.08,13.46-3.5,46.09-15.1,60.59',
  ],
  尸: [
    'M20.5,18.25c2,0.75,5.88,1.42,8.01,1.27c11.46-0.84,46.12-3.57,50.72-3.87c2.27-0.15,3.27,1.85,3.27,4.1c0,3.78-1.25,9.5-3,17.5',
    'M27,41c5.75-0.25,48.25-3.25,54.25-3.5',
    'M26.75,20.5c0,4,0.3,18.75,0.25,22.5c-0.25,20.5-4,36.5-14,50.5',
  ],
  疒: [
    'M60.06,6.88c1.34,1.34,1.51,2.74,1.51,4.4c0,0.79-0.07,7.96-0.07,10.71',
    'M31.38,23.08c1.62,1.05,4.46,1.37,6.04,1.45c2.09,0.1,3.53,0.06,4.73,0c14.48-0.65,29.23-2.03,43.99-3.26c3.45-0.29,6.82-0.38,10.25,0.21',
    'M33.99,24.75c0.75,0.75,0.69,2.18,0.66,3.25c-1.16,32.15-9.16,48.05-20.84,64.47',
    'M10.75,29.25c3.88,2.2,10.03,9.07,11,12.5',
    'M7.17,60.63c1.9,0.72,2.49,0.51,4.16-0.36c6.76-3.55,10.67-5.82,15.79-8.89',
  ],
  宀: [
    'M50.15,31c1.32,0.43,3.2,2.53,3.17,3.77c-0.1,3.9-0.1,10.54-0.1,14.08',
    'M17.91,51.13c0,3.48-3.03,13.05-4.41,15.37',
    'M19.74,52.24c9.51-0.99,60.24-4.53,67.95-4.9c12.05-0.59,2.55,7.16-0.45,9.28',
  ],
  冖: [
    'M18.16,43.94c-0.2,5.18-4.97,18.73-6.66,21.81',
    'M17.72,48c3.53,0,51.25-3.75,68.97-3.75c12.06,0,3.81,5.75-0.69,9.5',
  ],
  亠: [
    'M51.11,34.75c1.13,0.61,2.98,2.96,2.98,4.16c0,4.45-0.35,9.38-0.15,13.15',
    'M14.5,56.11c2,0.39,3.76,0.83,6.06,0.55c13.69-1.66,52.69-4.91,68.64-5.7c2.35-0.12,3.55,0.05,5.3,0.7',
  ],
  凵: [
    'M18.56,20.13c0.76,0.45,2.01,2.12,2.01,4.25c0,0.91-0.18,64.63-0.25,66.75s0.68,3.62,3.15,3.39c13.75-1.26,58.4-3.82,66.27-4.27',
    'M87.81,15.88c1.44,0.62,2.51,1.87,2.51,4.25c0,4.79-0.32,52.87-0.25,73.75',
  ],
  匚: [
    'M18.38,17.98c1.52,0.54,4.3,0.63,5.82,0.54C40,17.61,65,14.29,82.31,14.29c2.53,0,4.05,0.26,5.31,0.53',
    'M22.25,20c0,4,0,65,0,68.75c0,3,0.99,4.13,2.75,4C35,92,79.25,89,82.5,89s6,0.25,8,0.75',
  ],
  匕: [
    'M78.35,26.56c0.4,0.69,0.65,2.69-0.38,3.74C71.32,37.15,48.5,56,27,63',
    'M38.5,14.25c1.07,1.19,1.15,1.99,1.51,3.57c0.36,1.59,0.36,60.16,0.36,65.14c0,12.79,14.39,10.79,26.64,10.79c9.5,0,17.42-0.67,21-4.25s3.14-7.73,3.5-11.3',
  ],
  卜: [
    'M49.81,12.13c0.76,0.45,2.36,3.35,2.51,4.25c0.15,0.9-0.1,75.15-0.25,80.75',
    'M55.25,39.25c7.59,3.62,19.5,13.25,21.5,20.5',
  ],
  卩: [
    'M40.25,14.75c1,0.25,3,1.75,5,1.5S69.5,13.75,72,13.5s6.25-0.5,6.5,4.75c0.12,2.51-3.14,38.02-5.75,49.5c-2.5,11-9.5,1.25-10.25,0.75',
    'M41.83,16c0.22,1,0,75.25-0.22,81.5',
  ],
  厶: [
    'M53.25,19.25c0.75,1.25,1.19,2.88,0.75,4.5C48.5,44,37.01,66.29,26.75,80.5C23.5,85,23.5,86,28.25,85c9.98-2.1,37.5-8,52.5-10.25',
    'M69.02,58.58c7.25,5.27,18.73,21.68,20.54,29.88',
  ],
  又: [
    'M27.5,26c2,0.5,4.5,0.75,8.5,0s31.75-6.75,34.5-7.5s5.06,2.02,4,4.75c-12.12,31.25-31.12,57-58,71.75',
    'M24.5,39c5.89,1.13,30.77,27.42,52.7,43.57c4.77,3.52,9.71,7.1,15.3,9.18',
  ],
  夂: [
    'M43.56,11.75c0.08,1.09,0.16,2.81-0.15,4.38C41.56,25.35,30.98,45.6,16.5,58',
    'M38.84,34.02c0.44,0.05,2.81,0.48,4.06,0.34c5.6-0.61,21.35-2.86,27.23-4.41c4.03-1.06,5.18,1.21,4.15,4.09C68.63,49.81,40.17,88.38,15,96.5',
    'M33.5,40.75c7.5,8.75,41.5,42,51.61,50c3.02,2.39,5.46,3.54,8.39,4.25',
  ],
  彳: [
    'M64,13c0.08,0.63,0.41,1.76-0.17,2.53C59.75,21,49,30.5,34,39.75',
    'M69,31.75c0.11,0.91,0.54,2.53-0.22,3.64C63.4,43.26,49.25,56.94,29.5,70.25',
    'M53.85,54.5c0.48,0.25,0.77,1.15,0.86,1.66c0.1,0.51,0,39.15-0.1,42.34',
  ],
  戈: [
    'M15.75,39.45c2.85,0.72,5.68,0.77,8.5,0.16c13.53-1.89,45.83-5.57,59.76-6.49c2.34-0.23,4.67-0.09,6.99,0.43',
    'M45.5,11.75c2,1.75,2.58,3.49,3,7.25C52,50.5,64.25,80.25,88.75,92c7.86,3.77,6.75,0.75,5.75-7',
    'M77.68,42.89c0.34,2,0.09,3.87-0.8,5.58c-5.16,9.94-22.48,29.14-46.82,40.74',
    'M67.25,12.5c3.18,2,8.27,6.57,9.75,10',
  ],
  歹: [
    'M13.75,23.2c1.52,0.54,4.31,0.72,5.82,0.54c12.68-1.49,55.93-4.99,70.11-5.23c2.53-0.04,4.05,0.26,5.31,0.53',
    'M50.4,23.64c0.3,0.7,0.6,2.85,0.08,4.19C47,37,37.23,53.89,22.06,64.97',
    'M49.6,39.02c0.41,0.05,2.62,0,3.78-0.15c3.79-0.47,14.37-1.87,20.85-2.69c3.82-0.48,4.46,2.35,3.52,5.06C72.55,56.13,46.66,91.33,23.5,99',
    'M39.52,55.33c5.31,2.58,13.72,10.62,15.04,14.63',
  ],
  禾: [
    'M75,11.5c-0.23,1.22-1.43,2.39-2.48,2.92C63.62,19,52,23.62,28,29.25',
    'M16.5,45c3.79,1.15,7.81,0.61,11.65,0.22c17.1-1.72,36.6-3.1,52.23-3.8c3.91-0.18,7.76-0.15,11.62,0.45',
    'M53.72,25.75c0.95,0.96,1.1,2.29,1.1,3.22c0,3.65-0.11,39.81-0.16,58.91c-0.01,5.28-0.02,9.25-0.02,10.88',
    'M52.5,44.18c0,1.19-1.99,4.17-3,5.57C41.25,61.15,27.06,74.7,15.25,82.5',
    'M56,45.46c3.79,3.67,14.84,17,24.44,26.36C84.26,75.55,91.49,82.12,97,83.5',
  ],
  皿: [
    'M22.82,32.31c1.06,1.06,1.81,2.48,1.91,3.5c1.02,9.81,2.57,27.99,3.45,42.44',
    'M25.92,34.83c11.91-1.45,43.51-3.98,54.7-4.6C84.75,30,87.5,31.38,86.77,36c-1.51,9.6-5.02,33.87-6.11,40.42',
    'M42.66,35.06c0.77,0.77,1.2,1.9,1.28,2.86c0.69,8.96,1.66,26.03,2.41,39.66',
    'M63.92,33.33c0.58,0.92,0.89,2.48,0.79,3.67c-0.96,11.75-2.03,24.78-3.21,39.83',
    'M10.13,79.32c2.81,0.92,7.95,1.09,10.76,0.92c24.86-1.49,46.49-2.49,66.92-2.69c4.67-0.05,7.48,0.44,9.82,0.9',
  ],
  艮: [
    'M31.01,16.87c1.49,1.01,3.85,0.87,6.74,0.46c8.19-1.17,21.42-3.12,27.25-3.7c3.15-0.31,6.03,1.05,5.81,4.25C70.28,25.27,68.5,40.25,67.25,47',
    'M34.25,32.5c9.5-1.38,27.81-3.48,34.75-4',
    'M34.36,47.79C44.25,46.75,56,45.5,66.75,44.5',
    'M32.26,17.87c0.81,0.81,0.94,2.01,0.94,3c0,3.26-0.08,66.92-0.08,71.51c0,4.11,1.22,5.28,4.75,2.25c5.54-4.75,10.88-9,15.32-12.71',
    'M75.26,50.92c-0.01,1.08-0.41,2.18-1.1,2.84c-4.79,4.61-7.04,7.11-10.67,10.11',
    'M42.35,53.57c4.62,0,23.79,18.52,34.32,27.52c3.64,3.12,8.83,6.91,13.89,8.46',
  ],
  辰: [
    'M21.38,22.48c3.17,1.13,6.88,0.47,10.14,0.14c10.82-1.1,27.45-3.28,36.62-4.31c3.49-0.39,7.06-0.72,10.5,0.02',
    'M25,23.75c1,1,1.18,2.37,1.18,4.81c0,15.69-2.3,43.19-13.43,59.44',
    'M37.5,34.39c2.13,0.86,5.31,0.44,7.52,0.13c5.97-0.82,14.94-2.2,20.74-2.97c2.35-0.31,4.94-0.36,7.24,0.21',
    'M29,48.89c3.38,0.74,7.45,0.52,10.39,0.11c11.61-1.62,30.15-3.76,39.61-4.57c3.14-0.27,6.65-0.68,9.76,0.08',
    'M38.25,52.25c1.12,1.12,1.39,2.5,1.39,5c0,11.82,0.05,29.94,0.05,31.94s1.65,3.14,3.74,1.64s11.45-9.95,14.78-12.59',
    'M75.02,51.64c0.09,0.94-0.14,1.81-0.72,2.58c-1.92,2.53-4.76,4.82-9.99,8.25',
    'M47,55.25c7.58,2.1,25.56,19.66,36.3,27.22c3.07,2.16,6.07,4.41,11.45,6.28',
  ],
  隹: [
    'M39.98,10.75c0.3,1.99-0.08,4.59-1.04,6.29C32.81,27.89,25.04,37.08,11,50.29',
    'M27.03,36c0.97,1,1.71,3.19,1.77,4.75c0.57,13.82-0.79,50.31-0.31,57.5',
    'M64.3,10.75c0.1,1.1-0.03,2.55-0.33,3.49C62,20.27,59.51,24.92,55,32.25',
    'M28.53,36.3c11.22-1.3,53.9-5.09,58.72-5.8',
    'M56.68,34.5c0.54,0.51,0.97,1.21,0.97,2.09c0,8.96,0.06,41.05-0.27,55.16',
    'M30.03,53.3c10.58-1.08,49.93-4.21,54.47-4.8',
    'M28.75,71.5c11.17-0.91,52.46-2.75,57.25-3.25',
    'M28.75,94.75c11.22-1.3,56.94-3.79,61.75-4.5',
  ],
  頁: [
    'M18.88,18.48c1.52,0.54,4.31,0.7,5.82,0.54c16.8-1.77,48.55-4.02,63.11-4.73c2.53-0.12,4.05,0.26,5.31,0.53',
    'M55.02,18.5c0.02,0.29,0.03,0.75-0.03,1.16c-0.39,2.44-3.15,8.31-6.24,11.59',
    'M33.75,32.52c0.68,1.09,1.68,1.9,1.68,3.35c0,1.45-0.46,39.94-0.46,40.67c0,0.73,0.23,0.73,0.46,2.18',
    'M36.57,34.47c3.87-0.18,35.89-4.51,39.42-4.72c2.94-0.18,3.51,1.26,3.51,3.36c0,1.74-0.87,40.79-0.87,41.88',
    'M36.51,48.31c6.74-0.81,33.74-4.06,42.03-4.45',
    'M36.32,62.17c8.93-0.92,31.18-3.67,41.76-4.18',
    'M35.82,76.58c8.93-1.08,30.49-4.13,41.76-4.68',
    'M43.5,82.25c0.54,1.37,0.42,2.1-0.5,3.25C40,89.25,32,95,23.75,99',
    'M69.5,83.08C75.92,86.31,84,93.67,85.75,96.5',
  ],
  虍: [
    'M53.02,11.08C54,12,54.77,13.07,54.77,16.1c0,5.9-0.02,13.19-0.02,18.15',
    'M56.35,22.77C63,22,70,20.75,75.46,20.39c1.56-0.1,2.5,0.18,3.29,0.37',
    'M29.2,35.18c0.8,0.57,0.99,2.73,0.88,4.82C29,62,25.25,83.75,9.64,98.65',
    'M30.24,37.24c1.16,0.19,2.75-0.06,4.64-0.22c15.62-1.27,36.87-4.27,44.31-4.18c12.07,0.14,2.55,7.16-0.45,9.28',
    'M30.5,69.13c1.26,0.42,3.58,0.61,4.82,0.42c12.37-1.89,34.93-5.8,48.53-6.83c2.09-0.16,3.35,0.2,4.4,0.41',
    'M52.75,45.18c0.81,1,1.63,1.67,1.9,3.01c0.27,1.34-0.15,27.31-0.15,32.31c0,14.25-0.75,16.25,15.5,16c4.36-0.07,13.75,0,17.5-2',
  ],
  罒: [
    'M18.88,39.62c0.94,1.01,1.38,1.78,1.62,3.22c1.07,6.26,2.25,14.16,3.19,21.13c0.27,1.98,0.51,3.88,0.73,5.65',
    'M21.4,42.22c21.48-2.47,44.98-4.6,63.5-6.01c3.91-0.3,5.49,1.68,4.86,5.43c-0.74,4.43-2.21,11.11-3.54,16.99c-0.49,2.14-0.95,4.14-1.36,5.85',
    'M41.22,41.46c0.72,0.72,1.15,1.75,1.29,3.15c0.57,5.88,1.48,16.17,1.67,19.16',
    'M64.55,39.4c0.58,1.22,0.57,2.28,0.43,3.74c-0.63,6.45-1.85,14.74-2.47,18.74',
    'M25.07,66.93C30.09,66.2,70,61.75,84.43,62',
  ],
  癶: [
    'M22.5,32c1.5,0.75,2.07,0.61,4.5,0.25c6.31-0.93,8.75-1.75,15.49-2.94C46.48,28.6,47.28,29.95,46,34c-3,9.5-21.25,37.25-35.5,42.25',
    'M19.02,43.33c3.9,2.1,10.07,8.62,11.04,11.88',
    'M75.78,24.64c0.03,0.3,0.06,0.78-0.05,1.21c-0.65,2.56-4.35,8.17-9.42,11.61',
    'M53.25,26.25c2.5,0.25,30.34,38.44,36.27,45.12c2.01,2.27,3.73,3.24,5.73,3.88',
    'M86.27,36.89c0.03,0.28,0.06,0.73-0.06,1.14c-0.75,2.41-5.04,7.7-10.9,10.93',
  ],
  冫: [
    'M47.5,18.5c5.12,2.43,13.22,9.98,14.5,13.75',
    'M41.5,85.75c2.5,2.66,5.75,2.25,7.5,0c1.7-2.19,12-19.4,18.5-30.5',
  ],
  囗: [
    'M18.75,15.82c0.75,1.43,1.84,2.51,1.86,4.41c0.14,14.27,0.14,48.02-0.31,75.27',
    'M22.23,18.15C40.25,16.5,74.18,15,86.25,15c2.75,0,3.55,2.49,3.5,5.5c-0.25,15.75-1,50.25-0.5,72.5',
    'M21.25,92.51c13.07,0,49.96-2.1,68-2.51',
  ],
  勹: [
    'M38.25,12.25c0.06,0.9,0.13,2.33-0.13,3.63C36.61,23.54,27.91,40.34,16,50.63',
    'M37.25,29c1.25,0.75,3,1,5,0.5S81,24.75,86,24.5s6,2.5,5.25,7.75s-6.5,45.5-17.5,59.75c-3.3,4.28-5.25,2.5-9-2.25',
  ],
  廴: [
    'M17.75,18.25C19,19,21,19.5,22.75,19s11.5-2.25,15-3.25s4.25,0.75,3,2s-13.75,21-17.25,27',
    'M22.75,45.75c4.75-1,15-5.25,18.25-5.5s6.13-0.17,5.25,4.25C42.75,62,32.75,84.5,12,94',
    'M20.25,55.5c5.75-0.25,45,29,63,36.64c3.01,1.28,5.36,2.17,8.25,2.61',
  ],
  // Non-Joyo true-radical showcase members (verbatim from bundled KanjiVG parts-graph)
  庄: [
    'M58.81,13.38c1.09,1.09,1.26,2.37,1.26,3.9c0,0.79-0.07,5.46-0.07,10.21',
    'M28.63,30.48c2.92,1.15,6.59,0.47,9.62,0.23c12.9-1.03,29.32-3.1,44.63-3.59c2.86-0.09,5.7-0.21,8.5,0.45',
    'M30.48,32c0.95,0.95,0.73,2.49,0.63,4.45c-0.74,14.17-3.24,37.05-20.06,53.52',
    'M41.71,62.81c1.98,0.77,5.02,0.68,7.04,0.51c9.7-0.82,22.04-2.14,31.24-2.56c1.78-0.08,3.86,0.07,5.58,0.47',
    'M60.67,38.37c1.11,1.1,1.27,2.27,1.27,4.14c0,12-0.07,29.63-0.07,45.5',
    'M30.15,90.06c2.96,1.05,6.52,0.83,9.6,0.59c13.74-1.05,31.97-2.2,44.88-2.84c3.38-0.17,6.68,0,9.98,0.71',
  ],
  庇: [
    'M52.81,11.13c0.76,0.38,2.36,2.88,2.51,3.65c0.15,0.77,0.08,5.65-0.07,10.46',
    'M20.13,27.73c1.68,0.54,4.78,0.63,6.46,0.54c17.54-0.91,41.4-5.02,58.39-5.73c2.81-0.12,4.49,0.26,5.9,0.53',
    'M25,29c0.04,1.56-0.09,4.03-0.09,6.29c0,16.96-1.91,44.96-14.6,59.68',
    'M39.64,61.12c4.72-0.52,10.96-1.38,15.07-2.27c1.21-0.26,1.98-0.25,2.59-0.1',
    'M36.5,39.26c0.85,0.95,1.58,1.94,1.58,3.24c0,3.54-0.27,42.55-0.27,48.06c0,4.62-0.59,4.75,3.42,2.65c4.93-2.58,7.02-4.96,12.35-7.36',
    'M88.96,48.24c0.22,0.54-0.09,2.18-0.81,2.86c-4.4,4.15-10.65,8.9-21.87,15.33',
    'M64.6,36c0.94,0.95,1.76,2.48,1.76,3.69c0,3.18-0.55,36.86-0.55,40.59c0,17.43,7.03,15.01,13.41,15.01c4.94,0,9.96-0.5,11.82-3.18c1.86-2.68,0.82-4.72,1-7.4',
  ],
  廛: [
    'M51.31,11.13c0.76,0.38,2.36,2.88,2.51,3.65c0.15,0.77,0.08,3.15-0.07,7.96',
    'M18.63,24.85c1.62,0.42,4.61,0.49,6.23,0.42c16.92-0.71,39.93-3.93,56.33-4.49c2.71-0.09,4.33,0.2,5.69,0.42',
    'M23,26c0.04,1.59,0.08,4.12-0.07,6.41C22.05,45.91,21.75,77,10.56,93.22',
    'M34.38,30.76c0.29,0.3,0.3,0.51,0.46,0.89c1.32,3.13,2.56,11.03,3.38,16.86',
    'M35.75,32.29c12-1.29,30.2-3.24,38.51-3.78c3.05-0.2,4.49,0.74,4.46,2.71c-0.05,2.64-1.99,10.11-3.39,14.41',
    'M37.15,39.2c3.33-0.26,37.58-2.17,40.33-2.27',
    'M38.24,46.8c7.36-0.28,27.2-1.97,37.36-2.43',
    'M54.62,32.15c0.29,0.51,1.12,1.2,1.15,2.22c0.21,7.12,0.07,24.47,0.07,26.48',
    'M36.65,53.95c0.75,0.21,2.13,0.23,2.89,0.21c7.85-0.24,25.13-2.33,34.84-2.37c1.26-0.01,2.01,0.1,2.64,0.2',
    'M28.17,62.92c1.16,0.35,3.28,0.4,4.44,0.35c12.06-0.58,35.32-3.38,49.67-3.36c1.93,0,3.09,0.17,4.06,0.34',
    'M44.54,66.03c0.05,0.32,0.1,0.83-0.09,1.29c-1.12,2.72-7.02,9.21-16.34,12.35',
    'M62.93,62.62c0.5,0.36,0.9,0.78,0.93,1.34c0.14,2.47-0.36,4.88-0.36,6.56c0,3.93,6.04,3.49,12,3.49c6.28,0,10.41-0.51,11.29-0.79',
    'M35.36,83.89c0.76,0.29,2.14,0.37,2.9,0.29c9.72-1,26.67-2.62,36.45-2.88c1.26-0.03,2.02,0.14,2.65,0.29',
    'M54.23,70.04c0.09,0.23,1.37,1.17,1.37,2.61c0,4.35,0.22,14.53,0.22,21.97',
    'M26.19,96.44c1.17,0.42,3.32,0.51,4.49,0.42c14.48-1.17,40.34-2.48,53.29-3.03c1.95-0.08,3.12,0.2,4.09,0.41',
  ],
  尹: [
    'M27.49,17.75c3.58,1.25,3.78,1.16,6.14,1C47.95,17.75,67,15,78.08,14.5c3.32-0.15,4.12,1.75,3.61,4.25c-1.34,6.54-2.55,22.75-4.34,34',
    'M16.75,38.5c2.3,0.25,4.1,0.73,6.65,0.5c22.24-2,49.82-5,67.46-5.75c2.82-0.12,5.11,0.5,6.39,0.75',
    'M26.78,57.5c1.28,0.25,3.59,0.89,5.11,0.75C45.95,57,62.27,55,75.05,54.5c2.04-0.08,3.32,0,4.86,0.25',
    'M52.25,19.5c1,1.25,1.51,2.75,1.52,4C53.84,29.36,54.03,39.91,54,43c-0.25,23.5-9.75,44.25-30.25,53.75',
  ],
  屎: [
    'M22.68,16.65c1.91,0.73,4.13,0.88,6.16,0.73C39.8,16.57,73,13.75,77.37,13.15c2.88-0.4,3.63,1.1,3.13,3.97c-0.63,3.61-2.5,8.63-3.37,12.94',
    'M27.4,34.17c5.5-0.24,46.67-4.13,52.41-4.37',
    'M27.58,17.83c0,3.82-0.27,14.92-0.69,18.47C24.5,56.5,22.75,72.5,11,87',
    'M35.39,42.96c4.02,2.28,10.08,8.72,11.08,12.26',
    'M77.82,37.61c0.03,0.35,0.06,0.9-0.06,1.39c-0.71,2.94-4.8,9.39-10.39,13.33',
    'M30.36,61.43c0.64,0.21,2.34,0.56,4.04,0.64c4.68,0.21,42.34-5.03,49.79-4.61c1.7,0.1,2.13-0.21,3.19,0',
    'M56.36,38c0.96,0.38,1.54,1.73,1.73,2.5c0.19,0.77,0,53.94-0.19,58.75',
    'M57.36,59.95C51.43,70.37,37.03,84.99,23.71,91',
    'M57.51,61.11c4.82,3.69,25.97,21.17,31.21,24.8c1.78,1.23,3.3,1.76,5.07,2.11',
  ],
});

/** Return KanjiVG stroke paths for a hero radical glyph or its positional form. */
export function radicalHeroStrokes(glyph, form, strokesMap) {
  const candidates = [form, glyph].filter(Boolean);
  for (const ch of candidates) {
    if (Array.isArray(strokesMap?.[ch]) && strokesMap[ch].length) return strokesMap[ch];
    if (NON_JOYO_RADICAL_PATHS[ch]?.length) return NON_JOYO_RADICAL_PATHS[ch];
  }
  return null;
}

/* ============================================================================
 * 2. Historical Etymology Stages (Oracle Bone / Seal / Modern) & Twins
 * ============================================================================ */

const RADICAL_ORIGIN_SCRIPTS = Object.freeze({
  27: {
    oracle: {
      paths: [
        'M82,28 L37,22 L28,36 L25,58 L16,86',
        'M82,28 L66,38 L38,34',
      ],
      noteEn: 'Oracle bone · a rugged overhanging mountain cliff face carved in profile.',
      noteJa: '甲骨文 · 横から見た切り立った崖の張り出し。',
    },
    seal: {
      paths: [
        'M84,24 C66,18 44,18 32,26 C24,33 23,46 22,60 C21,72 17,81 12,88',
      ],
      noteEn: 'Seal script · a smooth curved stone arch sheltering the hollow beneath.',
      noteJa: '小篆 · 下のくぼみを覆うように弧を描く崖の形。',
    },
    modern: {
      noteEn: 'Modern · two strokes — flat cliff brow and sweeping rock face.',
      noteJa: '楷書 · 横画と左払いの二画に簡略化された崖の形。',
    },
  },
  53: {
    oracle: {
      paths: [
        'M50,12 L50,24',
        'M82,30 L50,22 L28,32 L24,58 L15,86',
      ],
      noteEn: 'Oracle bone · a pitched roof ridge and shelter built beside a cliff wall.',
      noteJa: '甲骨文 · 棟木のある片流れ屋根の建物の形。',
    },
    seal: {
      paths: [
        'M52,13 C52,18 52,22 52,26',
        'M84,29 C65,24 43,25 31,31 C25,35 25,44 24,58 C23,71 19,80 13,88',
      ],
      noteEn: 'Seal script · a ridge-pole dot crowning the curved open-sided timber hall.',
      noteJa: '小篆 · 屋根の頂点（点）と大きく覆う庇（ひさし）。',
    },
    modern: {
      noteEn: 'Modern · 厂 cliff plus a top ridge dot marking a built roof.',
      noteJa: '楷書 · 厂の上に屋根の頂点を示す一点が加わった形。',
    },
  },
  44: {
    oracle: {
      paths: [
        'M32,18 L58,20 L58,36 L34,42',
        'M32,18 L30,48 L44,58 L20,86',
      ],
      noteEn: 'Oracle bone · a kneeling human figure seen in angular side profile.',
      noteJa: '甲骨文 · 横向きに伏せる・ひざまずく人の姿。',
    },
    seal: {
      paths: [
        'M26,20 C44,17 66,18 72,25 C75,30 73,39 66,43 C54,45 39,45 27,44',
        'M27,20 C27,45 25,68 15,87',
      ],
      noteEn: 'Seal script · rounded folded torso resting above a draped leg.',
      noteJa: '小篆 · 折り曲げた上体と下に垂れる脚の輪郭。',
    },
    modern: {
      noteEn: 'Modern · closed top box distinguishes a body/figure from open 厂.',
      noteJa: '楷書 · 上部が閉じた形となり、開いた「厂」と区別される。',
    },
  },
  32: {
    oracle: {
      paths: [
        'M50,18 C43,34 42,58 50,74 C58,58 57,34 50,18',
        'M18,78 L82,78',
      ],
      noteEn: 'Oracle bone · a mound of sacred packed earth rising from the ground.',
      noteJa: '甲骨文 · 地面の上に盛られた土壇（どだん）の形。',
    },
    seal: {
      paths: [
        'M50,18 L50,80',
        'M28,48 L72,48',
        'M16,80 L84,80',
      ],
      noteEn: 'Seal script · upright stake and soil layer above the ground line.',
      noteJa: '小篆 · 大地の線と、盛り上がる土の層。',
    },
    modern: {
      noteEn: 'Modern · shorter top bar over a wider ground stroke (unlike 士).',
      noteJa: '楷書 · 下の横画が長く大地を支える形（士と逆）。',
    },
  },
  75: {
    oracle: {
      paths: [
        'M50,16 L50,84',
        'M22,30 C32,42 42,46 50,46 C58,46 68,42 78,30',
        'M22,74 C32,62 42,58 50,58 C58,58 68,62 78,74',
      ],
      noteEn: 'Oracle bone · trunk with branches reaching upward and roots below.',
      noteJa: '甲骨文 · 上に伸びる枝と下に張る根をもつ木の姿。',
    },
    seal: {
      paths: [
        'M50,15 L50,86',
        'M20,38 C32,48 42,50 50,50 C58,50 68,48 80,38',
        'M22,78 C33,66 42,60 50,58 C58,60 67,66 78,78',
      ],
      noteEn: 'Seal script · symmetrical branches and roots anchored on a single trunk.',
      noteJa: '小篆 · 幹を中心に上下へ広がる枝葉と根。',
    },
    modern: {
      noteEn: 'Modern · horizontal branch bar, vertical trunk, and twin sweeping roots.',
      noteJa: '楷書 · 枝の横画と幹、左右へ払う根の四画。',
    },
  },
  85: {
    oracle: {
      paths: [
        'M50,14 C44,30 56,46 50,62 C45,74 52,82 50,88',
        'M30,24 L26,34', 'M28,54 L24,64',
        'M72,26 L76,36', 'M70,56 L74,66',
      ],
      noteEn: 'Oracle bone · a winding stream flanked by droplets of flowing water.',
      noteJa: '甲骨文 · うねり流れる川の本流と両岸の水しぶき。',
    },
    seal: {
      paths: [
        'M50,14 C44,30 56,50 50,86',
        'M28,22 C24,34 32,44 26,56 M25,68 L22,80',
        'M72,22 C76,34 68,44 74,56 M75,68 L78,80',
      ],
      noteEn: 'Seal script · central current ribboned between two rippling channels.',
      noteJa: '小篆 · 中央の流れを挟む二筋の波紋。',
    },
    modern: {
      noteEn: 'Modern · 水 standalone, streamlined to three drops (氵) on the left.',
      noteJa: '楷書 · 単独では水、左側では三点の「さんずい（氵）」。',
    },
  },
  86: {
    oracle: {
      paths: [
        'M18,80 C24,56 36,46 50,24 C64,46 76,56 82,80',
        'M36,78 C42,66 46,56 50,48 C54,56 58,66 64,78',
      ],
      noteEn: 'Oracle bone · leaping flames rising in twin tongues from a hearth.',
      noteJa: '甲骨文 · 勢いよく立ち昇る炎の形。',
    },
    seal: {
      paths: [
        'M50,18 C48,46 38,68 18,84',
        'M50,48 C60,64 70,75 82,84',
        'M24,38 C28,48 31,54 34,58',
        'M76,38 C72,48 69,54 66,58',
      ],
      noteEn: 'Seal script · central flame splitting into sparks on either side.',
      noteJa: '小篆 · 中心の炎と左右に散る火の粉。',
    },
    modern: {
      noteEn: 'Modern · 火 standalone or left; four embers (灬) along the bottom.',
      noteJa: '楷書 · 火または下部で四点の「れっか（灬）」。',
    },
  },
  46: {
    oracle: {
      paths: [
        'M16,80 L30,42 L40,76 L50,20 L60,76 L70,42 L84,80 Z',
      ],
      noteEn: 'Oracle bone · three jagged mountain peaks rising from a ridge.',
      noteJa: '甲骨文 · 連なる三つの山の峰。',
    },
    seal: {
      paths: [
        'M50,18 L50,80',
        'M22,42 L22,74 C22,80 28,80 50,80 C72,80 78,80 78,74 L78,42',
      ],
      noteEn: 'Seal script · tall central summit flanked by two shoulder peaks.',
      noteJa: '小篆 · 中央の高い峰と左右の峰。',
    },
    modern: {
      noteEn: 'Modern · three crisp vertical peaks linked across the base.',
      noteJa: '楷書 · 三つの峰を底辺で結んだ三画。',
    },
  },
  72: {
    oracle: {
      paths: [
        'M50,18 C72,18 80,34 80,50 C80,66 72,82 50,82 C28,82 20,66 20,50 C20,34 28,18 50,18',
        'M44,50 L56,50',
      ],
      noteEn: 'Oracle bone · the round solar disc with a central sunspot mark.',
      noteJa: '甲骨文 · 丸い太陽の輪郭と中心の印。',
    },
    seal: {
      paths: [
        'M50,18 C70,18 76,34 76,50 C76,66 70,82 50,82 C30,82 24,66 24,50 C24,34 30,18 50,18',
        'M30,50 L70,50',
      ],
      noteEn: 'Seal script · oval sun frame bisected by a steady horizontal beam.',
      noteJa: '小篆 · 楕円形の太陽と中を横切る一線。',
    },
    modern: {
      noteEn: 'Modern · squared into a tall rectangle for swift brush writing.',
      noteJa: '楷書 · 筆で書きやすい縦長の四角形に整えられた形。',
    },
  },
  74: {
    oracle: {
      paths: [
        'M62,16 C34,26 30,68 62,84 C48,68 48,32 62,16',
        'M46,48 L56,48',
      ],
      noteEn: 'Oracle bone · a slender crescent moon hanging in the night sky.',
      noteJa: '甲骨文 · 夜空に浮かぶ三日月の形。',
    },
    seal: {
      paths: [
        'M60,16 C34,24 28,62 56,84',
        'M60,16 C68,38 66,64 56,84',
        'M44,44 L58,44', 'M44,58 L58,58',
      ],
      noteEn: 'Seal script · curved crescent with two inner bands of shadow.',
      noteJa: '小篆 · 三日月の弧と内側の陰影線。',
    },
    modern: {
      noteEn: 'Modern · 月 carries both “moon” and the left-side “flesh” (肉) form.',
      noteJa: '楷書 · 月のほか、左側では「肉（にくづき）」の形も兼ねる。',
    },
  },
  9: {
    oracle: {
      paths: [
        'M56,16 C48,34 40,56 26,84',
        'M46,46 C56,56 64,68 72,84',
      ],
      noteEn: 'Oracle bone · a standing person seen in side profile with arm extended.',
      noteJa: '甲骨文 · 横から見た立っている人の姿。',
    },
    seal: {
      paths: [
        'M54,16 C48,38 38,64 22,86',
        'M48,44 C58,58 68,72 78,86',
      ],
      noteEn: 'Seal script · graceful bowed back and forward-stepping stride.',
      noteJa: '小篆 · 背中を丸めて前へ歩む人の輪郭。',
    },
    modern: {
      noteEn: 'Modern · 人 standalone, narrowed to upright 亻 (ninben) on the left.',
      noteJa: '楷書 · 単独では人、左側では細身の「にんべん（亻）」。',
    },
  },
  30: {
    oracle: {
      paths: [
        'M20,34 C34,26 66,26 80,34 C76,66 64,78 50,78 C36,78 24,66 20,34',
      ],
      noteEn: 'Oracle bone · an open human mouth seen straight on.',
      noteJa: '甲骨文 · 正面から見た開いた口の形。',
    },
    seal: {
      paths: [
        'M22,30 C40,26 60,26 78,30 C76,60 66,76 50,76 C34,76 24,60 22,30',
      ],
      noteEn: 'Seal script · rounded bowl-like lips enclosing speech and breath.',
      noteJa: '小篆 · 言葉や息が出る丸みのある口の形。',
    },
    modern: {
      noteEn: 'Modern · squared into three crisp brush strokes.',
      noteJa: '楷書 · 三画の四角い枠に整えられた口。',
    },
  },
  61: {
    oracle: {
      paths: [
        'M50,24 C32,32 24,52 34,74 C44,86 64,84 72,66 C78,50 68,30 50,24',
        'M50,24 L50,48',
      ],
      noteEn: 'Oracle bone · anatomical outline of the beating human heart.',
      noteJa: '甲骨文 · 心臓の輪郭と弁をそのまま描いた象形。',
    },
    seal: {
      paths: [
        'M32,32 C24,52 30,76 52,80 C72,82 78,60 68,36',
        'M50,24 C46,40 48,54 54,64',
      ],
      noteEn: 'Seal script · curved chamber of the heart cradling emotion and thought.',
      noteJa: '小篆 · 感情や思慮の宿る心臓の曲線。',
    },
    modern: {
      noteEn: 'Modern · 心 at base, compressed into vertical 忄 (risshinben) on the left.',
      noteJa: '楷書 · 心、または左側で縦長の「りっしんべん（忄）」。',
    },
  },
  64: {
    oracle: {
      paths: [
        'M50,16 L50,84',
        'M24,30 C36,38 44,44 50,44 C56,44 64,38 76,30',
        'M22,56 C36,60 44,62 50,62 C56,62 64,60 78,56',
      ],
      noteEn: 'Oracle bone · five splayed fingers extending from a wrist.',
      noteJa: '甲骨文 · 五本の指を広げた手のひらの象形。',
    },
    seal: {
      paths: [
        'M50,18 L50,82',
        'M24,34 C36,42 44,44 50,44 C56,44 64,42 76,34',
        'M22,58 C38,62 62,62 78,58',
      ],
      noteEn: 'Seal script · balanced fingers curving from the central palm line.',
      noteJa: '小篆 · 掌から左右へ広がる指先の曲線。',
    },
    modern: {
      noteEn: 'Modern · 手 standalone, condensed to 扌 (tehen) for action verbs.',
      noteJa: '楷書 · 手、左側では動作を表す「てへん（扌）」。',
    },
  },
  40: {
    oracle: {
      paths: [
        'M50,18 L50,32',
        'M18,74 L18,46 L50,28 L82,46 L82,74',
      ],
      noteEn: 'Oracle bone · a gabled house with pitched eaves and side walls.',
      noteJa: '甲骨文 · 切妻屋根と両側の壁をもつ家屋の象形。',
    },
    seal: {
      paths: [
        'M50,18 L50,34',
        'M18,76 L18,48 C30,36 42,32 50,32 C58,32 70,36 82,48 L82,76',
      ],
      noteEn: 'Seal script · arched domestic roof sheltering the interior below.',
      noteJa: '小篆 · 住まい全体を覆う屋根と柱。',
    },
    modern: {
      noteEn: 'Modern · three-stroke roof crown (ukanmuri) with a ridge dot on top.',
      noteJa: '楷書 · 頂点に点をもつ三画の「うかんむり」。',
    },
  },
  169: {
    oracle: {
      paths: [
        'M22,22 L44,22 L44,82 M22,22 L22,82 M22,44 L44,44',
        'M56,22 L78,22 L78,82 M56,22 L56,82 M56,44 L78,44',
      ],
      noteEn: 'Oracle bone · twin swinging doors framing an entranceway.',
      noteJa: '甲骨文 · 左右に開く両開きの門扉。',
    },
    seal: {
      paths: [
        'M22,20 L45,20 L45,84 M22,20 L22,84 M22,42 L45,42 M22,58 L45,58',
        'M55,20 L78,20 L78,84 M55,20 L55,84 M55,42 L78,42 M55,58 L78,58',
      ],
      noteEn: 'Seal script · paired wooden gate leaves standing symmetrically.',
      noteJa: '小篆 · 左右対称に並ぶ二枚の門扉。',
    },
    modern: {
      noteEn: 'Modern · twin gate frames enclosing whatever happens at the doorway.',
      noteJa: '楷書 · 出入り口を囲む「もんがまえ」。',
    },
  },
  149: {
    oracle: {
      paths: [
        'M24,20 L76,20 M50,20 L50,48',
        'M32,52 L68,52 L64,80 L36,80 Z',
      ],
      noteEn: 'Oracle bone · breath and sound rising like a blade above an open mouth.',
      noteJa: '甲骨文 · 口の上から言葉が立ち昇る姿。',
    },
    seal: {
      paths: [
        'M36,16 L64,16 M24,30 L76,30 M32,44 L68,44 M32,56 L68,56',
        'M32,64 L68,64 L66,84 L34,84 Z',
      ],
      noteEn: 'Seal script · stacked waves of sound issuing from a mouth.',
      noteJa: '小篆 · 口から幾重にも響き出る言葉の線。',
    },
    modern: {
      noteEn: 'Modern · speech and language — stands on the left as gonben.',
      noteJa: '楷書 · 言葉・話に関わり、左側で「ごんべん」となる。',
    },
  },
  120: {
    oracle: {
      paths: [
        'M50,16 C34,24 34,36 50,44 C66,52 66,64 50,72',
        'M50,16 C66,24 66,36 50,44 C34,52 34,64 50,72',
        'M38,84 L50,72 L62,84 M50,72 L50,88',
      ],
      noteEn: 'Oracle bone · twisted skeins of spun silk thread with loose ends.',
      noteJa: '甲骨文 · より合わせた絹糸の束と垂れた糸端。',
    },
    seal: {
      paths: [
        'M50,16 C36,24 38,38 50,44 C62,50 64,62 50,70',
        'M50,16 C64,24 62,38 50,44 C38,50 36,62 50,70',
        'M36,86 L50,70 L64,86 M50,70 L50,88',
      ],
      noteEn: 'Seal script · double loop of raw silk knotted above three fringe strands.',
      noteJa: '小篆 · 結び目のある二段の糸玉と三本の房。',
    },
    modern: {
      noteEn: 'Modern · silk, thread, and woven bonds — itohen on the left.',
      noteJa: '楷書 · 糸・布・つながりを表す「いとへん」。',
    },
  },
  167: {
    oracle: {
      paths: [
        'M50,16 L18,44 M50,16 L82,44',
        'M32,48 L68,48 M50,36 L50,82 M24,82 L76,82',
        'M34,64 L38,72 M66,64 L62,72',
      ],
      noteEn: 'Oracle bone · nuggets of bronze ore glinting beneath an earthen mound.',
      noteJa: '甲骨文 · 土の中に輝く金属の塊（鉱石）。',
    },
    seal: {
      paths: [
        'M50,16 L18,46 M50,16 L82,46',
        'M34,46 L66,46 M50,46 L50,82 M22,82 L78,82',
        'M34,62 L38,72 M66,62 L62,72',
      ],
      noteEn: 'Seal script · roof of earth enclosing two glinting metal beads.',
      noteJa: '小篆 · 覆う土の下に二つの金属粒を抱く形。',
    },
    modern: {
      noteEn: 'Modern · metal, tools, and bells — kanehen on the left.',
      noteJa: '楷書 · 金属・道具を表す「かねへん」。',
    },
  },
  162: {
    oracle: {
      paths: [
        'M38,18 L24,38 M42,36 L24,60 M36,52 L36,80',
        'M58,28 L58,68 M58,48 L74,48 M48,74 L80,74',
      ],
      noteEn: 'Oracle bone · a crossroads paired with a forward-striding footprint.',
      noteJa: '甲骨文 · 十字路の片側と前へ進む足跡の組み合わせ。',
    },
    seal: {
      paths: [
        'M36,18 L22,36 M38,34 L22,54',
        'M52,32 L52,70 M44,50 L68,50 M22,74 C44,78 66,82 84,82',
      ],
      noteEn: 'Seal script · road and foot fused into a motion-wrapping path.',
      noteJa: '小篆 · 道と足跡が一体化した移動の意符。',
    },
    modern: {
      noteEn: 'Modern · three-stroke road wrap (shinnyō) cradling movement kanji.',
      noteJa: '楷書 · 移動・道を表す三画の「しんにょう（辶）」。',
    },
  },
  104: {
    oracle: {
      paths: [
        'M34,16 L34,84 M16,32 L34,32 M16,66 L34,66',
        'M58,26 C64,40 64,60 58,76',
      ],
      noteEn: 'Oracle bone · a sick person resting against a wooden bedframe.',
      noteJa: '甲骨文 · 寝台（ベッド）に横たわる病人の姿。',
    },
    seal: {
      paths: [
        'M52,14 L52,26',
        'M82,28 C62,26 42,27 32,30 C28,32 28,40 27,54 C26,68 22,78 16,86',
        'M14,38 L22,48 M12,62 L24,54',
      ],
      noteEn: 'Seal script · bedframe turned upright into a hanging shelter with two ticks.',
      noteJa: '小篆 · 寝台の形が庇（たれ）と二画の印になった形。',
    },
    modern: {
      noteEn: 'Modern · 广 plus two left strokes marking illness and fatigue.',
      noteJa: '楷書 · 广の左に二画が加わった「やまいだれ（疒）」。',
    },
  },
  140: {
    oracle: {
      paths: [
        'M32,72 L32,34 M20,44 C26,52 32,54 32,54 C32,54 38,52 44,44',
        'M68,72 L68,34 M56,44 C62,52 68,54 68,54 C68,54 74,52 80,44',
      ],
      noteEn: 'Oracle bone · twin young blades of grass sprouting side by side.',
      noteJa: '甲骨文 · 並んで芽吹く二本の若草。',
    },
    seal: {
      paths: [
        'M34,74 L34,30 M20,42 C24,52 34,54 44,42',
        'M66,74 L66,30 M56,42 C60,52 66,54 80,42',
      ],
      noteEn: 'Seal script · paired shoots marking plants, flowers, and herbs.',
      noteJa: '小篆 · 草花・植物を表す一対の芽。',
    },
    modern: {
      noteEn: 'Modern · three-stroke grass crown (kusakanmuri) topping botanical kanji.',
      noteJa: '楷書 · 植物の頭に乗る三画の「くさかんむり（艹）」。',
    },
  },
});

/** Return the ordered origin stages for a radical (always starting on Modern). */
export function radicalOriginStages(number, rad) {
  const entry = RADICAL_ORIGIN_SCRIPTS[Number(number)];
  if (!entry) return null;
  const glyph = rad?.form || rad?.glyph || '';
  return [
    {
      id: 'modern',
      labelEn: 'Modern',
      labelJa: '楷書',
      noteEn: entry.modern.noteEn,
      noteJa: entry.modern.noteJa,
      glyph,
    },
    {
      id: 'oracle',
      labelEn: 'Oracle Bone',
      labelJa: '甲骨文',
      noteEn: entry.oracle.noteEn,
      noteJa: entry.oracle.noteJa,
      paths: entry.oracle.paths,
      viewBox: '0 0 100 100',
    },
    {
      id: 'seal',
      labelEn: 'Seal',
      labelJa: '小篆',
      noteEn: entry.seal.noteEn,
      noteJa: entry.seal.noteJa,
      paths: entry.seal.paths,
      viewBox: '0 0 100 100',
    },
  ];
}

const RADICAL_CONFUSABLE_TWINS = Object.freeze({
  27: [
    { number: 53, glyph: '广', romaji: 'madare', hintEn: 'madare · shelter/roof, +top dot', hintJa: 'まだれ · 建物、上に点' },
    { number: 44, glyph: '尸', romaji: 'shikabane', hintEn: 'shikabane · reclining body, closed top', hintJa: 'しかばね · 人の姿、上が閉じる' },
  ],
  53: [
    { number: 27, glyph: '厂', romaji: 'gandare', hintEn: 'gandare · cliff, no top dot', hintJa: 'がんだれ · 崖、上に点なし' },
    { number: 104, glyph: '疒', romaji: 'yamaidare', hintEn: 'yamaidare · illness, +2 left strokes', hintJa: 'やまいだれ · 病、左に二画' },
  ],
  44: [
    { number: 27, glyph: '厂', romaji: 'gandare', hintEn: 'gandare · cliff, open top', hintJa: 'がんだれ · 崖、上が開く' },
    { number: 63, glyph: '戸', romaji: 'todare', hintEn: 'todare · door, +top stroke', hintJa: 'とだれ · 戸、上に一画' },
  ],
  104: [
    { number: 53, glyph: '广', romaji: 'madare', hintEn: 'madare · shelter/roof, no left ticks', hintJa: 'まだれ · 建物、左の二画なし' },
    { number: 27, glyph: '厂', romaji: 'gandare', hintEn: 'gandare · bare cliff, 2 strokes', hintJa: 'がんだれ · 崖の二画' },
  ],
  63: [
    { number: 44, glyph: '尸', romaji: 'shikabane', hintEn: 'shikabane · no top bar', hintJa: 'しかばね · 上の横画なし' },
    { number: 53, glyph: '广', romaji: 'madare', hintEn: 'madare · open roof, no inner box', hintJa: 'まだれ · 内側の枠なし' },
  ],
  32: [
    { number: 33, glyph: '士', romaji: 'samurai', hintEn: 'samurai · top bar longer than base', hintJa: 'さむらい · 上の横画が長い' },
    { number: 96, glyph: '王', romaji: 'ōhen', hintEn: 'king/jewel · 3 horizontal bars', hintJa: 'おうへん · 横画が三本' },
  ],
  33: [
    { number: 32, glyph: '土', romaji: 'tsuchi', hintEn: 'earth · bottom bar longer than top', hintJa: 'つち · 下の横画が長い' },
  ],
  72: [
    { number: 73, glyph: '曰', romaji: 'hirabi', hintEn: 'say · wider flat box', hintJa: 'ひらび · 横に平たい' },
    { number: 109, glyph: '目', romaji: 'me', hintEn: 'eye · 2 inner horizontal bars', hintJa: 'め · 内側に横画が二本' },
  ],
  73: [
    { number: 72, glyph: '日', romaji: 'hi', hintEn: 'sun · taller narrow frame', hintJa: 'ひ · 縦に長い枠' },
  ],
  109: [
    { number: 72, glyph: '日', romaji: 'hi', hintEn: 'sun · 1 inner bar, not 2', hintJa: 'ひ · 内側の横画が一本' },
    { number: 132, glyph: '自', romaji: 'mizukara', hintEn: 'self · +top slant above 目', hintJa: 'みずから · 上に左払い' },
  ],
  74: [
    { number: 130, glyph: '肉', romaji: 'nikuzuki', hintEn: 'flesh · written 月 on the left', hintJa: 'にくづき · 左側で月と書く' },
  ],
  130: [
    { number: 74, glyph: '月', romaji: 'tsuki', hintEn: 'moon · calendar and time kanji', hintJa: 'つき · 暦や時間に関わる' },
  ],
  75: [
    { number: 115, glyph: '禾', romaji: 'nogihen', hintEn: 'grain · +slanted top stroke', hintJa: 'のぎへん · 上に左払い' },
    { number: 64, glyph: '扌', romaji: 'tehen', hintEn: 'hand · 3 strokes, upward flick', hintJa: 'てへん · 三画で跳ねる' },
  ],
  115: [
    { number: 75, glyph: '木', romaji: 'kihen', hintEn: 'tree · no top slanted stroke', hintJa: 'きへん · 上の左払いなし' },
  ],
  9: [
    { number: 60, glyph: '彳', romaji: 'gyōninben', hintEn: 'step · double left slant', hintJa: 'ぎょうにんべん · 左払いが二本' },
    { number: 11, glyph: '入', romaji: 'iru', hintEn: 'enter · right stroke stands taller', hintJa: 'いる · 右払いが上から始まる' },
  ],
  60: [
    { number: 9, glyph: '亻', romaji: 'ninben', hintEn: 'person · single left slant', hintJa: 'にんべん · 左払いが一本' },
  ],
  85: [
    { number: 15, glyph: '冫', romaji: 'nisui', hintEn: 'ice · 2 drops, not 3', hintJa: 'にすい · 点が二つ（三つではない）' },
  ],
  15: [
    { number: 85, glyph: '氵', romaji: 'sanzui', hintEn: 'water · 3 drops on the left', hintJa: 'さんずい · 点が三つ' },
  ],
  113: [
    { number: 145, glyph: '衤', romaji: 'koromohen', hintEn: 'clothes · +extra right tick', hintJa: 'ころもへん · 右に一点多い' },
  ],
  145: [
    { number: 113, glyph: '礻', romaji: 'shimesuhen', hintEn: 'altar · 1 stroke fewer on right', hintJa: 'しめすへん · 右の点が一つ少ない' },
  ],
  40: [
    { number: 14, glyph: '冖', romaji: 'wakanmuri', hintEn: 'cover · no top dot', hintJa: 'わかんむり · 上の点なし' },
    { number: 116, glyph: '穴', romaji: 'anakanmuri', hintEn: 'cave · +八 under the roof', hintJa: 'あなかんむり · 屋根の下に八' },
  ],
  14: [
    { number: 40, glyph: '宀', romaji: 'ukanmuri', hintEn: 'roof · +top ridge dot', hintJa: 'うかんむり · 上に一点ある' },
  ],
  116: [
    { number: 40, glyph: '宀', romaji: 'ukanmuri', hintEn: 'roof · no 八 strokes inside', hintJa: 'うかんむり · 内側の八なし' },
  ],
  162: [
    { number: 54, glyph: '廴', romaji: 'ennyō', hintEn: 'long stride · no top dot', hintJa: 'えんにょう · 上の点なし' },
  ],
  54: [
    { number: 162, glyph: '辶', romaji: 'shinnyō', hintEn: 'road · +top dot', hintJa: 'しんにょう · 上に点がある' },
  ],
  170: [
    { number: 163, glyph: '阝', romaji: 'ōzato', hintEn: 'village · same 阝 on the right', hintJa: 'おおざと · 右側に立つ阝' },
  ],
  163: [
    { number: 170, glyph: '阝', romaji: 'kozatohen', hintEn: 'mound · same 阝 on the left', hintJa: 'こざとへん · 左側に立つ阝' },
  ],
  18: [
    { number: 19, glyph: '力', romaji: 'chikara', hintEn: 'power · stroke crosses above top', hintJa: 'ちから · 上へ突き抜ける' },
  ],
  19: [
    { number: 18, glyph: '刀', romaji: 'katana', hintEn: 'knife · does not pierce top bar', hintJa: 'かたな · 上へ突き抜けない' },
  ],
  30: [
    { number: 31, glyph: '囗', romaji: 'kunigamae', hintEn: 'enclosure · surrounds the whole kanji', hintJa: 'くにがまえ · 字全体を囲む' },
  ],
  31: [
    { number: 30, glyph: '口', romaji: 'kuchi', hintEn: 'mouth · compact square component', hintJa: 'くち · 小さな四角の部品' },
  ],
  118: [
    { number: 140, glyph: '艹', romaji: 'kusakanmuri', hintEn: 'grass · single flat bar, 3 strokes', hintJa: 'くさかんむり · 横一文字の三画' },
  ],
  140: [
    { number: 118, glyph: '竹', romaji: 'takekanmuri', hintEn: 'bamboo · twin slanted crowns', hintJa: 'たけかんむり · 二つの斜め屋根' },
  ],
  61: [
    { number: 42, glyph: '小', romaji: 'shō', hintEn: 'small · hook at bottom, symmetric', hintJa: 'しょう · 下が跳ねて左右対称' },
  ],
  64: [
    { number: 93, glyph: '牛', romaji: 'ushihen', hintEn: 'cow · +upper-left slant', hintJa: 'うしへん · 左上に斜め画' },
    { number: 75, glyph: '木', romaji: 'kihen', hintEn: 'tree · 4 strokes with lower diagonal', hintJa: 'きへん · 四画で下払いあり' },
  ],
});

/** Return clickable confusable radical twins for a Kangxi radical number. */
export function radicalConfusableTwins(number, radInfo) {
  const list = RADICAL_CONFUSABLE_TWINS[Number(number)];
  if (!list) return [];
  return list
    .filter((item) => !radInfo || Boolean(radInfo[item.number]))
    .map((item) => ({
      ...item,
      name: radInfo?.[item.number]?.name || item.romaji,
    }));
}

/* ============================================================================
 * 3. Geometry-Verified KanjiVG Radical Stroke Highlighter
 * ============================================================================ */

function samplePathMetrics(d) {
  const tokens = String(d || '').match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g) || [];
  let x = 0;
  let y = 0;
  let i = 0;
  let cmd = '';
  const pts = [];
  const num = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) cmd = tokens[i++];
    if (cmd === 'M' || cmd === 'L') {
      x = num();
      y = num();
      pts.push([x, y]);
      if (cmd === 'M') cmd = 'L';
    } else if (cmd === 'm' || cmd === 'l') {
      x += num();
      y += num();
      pts.push([x, y]);
      if (cmd === 'm') cmd = 'l';
    } else if (cmd === 'H') {
      x = num();
      pts.push([x, y]);
    } else if (cmd === 'h') {
      x += num();
      pts.push([x, y]);
    } else if (cmd === 'V') {
      y = num();
      pts.push([x, y]);
    } else if (cmd === 'v') {
      y += num();
      pts.push([x, y]);
    } else if (cmd === 'C') {
      const x1 = num();
      const y1 = num();
      const x2 = num();
      const y2 = num();
      const x3 = num();
      const y3 = num();
      const x0 = x;
      const y0 = y;
      for (const t of [0.25, 0.5, 0.75, 1]) {
        const u = 1 - t;
        pts.push([
          u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
          u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3,
        ]);
      }
      x = x3;
      y = y3;
    } else if (cmd === 'c') {
      const x1 = x + num();
      const y1 = y + num();
      const x2 = x + num();
      const y2 = y + num();
      const x3 = x + num();
      const y3 = y + num();
      const x0 = x;
      const y0 = y;
      for (const t of [0.25, 0.5, 0.75, 1]) {
        const u = 1 - t;
        pts.push([
          u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
          u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3,
        ]);
      }
      x = x3;
      y = y3;
    } else if (cmd === 'S' || cmd === 'Q') {
      const x1 = num();
      const y1 = num();
      const x2 = num();
      const y2 = num();
      pts.push([(x + x1 + x2) / 3, (y + y1 + y2) / 3], [x2, y2]);
      x = x2;
      y = y2;
    } else if (cmd === 's' || cmd === 'q') {
      const x1 = x + num();
      const y1 = y + num();
      const x2 = x + num();
      const y2 = y + num();
      pts.push([(x + x1 + x2) / 3, (y + y1 + y2) / 3], [x2, y2]);
      x = x2;
      y = y2;
    } else if (cmd === 'Z' || cmd === 'z') {
      break;
    } else {
      i++;
    }
  }
  const [sx, sy] = pts[0] || [0, 0];
  const [ex, ey] = pts[pts.length - 1] || [0, 0];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [px, py] of pts) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  return { sx, sy, ex, ey, dx: ex - sx, dy: ey - sy, w: maxX - minX, h: maxY - minY, minX, maxX, minY, maxY };
}

// Verified exact overrides for irregular stroke-hook variants (e.g. 戉 inside 越).
const EXACT_RADICAL_STROKES = Object.freeze({
  27: Object.freeze({
    越: [7, 8],
    歳: [4, 5],
    蔑: [8, 9],
  }),
  44: Object.freeze({
    尹: [0, 1, 2, 3],
    君: [0, 1, 2, 3],
    郡: [0, 1, 2, 3],
    群: [0, 1, 2, 3],
  }),
});

function findGanStrokes(metrics) {
  const candidates = [];
  const noHook = (s) => s.maxY - Math.max(s.sy, s.ey) < 8;
  for (let i = 0; i < metrics.length - 1; i++) {
    const a = metrics[i];
    const b = metrics[i + 1];
    // Pattern 1: horizontal top bar then left-sweeping diagonal (standard 厂)
    const isHorizA = a.dx > 16 && a.h < Math.max(14, a.dx * 0.42) && Math.abs(a.dy) < Math.max(12, a.dx * 0.35) && noHook(a);
    const isSweepB = b.dy > 20 && b.dx < 3 && b.sx - b.ex >= 2 && b.h > 20;
    const joinAB = Math.hypot(b.sx - a.sx, b.sy - a.sy);
    if (
      isHorizA &&
      isSweepB &&
      (joinAB < 15 || (b.sx >= a.minX - 6 && b.sx <= a.minX + a.w * 0.38 && Math.abs(b.sy - a.sy) < 12))
    ) {
      candidates.push({ idx: [i, i + 1], score: a.dx + b.dy - joinAB * 1.5 + 10 });
    }
    // Pattern 2: left-sweeping diagonal then horizontal bar (戊/戌/咸/威/感/蔵)
    const isSweepA = a.dy > 20 && a.dx < 3 && a.sx - a.ex >= 2 && a.h > 20;
    const isHorizB = b.dx > 16 && b.h < Math.max(14, b.dx * 0.42) && Math.abs(b.dy) < Math.max(12, b.dx * 0.35) && noHook(b);
    const joinBA = Math.hypot(a.sx - b.sx, a.sy - b.sy);
    if (isSweepA && isHorizB && joinBA < 15) {
      candidates.push({ idx: [i, i + 1], score: b.dx + a.dy - joinBA * 1.5 + 10 });
    }
    // Pattern 3: right-to-left slanted top then left-sweeping diagonal (后/盾/循/逓/栃)
    const isSlantTopA = a.dx < -18 && a.dy > 6 && a.dy < 28 && Math.abs(a.dx) > a.dy;
    const joinEndStart = Math.hypot(b.sx - a.ex, b.sy - a.ey);
    if (isSlantTopA && isSweepB && joinEndStart < 14) {
      candidates.push({ idx: [i, i + 1], score: Math.abs(a.dx) + b.dy - joinEndStart * 1.5 });
    }
  }
  candidates.sort((x, y) => y.score - x.score);
  return candidates[0]?.idx || [];
}

function findMadareStrokes(metrics) {
  const gan = findGanStrokes(metrics);
  if (gan.length !== 2) return [];
  const [g0, g1] = gan;
  if (g0 > 0) {
    const dot = metrics[g0 - 1];
    const h = metrics[g0];
    const above = dot.minY < h.minY + 4 && dot.maxY <= h.maxY + 8;
    const overHoriz = dot.sx >= h.minX - 6 && dot.sx <= h.maxX + 6;
    const shortDot = dot.w < 22 && dot.h < 28 && dot.dy > 2;
    if (above && overHoriz && shortDot) return [g0 - 1, g0, g1];
  }
  return gan;
}

function findShikabaneStrokes(metrics) {
  for (let i = 0; i < metrics.length - 2; i++) {
    const a = metrics[i];
    const b = metrics[i + 1];
    const c = metrics[i + 2];
    const isBoxTop = a.w > 18 && a.h > 8 && a.dx > 12 && a.dy > 5 && a.maxX > a.sx + 16;
    const isHorizB = b.dx > 14 && Math.abs(b.dy) < 12 && Math.abs(b.sy - a.ey) < 12;
    const isSweepC = c.dy > 20 && c.dx <= 4 && c.sx <= a.sx + 14 && Math.abs(c.sy - a.sy) < 16;
    if (isBoxTop && isHorizB && isSweepC) return [i, i + 1, i + 2];
  }
  return [];
}

const STROKE_CACHE = new WeakMap();
function metricsForPaths(paths) {
  let cached = STROKE_CACHE.get(paths);
  if (!cached) {
    cached = paths.map(samplePathMetrics);
    STROKE_CACHE.set(paths, cached);
  }
  return cached;
}

/**
 * Identify 0-based KanjiVG stroke indices belonging to `rad` inside `kanjiChar`.
 * Returns an empty array when boundaries cannot be verified honestly.
 */
export function radicalStrokeIndices(kanjiChar, paths, rad, { isClassical = false, standsLeft = null, atFoot = false } = {}) {
  if (!Array.isArray(paths) || !paths.length || !rad) return [];
  const num = Number(rad.number);
  const override = EXACT_RADICAL_STROKES[num]?.[kanjiChar];
  if (override && override.every((idx) => idx >= 0 && idx < paths.length)) return override;
  const metrics = metricsForPaths(paths);
  if (num === 27) return findGanStrokes(metrics);
  if (num === 53) return findMadareStrokes(metrics);
  if (num === 44) return findShikabaneStrokes(metrics);

  // Positional verification for all other radicals on classical members.
  if (!isClassical) return [];
  const n = metrics.length;
  const k = Number(rad.strokes) || 0;
  if (k <= 0 || k >= n) return [];

  // Bottom form override (e.g. 灬 along bottom)
  if (atFoot && rad.foot?.form === '灬' && n > 4) {
    const tail = metrics.slice(n - 4);
    if (tail.every((s) => s.minY > 62)) return [n - 4, n - 3, n - 2, n - 1];
  }

  // Enclosures with known stroke splits
  if (num === 31 && n >= 4) return [0, 1, n - 1]; // 囗
  if ((num === 22 || num === 23) && n >= 3) return [0, n - 1]; // 匚 / 匸
  if (num === 169 && n > 8) return [0, 1, 2, 3, 4, 5, 6, 7]; // 門
  if ((num === 13 || num === 20) && n > 2) return [0, 1]; // 冂 / 勹

  // Hanging radicals
  if (num === 104 && n > 5) return [0, 1, 2, 3, 4]; // 疒
  if (num === 63 && n > 4) return [0, 1, 2, 3]; // 戸

  // Bottom-left wraps (辶 / 廴 written last in KanjiVG)
  if ((num === 162 || num === 54) && n > 3) {
    const tail = metrics.slice(n - 3);
    if (tail[2].dx > 35 && tail[2].maxY > 75) return [n - 3, n - 2, n - 1];
  }

  // Left-side radicals (へん)
  if (rad.posEn === 'left' || standsLeft === true) {
    const head = metrics.slice(0, k);
    if (head.every((s) => s.maxX < 62)) return Array.from({ length: k }, (_, i) => i);
  }

  // Top crowns (かんむり)
  if (rad.posEn === 'top') {
    const head = metrics.slice(0, k);
    if (head.every((s) => s.maxY < 58)) return Array.from({ length: k }, (_, i) => i);
  }

  // Right-side radicals (つくり)
  if (rad.posEn === 'right') {
    const tail = metrics.slice(n - k);
    if (tail.every((s) => s.minX > 38)) return Array.from({ length: k }, (_, i) => n - k + i);
  }

  // Bottom radicals (あし)
  if (rad.posEn === 'bottom') {
    const tail = metrics.slice(n - k);
    if (tail.every((s) => s.minY > 44)) return Array.from({ length: k }, (_, i) => n - k + i);
  }

  return [];
}

/* ============================================================================
 * 4. Structural Member Grouping (Fixes the Flat Dump)
 * ============================================================================ */

const VISUAL_COUSIN_PARTS = Object.freeze({
  27: [{
    part: '广',
    cousinNumber: 53,
    titleEn: 'Visual Cousins (广 まだれ)',
    titleJa: '似た形の部首（广 まだれ）',
    noteEn: 'Written with a top dot (广 madare · shelter/roof) — separated from true 厂.',
    noteJa: '上に点のある「まだれ（广・建物）」の漢字。本来の「厂」とは別部首。',
  }],
  53: [{
    part: '疒',
    cousinNumber: 104,
    titleEn: 'Visual Cousins (疒 やまいだれ)',
    titleJa: '似た形の部首（疒 やまいだれ）',
    noteEn: 'Carries two extra left strokes (疒 yamaidare · illness).',
    noteJa: '左に二画加わる「やまいだれ（疒）」の漢字。',
  }],
  75: [{
    part: '禾',
    cousinNumber: 115,
    titleEn: 'Visual Cousins (禾 のぎへん)',
    titleJa: '似た形の部首（禾 のぎへん）',
    noteEn: 'Adds a top slanted stroke (禾 nogihen · grain).',
    noteJa: '上に左払いが加わる「のぎへん（禾）」の漢字。',
  }],
  40: [{
    part: '穴',
    cousinNumber: 116,
    titleEn: 'Visual Cousins (穴 あなかんむり)',
    titleJa: '似た形の部首（穴 あなかんむり）',
    noteEn: 'Adds 八 beneath the roof (穴 anakanmuri · cave).',
    noteJa: '屋根の下に「八」が入る「あなかんむり（穴）」の漢字。',
  }],
});

const SUBFAMILY_SEEDS = Object.freeze({
  27: [{
    part: '反',
    titleEn: 'Shared Sub-Family (反)',
    titleJa: '共通の部品グループ（反）',
    noteEn: 'Built on 反 (turn/oppose, reading ハン/ヘン) — one phonetic-structural cluster.',
    noteJa: '「反（ハン・ヘン）」を共有する音符・構造グループ。',
  }],
  44: [
    {
      part: '尺',
      titleEn: 'Shared Sub-Family (尺)',
      titleJa: '共通の部品グループ（尺）',
      noteEn: 'Built on 尺 (measure, simplified form of 睪/尺 in shinjitai).',
      noteJa: '「尺」を含むまとまり。',
    },
    {
      part: '辟',
      titleEn: 'Shared Sub-Family (辟)',
      titleJa: '共通の部品グループ（辟）',
      noteEn: 'Built on 辟 (reading ヘキ/ヒ) — wall, evade, sphere, habit.',
      noteJa: '「辟（ヘキ・ヒ）」を音符にもつグループ。',
    },
  ],
  53: [{
    part: '麻',
    titleEn: 'Shared Sub-Family (麻)',
    titleJa: '共通の部品グループ（麻）',
    noteEn: 'Built on 麻 (hemp, reading マ) — chafe, grind, demon.',
    noteJa: '「麻（マ）」を共有する音符グループ。',
  }],
});

/**
 * Partition classical and non-classical members of a radical into labeled,
 * collapsible clusters with zero overlap and zero dropped characters.
 */
export function groupRadicalMembers({
  rad,
  chars,
  everyday,
  rest,
  inside,
  left,
  foot,
  elsewhere,
  kanjiMap = {},
  classicalMap = null,
}) {
  const clusters = [];
  const hasPosSplit = Boolean(rad.base && left.length && elsewhere.length);

  if (hasPosSplit) {
    clusters.push({
      id: 'radical-everyday',
      kind: 'true',
      titleJa: `${rad.name}（左がわ）`,
      titleEn: `${rad.name} · on the left`,
      chars: left,
      defaultOpen: true,
    });
    if (foot.length) {
      clusters.push({
        id: 'radical-foot',
        kind: 'true',
        titleJa: `${rad.foot.name}（下）`,
        titleEn: `${rad.foot.form} ${rad.foot.name} · along the bottom`,
        chars: foot,
        defaultOpen: true,
      });
    }
    clusters.push({
      id: 'radical-elsewhere',
      kind: 'true',
      titleJa: `${rad.base}（ほかの場所）`,
      titleEn: `${rad.base} · anywhere else`,
      chars: elsewhere,
      defaultOpen: true,
    });
    if (rest.length) {
      clusters.push({
        id: 'radical-rest',
        kind: 'rest',
        titleJa: `ほかの${rad.name}の漢字`,
        titleEn: 'Less common',
        chars: rest,
        defaultOpen: true,
      });
    }
  } else {
    // Combine everyday + rest into one clean True Radical cluster when there is no
    // left/plain positional split (eliminates orphaned 1-card "Less common" rows).
    const trueMembers = [...everyday, ...rest];
    if (trueMembers.length) {
      clusters.push({
        id: 'radical-everyday',
        kind: 'true',
        titleJa: `本来の部首（${rad.name}）`,
        titleEn: `True Radical (${rad.name})`,
        chars: trueMembers,
        defaultOpen: true,
      });
    }
  }

  // Decompose "inside other kanji" into Visual Cousins, Shared Sub-Family, and Nested Component.
  const remaining = [...inside];
  const take = (pred) => {
    const picked = [];
    for (let i = remaining.length - 1; i >= 0; i--) {
      if (pred(remaining[i])) {
        picked.push(remaining[i]);
        remaining.splice(i, 1);
      }
    }
    picked.reverse();
    return picked;
  };

  // 1. Visual Cousins (explicitly separated first so 广 never leaks into 厂 groups)
  const cousinRules = VISUAL_COUSIN_PARTS[Number(rad.number)] || [];
  const cousinClusters = [];
  for (const rule of cousinRules) {
    const hits = take((c) => {
      const parts = kanjiMap[c]?.parts || [];
      const classical = classicalMap?.get?.(c) ?? kanjiMap[c]?.rad;
      return c === rule.part || parts.includes(rule.part) || classical === rule.cousinNumber;
    });
    if (hits.length) {
      cousinClusters.push({
        id: `radical-cousins-${rule.cousinNumber}`,
        kind: 'cousins',
        cousinNumber: rule.cousinNumber,
        cousinGlyph: rule.part,
        titleJa: rule.titleJa,
        titleEn: rule.titleEn,
        noteJa: rule.noteJa,
        noteEn: rule.noteEn,
        chars: hits,
        defaultOpen: true,
      });
    }
  }

  // 2. Shared Sub-Families (e.g. 反 for 厂)
  const subfamilyClusters = [];
  const seeds = SUBFAMILY_SEEDS[Number(rad.number)] || [];
  for (const seed of seeds) {
    const hits = take((c) => c === seed.part || (kanjiMap[c]?.parts || []).includes(seed.part));
    if (hits.length) {
      subfamilyClusters.push({
        id: `radical-subfamily-${seed.part}`,
        kind: 'subfamily',
        subfamilyPart: seed.part,
        titleJa: seed.titleJa,
        titleEn: seed.titleEn,
        noteJa: seed.noteJa,
        noteEn: seed.noteEn,
        chars: hits,
        defaultOpen: true,
      });
    }
  }

  // 3. Nested Component (all remaining kanji containing the radical inside/under another part)
  if (remaining.length) {
    const hasStructuralSplits = cousinClusters.length > 0 || subfamilyClusters.length > 0;
    clusters.push({
      id: 'radical-inside',
      kind: 'nested',
      titleJa: hasStructuralSplits ? '部品として含む漢字' : `${rad.glyph}が中にある漢字`,
      titleEn: hasStructuralSplits ? 'Nested Component' : `${rad.glyph} inside other kanji`,
      noteJa: hasStructuralSplits ? `別の部首に分類されるが、内側の部品や外枠として「${rad.glyph}」をもつ漢字。` : '',
      noteEn: hasStructuralSplits ? `Filed under another dictionary radical — ${rad.glyph} appears inside, beneath, or framing another core part.` : '',
      chars: remaining,
      defaultOpen: true,
    });
  }

  // Place Shared Sub-Family right after Nested Component, and Visual Cousins last.
  clusters.push(...subfamilyClusters, ...cousinClusters);
  return clusters;
}

/* ============================================================================
 * 5. Curated & Fallback Semantic Anatomy Equations (Progressive Disclosure)
 * ============================================================================ */

const CURATED_EQUATIONS = Object.freeze({
  // --- 厂 True Radical (Kangxi #27) ---
  原: { en: '厂 cliff + 泉 spring → origin / meadow', ja: '厂 崖 ＋ 泉 いずみ → みなもと・原' },
  厚: { en: '厂 cliff + 日・子 rich → thick / generous', ja: '厂 崖 ＋ 日・子 → 厚い・手厚い' },
  厳: { en: 'ツ cries + 厂 cliff + 敢 dare → stern / strict', ja: 'ツ ＋ 厂 崖 ＋ 敢 → きびしい・厳か' },
  厘: { en: '厂 cliff + 里 measure → rin (1/1000 unit)', ja: '厂 崖 ＋ 里 単位 → 厘' },
  厄: { en: '厂 cliff + 卩 kneeling person → misfortune', ja: '厂 崖 ＋ 卩 ひざまずく人 → 厄・わざわい' },
  厓: { en: '厂 cliff + 圭 piled earth → steep precipice', ja: '厂 崖 ＋ 圭 積み土 → がけ' },

  // --- 厂 Shared Sub-Family (反) ---
  反: { en: '厂 cliff + 又 hand → turn back / oppose', ja: '厂 崖 ＋ 又 手 → そる・反対' },
  坂: { en: '土 earth + 反 slope/turn → hillside slope', ja: '土 ＋ 反（ハン） → さか' },
  板: { en: '木 wood + 反 flat/broad → wooden board', ja: '木 ＋ 反（ハン） → いた' },
  返: { en: '辶 road + 反 turn back → return / reply', ja: '辶 道 ＋ 反 かえる → かえす' },
  飯: { en: '飠 food + 反 (phonetic) → cooked rice / meal', ja: '飠 食 ＋ 反（ハン） → めし' },
  販: { en: '貝 money + 反 (phonetic) → sell / trade', ja: '貝 お金 ＋ 反（ハン） → うる・販売' },
  仮: { en: '亻 person + 反 substitute → temporary', ja: '亻 人 ＋ 反（カ） → かり' },
  版: { en: '片 wood slip + 反 (phonetic) → printing plate', ja: '片 木片 ＋ 反（ハン） → はん・出版' },
  阪: { en: '阝 mound + 反 slope → hillside / Osaka', ja: '阝 丘 ＋ 反（ハン） → さか' },

  // --- 厂 Nested Component ---
  岸: { en: '山 mountain + 厂 cliff + 干 bank → shore', ja: '山 ＋ 厂 崖 ＋ 干 → きし' },
  炭: { en: '山 mountain + 灰 ash (厂+火) → charcoal', ja: '山 ＋ 灰（厂＋火） → すみ' },
  灰: { en: '厂 hand/cliff + 火 fire → ashes', ja: '厂 ＋ 火 → はい' },
  圧: { en: '厂 cliff + 土 earth → press down / pressure', ja: '厂 崖 ＋ 土 → おさえる・圧' },
  産: { en: '立・厂 cliff + 生 birth → produce / bear', ja: '立・厂 ＋ 生 うむ → うむ・産' },
  危: { en: '⺈ person atop + 厂 cliff + 卩 kneel → danger', ja: '⺈ 人 ＋ 厂 崖 ＋ 卩 → あぶない' },
  后: { en: '厂 canopy + 口 decree → empress / after', ja: '厂 覆い ＋ 口 → きさき・のち' },
  励: { en: '厂・万 grindstone + 力 strength → encourage', ja: '厂・万 砥石 ＋ 力 → はげむ' },
  歴: { en: '厂 cliff + 林・止 stepping through → history', ja: '厂 ＋ 林・止 歩む → へる・歴史' },
  暦: { en: '厂 cliff + 林 + 日 sun/days → calendar', ja: '厂 ＋ 林 ＋ 日 → こよみ' },
  崖: { en: '山 mountain + 厓 (厂+圭) → sheer cliff', ja: '山 ＋ 厓（厂＋圭） → がけ' },
  涯: { en: '氵 water + 厓 (厂+圭) → water’s edge / limit', ja: '氵 水 ＋ 厓（厂＋圭） → はて・生涯' },
  源: { en: '氵 water + 原 spring under cliff → source', ja: '氵 水 ＋ 原 みなもと → みなもと' },
  盾: { en: '厂 frame + 十 + 目 eye → shield', ja: '厂 枠 ＋ 十 ＋ 目 → たて' },
  循: { en: '彳 step + 盾 follow along → circulate', ja: '彳 行く ＋ 盾 → めぐる・循環' },
  備: { en: '亻 person + 艹・厂・用 quiver → equip / prepare', ja: '亻 人 ＋ 艹・厂・用 → そなえる' },
  栃: { en: '木 tree + 厂・万 → horse chestnut', ja: '木 ＋ 厂・万 → とち' },
  逓: { en: '辶 road + 乕 (厂) pass along → relay', ja: '辶 道 ＋ 厂の系統 → つぎつぎ送る' },
  唇: { en: '辰 (厂) quiver + 口 mouth → lips', ja: '辰（厂） ＋ 口 → くちびる' },
  娠: { en: '女 woman + 辰 (厂) stir → pregnant', ja: '女 ＋ 辰（厂） → みごもる' },
  振: { en: '扌 hand + 辰 (厂) shake → wave / swing', ja: '扌 手 ＋ 辰（厂） → ふる' },
  辱: { en: '辰 (厂) hoe + 寸 hand → disgrace', ja: '辰（厂） ＋ 寸 手 → はずかしめる' },
  農: { en: '曲 field + 辰 (厂) plow → agriculture', ja: '曲 ＋ 辰（厂） 農具 → 農業' },
  震: { en: '雨 rain + 辰 (厂) thunder → quake / shake', ja: '雨 ＋ 辰（厂） ふるう → ふるえる' },
  感: { en: '咸 (厂+戈+口) all + 心 heart → feel / emotion', ja: '咸（厂＋戈） ＋ 心 → かんじる' },
  憾: { en: '忄 heart + 感 feel deeply → regret', ja: '忄 心 ＋ 感 → うらむ・遺憾' },
  減: { en: '氵 water + 咸 (厂+戈) → diminish / lessen', ja: '氵 水 ＋ 咸（厂＋戈） → へる' },
  滅: { en: '氵 water + 戌 (厂+戈) + 火 → extinguish', ja: '氵 水 ＋ 戌（厂＋戈）＋火 → ほろびる' },
  威: { en: '戌 (厂+戈) halberd + 女 → authority / awe', ja: '戌（厂＋戈） ＋ 女 → おどす・威厳' },
  戚: { en: '戊 (厂+戈) axe + 尗 → kin / grieve', ja: '戊（厂＋戈） ＋ 尗 → 親戚・いたむ' },
  茂: { en: '艹 grass + 戊 (厂+戈) lush → overgrown', ja: '艹 草 ＋ 戊（厂＋戈） → しげる' },
  蔑: { en: '艹・罒 eye + 戌 (厂+戈) → scorn / slight', ja: '艹・罒 目 ＋ 戌（厂＋戈） → さげすむ' },
  蔵: { en: '艹 grass + 厂・戈 + 臣 → storehouse / hide', ja: '艹 ＋ 厂・戈 ＋ 臣 → くら・おさめる' },
  歳: { en: '止 step + 戌 (厂+戈) harvest → year / age', ja: '止 ＋ 戌（厂＋戈） → とし・さい' },
  越: { en: '走 run + 戉 (厂+戈) → cross over / surpass', ja: '走 走る ＋ 戉（厂＋戈） → こえる' },
  幾: { en: '幺 threads + 戍 (厂+戈) guard → how many', ja: '幺 糸 ＋ 戍（厂＋戈） → いく・きざし' },
  機: { en: '木 wood + 幾 (厂+戈) loom → mechanism', ja: '木 ＋ 幾（厂＋戈） → はた・機械' },

  // --- 广 (まだれ · Visual Cousins on 厂, True/Inside on 广) ---
  店: { en: '广 roof + 占 stand/occupy → shop / store', ja: '广 建物 ＋ 占 → みせ' },
  広: { en: '广 roof + 厶 open hall → wide / broad', ja: '广 建物 ＋ 厶 → ひろい' },
  度: { en: '广 roof + 廿・又 hand span → degree / measure', ja: '广 建物 ＋ 廿・又 → たび・度' },
  庫: { en: '广 roof + 車 cart → storehouse / warehouse', ja: '广 建物 ＋ 車 → くら' },
  庭: { en: '广 roof + 廷 court → courtyard / garden', ja: '广 建物 ＋ 廷 → にわ' },
  座: { en: '广 roof + 坐 sit on earth → seat / sit', ja: '广 建物 ＋ 坐 すわる → すわる・座' },
  席: { en: '广 roof + 廿 + 巾 mat → seat / place', ja: '广 建物 ＋ 巾 布 → せき' },
  床: { en: '广 roof + 木 wood → floor / bed', ja: '广 建物 ＋ 木 → ゆか・とこ' },
  底: { en: '广 roof + 氐 low base → bottom', ja: '广 建物 ＋ 氐 ひくい → そこ' },
  府: { en: '广 roof + 付 entrust → government office', ja: '广 建物 ＋ 付 → 役所・府' },
  庁: { en: '广 roof + 丁 nail/hall → public agency', ja: '广 建物 ＋ 丁 → 役所・庁' },
  序: { en: '广 roof + 予 east-west wing → order / preface', ja: '广 建物 ＋ 予 → ついで・序' },
  応: { en: '广 roof + 心 heart → respond / apply', ja: '广 ＋ 心 → こたえる・応' },
  拡: { en: '扌 hand + 広 wide → expand / broaden', ja: '扌 手 ＋ 広 ひろい → ひろげる' },
  康: { en: '广 roof + 隶・水 husk grain → ease / health', ja: '广 ＋ 隶・水 → やすらか・健康' },
  廃: { en: '广 roof + 発 collapsed → abolish / ruin', ja: '广 建物 ＋ 発 → すたれる・廃' },
  廊: { en: '广 roof + 郎 corridor → hallway / gallery', ja: '广 建物 ＋ 郎 → ろうか' },
  廉: { en: '广 roof + 兼 trim corner → modest / bargain', ja: '广 建物 ＋ 兼 → いさぎよい・廉価' },
  庶: { en: '广 roof + 廿 + 灬 hearth → common people', ja: '广 建物 ＋ 灬 火 → もろもろ・庶民' },
  庸: { en: '广 roof + 彑・用 ordinary → commonplace', ja: '广 ＋ 彑・用 → つね・平凡' },
  唐: { en: '广 roof + 彑 + 口 → Tang / sudden', ja: '广 ＋ 彑 ＋ 口 → から・唐' },
  渡: { en: '氵 water + 度 cross measure → ford / hand over', ja: '氵 水 ＋ 度 → わたる' },
  粧: { en: '米 rice powder + 庄 (广+土) → cosmetics', ja: '米 粉 ＋ 庄（广＋土） → よそおう' },
  腐: { en: '府 (广+付) store + 肉 meat → decay / tofu', ja: '府（广＋付） ＋ 肉 → くさる' },
  鉱: { en: '金 metal + 広 raw ore → mineral / ore', ja: '金 ＋ 広（コウ） → あらがね・鉱石' },
  遮: { en: '辶 road + 庶 (广) screen → block / intercept', ja: '辶 道 ＋ 庶（广） → さえぎる' },
  慶: { en: '广・鹿 deer hide + 心 + 夂 → celebrate', ja: '广・心 ＋ 夂 → よろこぶ・慶び' },
  鹿: { en: '广 antlers + 比 legs → deer', ja: '广 つの ＋ 比 脚 → しか' },
  麻: { en: '广 shed + 林 dried fibers → hemp / numb', ja: '广 小屋 ＋ 林 繊維 → あさ' },
  摩: { en: '麻 (广+林) + 手 hand → rub / chafe', ja: '麻（广＋林） ＋ 手 → こする' },
  磨: { en: '麻 (广+林) + 石 stone → polish / grind', ja: '麻（广＋林） ＋ 石 → みがく' },
  魔: { en: '麻 (マ) + 鬼 spirit → demon / magic', ja: '麻（マ） ＋ 鬼 → まもの' },
  糖: { en: '米 grain + 唐 (トウ) → sugar', ja: '米 ＋ 唐（トウ） → 砂糖' },
  薦: { en: '艹 grass + 广・鹿 + 灬 → recommend', ja: '艹 草 ＋ 广・鹿 → すすめる' },
  麓: { en: '林 woods + 鹿 (广) → foot of a mountain', ja: '林 ＋ 鹿（ロク） → ふもと' },
  麗: { en: '丽 pair + 鹿 (广) graceful → lovely', ja: '丽 ＋ 鹿 → うるわしい' },
  廛: { en: '广 roof + 里・土 dwelling → residence / shop', ja: '广 建物 ＋ 里・土 → いえ・みせ' },
  庄: { en: '广 roof + 土 land → manor / village estate', ja: '广 建物 ＋ 土 → しょう・屋敷' },
  庇: { en: '广 roof + 比 cover → eaves / shield / shelter', ja: '广 建物 ＋ 比 覆う → ひさし・かばう' },

  // --- 尸 (しかばね) ---
  屎: { en: '尸 body + 米 rice/grain → excrement', ja: '尸 体 ＋ 米 → くそ' },
  尺: { en: '尸 body/hand + 八 span → shaku (foot measure)', ja: '尸 手・体 ＋ 八 広げ → しゃく' },
  尻: { en: '尸 body + 九 curve → buttocks / rear', ja: '尸 体 ＋ 九 → しり' },
  尼: { en: '尸 person + 匕 close behind → Buddhist nun', ja: '尸 人 ＋ 匕 寄り添う → あま' },
  尽: { en: '尺 (尸) + 冫 last drops → exhaust / use up', ja: '尺（尸） ＋ 冫 → つくす' },
  尾: { en: '尸 body + 毛 hair → tail', ja: '尸 体 ＋ 毛 → お' },
  尿: { en: '尸 body + 水 water → urine', ja: '尸 体 ＋ 水 → にょう' },
  局: { en: '尸 body/room + 句 partition → bureau / office', ja: '尸 部屋 ＋ 句 → きょく・つぼね' },
  居: { en: '尸 sit + 古 settle → reside / be', ja: '尸 座る ＋ 古 → いる・住まい' },
  屈: { en: '尸 body + 出 bend → bend / yield', ja: '尸 体 ＋ 出 → かがむ・屈する' },
  届: { en: '尸 body + 由 reach → deliver / reach', ja: '尸 ＋ 由 → とどく' },
  屋: { en: '尸 shelter + 至 arrive → roof / house / shop', ja: '尸 覆い ＋ 至 至る → やね・屋' },
  屏: { en: '尸 screen + 并 stand → folding screen / wall', ja: '尸 覆い ＋ 并 → かこい・屏風' },
  屑: { en: '尸 body + 肖 small bits → scraps / crumbs', ja: '尸 ＋ 肖 小さい → くず' },
  展: { en: '尸 body + 廾 unfold cloth → unfold / exhibit', ja: '尸 ＋ 廾 広げる → ひろげる・展' },
  属: { en: '尸 tail/follow + 禹 attach → belong to', ja: '尸 連なる ＋ 禹 → ぞくする' },
  層: { en: '尸 house + 曽 stacked → layer / stratum', ja: '尸 建物 ＋ 曽 重なる → そう' },
  履: { en: '尸 foot + 復 step repeatedly → wear shoes / carry out', ja: '尸 ＋ 復 踏む → はく・履行' },
  尹: { en: '尸/彑 hand + 丿 staff → official / governor', ja: '手 ＋ 杖 → おさ・長官' },
  君: { en: '尹 (尸) hand+staff + 口 decree → ruler / you', ja: '尹（尸） ＋ 口 → きみ' },
  郡: { en: '君 (クン) + 阝 village → county / district', ja: '君（クン） ＋ 阝 村 → ぐん' },
  群: { en: '君 (グン) + 羊 sheep → flock / group', ja: '君（グン） ＋ 羊 → むれ' },
  択: { en: '扌 hand + 尺 (タク) pick → select / choose', ja: '扌 手 ＋ 尺（タク） → えらぶ' },
  沢: { en: '氵 water + 尺 (タク) wetland → marsh / plenty', ja: '氵 水 ＋ 尺（タク） → さわ' },
  訳: { en: '言 speech + 尺 (ヤク) untangle → translate / reason', ja: '言 言葉 ＋ 尺（ヤク） → わけ・訳す' },
  釈: { en: '釆 sort + 尺 (シャク) loosen → explain / release', ja: '釆 分ける ＋ 尺（シャク） → とく' },
  駅: { en: '馬 horse + 尺 (エキ) relay → station', ja: '馬 ＋ 尺（エキ） → えき' },
  昼: { en: '尺 (尸) marker + 旦 sunrise → daytime / noon', ja: '尺（尸） ＋ 旦 夜明け → ひる' },
  刷: { en: '尸 + 巾 wipe + 刂 knife → print / brush', ja: '尸 ＋ 巾 ＋ 刂 → する・印刷' },
  泥: { en: '氵 water + 尼 (尸) cling → mud', ja: '氵 水 ＋ 尼（デイ） → どろ' },
  堀: { en: '土 earth + 屈 (尸) dig → moat / ditch', ja: '土 ＋ 屈（クツ） → ほり' },
  掘: { en: '扌 hand + 屈 (尸) bend/dig → excavate / dig', ja: '扌 手 ＋ 屈（クツ） → ほる' },
  窟: { en: '穴 cave + 屈 (尸) hollow → cavern', ja: '穴 ＋ 屈（クツ） → いわや' },
  据: { en: '扌 hand + 居 (尸) seat → set in place', ja: '扌 手 ＋ 居（キョ） → すえる' },
  裾: { en: '衤 clothes + 居 (尸) sit → hem / skirt', ja: '衤 衣 ＋ 居（キョ） → すそ' },
  塀: { en: '土 earth + 屏 (尸) screen → fence / wall', ja: '土 ＋ 屏（ヘイ） → へい' },
  握: { en: '扌 hand + 屋 (尸) hold tight → grasp / grip', ja: '扌 手 ＋ 屋（アク） → にぎる' },
  遅: { en: '辶 road + 犀/尸 slow → late / slow', ja: '辶 道 ＋ 尸・羊 → おそい' },
  殿: { en: '尸 hall + 共 + 殳 strike → palace / lord', ja: '尸 建物 ＋ 共 ＋ 殳 → との・殿' },
  尉: { en: '尸 + 示 + 寸 hand press → military officer', ja: '尸 ＋ 示 ＋ 寸 → い・役職' },
  慰: { en: '尉 (尸) soothe + 心 heart → console', ja: '尉（尸） ＋ 心 → なぐさめる' },
  漏: { en: '氵 water + 尸 roof + 雨 rain → leak', ja: '氵 水 ＋ 尸 屋根 ＋ 雨 → もれる' },
  嘱: { en: '口 mouth + 属 (尸) attach → entrust', ja: '口 ＋ 属（ショク） → たのむ' },
  壁: { en: '辟 (尸) partition + 土 earth → wall', ja: '辟（ヘキ） ＋ 土 → かべ' },
  避: { en: '辶 road + 辟 (尸) turn aside → avoid / evade', ja: '辶 道 ＋ 辟（ヒ） → さける' },
  璧: { en: '辟 (尸) ring + 玉 jade → jade disc / perfection', ja: '辟（ヘキ） ＋ 玉 → たま・完璧' },
  癖: { en: '疒 illness + 辟 (尸) slant → habit / quirk', ja: '疒 病 ＋ 辟（ヘキ） → くせ' },
});

/**
 * Return a concise 1-line semantic anatomy equation for kanji `c`.
 * Uses curated equations where available, with a non-redundant fallback for all other kanji.
 */
export function kanjiSemanticEquation(c, rad, { kanjiMap, mainPartsFn, partGlossFn, shortMeaningFn, lang = 'en' } = {}) {
  const curated = CURATED_EQUATIONS[c];
  if (curated) {
    return {
      text: lang === 'ja' ? curated.ja : curated.en,
      curated: true,
    };
  }
  const record = kanjiMap?.[c];
  const rawParts = (typeof mainPartsFn === 'function' ? mainPartsFn(c) : record?.parts) || [];
  const chosen = [];
  const seen = new Set([c]);
  for (const part of rawParts) {
    if (!part || seen.has(part)) continue;
    seen.add(part);
    chosen.push(part);
    if (chosen.length >= 3) break;
  }
  const result = typeof shortMeaningFn === 'function' ? shortMeaningFn(c, record) : String(record?.m || '').toLowerCase();
  if (!chosen.length) {
    if (!result) return null;
    return {
      text: lang === 'ja' ? `${c} → ${result}` : `${c} → ${result}`,
      curated: false,
    };
  }
  const terms = chosen.map((part) => {
    const gloss = typeof partGlossFn === 'function' ? partGlossFn(c, part) : '';
    if (lang === 'ja') return gloss ? `${part}` : part;
    return gloss ? `${part} ${gloss}` : part;
  });
  const joiner = lang === 'ja' ? ' ＋ ' : ' + ';
  return {
    text: result ? `${terms.join(joiner)} → ${result}` : terms.join(joiner),
    curated: false,
  };
}

/* ============================================================================
 * 6. Read-Only Learner Lens Helpers (N5–N3 Core & My Saved Words)
 * ============================================================================ */

const CORE_KANJI_CACHE = new WeakMap();

function coreWordKanjiSet(wordsMap) {
  if (!wordsMap || typeof wordsMap !== 'object') return null;
  let cached = CORE_KANJI_CACHE.get(wordsMap);
  if (cached) return cached;
  cached = new Set();
  for (const rec of Object.values(wordsMap)) {
    if (typeof rec?.jlpt !== 'number' || rec.jlpt < 3) continue;
    const chars = Array.isArray(rec.k) && rec.k.length ? rec.k : [...String(rec.w || '')];
    for (const ch of chars) cached.add(ch);
  }
  CORE_KANJI_CACHE.set(wordsMap, cached);
  return cached;
}

/** True when kanji `c` belongs to modern N5–N3 core (via kmeta JLPT or N5–N3 vocabulary). */
export function isCoreN5ToN3(c, data) {
  const jlpt = data?.kmeta?.[c]?.jlpt;
  if (jlpt === 'N5' || jlpt === 'N4' || jlpt === 'N3') return true;
  const wordSet = coreWordKanjiSet(data?.words);
  return Boolean(wordSet?.has(c));
}

const HAN_CHAR_RE = /\p{Script=Han}/u;

/**
 * Read-only scan of the learner's saved vocabulary (`S.taken` and `S.lists`).
 * Returns `Map<kanji, { words: string[], direct: boolean }>`.
 * Words currently in the navigation trail (`S.stack`) are prioritized first,
 * followed by most recently saved entries.
 */
export function savedWordsByKanji(state) {
  const out = new Map();
  if (!state || typeof state !== 'object') return out;
  const trailWords = new Set();
  if (Array.isArray(state.stack)) {
    for (const frame of state.stack) {
      if (frame?.t === 'word' && typeof frame.id === 'string') trailWords.add(frame.id);
    }
  }
  const rows = [];
  if (Array.isArray(state.taken)) rows.push(...state.taken);
  if (state.lists && typeof state.lists === 'object') {
    for (const list of Object.values(state.lists)) {
      if (Array.isArray(list)) rows.push(...list);
    }
  }
  // Sort: trail words first, then newest timestamp first.
  const ordered = rows
    .filter((row) => row && typeof row.id === 'string' && row.id.length > 0)
    .sort((a, b) => {
      const aTrail = a.t === 'word' && trailWords.has(a.id) ? 1 : 0;
      const bTrail = b.t === 'word' && trailWords.has(b.id) ? 1 : 0;
      if (aTrail !== bTrail) return bTrail - aTrail;
      return (Number(b.ts) || 0) - (Number(a.ts) || 0);
    });

  for (const row of ordered) {
    if (row.t === 'kanji') {
      const ch = row.id;
      if (!HAN_CHAR_RE.test(ch)) continue;
      let bucket = out.get(ch);
      if (!bucket) {
        bucket = { words: [], direct: false };
        out.set(ch, bucket);
      }
      bucket.direct = true;
      continue;
    }
    if (row.t === 'word') {
      const word = row.id;
      const seenInWord = new Set();
      for (const ch of [...word]) {
        if (!HAN_CHAR_RE.test(ch) || seenInWord.has(ch)) continue;
        seenInWord.add(ch);
        let bucket = out.get(ch);
        if (!bucket) {
          bucket = { words: [], direct: false };
          out.set(ch, bucket);
        }
        if (!bucket.words.includes(word)) bucket.words.push(word);
      }
    }
  }
  return out;
}
