# Reader's report: the two repairs of the course's end (`19fe527d9`, rows D02 and R10)

Read as part of `6995227e0`, which contains it. Driven as a phone in Japanese and English, with invented records, to the end of the unit 日・月・明・田.

- **The refused save: true now.** The phone was made to refuse. The learner is told "Your record is protected. Reload before retrying." / 「記録を保護しています。再読み込みしてから、もう一度試してください。」 With room
  again and without a reload a second press is refused as well, so the advice is right. Nothing was half written.
- **Kanji at rest: true now, in every case.**

| Record | What it says |
|---|---|
| none at rest | 4 字とも復習に入っています。 |
| one | 3 字は復習に入っていて、1 字は休み中です。 |
| three | 1 kanji is in Review, 3 are resting. |
| all | 4 字とも休み中です。 |
| two at rest, one not in Review yet | "Add the other kanji to Review", then "2 kanji are in Review, 2 are resting." |

No kanji at rest is woken by the press. The Japanese is natural, and 休み中 is the word the app uses elsewhere.

## Faults

None that touch correctness or the record.

For the lead to know: after the reload the learner stands in Learn, not at the end of the unit. To press again they walk the unit once more, or save the kanji on their pages.

## What was tried

The five records above and the refused save, each to its end; the record read after each press. `tools/kanji-learn-row.test.mjs` and the row check R10b: true.
