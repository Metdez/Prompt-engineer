# Phase 1 Context: cross-phase decisions

Set by the orchestrator on 2026-12-20 from the eight phase research reports. The owner delegated these ("that's all up to you") and has not reviewed them one by one. Later phases read this file too.

## Locked decisions

### Import (FORK-01)
- Copy upstream from `git archive 34ff0ff`. Leave out `openwhispr-mobile/` and `.github/`. Move upstream `CLAUDE.md` and `README.md` to `docs/upstream/`. Add `NOTICE` (MIT attribution) and record the pinned SHA in `FORK-DIFFS.md`. No subtree, no merged histories.
- Never commit `Hand signles/` or any image of a person. The repo is public.
- Keep `package.json` `version` at upstream's `1.12.7` in Phase 1: resetting it hides 34 catalogue models through `minAppVersion`. Phase 2 owns release versioning and must solve `minAppVersion` before changing the version.
- `ffmpeg-static` (GPL-3.0-or-later) is imported unchanged in Phase 1 and listed in `FORK-DIFFS.md` as a licence item Phase 2 must remove or replace.

### Rebrand
- Product name `Prompt Engine`, app id `io.github.metdez.promptengine`, protocol scheme `promptengine`.
- Rename the keychain service (upstream `SERVICE = "OpenWhispr"`) so we never share secrets with a real OpenWhispr install.
- `installer.nsh` must stop deleting `~/.cache/openwhispr`.
- Fix the roughly 16 tests that assert the old brand or app id in the same PR as the rebrand.

### Contracts (`src/promptengine/contracts.ts`)
- Mode ids: `swarm`, `research_first`, `keep_going`, `plan_first`, `grill_me`, `review_it`. The mode list is data; a seventh entry needs no code edit.
- Gesture ids: `Victory`, `Thumb_Up`, `Open_Palm`, `Thumb_Down`, `gesture:l`, `gesture:ok`, `gesture:call_me`. The default gesture map uses exactly these.
- Default gesture map: `Victory` → swarm; `gesture:l` → research_first; `gesture:ok` and `Thumb_Up` → keep_going; `Open_Palm` → plan_first; `gesture:call_me` → grill_me; `Thumb_Down` → review_it.
- K1 `FrameFeatures` carries an optional face-confidence number. All signal names are neutral (`brow_down`, `loudness_p90`, `pause_max`); no emotion words anywhere.
- K3: library snippets (Prove it, Test first, Simplify, Diagnose first, Careful) have their own `SnippetId` type, separate from `ModeId`; a gesture may map to either. Snippet overrides in settings are sparse (only edited ones stored).
- K6 `GestureTeacher` adds: a way to attach a preview `<video>` element, per-frame hand landmarks for drawing, and an `onProgress` callback on sample capture.
- K4 `PromptEngineHost` never throws; every failure returns the raw transcript path.

### Seams (corrections to ARCHITECTURE.md, verified against upstream)
- S1 hooks the recording-state edge in `onStateChange`, not start/stop, so Esc-cancel and force-stop also close the camera.
- S3 goes in `BaseReasoningService.getSystemPrompt`.
- S4 hooks `onTranscriptionComplete`.
- S9 needs no `hotkeyValidator` edit. Phase 1 only records the hotkey anchors in `FORK-DIFFS.md`; Phase 8 owns every hotkey code change.
- With Prompt Engine disabled, pasted text equals upstream output (property test).

### Dependencies
- Phase 1 does NOT install `@mediapipe/tasks-vision`. Phase 3 installs the exact pin `1.5.0` after checking the npm publisher and tarball integrity.

### CI gate (REL-02)
- One aggregate required check named `Gate`: tests (ubuntu, 4 shards), typecheck, Windows build.
- For changes that touch only `.planning/**` or `*.md`, the heavy jobs skip and `Gate` still reports success, so docs pull requests merge in about a minute.
- Branch protection on `main` via `gh api` after the first green run: `enforce_admins: true`, 0 required reviews, `strict: false`.
- Demonstrate with a pull request holding a deliberately failing test, shown blocked, then closed unmerged.
- Upstream tests that fail on the first Linux run are quarantined in a named list in `FORK-DIFFS.md`, never silently skipped.

### Working rules
- Ponytail: smallest change that fully works. No new dependencies in Phase 1.
- No agent opens the camera, the microphone or a visible window on the owner's machine without the owner agreeing to that specific test. Such steps are `checkpoint:human-verify` tasks.
- The GSD commit tool fails on this folder (name ends with a space). Use plain `git`. Always quote paths.
- Work lands by pull request to `main`.

## Deferred ideas
- None.
