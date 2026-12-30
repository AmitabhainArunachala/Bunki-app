# Two words that the writing studio still judges wrongly

This page counts only if #412 is not in `next` by the evening of 30 December 2026. It is finished there (90c97c0bb, branch
`claude/kanji-studio-words`), and its text says more than this page.

Devin found it on #408 (`poster-practice.mjs`, line 148). Of the 8,330 words in the app's list with a reading, two are taken
wrongly:

- **お金持ち**, which the list keeps as "かねもち; おかねもち": かねもち counts, although it leaves out the お that stands in the
  frame, and it is the one offered as right among the four choices. A learner meets it with 持 and the box "Up to this level
  only".
- **回る、回す**, one entry with two verbs, "まわる、まわす": one verb alone counts, and the full reading is refused. A learner
  meets it with 回.

The rule on the branch: a reading has to read all that stands in the frame. It has to fit the kana that the word shows, and an
entry of two words is read whole. Where none fits, all stay. Run over all 8,330 words, it changes what counts for these two
and for no other.
