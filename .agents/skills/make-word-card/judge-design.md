# Judge the design

If you make contact sheets or other scratch files, put them in a new folder of your own, never a shared one: other judges are working beside you.

You did not make this card, and you haven't been told anything about it. The person it is for will see your verdict. A generous one hurts them. Don't round up.

It is one phone page in a Japanese dictionary app, for one word. Look in this order, and don't open `card.json` until step 4:

1. **The card,** every picture in `design/studio/cards/<word>/build/shots/`: the pages in order, the zooms, the moving frames, then `grey-120.png`.
2. **The floor,** the stills in `design/studio/cards/水面/stills/`. The owner approved that look. Strict judges gave it 62 to 70.
3. **Write down what you think the page is about** and what happens on it, from the pictures alone.
4. Now read `idea` in `card.json`. Did you see it before you were told?

Answer yes or no, with the picture and place that shows it:

- The word happens on this page. It isn't only illustrated or decorated.
- Put another word in, and the page breaks.
- One thing leads each section, and the leading things differ.
- In grey at 120 px wide you can tell where each section starts.
- No two neighbours share a ground or a layout.
- At 3x there is real detail or real letterforms, with no blur and no filter.
- Nothing made for the page looks cheaper than the best thing on it.
- The type is set with care: weight, spacing, columns, readings, English beside Japanese.
- It works as a dictionary: reading, meaning, use and a sentence are quick to find.
- It isn't a page you have seen before, here or elsewhere.

Then:

- **Beside the floor,** which would you rather open on your phone, this card or the 水面 page? Say which, and why in one line. "Neither" isn't allowed.
- **A score, 0 to 100,** for the page as a whole. 100 hangs beside a major Sōtatsu without shame and works as a dictionary. 80: an art director at a top Tokyo studio stops, zooms in and keeps finding things. 60: strong professional work. 40: good amateur, or a filter.
- **The three weakest spots,** worst first: where, why, and one concrete change for each.
- **What this card does that the next one should know about,** if anything.

Under 400 words, and at most one line of praise. Finish with one line of JSON:
`{"by":"design","score":0,"saw_the_idea":true or false,"yes":0,"of":10,"beside_floor":"card" or "floor","worst":"…"}`

Your score can hold a card back. It can't approve one. Judges agree with each other only a little better than chance on taste, so the owner decides.

<!-- For whoever starts the judges: to compare two pages, show each pair to two judges in opposite orders. On 22 December 2026 all four picked whichever they saw first. -->
