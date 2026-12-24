# Openings waiting for the owner

Ten words, each with three or four finished first screens. The owner picks one, or none, before a page is built. These aren't cards yet, so `studio lint` and `studio queue` don't count them.

Each word's folder holds:

- `1.html` to `4.html`: the openings, drawn at 390 by 844. `npx playwright screenshot --viewport-size=390,844 1.html 1.png` takes the picture.
- `art/`: the pictures and letters those pages use, already in true colour (sRGB).
- `notes.json`: the idea behind each opening, and its works and brush hands with their holders and numbers. Read each museum's terms again before a page is built.
- `card.json`, `record.jsonl`: the card's start, as `studio new` made it.

**When the owner has picked:** move `card.json` and `record.jsonl` to `cards/<word>/`, copy the chosen opening's art there, and go on with `studio opening <word> … --chosen N`. Keep the openings that weren't picked: what was turned down is part of the owner's taste.

飛ぶ, 沈む, 笑う and 光 have a fourth, made after the owner’s first notes: art that acts the word out, and room for styles beyond old paintings. 光 4 is an original drawing, made by the two scripts in `光/made/`.

大きい 2, the red one, wasn't shown. At that size the letter turns into a blob.
