# The first 20 articles a learner meets (build C, read 2026-12-19)

Source: the running build at http://127.0.0.1:18903 (`?room=shelf`), opened as a new learner with an empty record,
on four days (19, 20, 21 and 25 December 2026, through the app's own shelf-day seam). The order below was the same on
all four. Tool: `tools/probe_order.mjs`; raw result: `judge/probe_days.json`.

| # | Article id | Title | Picture file (slug) |
|---|---|---|---|
| 1 | `bunki-read-n2-japan-us-chip-fab` | 日本のお金でニューヨークに半導体工場――「成熟ノード」と「2ナノ」 | bunki-read-n2-japan-us-chip-fab |
| 2 | `bunki-read-n2-shoten-ganesha` | 象の神に大根を――ガネーシャと日本の聖天 | bunki-read-n2-shoten-ganesha |
| 3 | `bunki-read-n2-icecube-nobel` | 南極の氷で宇宙を見る――ノーベル物理学賞にハルツェン氏 | bunki-read-n2-icecube-nobel |
| 4 | `aozora:058059-1` | 僧堂教育論（抄） 鈴木大拙 | aozora-058059-1 |
| 5 | `bunki-read-n3-rule-of-72` | お金が2倍になるのは何年後？――「72の法則」を株価指数で試す | bunki-read-n3-rule-of-72 |
| 6 | `global-voices:2026-08-03-65560` | インドの野生動物を守る女性警備隊（抄） | global-voices-2026-08-03-65560 |
| 7 | `bunki-read-n1-kukai-sanskrit` | 訳さずに伝える――空海が唐から持ち帰った梵字 | bunki-read-n1-kukai-sanskrit |
| 8 | `global-voices:2026-07-28-65374` | AIにおける言語格差（抄） | global-voices-2026-07-28-65374 |
| 9 | `govonline:202403-entry-5920-column` | 偽・誤情報に惑わされてしまうのは心理現象？AIなどの最新技術の影響？ | govonline-202403-entry-5920-column |
| 10 | `mext:b_menu-hakusho-html-hpaa202601-1421221_00020-column2-3` | AI国家戦略最前線 | mext-b-menu-hakusho-html-hpaa202601-1421221-00020-column2-3 |
| 11 | `aozora:002359-1` | 科学者とあたま（抄） 寺田寅彦 | aozora-002359-1 |
| 12 | `aozora:004668-1` | 津浪と人間（抄） 寺田寅彦 | aozora-004668-1 |
| 13 | `bunki-read-n2-carson-nobel` | 怪物を主人公にした詩人――ノーベル文学賞にアン・カーソン氏 | bunki-read-n2-carson-nobel |
| 14 | `aozora:053224-1` | 指導者としての寺田先生（抄） 中谷宇吉郎 | aozora-053224-1 |
| 15 | `bunki-read-n2-imf-outlook` | 0.7％の中身――IMFの世界経済見通しを読む | bunki-read-n2-imf-outlook |
| 16 | `aozora:049966-1` | チベット旅行記　入蔵決心の次第（抄） 河口慧海 | aozora-049966-1 |
| 17 | `aozora:049966-2` | チベット旅行記　語学の研究（抄） 河口慧海 | aozora-049966-2 |
| 18 | `bunki-read-n2-pillay-peace-nobel` | 平和には正義が要る――ノーベル平和賞にナビ・ピレイ氏 | bunki-read-n2-pillay-peace-nobel |
| 19 | `bunki-read-n1-suzuki-zen` | 禅を英語で語った人――鈴木大拙と、その本の前書き | bunki-read-n1-suzuki-zen |
| 20 | `bunki-read-n2-grit-checked` | 「やり抜く力」は確かめられたか――グリット研究のその後 | bunki-read-n2-grit-checked |

Extra, kept from the trial and not in the first 20: `aozora:046605` やまなし (宮沢賢治), slug `aozora-046605`.
Two of the three trial articles (1 and 2) are in the list.

## How build C picks and orders them

- **Lead (number 1).** The bookshelf opens on one large picture card: the first article of the shelf's order.
  For a new learner this is also what `todayReadPick()` (`modules/drift.mjs`) returns: among unread articles of the
  newest drop day, the one holding most of the learner's saved words; with no saved words, the first in shelf order.
  Once a learner sets a goal level in Me, or saves words, or finishes the lead, their own Today's reading changes.
- **Shelf order (2 to 20).** `renderShelfBody` in `corridor.js`, default sort 今日の棚: the articles added within seven
  days of the newest `addedAt` come first (here the drops of 2026-10-17 and 2026-10-16), newest drop first, each in
  its own order, with the cuts of one series standing together. After those drops the code turns three of the next
  twelve to the front by date; the drops here are longer than twenty, so that turn does not reach this list.
- **The list is the same every day until a newer drop arrives.** A new drop goes to the head and pushes these down.

## What this list does not cover

- **Six picks for today.** Between the lead and the list the shelf shows six small rows drawn by the date from the
  whole approved library (a seeded shuffle, at most three per difficulty band, no news older than three years). They
  change every day and, on the four days read, none of the six was in this list. A learner therefore sees up to six
  old-style thumbnails above the new ones every day. `DAILY.md` proposes drawing the six from the live 20.
- **Size on the shelf.** Only the lead is large (677 x 457 on a 1280 window). Every other article is a 108 x 72
  thumbnail until it is opened, where the reader crops the picture to a wide strip (800 x 280 laptop, 390 x 177 phone).
- The shelf counts 257 articles: the 156 of `data/articles/index.json` plus the library candidates, which stand last.
