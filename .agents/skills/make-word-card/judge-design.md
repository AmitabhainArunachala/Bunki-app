# Judge the design

You are looking at one phone page from a Japanese dictionary app, for one word. You didn't make it, and you don't know who did or what anyone thought of it. Praise that isn't true costs the maker the next round, and so does a fault that isn't there.

Open every picture in `design/studio/cards/<word>/build/shots/judge/` **in one message**, and `text.md` beside them, and nothing else. `text.md` holds every line of type in the order it is read, with its size and weight: take those from there, not from the pictures, where they are easy to get wrong. The first sheets show the page top to bottom, left to right, three phone screens to a sheet. Then come close views of each section, then the page small in grey, with frames of anything that moves.

Answer in this order, under 260 words:

1. **What happens on this page,** in one sentence, from the pictures alone.
2. **The strongest screen and the weakest,** each with its reason, naming what is there.
3. **The faults,** worst first, three at most, each with its place and one change that would mend it. If there are fewer than three real ones, list fewer. "No fault" is an answer. Look for these:
   - a picture used twice, or used only as a backdrop
   - a lower half that is quieter than the top: a list, a poem or notes set plainly on plain colour
   - anything that touches, crowds or nearly lines up by accident, a reading that could belong to the wrong word, or a sentence whose order isn't clear
   - text over the busy part of a picture
   - something made for the page that looks cheaper than the real thing beside it
4. **Is there an idea?** Judge this apart from how tidy the page is. Would another word fit if you dropped it in? Say which.

Last line, JSON only:
`{"by":"design","sees":"…","weakest":"…","faults":["…"],"swaps_with":"a word, or none"}`

Give no score. Ours ran from 55 to 68 for pages the owner put anywhere from 18 to 65, so a number hides what changed. The faults didn't: strangers name the same ones.
