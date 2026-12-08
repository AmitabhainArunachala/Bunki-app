# Kanji mastery and build guide

This is the design contract for future work. The inventory below marks the existing evidence and the candidate formats we can add. [Current surfaces](SURFACES.md)

## Let the learner choose the scope and the work

- **From a character.** Open its ordinary Bunki entry, then offer the relevant ways to practice that character in real words, sentence instances or writing. A kanji with only reference data still has a useful entry and shows which tasks have content.
- **From the Wall.** Carry the selected exact character, grade or level, filter population and wall position. For a Kanken selection, offer level practice with the published family names and actual coverage, then a timed simulation when the reviewed item bank can support it. Show whether the scope means newly assigned characters, cumulative official coverage or the visible intersection. Use distinct actions for a Wall drill and an exam-format practice set.
- **From a reading.** Carry the article or transcript version, token occurrence, whole-word identity, exact reading and back anchor. Choosing a character for a side visit must let the learner return to that same word.
- **From Learn, Tests or Review.** Use the same target identity and existing owners. Learn can start a lesson. Tests can open an authored form or a short section. Review can practice already enrolled cards. Each path keeps a return anchor and its own assistance and scoring conditions.

Keep the visible choices focused. A selection such as 音 can offer reading, writing and practice at the first step, then show relevant test families inside that scope. The Wall remains a usable map and broadsheet. Sky remains a way to explore connected characters and words. The writing room wakes its controls from the quiet glyph view.

```mermaid
flowchart LR
    E[Wall, Reader, Finder, Sky, Learn] --> T[Exact character or word and return point]
    T --> X[Explore and inspect]
    T --> P[Pick a practice task or assessment form]
    P --> A[Score the response under its stated conditions]
    A --> M[Show evidence for that skill and scope]
    M --> S[Learner chooses to save or start review]
    S --> R[Eligible review uses the existing grade path]
    M --> E
```

## Exercise inventory

Each entry below is a distinct question or scoring format, with a clear response target. Match official forms by the published level and edition. The short activities are useful on their own and can also feed a composed form. Teaching hints and retries stay visible in the result. See [official formats and examples](ASSESSMENT_AND_REFERENCES.md) for what each exam actually tests.

| Family | Ways to test it | Current foothold and what to develop |
| --- | --- | --- |
| Visual and meaning recognition | **1.** Pick the exact glyph among lookalikes. **2.** Match an unannotated glyph to a meaning. **3.** Pick the meaning of a complete compound. **4.** Retrieve a keyword without visible choices. **5.** Disambiguate an accepted glyph variant for the task. | The authored course checks some meaning choices. The Finder and Wall supply sourced lookup and contrasts. Independent retrieval and variant scoring need an item-specific rubric. |
| Reading of words | **6.** Pick a whole word’s reading. **7.** Type a whole word’s reading. **8.** Read the target in a sentence with the ruby hidden. **9.** Disambiguate a word with multiple readings using its context. **10.** Read a selected jukujikun or ateji as a whole. **11.** Read a rare compound in its genre. **12.** Read a new real word containing a familiar sound component. | The authored course, contextual practice, Wall choice drills, Reading Check, and JLPT forms cover portions. Type and choice are separate outcomes. Curate exact word/reading references and review ambiguous examples. |
| Orthography and lexical use | **13.** Choose the written form matching a supplied reading. **14.** Write that spelling in a sentence from kana. **15.** Choose a homophone with the intended meaning. **16.** Supply the homophone in writing. **17.** Supply the okurigana. **18.** Replace a mistaken kanji in context. **19.** Choose a word that fits a given sentence. **20.** Use the target word correctly in a new written sentence. | JLPT-style choice formats and a source-linked writing path give starting points. Kanken and school-style written response require production, accepted forms, and a scoped scorer or assessor. Retain word sense and actual context. |
| Writing and strokes | **21.** Follow a trace with a model. **22.** Copy a visible glyph on an empty canvas. **23.** Write the glyph unaided from reading and meaning. **24.** Take contextual dictation with verified audio. **25.** Give the stroke count. **26.** Identify the ordinal of a highlighted stroke. **27.** Produce the ordered strokes. **28.** Locate and repair a missing or malformed stroke. | The quiet room and Wall player demonstrate form. The Finder ranks drawn lookup candidates. A production check needs explicit capture of assistance, accepted geometry/variants, scorer version and an uncertain/manual outcome. |
| Components and formation | **29.** Identify the indexing radical. **30.** Name the radical. **31.** Place a visible part in the right position. **32.** Classify the construction of a compound. **33.** Distinguish the documented sound part from the meaning part in a sourced family. | Existing parts inspector, SKIP lookup and attributed family data are good prompts. The first authored family shows how evidence and labels can stay exact. An inferred visual link can support shape practice. Sourced role evidence is required for a role answer. |
| Semantic and idiomatic relationships | **34.** Match an antonym. **35.** Match a synonym fitting the usage. **36.** Complete a four-character idiom. **37.** Read or explain a completed idiom in context. **38.** Supply the kanji in a proverb or classical expression. **39.** Recognize or write a source-backed kokuji in a level that covers it. | The Wall can expose idioms and words. Expand via versioned authored items. Separate completion, reading, meaning and written response. Follow the relevant Kanken or school sources for task availability. |
| Retention and transfer | **40.** Retrieve the same reading after a delay with no hints. **41.** Use the character correctly in a different sentence or word. **42.** Write a previously studied item unaided on a later visit. | FSRS can schedule an eligible card. An additional delayed test can record evidence for the specific skill. Choose distinct prompts or equivalence rules so a repeat click cannot stand for independent transfer. |

## One worked thread through the app

1. On the Wall, select 10級 and 音. Show the Wall’s assigned 80-character slice as its own scope. The official MEXT Grade 1 table includes 音. The published 2026 10級 sample also contains contextual handwritten production of 音. [MEXT Grade 1 allocation](https://www.mext.go.jp/content/20230120-mxt_kyoiku02-100002604_01.pdf) · [Kanken references and released sample](ASSESSMENT_AND_REFERENCES.md)
2. In the entry, use the exact readings from words that can be opened and checked. 音楽 tests おんがく, 音色 tests ねいろ and 物音 tests ものおと. If a traversal opens 音 from any of them, keep the originating word and occurrence. An idiom such as 不協和音 can be read or explained in a separate item.
3. Separate the evidence. Following the nine-stroke playback is observation. Identifying an ordinal is a stroke-order recognition item. Writing 音 from an unseen contextual cue is independent production. A typed word reading, chosen reading and handwriting result each get their own outcome. Use an original prompt where Bunki authors content.
4. From the result, let the learner inspect the actual response and evidence, try a missed family and explicitly start review if desired. A saved reading-list word keeps its list and context through Start and yields its one ordinary grade only when answered in an eligible review.

## Evidence and scoring contracts

- An item carries its exact target, task family, form/item version, source and rights, expected answer and accepted precise alternatives, response mode and help policy. A reading prompt can require whole-word recall even if a tile only shows one of the word’s kanji.
- Distinguish first attempt, correction after feedback, revealed answer, skip, not reached and canceled. A skipped prompt describes coverage and pacing. A timed form uses its declared settings and returns earlier durable work after interruption. Retesting a family produces its own result.
- A writing scorer records the mode, accepted form and tolerances used. Keep shape, stroke count, order and placement as separate criteria when the form distinguishes them. An approximate drawn lookup can propose a glyph. A handwriting check requires qualified scoring or an explicit manual result. Give an accessible equivalent and label which modality it tested.
- Preserve the learner’s origin, item identity, previous schedules and review history. Assessment and course evidence use their established owners where the contracts fit. The scheduler receives one acknowledged eligible grade from the learner’s chosen review. Recall after help still has value and keeps its help flag.
- Show scope and coverage alongside outcomes. Useful summaries are successful recent unaided readings, production tested, unanswered items, topics to revisit, and review due. A Kanken level or school grade is a scope. A JLPT-oriented list label is local. Exam-format practice can show its own raw result and coverage.
- Display why an edge or next suggestion exists. A named compound, a dictionary radical, a component in a specified position, a shared on-reading and a sourced formation claim have different evidence. Preserve the provenance through the word entry and do a release check on genuine positives and false friends.

For **My Mastery**, start with coverage by skill and disclose the aggregation rule. In a declared 80-character scope, show the number with any qualified reading response, the number with an independently scored written response and the number admitted to review. Within each skill, retain last tested date, mode and assistance. Keep the untouched, unavailable and suggested values visible as such. A repeatedly correct selection can strengthen reading-choice evidence. An unaided written attempt supplies different evidence and needs its own result. Add any thresholds only after the chosen score can be explained and calibrated on known examples.

## Order for future builds

1. **Get the counts and actions right.** In the actual Wall, compare an empty record, an enrolled kanji, a related saved word, a paused card and a Frontier suggestion. Measure enrolled, due and evidence separately. Change the quiz so its result and enrollment reflect an acknowledged explicit action. Verify the displayed scope and practice result before work on a combined progress view.
2. **Give one level a genuine assessment doorway.** Start with 10級 and authored, reviewed tasks covering the published families appropriate to that level. Use the existing question and attempt boundaries if they can express each modality. A section can ship as section practice with its coverage shown. A level simulation needs a complete, reviewed blueprint, timing and scoring treatment. Honor the distinction between a kanji section and a full JLPT form.
3. **Connect the loop.** Take an original occurrence through the entry, one practice family, results, optional Save/Start, and durable review. Reopen at the exact source and card. Reuse Reader, Finder, Dojo or course and the same card library and record owners.
4. **Expand by admitted families.** Add reviewed content in levels and variants against the external source grid. Calibrate handwriting with actual variant and uncertain cases. Establish transfer with distinct words and contexts. Require coverage and source receipts before claiming a full level or corpus.

## Verification for each slice

| Question | Minimum evidence |
| --- | --- |
| Did the intended app run? | Record the build, relevant served assets and data pins, entry point, viewport and engine. For an overlay, include asset digests. Record deployment or native checks separately when relevant. |
| Is this the right target? | Select one real word, a visual lookalike and an alternate reading. Confirm exact labels, answer policy and the path back to the correct source. Include a reference-only entry with partial data. |
| What did the learner actually do? | Observe a clean response and a wrong, assisted, skipped or canceled response. Confirm the result differentiates them and preserves the first evidence if the learner retries. Test supported keyboard, touch and Back paths. |
| Did the app save correctly? | Check local record before/after, reload and retry. For a change to record behavior, verify export/replay and only the applicable paired/native paths. Use the normal app boundary and disposable fixtures. Follow `tools/aged-grade.test.mjs` where review data paths change. |
| Does the interface still feel like Bunki? | Inspect the tested slice at phone and wider widths. Preserve source and focus, the Wall’s independent order/color and visible scope, ordinary word doors, and the writing room’s quiet state. Motion and gesture evidence should name the device. |

Use the exact verifiers linked in [SURFACES.md](SURFACES.md), plus the project release process when delivery requires it. A failed test identifies the next concrete question. An unresolved item should name the missing content, capability or decision and the smallest build that would answer it.
