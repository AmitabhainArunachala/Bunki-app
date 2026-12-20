# Design work of 19–20 December 2026, kept safe

This is a **safety copy, not a product change.** Nothing here is installed, wired up,
or referenced by the app. The built site is byte-for-byte unaffected: no file under
`prototypes/corridor/` is touched by this commit.

It exists because this work lived in exactly one place, on one disk, with no version
control and no second copy. The pictures alone took a night of generation and review
to produce.

## 1. `art-20-20261220/` — new opening pictures for the first 20 articles

New article header art for the first 20 articles a new learner meets, plus one extra:
21 articles, 42 WebP files (1200×800 and 600×400).

- `final/` — the finished pictures, named by article slug.
- `manifest.json` — for each article: the files, the exact `install_as` path under the
  site root, and the `picture` row (src + alt text) for `data/articles/index.json`.
- `LIST.md` — which 20 articles these are, and how the shelf picks and orders them.
- `DAILY.md` — the proposed daily process for keeping 20 articles fresh, and the
  review rules used here.

**Not installed.** The repository still carries the previous pictures under the same
filenames in `prototypes/corridor/data/articles/pictures/`. Installing means copying
each file to its `install_as` path and updating the matching row in
`data/articles/index.json`. That is a product change: it needs the rights gate, the
release version and the usual admission, so it is deliberately not done here.

**Known gap, recorded in `DAILY.md`:** under the lead picture the shelf shows six
"picks for today" drawn from the whole library, so on the days tested none of the six
came from these 20. Installing these alone leaves six older pictures directly beneath
them.

## 2. `particles-20261220/` — two directions for the particle pages

Two complete, working redesigns of the particle page, built against the app's own
particle text: 18 particles, 53 examples. Both are self-contained HTML and open
directly in a browser.

- `1-sunago/index.html` — gold dust on indigo that moves the way each particle works.
- `2-hanga/index.html` — a cover and a deck of plates per particle.
- `index.html` — the comparison page that puts both beside the current page.
- `lib/`, `art/` — the fonts and paper textures both directions need.

**Not wired up.** The app's own particle page is unchanged.

## What is not here

The screenshot sets (~214 MB) are left out on purpose: they can be retaken from the
pages above, and they are too large to be worth carrying in the repository. The
generation tooling is also left out, because it reads credentials from the
environment.

## One thing to settle before any of this moves toward `next`

`manifest.json` records, per picture, the tool that generated it (`source.model` and
`source.candidate`), and `DAILY.md` names tools in its description of the process.
That provenance is useful for rights and cost, but the candidate working rules ask for
no such names in the repository. Decide whether to keep these fields, move them to a
separate provenance record, or drop them — before this content is proposed for `next`.
