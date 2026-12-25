# Tend the library

One agent at a time does this, about every ten cards. Makers never do. Its aim is a library that gets **better**, which mostly means it doesn't get bigger.

1. `studio lint`, then `studio tend`. Read the cards behind each line it prints, not only the line. What it lists under `repeats`, a fault judges named on three cards, becomes a check, or you say why not.
2. **Take a lesson in** when two different words taught it, or three judges saw it at once, or the owner said it. In this order of preference:
   - a check in `design/studio/lib/check.mjs`, if a machine can see it. Then the sentence isn't needed.
   - a change to an existing lesson's `seen`.
   - a new line in `library/lessons.jsonl`, under 220 letters, that tells the next maker what to do.
   Put `"settled": "<lesson id, or why not>"` on each `learned.jsonl` line you dealt with.
3. **Take a move in** when it did its job on a card that was judged well. Write what it does in general, not what it did for that word. The first is a method, the second is a copy.
4. **Take a work in** from a card's `adds` once the facts judge passed it.
5. **The owner's choices** in `library/picks.jsonl` come first. Before you show a pair, write what each answer would change. Fill in `kept` only from the owner's own choice, with the date. Leave `said` empty, there and in a lesson: this repository is public, so it holds what the owner decided, never a quote. Then change the lesson, move or check it speaks to, and retire what it contradicts. Each pair tests one thing, and the same few come round again a week or more later, to see how steady they are.
6. **Doubt.** An `against` line goes into that lesson's `against`. When it has been wrong as often as right, retire it: `"state":"retired"`, `"retired":"<date>"`, `"why_retired":"…"`. Never delete the line and never reword it into something it didn't say. Then judge again the cards that `studio tend` lists as standing on it.
7. **Don't retire for age or tidiness.** A lesson that nobody has used isn't wrong. Without a card that went against it, it stays.
8. **Every few months, or when a new model arrives,** make three cards for words that already have one, without the lessons. Drop what didn't matter.
9. **Look at them all together.** Put every card's first screen on one sheet. If you can tell they came from one hand, say so, and name what repeats. Rest the moves that `tend` calls crowded.

Never rewrite a library file as a whole. Change single lines, so a reviewer can see each one. `design/studio/library/` changes go in their own pull request.
