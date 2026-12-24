# Openings waiting for the owner

Ten words, each with three or four finished first screens. The owner picks one, or none, before a page is built. He has now picked one for each word: [`picks.jsonl`](picks.jsonl) holds his picks and his notes, word for word, and [one picture](../../taste/pictures/1224-ten-openings.webp) shows all ten. The fourth openings came after that, so he hasn’t judged them. His yes to 23 whole pages came quickly, about a second or two apart, so it says the look is right, not that a page is approved. These aren't cards yet, so `studio lint` and `studio queue` don't count them.

Each word's folder holds:

- `1.html` to `7.html`: the openings, drawn at 390 by 844. `npx playwright screenshot --viewport-size=390,844 1.html 1.png` takes the picture.
- `art/`: the pictures and letters those pages use, already in true colour (sRGB).
- `notes.json`: the idea behind each opening, and its works and brush hands with their holders and numbers. Read each museum's terms again before a page is built.
- `card.json`, `record.jsonl`: the card's start, as `studio new` made it.

**When the owner has picked:** move `card.json` and `record.jsonl` to `cards/<word>/`, copy the chosen opening's art there, and go on with `studio opening <word> … --chosen N`. Keep the openings that weren't picked: what was turned down is part of the owner's taste.

飛ぶ, 沈む, 笑う and 光 have a fourth, made after the owner’s first notes: art that acts the word out, and room for styles beyond old paintings. 光 4 is an original drawing, made by the two scripts in `光/made/`.

大きい 1 and 離れる 1 stand on the same gold screen, so one of them needs another before its page is built. 傾く 3 uses the painting that ながら opens with.

**The trial of new pictures (25 December 2026):** [`trial.json`](trial.json) was the brief for six words in styles beyond old paintings. 光, 飛ぶ, 笑う, 沈む, 静か and 登る now have openings 5, 6 and 7, each on a picture made by an AI generator, with the brush letters laid on top. Every one has its model, date, prompt and doubt in `notes.json` under `made`. They are on trial: none goes into a card until the owner has seen it and said yes. When you show them to him, leave the model names out.

- 光 6 uses `new-b-letter.webp`, the same letter in two colours, dark over the light and light over the dark. If the picture or the letter moves, it has to be made again.
- 飛ぶ 5, 6 and 7 lay the bird (`new-*-bird.webp`) over the letter, so the bird and the picture have to keep the same place and size.
- `hisanaga-kiei-飛-filled.webp` is the same 飛 with two scan specks inside the strokes filled in.

大きい 2, the red one, wasn't shown. At that size the letter turns into a blob.
