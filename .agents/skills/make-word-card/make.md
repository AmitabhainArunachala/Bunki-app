# Make the page

You draw what `card.json` says. If the plan can't work, change the plan first and say why in it.

## Files in the card's folder

- `card.html`: the sections, nothing else. `card.css`: the looks. `card.js`: movement, if the idea needs any. Pictures in `art/`.
- If someone else planned the card, change what the real pictures ask you to change, keep `sections`, `works`, `claims` and `adds` true to the page you made, and list what you changed under `plan_changes`. A work you dropped goes there too, with why.
- `studio build <word>` puts them together with the shared base (`design/studio/lib/base.css`) and writes the credits.

```html
<div id="w">
<section class="sc" id="open"> … </section>
<section class="sc" id="use">
  <jv t="水面下" r="すい|めん|か" size="92" x="258" y="205" hot="水面" w="800"></jv>
  <jh t="水面に出る" r="すい|めん||で" size="40" x="20" y="30"></jh>
  <en x="20" y="90" size="20">come to<br>the surface</en>
</section>
</div>
<credits></credits>
```

- `jv` sets a vertical column, `jh` a line, `en` English. `t` is the text, `r` the reading of each character split by `|`, empty where there is none. For one reading over several characters, put `~` in the places after it: 今日 is `きょう|~`. `hot` is the part in red. `w` is 600 or 800. `rs` sizes the readings. `cell` gives every character the same height. `id` and `data-…` go through to the page. The red part has class `h`. `data-rate` on anything that speaks sets how fast. An old or kana form of the word that should be red goes in `also_red` in `card.json`.
- `u` is 1/390 of the phone's width: `height: 420u`, `x="20"`. Everything is placed in `u`.
- `.sc` is a full-width section and needs a height and a ground. Inside it things are placed by hand with `.p`, `x` and `y`.
- Anything with `data-say` speaks when touched, and `studio press` presses it all. It speaks only with recordings in the four chosen voices, never with the voice of the device. `studio voice <word>` lists the lines that have none. `--record` buys them, about a cent for a card, on the owner's money, so ask unless they have already said yes. Give each line in kanji with `--written`, since bare kana often gets a wrong accent, and listen to every one. A button that doesn't speak must change something in the page, such as a class. A button needs 44 px of height.
- Look in `design/studio/cards/水面/` for working code of every move, and at `studio links <move id>` for where it is.

## Pictures

`studio fetch <word> <id>` brings the museum's file into `raw/`. Works whose id starts with `nmaa` or `chsdm` come at full size from anywhere. The Met (`met`) and Cleveland (`cma`) come too where the network allows their sites, as the owner's cloud environment now does. The file is put into sRGB on the way in: museums use wider colour profiles, and a crop that loses the profile comes out dull. Open it and look, at full size, before you crop. Is it what the record says, in colour, and sharp at full size? Some museum files are old black-and-white or enlarged photographs. Then `studio cut raw… art/name.webp --box x,y,w,h --width 1170`. If a site won't give the picture, choose another work.

## Setting it

- From 60u up, `w="800"` is the weight for giant characters. Space them by plain squares.
- `x` is where a line's ink starts, so give Japanese and English the same `x` when they belong together. `check` lists what nearly lines up. Join each pair or move it well apart.
- Take each ground from a work on the page: its bare silk or paper, its darkest ink. Pick the colour from the file. Never draw a gradient, and never paint, clone or stretch a picture that is too short: go on in one flat tone of its own bare ground.
- A reading sits on its own character and nowhere near another word's English. A sentence is read in one place, in one go.
- Reading text is 18u or more. Readings are 12u or more. The leading thing is three to eight times the reading text.
- Vertical columns start from the right.
- Movement comes from the meaning or a touch, is slow, runs once or rests, and stops under `prefers-reduced-motion`. The still page must make sense alone.
- Leave air. An empty third is a decision.
- Brushed letters go into the picture itself, taken with `studio hands <word> --take <hand>` and laid over the print, so the paper's grain shows through the ink. Never redraw a stroke.

## Before anyone else sees it

Put the whole page beside the approved one, top to bottom at phone size. If you'd rather look at the approved one, this page isn't ready. Hold it back: `studio hold <word> "why"`. A page held back costs nothing.

Run `voice`, then `check`, `press`, `same` and `shot`, and all of them again after any change: the tool knows which version each one saw. Open `turned.jpg` first: the page upside down and in negative, where you see weight and not words. Note where it is heavy or empty by accident. Then open every other picture in `build/shots/`, the 3x zooms and `grey-120.png` too. Ask what looks accidental: a word touching an edge, two things the same size, a gap that is nearly but not quite equal. Fix those yourself.

## What you leave for the next one

Add lines to the card's `learned.jsonl`, at most three, and only what is **not obvious, will still be true next month, and would have saved you time**:

```json
{"tag":"kana-weight","rule":"One sentence that tells the next maker what to do.","because":"What happened here, with the round and who saw it.","kind":"worked or failed"}
```

Reuse a tag you see in `studio tend`, so two cards that learned the same thing find each other. If a lesson in the library misled you, say so: `"kind":"against","lesson":"<its id>"`. If nothing was new, write nothing.

The tool sets `state`. Whoever started you runs `studio cost <word> --tokens N --minutes N --tries N`, the whole cost so far, since you can't see your own.
