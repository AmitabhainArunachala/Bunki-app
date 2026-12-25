# Operations: lines, releases, copies, gates

*Sheet B of the master plan. For whoever releases, backs up or is woken at three in the morning. Drawn up by GLM from the release papers and the code, corrected and measured again by Claude on 24 December 2026.*

## 1. The lines

| Line | What it is | Who may move it | How it goes back |
|---|---|---|---|
| **Bunki `next`** | the version in work | a change that passes one check lands by itself | a change that undoes it |
| **Bunki `main`** | what the public gets | the owner's sentence, nobody else | a new version that undoes; no reset, no moved tag |
| **Trial addresses** | one per candidate, plus one for comparing | agents | a new commit |
| **The Bunki a real record is joined to** | there shouldn't be one yet, and nobody has looked; ticket 0.3 · 03 looks before anything changes. When there is one: a build at an address of its own, never the one that follows `next` | only the seven points for a change of engine, after the owner's word | the build before it, until the first answer |
| **The one sky** | built by its team, private until it comes in as a room | its team | its frozen version before |
| **The desk's shelf** | words, readings, lines, sounds as editions with fingerprints | the desk's editor | the edition before; nothing in it is overwritten |
| **The plug for Chrome** (from step 5 on) | a small program in the browser, with a number of its own; what it knows about single sites comes as data from our address | the lead; for anybody but us it goes through Chrome's store and its review | the number before; a site's data goes back by itself when its nightly look fails; switched off, the app doesn't notice |

**One pointer, not three.** A branch in the study project that always holds exactly the commit the owner's devices run. Bunki's importer and its test for equal engines read that and nothing else. "The newest branch" moved three times in one week.

*Sections 2, 3, 5 and 6 stand in the private edition, because they describe servers and records.* Three sentences from them hold for everybody who builds here. The way back is built and tried before the change, never after it. A copy that nobody has opened counts as none. The word *complete* is printed only with the numbers beside it.

## 4. Gates

**One check decides,** and it's small enough to be trusted: build, unit tests, lint, format, the walk. It has to finish in under half an hour, because twenty waiting changes are worse than one bad one that can be undone. Today it takes 31 to 48 minutes; ticket 0.3 · 11 mends that.

| A change of | also needs |
|---|---|
| **screens** | its picture at both window sizes, one sentence about what's new to do, the way back |
| **content** | the desk's check on every line it touches, with planted faults in it |
| **core or engine** | a second reader from another model family, the old and new engine over the same invented history, never in the same hours as a study release |

**The number of skipped tests is part of the result.** A browser test that can't run here skips and looks green. So the count is written down, and if it grows the check is red.

**Red that isn't the change's fault.** Know these before you hunt:

1. The version check fails on every change into `next` until the version is raised, and the big battery hangs on it. It moves to `main`, where it belongs.
2. Format: some hundred old files would be changed by it. They're formatted once, in a change of their own, or excluded by name.
3. Three of the musts can't be tested by a machine as they're written. They're lines the owner looks at.
4. The test for equal engines compares with a branch that keeps moving. It gets the pointer from section 1.
5. The real date. Since 24 December every test starts on one fixed day, and 29 and 31 December were tried. The walk through the app and two checks of the study engine run beside the tests and still read the calendar (ticket 0.3 · 01).
6. Three letter-movement tests fail in Safari's engine on the live version as well.
7. The time limit of 50 minutes. The last fourteen green runs took 31 to 48. The answer has been lying there finished since 20 December, as change 196: four machines, the longest part 17 minutes (ticket 0.3 · 11). (A re-run of an old change no longer cancels a new one; since 21 December it waits.)

**The big battery** runs every night on `next` and writes one line. It stops nobody.

## 7. Who's awake

One lead owns the joining. Everyone else has one task, one set of files, one open change. No two agents in the same working copy. Whoever stops writes the next step into the change itself, so that somebody else can go on.

A run that the owner isn't watching checks before it starts whether there's room and memory, leaves out only the work that needs what's missing, and says every stop with its cause and the one step that ends it. Before it begins it names a lead and a standby from two different model families, and each job for a model has three separate allowances to run on. When one refuses, the work goes to the next.
