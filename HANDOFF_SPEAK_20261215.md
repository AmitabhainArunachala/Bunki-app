# Bunki Speak handoff · 15 December 2026

Base `1d85a5ef00b5c3b8d79addc1bf8e5556aa6e61c0` on `draft/clean-20261215`. This is a task branch. No release or browser admission has been established.

## Why the gate failed

On the earlier `baf704478` run, Chromium and WebKit each passed 14/24. Both failed S2, S4, S6, S7, S9, S12, S15, S17, S19 and S23.
The mock served conversation and legacy Gemini speech at `/v1beta/models`. Speak now sends Japanese through `host.sayLine` and a separately paired client at `/v1/audio/speak`. A conversation key alone cannot authorize voice. The old observer also watched the wrong audio element.
Before the fixes, the five-case offline reproduction passed 1/5. It exposed the rounded Bridge speed, premature second request, missing completed clips and missing local-only replay guard.

## Changes under `prototypes/corridor/`

- `corridor.js` stops the room read when recorded playback competes for the speaker (S6).
- `modules/voice-layer.mjs` exposes room ownership, returns completed clips and plays saved bytes on the shared element via data URLs for offline WebKit.
- `modules/voice-seam.mjs` keeps the 0.85× Bridge repeat, requests room sentences serially and validates the roster version, conversation and ordered text before local replay (S7, S12, S17).
- `speak.js` saves completed reads, decodes copies for pitch and discards stale shadow results (S12, S23). Old unbound rows remain removable and their audio stays disabled.
- `tools/fake-voice-server.mjs` exposes its pairing, input, profile and budget handler for reuse without opening a socket in Node tests.
- `tools/speak-mock-partner.mjs` mounts that handler alongside the conversation mock and records the actual synthetic assignment, charge and faults.
- `tools/verify-speak.mjs` pairs disposable contexts, checks shared ownership and rate, and exercises speaking frames, cancellation, separate spend writes and the Save chooser. S4 now keeps 内閣 out of Today's excluded day-word slot and checks the prompt and prod-gap evidence. The form-miss belongs to 名付ける.
- `tools/test-speak-voice.mjs` exercises the real client, queue, room and player boundary with synthetic in-memory transport and media.

## Open decisions and risks

- **S2** still expects speech requests on entry. The app commits text and waits for a tap. Resolve the timing requirement with the owner while keeping pre-tap silence, no audio upload and no capture. Verify authorized playback after the tap.
- **S9** still expects the Gemini mirror swap, Kore/Charon roles, kana rewrite and legacy failure UI. The approved `elevenlabs/tts/eleven-v4` profile uses server assignment by conversation. Check `docs/operator/VOICE_LOCK.md`, `prototypes/corridor/modules/nihongo-speech/audio/speak-keys.mjs` and `scripts/ci/vh-voice-rosters.mjs` together. Resolve the contract with the owner. Preserve visible refusal, no fallback and suppression after `not-in-release`.
- Chromium, WebKit, negative controls and physical-phone behavior remain unverified on these edits. Check all ten cases, including S15 motion and contrast, S19 write refusal and both S23 pitch traces after End and from Save. Check S5's `token-dropped` control against the renderer now in `prototypes/corridor/modules/voice.mjs`.
- Test S12 offline progress, reload and removal with mixed synthetic old/new rows. A server-split sentence that no longer matches the original list fails closed on Save.

## Offline results and rerun order

Run from the repository root with Node 22, locked offline dependencies and FFmpeg. The VPS used Node 22.22.0 and Vitest 4.1.11. The commands below correspond to **10/10** new regressions, **35/35** existing tests (7 room, 3 legacy, 25 reader), **28/29** core and **passed** release verification (1.3.0-rc.5).

```sh
node --test --experimental-test-isolation=none --test-concurrency=1 prototypes/corridor/tools/test-speak-voice.mjs
node node_modules/vitest/vitest.mjs run --maxWorkers=1 --no-file-parallelism tools/voice-speak-room.test.mjs tools/legacy-audio-disabled.test.mjs tools/reader-pocket-seam.test.mjs
node prototypes/corridor/tools/test-speak-core.mjs
npm --offline --logs-max=0 run release:verify
```

The room suite requires Vitest. `node --test --test-concurrency=1 tools/voice-speak-room.test.mjs` failed at runner initialization. Node blocked FFmpeg with `spawnSync ffmpeg EPERM`. A separate shell decode passed **3/3** pitch assertions (200 Hz, 0.52424 voiced share, 6.653375 s). Rerun the full core suite on the Mac.

The private `clean-20261215` job results folder on the meghadharma VPS holds `speak.patch`, `speak-report.txt`, logs, hashes and the helper used below. They are outside Git. For the original pitch check only, `out` denotes that folder.

```sh
ffmpeg -v error -threads 1 -i prototypes/corridor/audio/narration/kore/jawiki_5294446-003.m4a -ac 1 -ar 16000 -f f32le - | node "$out/speak-fixture-pitch.mjs"
```

## Next browser run on the Mac

Never lower a gate or assertion to pass. Preserve opt-in, privacy and offline behavior. Use disposable profiles, synthetic accounts and loopback mocks only. No real learner files, credentials, live providers or microphone. Use the pinned browsers and a clean integrated candidate. Run the focused diagnostic, then the full gate and controls separately.

```sh
git rev-parse HEAD
proof=$(mktemp -d "$HOME/.dharma/bunki-speak.XXXXXXXX")
node scripts/build-corridor-site.mjs --out "$proof/site"
node scripts/verify-release-gates.mjs --verify-artifact "$proof/site" --require-clean
cat "$proof/site/build-identity.json"
KAIRO_SITE_DIR="$proof/site" KAIRO_EVIDENCE_DIR="$proof/focused" KAIRO_BROWSER=all SPEAK_CASES=S2,S4,S6,S7,S9,S12,S15,S17,S19,S23 node prototypes/corridor/tools/verify-speak.mjs
KAIRO_SITE_DIR="$proof/site" KAIRO_EVIDENCE_DIR="$proof/full" KAIRO_BROWSER=all node prototypes/corridor/tools/verify-speak.mjs
KAIRO_SITE_DIR="$proof/site" KAIRO_EVIDENCE_DIR="$proof/controls" KAIRO_BROWSER=all SPEAK_NEGATIVES_PARALLEL=1 node prototypes/corridor/tools/verify-speak.mjs --negatives
```

Record the new source and artifact hashes, exact commands, engine versions and per-engine counts. Report physical-phone evidence separately.
