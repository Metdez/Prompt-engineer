# Phase 2: Local-first Fork and Release Pipe - Research

**Researched:** 2026-12-20
**Domain:** Electron fork surgery (strip a 413k-line app to dictation + local STT + local LLM cleanup + paste + history), network-leak elimination, unsigned GitHub-Releases pipeline
**Confidence:** MEDIUM overall. Upstream facts are HIGH (read in the pinned clone at `34ff0ff`). Nothing was built or run, so strip ordering, packaged-build behaviour and CI behaviour are MEDIUM/LOW until the first spike plan runs.

<user_constraints>
## User Constraints

No `02-CONTEXT.md` exists (the phase directory was empty at research time). The constraints below are transcribed from the locked sources the roadmap says win: `ROADMAP.md` Phase 2, `STATE.md`, `STACK.md` "Resolved contradictions", and `CLAUDE.md`. Treat them as locked.

### Locked Decisions
- **Goal (ROADMAP):** "Prompt Engine is a stripped, local-only dictation app that anyone can download as an unsigned installer from a GitHub pre-release."
- **Owns (ROADMAP Path Ownership row 2):** "Every upstream file outside `src/promptengine/`: deletions, defaults, `src/updater.js`, `package.json` scripts, `electron-builder*.json`, `resources/mac/*.plist`, `.github/workflows/**` (except `ci.yml`), `README.md`. **Excluded:** the frozen seam lines, Phase 6's model-catalogue data and Phase 8's hotkey files."
- **Early spikes (ROADMAP):** "Boot with sign-in absent and local-only forced from a constant. Capture the traffic of a packaged stock build to list every leak. Write the dictation smoke test against the unmodified fork before the first deletion. Ship a first unsigned pre-release of the rebranded, un-stripped fork to prove the pipe."
- **Success criteria (ROADMAP), verbatim:**
  1. With all non-loopback traffic blocked, a packaged build completes a dictation using local speech-to-text and the local rewrite engine with no account. A traffic capture shows no request to OpenWhispr servers or any cloud service (auth, cloud cleanup, model-registry poll, upstream updater, CDN).
  2. Cloud sync, accounts, billing, enterprise policy, meeting recording, notes and agent features, and the mobile app are gone. The dictation smoke test (hotkey, transcribe, rewrite, paste, history row) has passed after every strip PR.
  3. On the owner's Mac, the user can pick a microphone and download and choose a speech-to-text model with its size shown first. The recording pill never takes focus, Esc cancels, and the text is pasted into the focused field with the user's clipboard restored. A Windows CI smoke test pastes into Notepad.
  4. Pushing a version tag builds installers for macOS Apple Silicon, macOS Intel and Windows x64 and publishes them as a public (not draft) GitHub pre-release. The release page gives unsigned-install steps for both systems and SHA-256 checksums.
  5. The app never contacts upstream's updater. When a newer Prompt Engine release exists, it tells the user and opens the download page, without breaking criterion 1 (see the FORK-02 / REL-04 note in STATE.md).
- **Strip method (STACK + topic 02):** "Stub the policy store and cloudApi first, then delete"; do not delete them cold. Do not bump Electron, TypeScript, better-sqlite3 or llama.cpp during the strip. One strip step = one PR.
- **Mac signing (STACK, resolved from electron-builder #9529):** choose `identity: "-"` + `hardenedRuntime: true` + camera and audio-input entitlements in BOTH `entitlements` and `entitlementsInherit`. Ship native arm64 and x64 mac builds.
- **Windows:** unsigned NSIS; `electron-builder.unsigned-win.json` is the base. Publish SHA-256 of installers.
- **Release flow (STACK):** tag-triggered workflow; per-arch mac artifacts staged, then ONE `publish` job. No `electron-builder --publish always` from parallel jobs.
- **STT binaries (STACK):** mirror `OpenWhispr/whisper.cpp` tag `0.0.12` assets into our own GitHub release, SHA-256 pinned. Default Whisper size is an open spike (not decided).
- **REL-04 / FORK-02 resolution proposed in STATE.md (owner to confirm):** "ask once whether to check GitHub for new versions. If the owner wants the check on by default, FORK-02's network test allows only this repo's releases endpoint."
- **Repo:** `github.com/Metdez/Prompt-engineer` (public).
- **Never ship or offer** OpenWhispr's AGPL `openwhispr-text-edit-*` models (FORK-05 is Phase 6, but Phase 2 must not make them the default path).
- **No regulatory/compliance work** (owner decision).

### Claude's Discretion
- Order and size of the strip PRs, and the tooling used to prune the monoliths.
- How the leak proof is built (grep list, capture method).
- The notify-only updater's implementation, consent storage and trigger.
- Test harness design for the dictation smoke test.
- Which GGML Whisper size is the default (recommend, owner may overrule).

### Deferred Ideas (OUT OF SCOPE)
- Signed/notarised macOS and signed Windows builds, Mac auto-update (V2-04).
- Linux, Windows ARM64.
- Anything in Phases 3-10: MediaPipe/camera, gestures, mode engine, rewrite-model choice and eval, new UI/onboarding design, hotkey rework, history mode tags, tuning.
- Building whisper-server from source (later independence option).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| FORK-02 | No network request to OpenWhispr or any cloud service with default settings, proven with network blocked | Leak inventory (Leak Table), force-local constant, registry/updater/`.env` fixes, static grep gate, OS-level block run, NetLog capture |
| FORK-03 | Cloud sync, accounts, billing, enterprise policy, meetings, notes/agent, mobile removed; dictation still works | Strip order, hub-stub list with importer counts, AST prune tool, per-PR gate |
| FORK-04 | STT and rewrite local by default, no account | Exact settings keys and defaults, guest/local onboarding route, `cleanupMode:"local"` |
| DICT-01 | Local dictation via open-source engine | whisper.cpp `whisper-server` (mirror + SHA pin), whisper-only strip |
| DICT-02 | Download and choose local STT model, size shown first | Registry `whisper.json` sizes + SHA-256 values, `LocalWhisperPicker` already shows size, default-model spike |
| DICT-03 | Paste into focused field on Mac and Windows, clipboard restored | Upstream paste core (`clipboard.js`, Swift/C helpers) kept; Windows WinForms-target smoke test; Mac manual |
| DICT-06 | Pill without focus, Esc cancels | Already upstream (`focusable:false`, `showInactive`, `registerCancelHotkey("Escape")`); regression-guard + manual check |
| DICT-07 | Choose microphone | Already upstream (`microphoneSelectionMode`, `MicrophoneSettings.tsx`); keep through strip |
| REL-01 | Tag builds Mac arm64/x64 + Windows x64 and publishes to GitHub Releases | `release.yml` shape (adapted from upstream), versions verified, single publish job |
| REL-03 | Release page has unsigned-install steps and checksums | Release-notes template, `SHA256SUMS.txt`, Gatekeeper/SmartScreen steps |
| REL-04 | App tells user about newer version, opens download page | Notify-only `updater.js` replacement; `/releases` list (not `/latest`); ask-once consent |
</phase_requirements>

## Summary

The fork is much larger and more tangled than the roadmap's "strip" wording suggests. Static analysis of the pinned clone (1,667 JS/TS files, ~413k lines excluding tests/locales) puts ~714 files / ~180k lines in the obvious removal set, but 159 files that must be kept import into that set. The monoliths carry most of it: `ipcHandlers.js` (23,725 lines, 578 top-level `ipcMain.handle/on` registrations, 104 imports into the removal set), `ControlPanel.tsx` (47), `main.js` (39), `SettingsPage.tsx` (32), `settingsStore.ts` (19), `audioManager.js` (18). Estimated kept-reachable code after the strip is ~180k lines before pruning the monolith bodies and ~100k after. The dictation hook itself (`useAudioRecording.js`) imports enterprise/policy/auth modules. The strip is therefore a long serial chain of PRs, and it needs (a) a regression oracle written first, (b) hub shims so each PR compiles, and (c) a mechanical prune tool for the monoliths (an AST splice using `espree`, already a devDependency).

Four things make Phase 2 cheaper than feared. (1) A "local-only" mode already exists and is wired to onboarding (guest route), the renderer network guard, and the auth client; it is switched by one constant (`ABSENT_SNAPSHOT.localOnly`, `managedDevicePolicy.js:84`). (2) `cliBridge.js` is a loopback HTTP API with `/v1/dictation/start|stop` and `/v1/transcriptions/list`, which is a ready-made smoke-test driver. (3) The existing whisper model download path already enforces `sha256` if the registry entry carries one; the whisper entries have none, and Hugging Face LFS hashes are fetchable. (4) The upstream `release.yml` already uses the staged-artifacts + single `publish` job shape we want; only secrets, Linux, and OAuth steps need removal.

Two traps will bite if missed. `GET /repos/{o}/{r}/releases/latest` ignores prereleases, and Phase 2 publishes a pre-release, so the update notice must use the releases list. And main-process code dynamically loads renderer `.ts` files and lazy-`require`s inside functions, so deletions break only in a packaged build or at first use: the smoke test must run against a packaged (`electron-builder --dir`) app, plus a static dangling-import check.

**Primary recommendation:** Plan Phase 2 as three concurrent tracks over one serial spine. Spine: smoke oracle + leak gate first, then hub shims, then strip PRs one feature at a time, each gated by lint + typecheck + `npm test` + packaged smoke. Tracks beside it: (R) release pipe, (L) leak fixes + local defaults + notify-only updater, (T) STT mirror/pin/default. Force local-only from a constant on day one.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Hotkey capture, push-to-talk key-up | Main process + native helper (Swift globe listener / C key listener) | - | OS-global input; helpers are spawned by `hotkeyManager.js` (Phase 8 owns) |
| Mic capture, recording lifecycle, cancel (Esc) | Renderer (dictation panel: `useAudioRecording.js`, `audioManager.js`) | Main (registers global Escape via `registerCancelHotkey`) | `getUserMedia` lives in the renderer; Esc must work while another app has focus |
| Speech-to-text | Main spawns `whisper-server` on 127.0.0.1 | Renderer invokes over IPC | `whisper.js`/`whisperServer.js`; loopback only (`--host 127.0.0.1`) |
| Cleanup/rewrite LLM | Main spawns `llama-server` on 127.0.0.1 | Renderer builds prompt, invokes `process-local-reasoning` | Prompt built in renderer, executed in main |
| Paste into focused app | Main + native helper (CGEvent / SendInput) | Renderer calls `paste-text` | `clipboard.js` + `macos-fast-paste.swift` / `windows-fast-paste.c` |
| History | Main (SQLite via `better-sqlite3`) | Renderer `HistoryView` + `transcriptionStore` | `database.js` `transcriptions` table |
| Network-egress enforcement | Main (webRequest guard on renderer sessions) | CI (grep + OS-level block) | Guard does not cover main-process Node `fetch`/`https`; OS-level block is the ground truth |
| Update notice | Main (`updater.js`, `net.fetch` to GitHub REST) | Native `dialog` for consent and notice | No renderer UI needed in Phase 2; Phase 7/9 may surface it |
| Model/binary supply chain | Build scripts + our GitHub release (mirror) | Registry JSON carries SHA-256 for models | Pin at build time and at download time |
| Release publishing | GitHub Actions (`release.yml`) | `gh` CLI in one `publish` job | Avoids three-way release-creation races |

## Standard Stack

### Core (all inherited; do not upgrade in this phase)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Electron | `^43.8.3` (lock 43.8.3; npm latest 45.8.2) | Shell | [VERIFIED: package-lock.json] and [VERIFIED: npm registry]. Stay on 43; bump only after v1 (STACK decision). |
| electron-builder | `^26.4.0` (lock 26.15.3; npm latest 26.18.0) | Packaging | [VERIFIED: package-lock.json, npm registry]. 26.15.3 is above 26.0.13, so ad-hoc signing + hardened runtime interplay applies (issue #9529). v27 moves keys under `mac.sign.*` [CITED: electron.build/docs/features/code-signing/code-signing-mac]; stay on 26. |
| whisper.cpp `whisper-server` | `OpenWhispr/whisper.cpp` tag `0.0.12` (published 2026-12-07) | Local STT | [VERIFIED: GitHub API]. `ggml-org/whisper.cpp` has no binary assets (STACK). Mirror to our release. |
| llama.cpp `llama-server` | `b12110` (published 2026-11-04) | Local LLM cleanup | [VERIFIED: GitHub API; pin `src/helpers/llamaCppRelease.js:2`]. Keep; latest tag is b13548 (STACK). |
| `better-sqlite3` | `12.11.1` | History | Keep (STACK). |
| `ffmpeg-static` | 5.3.0 (lock) | Converts recorded audio to WAV for whisper-server | [VERIFIED: `whisperServer.js:28,811`]. Must stay. |
| Node `node:test` + `tsx` | Node 24 (`.nvmrc`), tsx `^4.23.1` | Tests | Keep; no vitest/jest (STACK). |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `semver` | 7.8.x (lock has 7.8.5; npm 7.8.6) | Compare release tag vs `app.getVersion()` in the notify-only updater | Replaces `electron-updater` (which is removed). Add as a direct dependency. `package-legitimacy check`: OK, 1.29B weekly downloads, repo `npm/node-semver`. |
| `espree` | 11.2.0 (already devDependency) | One-off AST splice to prune `ipcMain.handle` blocks and requires | Strip tool only; not shipped. |
| `gh` CLI | preinstalled on runners | `gh release create/upload` in the publish job | Avoids a third-party release action. |
| `ilammy/msvc-dev-cmd` | v1 (1.13.0, 2024-01-01) | MSVC on PATH to compile `windows-key-listener.c`, `windows-fast-paste.c` | Always compile, never use the upstream-repo download fallback. |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Notify-only updater (own ~90 lines + `semver`) | Keep `electron-updater` repointed to our repo | Mac auto-update cannot work unsigned (Squirrel.Mac validates signature, STACK); Windows would re-warn SmartScreen. Removing the dependency also removes `updateHttpExecutor.js` and ~700 lines of policy-coupled code. |
| `gh release create` in one job | `softprops/action-gh-release` (v3.1.0, 2026-12-19) | Extra third-party action to pin and audit; `gh` does the same. |
| Cross-build x64 mac on `macos-latest` (arm64) | Native x64 on `macos-15-intel` | Upstream cross-builds (verified in `release.yml`). Intel runner exists until about Fall 2027 [CITED: github.blog changelog via search]; billing for public repos [ASSUMED] not confirmed. Use only if the cross-built x64 fails. |
| Drop Parakeet/sherpa/Cohere/Ribbon/GPU packs | Keep them | They add 150-180 MB onnxruntime per build [CITED: `afterPack.js` comment], a Swift CoreML build, and Windows CUDA/Vulkan packs (up to 772 MB assets). Not in any requirement. Flagged as owner confirmation (A8). |

**Installation / version verification:**
```bash
npm view semver version                # 7.8.6 (2026-11-02)
npm view electron-builder version      # 26.18.0
npm view electron version              # 45.8.2 (we stay on ^43)
# direct dependency to add in the updater PR:
npm install semver
```
Versions verified 2026-12-20: actions/checkout v7.0.1 (2026-07-20), actions/setup-node v7.2.0 (2026-12-02), actions/upload-artifact v7.0.2, actions/download-artifact v8.0.2, actions/cache v6.1.0, ilammy/msvc-dev-cmd v1.13.0 [VERIFIED: GitHub API]. Runner labels: `macos-latest` = macOS 26 arm64, `windows-latest` = Windows Server 2025 x64 [VERIFIED: github.com/actions/runner-images]. Pin third-party actions by commit SHA (upstream discipline).

## Package Legitimacy Audit

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| semver | npm | 10+ yrs | ~1.29B/wk | github.com/npm/node-semver | OK | Approved (already in lockfile as transitive) |
| espree | npm | - | already devDependency in lockfile (11.2.0) | eslint/espree | not re-checked (existing dependency, dev-only) | Approved, dev-only |

**Packages removed due to [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none
This phase installs one new direct dependency (`semver`); every other package change is a removal. `electron-updater` is removed from `dependencies`. The strip should also drop the AI-SDK/AWS/better-auth/tiptap/qdrant/tinfoil/onnxruntime-node/ps-list families once their last importer is deleted (confirm with a dependency-usage scan at the end of the strip; do not remove by name guess).

## Architecture Patterns

### System Architecture Diagram

```
 push tag vX.Y.Z (on main)
        |
        v
 [release.yml: prepare] -- version in package.json == tag? else fail
        |
   +----+-------------------------+-----------------------+
   v                              v                       v
 [mac arm64 job]            [mac x64 job]            [windows job]
 macos-latest               macos-latest             windows-latest
 npm ci (skip app-deps)     (cross-build, --arch x64) msvc-dev-cmd
 install-app-deps --arch    swiftc --arch x64        compile key-listener + fast-paste (cl)
 swiftc helpers             download whisper(mirror)  download whisper(mirror) + llama (pinned sha)
 download whisper(mirror)   + llama (pinned sha)      npm run build:win (unsigned config)
 + llama (pinned sha)       build:mac --x64            |
 build:mac --arm64          |                          |
        \                   |                          /
         +---- upload-artifact (installer only, hyphenated names) ----+
                                    |
                                    v
                       [publish job: ubuntu-latest]
                       download-artifact -> sha256sum -> SHA256SUMS.txt
                       gh release create --prerelease (v0.x) / release (v1+)
                       --notes-file release-notes.md  + upload assets
                                    |
                                    v
                    GitHub Release (public, not draft)

 running app (default config, nothing leaves the machine)
 hotkey -> main -> start-dictation -> renderer (dictation panel)
        getUserMedia mic -> record -> IPC transcribe-local-whisper
        -> main -> whisper-server 127.0.0.1 -> text
        -> [renderer builds cleanup prompt] -> IPC process-local-reasoning
        -> main -> llama-server 127.0.0.1 -> text (raw text on any failure)
        -> IPC paste-text -> clipboard.js -> native helper (Cmd+V / Ctrl+V)
        -> IPC db-save-transcription -> SQLite
 optional, only after one-time consent dialog:
 main updater -> GET api.github.com/repos/Metdez/Prompt-engineer/releases
        -> semver newer? -> dialog "Open download page?" -> shell.openExternal(releases URL)
 user-initiated only: huggingface.co (model files, SHA-256 verified)
```

### Recommended Project Structure (Phase 2 additions only)
```
.github/
  workflows/release.yml          # tag-triggered pipe (Phase 2)
  workflows/smoke.yml            # packaged dictation smoke + no-cloud gate (Phase 2; ci.yml is Phase 1's)
  release-notes.md               # install steps + checksums header (REL-03)
scripts/
  check-no-cloud.mjs             # static banned-host gate (FORK-02)
  check-imports.mjs              # dangling relative require/import gate (strip safety)
  smoke/dictation-smoke.mjs      # drives packaged app via cliBridge
  smoke/paste-target.ps1         # WinForms TextBox target (Windows)
  smoke/network-proof.mjs        # packaged run under OS-level block
  strip/prune-ipc.mjs            # one-off espree splice tool (may stay uncommitted)
  download-whisper-cpp.js        # repointed to our mirror + sha256 verify
  download-llama-server.js       # sha256 verify added
src/updater.js                   # rewritten: notify-only
src/helpers/whisperCppRelease.js # tag + per-asset sha256
```

### Pattern 1: Force local-only from one constant (the day-one kill switch)
**What:** Flip the "no managed policy" snapshot to local-only. Downstream, three existing mechanisms engage: onboarding routes to the guest path, the auth client refuses to call the auth server, and the renderer webRequest guard cancels every non-loopback request in the default session.
**When to use:** First commit of the leak PR, before any deletion.
**Evidence (verbatim):**
```js
// src/helpers/managedDevicePolicy.js:79-85  [VERIFIED]
const ABSENT_SNAPSHOT = {
  status: "absent",
  managed: false,
  policy: null,
  requireSignIn: false,
  localOnly: false,
};
// src/helpers/effectivePolicyManager.js:131  [VERIFIED]
    localOnly: device.localOnly === true,
// src/helpers/devicePolicyNetwork.js:26-27  [VERIFIED]
  if (!snapshot.deviceReady || snapshot.code === "DEVICE_POLICY_INVALID" || snapshot.localOnly)
    return false;
// src/components/OnboardingFlow.tsx:175-179  [VERIFIED]
  useEffect(() => {
    if (!localOnly || session.currentStepId !== "auth") return;
    setAuthPath("guest");
    goTo("permissions");
  }, [localOnly, session.currentStepId, setAuthPath, goTo]);
// src/lib/auth.ts:23-27  [VERIFIED]
  if (policy.localOnly || policy.code === "DEVICE_POLICY_INVALID") {
    throw Object.assign(new Error(i18n.t("auth.errors.signInDisabledByDevice")), {
      code: "DEVICE_POLICY_BLOCKED",
    });
  }
```
Change `localOnly: false` to `localOnly: true` at `managedDevicePolicy.js:84`. Caveats: (1) the webRequest guard skips the asset-download session and the updater session (`devicePolicyNetwork.js` `installManagedNetworkGuard`: `if (target === assetSession || target === updateSession) return;`) and does not cover main-process Node `fetch`/`https`, so it is a renderer-level backstop, not the proof. (2) `main.js:1688` then awaits the effective-policy promise at startup, so confirm boot does not hang (Roadmap spike).

### Pattern 2: Hub shim, then delete leaves, then delete the shim
**What:** Replace a module that 20-76 files import with a same-named, same-exports "signed-out / allow-all" shim so feature deletions compile; remove the shim and its call sites in the last strip PR.
**Hub modules (importer counts from static analysis of the clone):**

| Hub | Importers | Exports | Shim behaviour |
|-----|-----------|---------|----------------|
| `src/stores/policyRules.ts` (1,004 lines) | 76 | 77 | predicates return allow / local-only constants |
| `src/stores/policyStore.ts` | 63 | store + `refreshEffectivePolicy` | `localOnly:true, deviceReady:true`, `bootstrap` no-op |
| `src/lib/authRequestContext.ts` | 48 | 31 | no-op context helpers |
| `src/hooks/useAuth.ts` | 43 | 1 (`useAuth`) | return `{isSignedIn:false,isLoaded:true,user:null,...}` (already what `localOnly` returns, `useAuth.ts:346-348`) |
| `src/stores/enterpriseIdentityStore.ts` | 40 | 18 | inert store |
| `src/hooks/usePolicy.ts` | 32 | 10 | inert |
| `src/services/cloudApi.ts` | 23 | 15 (`cloudGet/Post/Patch/Delete...`) | reject with `CloudApiError("offline")`; never `fetch` |
| `src/lib/auth.ts` | 22 | 19 | remove `createAuthClient`; stub exports |
| `src/services/managedTranscription.ts` | 13 | 6 | constants (`isManagedTranscriptionActive()` false) |
| `src/helpers/localModelPolicyGate.js` | 13 | - | allow |

These counts are from a regex import scan outside the clone; treat as estimates (A11).

### Pattern 3: AST splice for the monoliths
**What:** `ipcHandlers.js` registers 578 handlers as uniformly 4-space-indented statements (`    ipcMain.handle("name", async (...) => {...});`). Parse with `espree` (`ecmaVersion: "latest"`, `range: true`), delete statements whose first argument is in a delete-list, delete now-unused top-level `require` bindings, run `node --check` + ESLint `no-undef`. Same tool for `preload.js` (`name: (...) => ipcRenderer.invoke("chan", ...)` object members) and class-method removal in `database.js`.
**Keep-list method:** extract `window.electronAPI.<name>` usage from the *kept* renderer set, map name to channel through `preload.js`, keep those channels plus main-internal ones. A first pass with only regex-deleted renderer files still needs 399 channels (of 844 mapped preload names); the number falls as `SettingsPage.tsx`/`ControlPanel.tsx` sections are pruned. Regenerate the list per PR; never hand-maintain it.
**Example (sketch, not tested):**
```js
// scripts/strip/prune-ipc.mjs  (one-off; run outside the clone's node_modules trust boundary)
import { parse } from "espree"; import fs from "node:fs";
const src = fs.readFileSync(process.argv[2], "utf8");
const ast = parse(src, { ecmaVersion: "latest", range: true });
// walk ExpressionStatements: ipcMain.handle("chan", ...) / ipcMain.on("chan", ...)
// collect [start,end] of those whose chan is in DELETE; splice descending; write back.
```

### Pattern 4: Packaged smoke driven by the existing loopback bridge
**What:** Launch the unpacked packaged app with Chromium fake-audio flags and a test env var; read `~/.<app>/cli-bridge.json` for port + token; drive `POST /v1/dictation/start`, wait, `POST /v1/dictation/stop`; assert `GET /v1/transcriptions/list` returns a row whose text contains the spoken phrase.
**Evidence (verbatim):**
```js
// src/helpers/cliBridge.js:500-531  [VERIFIED routes]
      exact("GET", "/v1/health", () => ({ data: { ok: true, version: 1 } })),
      exact("GET", "/v1/dictation/status", () => {
      exact("POST", "/v1/dictation/toggle", async () => {
      exact("POST", "/v1/dictation/start", async () => {
      exact("POST", "/v1/dictation/stop", async () => {
      exact("POST", "/v1/dictation/cancel", async () => {
// cliBridge.js:23 token file:  path.join(os.homedir(), ".openwhispr", "cli-bridge.json")
// cliBridge.js:15-16:  const PORT_RANGE_START = 8200;  const PORT_RANGE_END = 8219;
// cliBridge.js:~260 auth:  const expected = `Bearer ${this.token}`;
```
Chromium flags (via `app.commandLine.appendSwitch` before `ready`, gated by an env var): `--use-fake-device-for-media-stream`, `--use-fake-ui-for-media-stream`, `--use-file-for-fake-audio-capture=<wav>%noloop` [CITED: codereview.chromium.org/2043353002 via search: the file loops by default; `%noloop` stops after one pass]. Electron-specific behaviour is inference (A15). The bridge listens on loopback only with a 32-byte random bearer token. Keep only the dictation, transcriptions and health routes, rename the bridge file path, and start it only when `PE_TEST_BRIDGE=1`, so shipping builds open no local HTTP server.

### Anti-Patterns to Avoid
- **Big-bang delete, fix compile errors after.** The compiler sees dangling imports, not lost behaviour (PITFALLS #2). Each PR must keep the smoke test green.
- **Deleting `src/locales/en/prompts.json` with the locales.** `src/i18n.ts:3` imports `./locales/prompts`; the cleanup prompt lives there. Keep `en`, trim `i18n.ts`.
- **Leaving `files`/`extraResources` stale.** `electron-builder.json` `files` whitelists `src/stores/policyRules.ts`, `src/services/transcriptionBaseUrl.ts`, `model-registry/lib/*.cjs`, `src/updater.js`; main loads renderer `.ts` at runtime (`transcriptionRoute.ts` header: "main uses dynamic import"). A deleted-but-listed file is harmless; a kept-but-unlisted file crashes only in the packaged build.
- **Testing only in dev.** The updater and registry poll run only in packaged builds (`updater.js:58 if NODE_ENV === "development" return`), and `startAuthBridgeServer` only in development. Leaks and missing files show up only packaged.
- **Treating the renderer guard as proof of "nothing leaves".** It misses main-process Node networking and two exempt sessions.
- **Chasing Linux dead code.** Linux is out of scope; remove Linux build/CI/electron-builder targets, leave dead Linux branches inside files other phases own (`hotkeyManager.js`) and in `clipboard.js` (shortcut: dead code stays, risk is size only; upgrade if installer size matters).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Version comparison incl. prerelease | tuple split of "v0.1.0-rc.1" | `semver` (`semver.gt`, `semver.valid`) | Prerelease ordering is the exact case Phase 2 hits (`0.x` pre-releases) |
| Model/binary integrity | new hash module | existing `verifyFileSha256` in `downloadUtils.js` (`expectedSha256` option); add hashes to data | The whisper download path already calls it (`whisper.js:1025`) |
| Release creation / notes / assets | custom API calls | `gh release create ... --prerelease --notes-file` in one job | Race-free, no extra action to audit |
| Intercepting every network call | custom socket hooks | OS-level block (`sandbox-exec` / Windows Firewall) + Chromium NetLog + static grep | Layered; none is complete alone |
| Windows paste assertion | UI automation framework | PowerShell WinForms `TextBox` window, read `.Text` after paste | Deterministic; avoids Notepad tab/AI quirks |
| Hotkey/paste/STT behaviours | rewrite | keep upstream's (`clipboard.js`, helpers, `whisperServer.js`) | This is the product; 1,500 upstream tests cover it |
| TTS test audio | commit a voice recording | generate in CI (`say` on macOS, `System.Speech.Synthesis` on Windows) | Keeps voice data out of a public repo (CLAUDE.md privacy posture) |

**Key insight:** every piece of Phase 2 reuses an existing upstream mechanism (local-only mode, cliBridge, sha256 enforcement, staged release job). The risk is not missing capabilities; it is breaking entangled behaviour while deleting. Spend effort on the oracle and gates, not new features.

## Runtime State Inventory

(Phase 2 is partly a rename/refactor: Phase 1 rebrands, Phase 2 strips and repoints.)

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | Settings persist in renderer `localStorage` (`settingsStore.ts` `readString/readBoolean`), so a stale `transcriptionMode:"openwhispr"` from a previous profile would outlive a changed default. History DB `transcriptions.db` / `transcriptions-dev.db` under `userData` (`database.js:1393-1395`). Model cache `~/.cache/openwhispr/models` hard-coded (`modelDirUtils.js:41,125`). | Code edit: narrow validators so `transcriptionMode`/`cleanupMode` accept only `"local"`. Not a data migration (new product, rebrand gives a new `userData`). Rename the cache dir (Phase 1 rebrand; verify) because the NSIS uninstaller runs `RMDir /r "$PROFILE\.cache\openwhispr\models"` (`resources/nsis/installer.nsh`), which would delete a user's stock-OpenWhispr models. |
| Live service config | None. Upstream cloud config lives on OpenWhispr servers; we never register. | None; verified by the capture test |
| OS-registered state | `openwhispr://` protocol (`electron-builder.json` `protocols`; `main.js` `setAsDefaultProtocolClient`), Windows firewall rule for sherpa written by the NSIS installer, launch-at-login keys (`com.gizmolabs.openwhispr`) | Remove protocol registration and the sherpa firewall rule with the strip; app id comes from Phase 1 |
| Secrets/env vars | Release workflow writes 10 OAuth ids to `.env`, shipped via `extraResources: [".env", ...]`; `main.js` loads `dotenv` from `__dirname/.env` and `userData/.env`. `GH_TOKEN`, 6 `APPLE_*`, 3 `AZURE_*` secrets referenced upstream | Delete `.env` extraResource and the "Create runtime env" step; no secrets needed beyond built-in `GITHUB_TOKEN` |
| Build artifacts / installed packages | `~/.openwhispr/cli-bridge.json` (bridge token file, `cliBridge.js:23`); `resources/bin/*` caches; per-arch `better-sqlite3` caches | Rename the bridge path (test harness only); clear CI caches when download pins change |

## Common Pitfalls

### Pitfall 1: Update notice never fires because `/releases/latest` hides pre-releases
**What goes wrong:** The notify-only updater calls `GET /repos/Metdez/Prompt-engineer/releases/latest`, gets 404 (or an old stable), and never tells anyone while every Phase 2 release is a pre-release.
**Why it happens:** [CITED: docs.github.com/en/rest/releases/releases#get-the-latest-release] "The latest release is the most recent non-prerelease, non-draft release, sorted by the created_at attribute."
**How to avoid:** Call `/releases?per_page=10`, drop `draft`, keep prereleases, pick the highest by `semver`. Unit-test with fixtures containing a prerelease and a draft.
**Warning signs:** Update check returns "up to date" while a newer pre-release is on the page.

### Pitfall 2: Leaks that exist only in packaged builds
**What goes wrong:** Dev runs are clean; the packaged app polls `raw.githubusercontent.com` at launch (`main.js:1650-1672`, `registryLoader.js:65 isEnabled = () => process.env.OPENWHISPR_MODEL_REGISTRY_MODE !== "bundled"`), checks `OpenWhispr/openwhispr` for updates at +3 s then every 4 h (`updater.js:637-648`), and would reach `auth.openwhispr.com` (`auth.ts:31`) if local-only is not forced.
**How to avoid:** Force local-only, delete the registry loader (not an env toggle), replace the updater, run the capture test on `--dir`/installer output.

### Pitfall 3: Whisper model downloads are size-checked only, not hash-checked
**What goes wrong:** `whisper.json` entries have no `sha256`; the downloader's `validateFileSize` has a 10% tolerance (`downloadUtils.js:421-423`). A tampered or truncated-but-plausible model installs.
**How to avoid:** Add `sha256` to each kept whisper entry (values below). `verifyFileSha256` (`downloadUtils.js:279-292`) throws `ERR_MODEL_INTEGRITY` on mismatch. Also pin the Hugging Face URL to a commit revision, not `main` (current repo sha `5359861c739e955e79d9a303bcbc70fb988958b1`, last modified 2024-10-29).

### Pitfall 4: Mirror drift and unverified binaries
**What goes wrong:** `download-whisper-cpp.js` and `download-llama-server.js` fetch via the GitHub API and never check a hash (only the Vulkan pack has pinned digests). A retagged or deleted upstream release breaks CI or ships different bytes.
**How to avoid:** Mirror the three whisper assets into a release on `Metdez/Prompt-engineer` (e.g. tag `deps-whisper-cpp-0.0.12`), verify SHA-256 on download, and pin llama.cpp b12110 digests the same way (values below). Repoint `WHISPER_CPP_REPO` (`scripts/download-whisper-cpp.js:18`).

### Pitfall 5: Asset names with spaces
**What goes wrong:** Product name "Prompt Engine" yields `Prompt Engine-1.0.0.dmg`; GitHub rewrites spaces, so uploaded names differ from the files you hash and from the notes. Upstream hit this and renames in the staging step (`release.yml` comment: "Match electron-builder's GitHub asset naming (spaces -> hyphens)").
**How to avoid:** Set explicit `artifactName` per target with no spaces and an explicit `${arch}`: e.g. `Prompt-Engine-${version}-${arch}.${ext}` (default x64 dmg naming omits arch, A9). Generate `SHA256SUMS.txt` from the final filenames.

### Pitfall 6: Publish job creates a partial release
**What goes wrong:** One leg fails and a release with only some installers exists.
**How to avoid:** `publish` has `needs: [mac-arm64, mac-x64, windows]`, runs only if all succeed; matrix `fail-fast: false` is fine because publish gates. Add a guard that package.json version equals the tag (`node -p "require('./package.json').version"` vs `${GITHUB_REF_NAME#v}`), and that the tagged commit is on `main`.

### Pitfall 7: Build scripts import each other
**What goes wrong:** `scripts/afterPack.js` imports `download-sherpa-onnx` (WINDOWS_ONNXRUNTIME names), `lib/windows-signatures`, `lib/linux-launcher`, `verify-linux-sqlite`; deleting sherpa/Linux scripts makes `electron-builder` crash at the hook.
**How to avoid:** Prune `afterPack.js` and `afterSign.js` (remove `afterSign` entirely: it only verifies Windows signatures) in the same PR as the scripts they import. `afterPack` keeps: mac loose-Mach-O registration for signing, `verifyWindowsKeyListener`, `verifyWindowsFastPaste`, `verifyNoGgmlBesideWhisperServer`, MSVC runtime copy for llama.

### Pitfall 8: Ad-hoc signing silently kills the camera (and mic) without entitlements
**What goes wrong:** Under `identity:"-"` with hardened runtime, `getUserMedia` resolves "live" but delivers no frames. [VERIFIED: electron-builder #9529, closed]: broke at 26.0.13; cause per the PR author: hardened runtime "requires entitlements for" camera and microphone; fixes confirmed: (a) `identity:"-"` + `hardenedRuntime:true` + `com.apple.security.device.camera` and `com.apple.security.device.audio-input` in the entitlements plist, or (b) `identity:"-"` + `hardenedRuntime:false`. `identity:null` works but yields "damaged" warnings on Apple Silicon.
**Detail that resolves the "both plists" question:** in the fork, `entitlements` and `entitlementsInherit` point to the same file (`electron-builder.json:` `"entitlements": "resources/mac/entitlements.mac.plist", "entitlementsInherit": "resources/mac/entitlements.mac.plist"`), so one plist edit covers both. The issue's own success example listed the inherit plist without camera/audio keys, so the issue does not prove the inherit copy needs them; the shared plist makes it moot. The electron-builder docs add: with ad-hoc and hardened runtime, a custom plist must itself include `disable-library-validation` [CITED: electron.build code-signing-mac]; ours already has it.
**Overlap:** `NSCameraUsageDescription` + the camera entitlement are seam **S8** (Phase 1 lands them; Phase 3's spike confirms the winning signing config). Phase 2 owns the rest of the file. Do not edit S8 lines; edit around them (see Open Questions).

### Pitfall 9: Gatekeeper first-run friction and TCC resets
**What goes wrong:** Quarantined unsigned builds are blocked; Control-click Open no longer overrides on Sequoia. Ad-hoc `cdhash` changes every build, so Accessibility, Mic and Camera grants reset on update; paste then fails silently until re-granted (topic 05, multiple sources).
**How to avoid:** Release notes carry the Apple path [CITED: support.apple.com/en-us/102445]: System Settings > Privacy & Security > "Open Anyway", then Open. Also give the quarantine-removal command as the fallback (A10, unverified here): `xattr -dr com.apple.quarantine "/Applications/Prompt Engine.app"`. State "re-grant Accessibility after each update". Windows: SmartScreen "More info > Run anyway".

### Pitfall 10: CI cannot test Mac paste or mic
**What goes wrong:** Hosted macOS has no Accessibility grant (CGEvent paste fails) and no TCC mic status.
**How to avoid:** Per-PR smoke runs on `windows-latest`; Mac paste/Esc/pill/mic are manual on the owner's Mac (record in the verification checklist). Do not make a Mac smoke a required check.

### Pitfall 11: Path-filtered required checks stay "pending"
**What goes wrong:** A required smoke job with `paths:` filters never reports on PRs that skip it, blocking merge.
**How to avoid:** Use upstream's pattern: a cheap scope-detector job (`ci-changes.yml`) that always reports and gates the heavy job via `needs`/`if`; make the aggregate the required check (Phase 1 owns `ci.yml`; coordinate).

## Code Examples

### Release workflow shape (adapted from upstream `release.yml:440-701`, secrets/Linux/OAuth removed)
```yaml
# .github/workflows/release.yml
name: Release
on: { push: { tags: ["v*.*.*"] } }
permissions: { contents: write }
jobs:
  prepare:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: |
          test "$(node -p "require('./package.json').version")" = "${GITHUB_REF_NAME#v}"
  build-macos:
    needs: prepare
    runs-on: macos-latest
    strategy: { fail-fast: false, matrix: { arch: [arm64, x64] } }
    env: { TARGET_ARCH: "${{ matrix.arch }}", CSC_IDENTITY_AUTO_DISCOVERY: "false" }
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with: { node-version-file: .nvmrc, cache: npm }
      - run: npm ci
        env: { SKIP_INSTALL_APP_DEPS: "1" }
      - run: npx electron-builder install-app-deps --arch=${{ matrix.arch }}
      - if: matrix.arch == 'x64'
        run: |
          rm -f node_modules/ffmpeg-static/ffmpeg
          npm_config_arch=x64 node node_modules/ffmpeg-static/install.js
      - run: npm run compile:globe -- --arch ${{ matrix.arch }}
      - run: npm run compile:fast-paste -- --arch ${{ matrix.arch }}
      - run: node scripts/download-whisper-cpp.js --current --platform darwin --arch ${{ matrix.arch }}
      - run: node scripts/download-llama-server.js --current --platform darwin --arch ${{ matrix.arch }}
      - run: npm run build:mac -- --${{ matrix.arch }} --publish never
      - uses: actions/upload-artifact@v7
        with: { name: "release-macos-${{ matrix.arch }}", path: "dist/*.dmg", retention-days: 1 }
  build-windows:
    needs: prepare
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with: { node-version-file: .nvmrc, cache: npm }
      - uses: ilammy/msvc-dev-cmd@v1
      - run: npm ci
        env: { SKIP_INSTALL_APP_DEPS: "1" }
      - run: npx electron-builder install-app-deps
      - run: npm run compile:winkeys
      - run: npm run compile:winpaste
      - run: node scripts/download-whisper-cpp.js --current --platform win32 --arch x64
      - run: node scripts/download-llama-server.js --current --platform win32 --arch x64
      - run: npm run build:win -- --publish never --config electron-builder.unsigned-win.json
      - uses: actions/upload-artifact@v7
        with: { name: release-windows, path: "dist/*.exe", retention-days: 1 }
  publish:
    needs: [build-macos, build-windows]
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/download-artifact@v8
        with: { pattern: "release-*", path: release-assets, merge-multiple: true }
      - env: { GH_TOKEN: "${{ secrets.GITHUB_TOKEN }}" }
        run: |
          cd release-assets && sha256sum * > SHA256SUMS.txt && cd ..
          PRE=""; case "$GITHUB_REF_NAME" in v0.*|*-*) PRE="--prerelease";; esac
          gh release create "$GITHUB_REF_NAME" $PRE --title "$GITHUB_REF_NAME" \
            --notes-file .github/release-notes.md release-assets/*
```
Source: upstream `release.yml` stage/publish structure (read in the clone); action versions [VERIFIED: GitHub API 2026-12-20]; `gh release create` flags [ASSUMED: gh docs not fetched, flags are standard]; prerelease rule follows ROADMAP ("public (not draft) GitHub pre-release" for Phase 2, "public release" for v1.0.0).

### electron-builder changes (diff intent against `electron-builder.json`)
```jsonc
// remove: afterSign, "protocols", linux, flatpak, deb, rpm, win.azureSignOptions, win.forceCodeSigning,
//         publish (no electron-updater), ".env" and every entry for removed helpers in extraResources
"appId": "<from Phase 1>", "productName": "Prompt Engine",
"mac": {
  "target": ["dmg"], "hardenedRuntime": true, "identity": "-", "notarize": false,
  "entitlements": "resources/mac/entitlements.mac.plist",
  "entitlementsInherit": "resources/mac/entitlements.mac.plist",
  "artifactName": "Prompt-Engine-${version}-${arch}.${ext}"
},
"nsis": { "oneClick": false, "allowToChangeInstallationDirectory": true,
          "artifactName": "Prompt-Engine-${version}-x64-setup.${ext}" }
```
Entitlements plist current content (verbatim keys, all kept except calendars): `com.apple.security.cs.allow-unsigned-executable-memory`, `com.apple.security.cs.allow-jit`, `com.apple.security.cs.disable-library-validation`, `com.apple.security.device.audio-input`, `com.apple.security.personal-information.calendars` (remove). Add `com.apple.security.device.camera` (S8, Phase 1) [VERIFIED: file read; camera key name per STACK and issue #9529]. `extendInfo`: rewrite `NSMicrophoneUsageDescription` and `NSAccessibilityUsageDescription`; remove `NSAudioCaptureUsageDescription`, `NSCalendars*`.

### Notify-only updater (replaces `src/updater.js`, keeps the public method names the IPC layer calls)
```js
// Methods called elsewhere [VERIFIED by grep]: setWindowManager, checkForUpdatesOnStartup, cleanup,
// refreshPolicy, checkForUpdates, downloadUpdate, installUpdate, getAppVersion, getUpdateStatus,
// getUpdateInfo, setAutoUpdatesEnabled, deferInstallOnQuit, hasStagedUpdate, restartIntoStagedUpdate,
// and the field isQuittingForUpdate.
const { app, dialog, shell, net } = require("electron");
const semver = require("semver");
const REPO = "Metdez/Prompt-engineer";                       // PROJECT.md: github.com/Metdez/Prompt-engineer
const API = `https://api.github.com/repos/${REPO}/releases?per_page=10`;
const PAGE = `https://github.com/${REPO}/releases/`;
async function newest() {
  const r = await net.fetch(API, { headers: { Accept: "application/vnd.github+json" } });
  if (!r.ok) return null;
  const list = (await r.json()).filter((x) => !x.draft && semver.valid(x.tag_name?.replace(/^v/, "")));
  list.sort((a, b) => semver.rcompare(a.tag_name.replace(/^v/, ""), b.tag_name.replace(/^v/, "")));
  return list[0] ?? null;
}
// notice: only if semver.gt(tag, app.getVersion()) AND html_url.startsWith(PAGE); then shell.openExternal(html_url)
// consent: userData/update-check.json {consent: "yes"|"no"|null}; ask once with dialog.showMessageBox;
//          no net.fetch before consent === "yes". downloadUpdate()/installUpdate() just open the page.
```
Consent trigger: ask once after onboarding ends. `onboarding-set-active` is exposed to main (`preload.js:77 setOnboardingActive: (active) => ipcRenderer.invoke("onboarding-set-active", active)`); using the transition to inactive as the trigger is plausible but unverified (A5). Always validate `html_url` against the repo prefix; never open an arbitrary URL from API JSON.

### Whisper pins (values verified from live APIs 2026-12-20)
Mirror assets and pins, from the GitHub release API `digest` field for `OpenWhispr/whisper.cpp` 0.0.12:
```
whisper-server-darwin-arm64.zip   sha256:1bdd96ee22869f6ee431caab8443ae1b2dc01a44fa0f3507fe44df263a9b77f7
whisper-server-darwin-x64.zip     sha256:b1efa625e8a367588b69044c01f539b990c409c8d7ed7ff4f7bfa4163af12f69
whisper-server-win32-x64-cpu.zip  sha256:843aab59ddcdcbda25f3e3b737f113c8bda4f20857644af37d6207ce087d75c3
```
llama.cpp `b12110` assets the downloader selects (`download-llama-server.js:18-45` patterns), digests from the API:
```
llama-b12110-bin-macos-arm64.tar.gz  sha256:4f5b8de12e0b9516658ca6a5764c6ffb3d7c659c3dd538556b1413c7b4050662
llama-b12110-bin-macos-x64.tar.gz    sha256:c8094268b6bf62f4998f0e45656fd9f5e2d4afb6b1cd0044d761db64be1dd47d
llama-b12110-bin-win-cpu-x64.zip     sha256:98901e327c252875accaf2d1bf364e10e868843b0b63468baad1aa945cdc5da2
```
GGML models, `huggingface.co/ggerganov/whisper.cpp` LFS oids (SHA-256) and byte sizes [VERIFIED: huggingface.co API tree]:
```
ggml-tiny.bin              77,691,713   be07e048e1e599ad46341c8d2a135645097a538221678b7acdd1b1919c6e1b21
ggml-base.bin             147,951,465   60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe
ggml-small.bin            487,601,967   1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b
ggml-large-v3-turbo-q5_0.bin 574,041,195 394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2
ggml-base.en.bin          147,964,211   a03779c86df3323075f5e796cb2ce5029f00ec8869eee3fdfb897afe36c6d002
ggml-small.en.bin         487,614,201   c6138d6d58ecc8322097e0f987c32f1be8bb0a18532a3f88f734d1bbf9c41e5d
```
Registry source today (`model-registry/registry/whisper.json`, verbatim): `"base"` has `"size": "142MB"`, `"expectedSizeBytes": 148000000`, `"downloadUrl": "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin"`, `"recommended": true`, and no `sha256` on any entry. Pin `resolve/5359861c739e955e79d9a303bcbc70fb988958b1/...` and add `sha256`. Compute the remaining sizes' hashes (medium, large, turbo, large-q5) from the same API if those entries are kept.

### Static no-cloud gate (banned hosts; allowlist)
```
BANNED (fail if present in main.js, preload.js, src/**, electron-builder*.json, .github/**, built src/dist/**):
openwhispr\.com | gizmolabs | gizmovoice | OpenWhispr/(openwhispr|model-registry) | raw\.githubusercontent\.com |
api\.(openai|anthropic|groq|x|mistral|cohere|sarvam|elevenlabs|assemblyai|deepgram)\. | generativelanguage\.googleapis |
openrouter\.ai | tinfoil | corti | zoom\.us | cognitiveservices|openai\.azure | gravatar | googleusercontent | vercel-storage | gstatic\.com
ALLOWED: 127.0.0.1 | localhost | huggingface.co | cdn-lfs*.huggingface.co |
         github.com/Metdez/Prompt-engineer | api.github.com/repos/Metdez/Prompt-engineer
```
Host inventory below came from a grep of upstream (`huggingface.co` 42, `github.com` 25, `openwhispr.com` 9, `docs.openwhispr.com` 5, `api.github.com` 5, `auth.openwhispr.com` 3, `api.openwhispr.com` 1, plus ~40 provider hosts).

## Leak Inventory (default configuration, stock fork)

| # | Destination | Trigger | Where (file:line) | Fix |
|---|-------------|---------|-------------------|-----|
| L1 | `auth.openwhispr.com` | Auth client on mount/sign-in | `src/lib/auth.ts:31` `AUTH_URL = import.meta.env.VITE_AUTH_URL \|\| "https://auth.openwhispr.com"`; `authSessionUrl.js:4` | Force `localOnly` (client refuses, `auth.ts:23`); delete `lib/auth.ts` and `better-auth`/`@better-auth/sso` in final strip PR |
| L2 | `api.openwhispr.com`, `*.gizmovoice.ai`, `orukeet.openwhispr.com` | Default modes are cloud: `cleanupMode` default `"openwhispr"` (`settingsStore.ts:2284`), `transcriptionMode` `"openwhispr"` (`:2272`), `cloudTranscriptionMode` `"openwhispr"` (`:2079`), `cleanupCloudMode` `"openwhispr"` (`:2080`) | settings defaults + `docs/network-allowlist.md` "Required by default" | Flip defaults to local (below); delete cloud routes |
| L3 | `raw.githubusercontent.com/OpenWhispr/openwhispr/model-registry-published/v2/manifest.json` | At launch +5 s, every 15 min | `registryLoader.js:8-9`, `:65`, `main.js:1650-1678`; second gate `ipcHandlers.js:19880` | Delete loader, `registryIpc.js`, `registryEnvelope.cjs`, `registrySync.js`, `registryTrustedKeys.json`, `model-registry/` tree and `model-registry:*` scripts; keep `src/models/modelRegistryData.json` as the static catalog |
| L4 | `github.com`/`objects.githubusercontent.com` upstream feed | +3 s then every 4 h, release builds only | `updater.js:67-72` (`owner: "OpenWhispr"`, `repo: "openwhispr"`), `:637-648`; `main.js:2096`; `electron-builder.json` `publish` block | Replace `updater.js` (notify-only); drop `publish` and `electron-updater` |
| L5 | `.env` shipped and loaded | startup | `electron-builder.json:105 ".env"`; `main.js` `require("dotenv").config({ path: path.join(__dirname, ".env") })` | Remove the extraResource and the workflow step; keep the `userData/.env` loader only if still needed by `environment.js` |
| L6 | Cloud analytics when signed in | signed-in only | `AnalyticsService.ts`, `productEvents.js` | Deleted with auth/sync; unreachable while local-only |
| L7 | Avatar/image hosts (passive) | image tags | `src/index.html:17` CSP `img-src ... gravatar.com ... googleusercontent.com ... vercel-storage.com`; `PersonAvatar.tsx:50` | Tighten to `img-src 'self' data:`; delete avatars. (A `connect-src` CSP would also help but interacts with Phase 3 wasm/`file://`; defer, coordinate) |
| L8 | OAuth deep link + dev auth bridge | protocol launch / dev channel | `electron-builder.json` `protocols`; `main.js:1441 startAuthBridgeServer` (dev only), `:1697` | Delete protocol, `oauth*` helpers, auth bridge |
| L9 | `docs.openwhispr.com` (MCP), `openwhispr.com` help/terms/privacy links | agent help, onboarding footer | `productHelp.js`, `OnboardingShell.tsx:395,404` | Delete/repoint links |
| L10 | `huggingface.co` + cdn-lfs | user-initiated model download | registry `downloadUrl`s | Allowed; SHA-256 verify; **not** triggered by default |
| L11 | `github.com` release assets (whisper/llama/GPU packs) | build time; GPU packs at runtime only if user installs | `scripts/download-*.js`; `whisperCudaManager.js:57`, `gpuBinaryManager.js:48` | Build-time only for CPU path; delete CUDA/Vulkan whisper pack managers (non-mac only; no startup network observed) |
| L12 | Loopback servers (not leaks, but surface) | startup | `cliBridge.js` (8200-8219, token), whisper/llama on 127.0.0.1 | Gate cliBridge behind `PE_TEST_BRIDGE=1` |

**Proof plan (layered; none alone is sufficient):**
1. **Static** `scripts/check-no-cloud.mjs` (fast, every PR) over source and the built `src/dist` bundle.
2. **Chromium NetLog:** run packaged app with `--log-net-log=<file>`; fail on any non-loopback host (covers renderer + `net`; misses Node-level `https`, A15).
3. **OS-level block while dictating (the actual FORK-02 test):** Windows: per-program outbound block rules over the app exe and every `resources\bin\*.exe`, then run the smoke (`netsh advfirewall` / `New-NetFirewallRule`; loopback is not filtered by Windows Firewall, A3). macOS: run under a Seatbelt profile that denies non-loopback network (`sandbox-exec -p '(version 1)(allow default)(deny network-outbound (remote ip))(allow network-outbound (remote ip "localhost:*"))'`, deprecated but present; A2) or `pfctl` scoped to a test user. Do not apply a global block on a hosted runner (it cuts the job's own connection).
4. **Owner-Mac capture** of a packaged stock build first (the roadmap spike) to produce the true leak list, then of the final build (`nettop`/`lsof -i` sampling or Little Snitch).

## Defaults to Flip (exact keys, from `src/stores/settingsStore.ts` read this session)

| Key | Current default (line) | New default | Note |
|-----|------------------------|-------------|------|
| `transcriptionMode` | `"openwhispr"` (2272) | `"local"` | validator accepts `openwhispr \| providers \| local \| self-hosted`; narrow to `local` |
| `cleanupMode` | `"openwhispr"` (2284) | `"local"` | validator also accepts `providers \| self-hosted \| enterprise`; narrow to `local` |
| `useLocalWhisper` | `false` (2051) | `true` | mirrored to meeting/upload scopes by `setCloudTranscriptionForAllScopes({ useLocalWhisper: true })` (`localSetupSettings.ts`), meetings/uploads are removed |
| `localTranscriptionProvider` | `"whisper"` (`readLocalProvider`, 320-323) | keep `"whisper"` | drop `"nvidia"`/`"cohere"` branches |
| `whisperModel` | `"base"` (2052) | decided by STT spike | see Open Questions |
| `cloudTranscriptionMode` / `cleanupCloudMode` | `"openwhispr"` (2079, 2080) | delete keys | only meaningful for cloud modes |
| `cleanupProvider` | `"openai"` (2106) | local provider id (Phase 6 data) | must match the registry's local provider for `cleanupModel` |
| `cleanupModel` | `""` (2105) | Phase 6 default model id | empty means "unconfigured"; upstream falls back to raw text (test `audioManagerCleanupUnconfigured`) |
| `useCleanupModel` | `true` (2103) | keep | |
| `useDictationAgent` | `true` (2104) | `false` / delete | agent is stripped |
| `autoUpdatesEnabled` | `true` (2217) | delete; replaced by consent file | |
| `telemetryEnabled` | `false` (2204) | delete | no consumer outside settings plumbing (topic 02) |
| `isSignedIn` | `false` (2269) | delete | |

The inference-scope mapping is `dictationCleanup` -> store keys `cleanupMode`, `cleanupProvider`, `cleanupModel`, ... (`src/config/inferenceScopes.ts`), written by `setResolvedLLMConfig(scope, { mode: "local", provider, model })` (`settingsStore.ts:3769-3794`).

**Onboarding:** `getOnboardingRoute` for the guest path is `["auth", "permissions", "dictation-hotkey", "setup-choice"]`, then `SETUP_ROUTES.local = ["local-setup"]` (`flow.ts:121-125, 239-262`). With `localOnly` forced, the route becomes permissions -> hotkey -> local-setup. Make Phase 2's route exactly that (skip `setup-choice` via `skipSetupChoice`), and leave redesign to Phases 7/9 (UI-05; S10 mount lines). `localSetupTable.json` (`"dictation": { "english": "openwhispr-ribbon-1", ... "other": "small", "olderMac": "small" }`, `"cleanup": "openwhispr-text-edit-2b-v1-q4_k_m"`) defaults to OpenWhispr's own Ribbon model and AGPL text-edit model; the dictation column must become a Whisper id (Phase 2), the cleanup column is Phase 6's.

## Strip Plan (serial spine)

Each PR passes: `npm run lint`, `npm run typecheck`, `npm test` (with tests of deleted features deleted in the same PR), `scripts/check-imports.mjs`, `scripts/check-no-cloud.mjs`, packaged smoke on Windows. Run the Windows smoke against `electron-builder --dir` output, never `npm run dev`.

| Step | Delete / change | Cut points (verified) | Risk |
|------|-----------------|-----------------------|------|
| 0 | Oracle: smoke harness + two static gates, green on the unmodified fork | `cliBridge.js` routes above | Low |
| 1 | Leaves, zero importers from kept code: `openwhispr-mobile/`, `docs/`, `design/`, `examples/`, `agent-skills/`, `nix/`, `flake.*`, `cleanup.js`, eval/benchmark scripts, non-`en` locales (keep `src/locales/en/prompts.json`, trim `i18n.ts`/`prompts.ts`/`translations.ts`/`uiLanguages.ts`), non-needed `.github/workflows/*` (keep `ci-changes.yml` pattern idea), Linux build targets | none | Low |
| 2 | Leak PR (Track L): force local-only constant; flip defaults; delete registry loader; replace updater; remove `.env`/protocol/auth bridge; tighten CSP; add banned-host gate | `main.js:1650-1678`, `:2096`, `:1697`; `managedDevicePolicy.js:84`; `settingsStore.ts:2051..2284`; `src/index.html:17` | Low-Med |
| 3 | Hub shims (Pattern 2) so later PRs compile | table above | Med |
| 4 | Leaf UI: billing, referral, leaderboard, wrapped, insights, upgrade prompts | `ControlPanel.tsx` nav (47 removal imports), `controlPanelNav.ts` | Low-Med |
| 5 | Calendars -> meetings (+ `native/meeting-aec-helper`, ~40 requires in `ipcHandlers.js:47,85-92,362-433,483-491,1018`; `main.js:348-370` per topic 02; compile/download scripts) -> notes/spaces/qdrant -> agent/chat/connectors/skills (decouple `isAgentThinking` at `App.jsx:482` first) | monoliths via Pattern 3 | Med-High |
| 6 | Cloud STT + cloud LLM providers; Parakeet/sherpa/Cohere; hand-edit `audioManager.js` routing to local only; `ReasoningService.ts`/`services/ai/` | `audioManager.js` (18 removal imports), `ipcHandlers.js` | **High** (routes dictation) |
| 7 | Delete shims and the auth/policy/sync/workspace/enterprise code; prune `database.js` of calendar/note/sync logic but do NOT drop existing tables/columns (additive-only schema rule; account columns stay inert) | `database.js` 11 removal imports; `windowManager.js` 4 | High |
| 8 | Dependency + `files` + `extraResources` + build-script prune; installer size check | `package.json`, `electron-builder.json` | Med |

Native helpers to keep: mac `macos-globe-listener`, `macos-fast-paste`, `macos-window-bounds` (permission guide, `settingsWindowState.js:19`); Windows `windows-key-listener`, `windows-fast-paste`. Drop: audio-tap, calendar-listener, mic-listener, media-remote(+adapter), managed-policy, meeting-chat, text-monitor, parakeet-coreml, disclaim-exec, all `windows-*` meeting helpers, Linux helpers. Minimal build chains: `prebuild:mac` = `compile:globe`, `compile:fast-paste`, `compile:window-bounds`, `compile:mac-icon`, `download:whisper-cpp`, `download:llama-server`; `prebuild:win` = `compile:winkeys`, `compile:winpaste`, `download:whisper-cpp`, `download:llama-server`. Remove from all chains: sherpa-onnx, yt-dlp, qdrant, meeting-aec-helper, minilm, diarization, whisper-vad (default `dictationSileroEnabled` is `false`, `settingsStore.ts:2231`), brand-fonts. `scripts/build-windows-key-listener.js` and `build-windows-fast-paste.js` fall back to downloading from `OpenWhispr/openwhispr` (`download-windows-key-listener.js:22`, `download-windows-fast-paste.js:23`): delete those download fallbacks; `afterPack` already fails the build if the exe is missing.

Estimated size after the strip (method: regex-defined removal set, reachability from `main.js`/`preload.js`/`src/main.jsx`, scratch script outside the clone): ~549 files / ~182k lines before pruning monolith bodies; dominated by `src/helpers` (~94k), `src/components` (~45k). Treat as order-of-magnitude (A11).

## Dictation Core, Paste and History (what DICT-* needs; all already upstream)

| Item | Upstream implementation (verified) | Phase 2 action |
|------|------------------------------------|----------------|
| Local STT | `audioManager.processWithLocalWhisper` -> `transcribe-local-whisper` -> `whisper.js`/`whisperServer.js`; server args include `"--host", "127.0.0.1"` (`whisperServer.js:244`) | Keep; whisper-only; add SHA pins |
| Model picker with size | `LocalWhisperPicker.tsx:187` `description: model.size_mb ? \`${model.size_mb}MB\` : info.size`; registry `size` strings | Keep through strip; verify visually on owner's Mac (DICT-02) |
| Microphone choice | `microphoneSelectionMode` (`"system" \| "built-in" \| "specific"`), `selectedMicDeviceId` (`settingsStore.ts:2186-2194`), `components/ui/MicrophoneSettings.tsx` | Keep (DICT-07) |
| Pill, no focus | `windowConfig.js:198 focusable: false`; `windowManager.js:247, 1774, 2112 showInactive()` | Do not touch; manual check |
| Esc cancel | `useAudioRecording.js:580 registerCancelHotkey?.("Escape")`; `App.jsx:390-396` | Keep; manual check |
| Paste | `clipboard.js` `pasteText :1079`, `pasteMacOS :1292`, `pasteWindows :1544`; Swift `macos-fast-paste.swift` (CGEvent Cmd+V, `TransientType` at `:194`); C `windows-fast-paste.c` (SendInput Ctrl+V / Ctrl+Shift+V by window class) | Keep untouched. Restore timing `RESTORE_DELAYS` (`clipboard.js:52-61`): `darwin_after_read: 50, darwin: 450, win32_pwsh: 500`; restore only after the target's read is seen. DICT-03 "clipboard restored" and topic 19's "never restore an unconfirmed paste" are both satisfied by this logic; do not simplify it. |
| History | `database.js:3092 saveTranscription(text, rawText, {...})` inserts with `account_id` null when signed out (`_accountSpokenUnder`), IPC `db-save-transcription` (`ipcHandlers.js:3395`), read `db-get-transcriptions` (`:3410`), UI `HistoryView.tsx` | Keep; works signed-out. Mode columns are S6 (Phase 1/9) |
| Interaction with removed features | `useAudioRecording.js` imports `enterpriseIdentityStore`, `policyRules`, `managedTranscription`, `policyStore`, `authRequestContext`, `sttConfigPolicy` | Shims in step 3, remove calls in step 7 |

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Node built-in `node:test` through `tsx` (`node --import tsx --test`); no vitest/jest (STACK) |
| Config file | none; glob in `package.json` `test` script: `node --import tsx --test "test/**/*.test.js" "model-registry/test/*.test.cjs"` (Phase 1 widens the glob to `*.test.{js,ts}`; drop the `model-registry` arg when `model-registry/` is deleted) |
| Quick run command | `node --import tsx --test test/scripts/<file>.test.js test/helpers/<file>.test.js` plus `npm run lint` |
| Full suite command | `npm test && npm run typecheck && node scripts/check-imports.mjs && node scripts/check-no-cloud.mjs` |
| Existing infra | ~1,504 upstream test files (`test/helpers` 782, `components` 326, `services` 120, `utils` 70, `stores` 58, `lib` 58, `hooks` 55) [VERIFIED: file count]; Electron stubbed by patching `Module._load` (`test/helpers/accountOwnershipDatabase.test.js:1-12`) |

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| FORK-02 | No banned host in source/bundle/config | static | `node scripts/check-no-cloud.mjs` | ❌ Wave 0 |
| FORK-02 | Packaged dictation with outbound blocked; NetLog has only loopback | integration | `node scripts/smoke/network-proof.mjs` (Windows runner) | ❌ Wave 0 |
| FORK-02/REL-04 | Updater makes no request before consent | unit | `node --import tsx --test test/helpers/updaterNotify.test.js` | ❌ Wave 0 |
| FORK-03 | No dangling relative `require`/`import`; deleted dirs absent | static | `node scripts/check-imports.mjs` | ❌ Wave 0 |
| FORK-03 | Dictation works after each strip PR (start, STT, history row) | packaged smoke | `node scripts/smoke/dictation-smoke.mjs <app>` | ❌ Wave 0 |
| FORK-04 | Defaults are local; validators reject cloud values | unit | `node --import tsx --test test/stores/localDefaults.test.js` | ❌ Wave 0 (store tests exist in `test/stores/`) |
| DICT-01/02 | whisper model download verifies SHA-256; mismatched hash rejected; every entry has `sha256` | unit | `node --import tsx --test test/helpers/whisperModelPins.test.js` | ❌ Wave 0 |
| DICT-02 | Registry sizes present for every offered whisper model | unit | same file | ❌ Wave 0 |
| DICT-03 | Paste lands in a focused text field; clipboard restored (Windows) | integration | `smoke.yml` windows leg + `scripts/smoke/paste-target.ps1` | ❌ Wave 0 |
| DICT-03/06/07 | Mac paste, pill never focuses, Esc cancels, mic pick, model size shown | manual-only (TCC/Accessibility not grantable on hosted runners; needs real mic/UI) | owner's Mac checklist | n/a |
| REL-01 | Tag workflow builds all three installers and publishes | CI dry-run | push `v0.0.0-rc.N` tag on a branch/fork, or `workflow_dispatch` with `dry_run` input that skips `gh release create` | ❌ Wave 0 |
| REL-03 | Notes include both unsigned-install paths and `SHA256SUMS.txt` lists every asset | unit | `node --import tsx --test test/scripts/releaseNotes.test.js` | ❌ Wave 0 |
| REL-04 | semver pick over mixed prerelease/draft list; only repo-prefixed URL opened | unit | `updaterNotify.test.js` | ❌ Wave 0 |

Voice fixture: generate a WAV in CI (`say -o`/PowerShell `System.Speech`), not committed. Smoke asserts a keyword from a fixed phrase appears in the history row text (whisper `tiny`, pinned hash, cached with `actions/cache`). The rewrite leg (llama-server with a small GGUF) runs on tags/nightly, not every PR (CPU minutes).

### Sampling Rate
- **Per task commit:** the touched file's tests + `npm run lint` + `check-imports` + `check-no-cloud` (all under ~1 min).
- **Per wave merge / strip PR:** full suite + packaged Windows smoke (~10-15 min, est.).
- **Phase gate:** all of the above green, `network-proof` green, release dry-run green, one real pre-release published, owner-Mac checklist signed off.

### Wave 0 Gaps
- [ ] `scripts/smoke/dictation-smoke.mjs`, `paste-target.ps1`, `network-proof.mjs`, `.github/workflows/smoke.yml`
- [ ] `scripts/check-no-cloud.mjs`, `scripts/check-imports.mjs`
- [ ] `test/helpers/updaterNotify.test.js`, `test/stores/localDefaults.test.js`, `test/helpers/whisperModelPins.test.js`, `test/scripts/releaseNotes.test.js`
- [ ] gated cliBridge (`PE_TEST_BRIDGE`) + fake-audio switches behind the same env var

## Security Domain

`security_enforcement` is enabled (absent = enabled), ASVS level 1, block on high.

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V1 Architecture / V14 Configuration | yes | Remove network surface; static banned-host gate; trimmed `files`/`extraResources`; CSP `img-src 'self' data:`; no `.env` shipped |
| V2/V3 Authentication, Session | no (removed) | Accounts deleted; confirm no token store, no cookie migration remains |
| V4 Access Control | yes (local) | Loopback bridge: loopback-only socket check + 32-byte bearer + `crypto.timingSafeEqual` (`cliBridge.js`); gated by `PE_TEST_BRIDGE` |
| V5 Input Validation | yes | Validate the GitHub API response (`semver.valid`, draft filter) and `html_url` prefix before `shell.openExternal`; IPC handlers keep `isFromWindow` sender checks (`ipcSender.js`) |
| V6 Cryptography | yes | SHA-256 only, via Node `crypto` (`verifyFileSha256`); never hand-roll |
| V10 Malicious code / V12 Files | yes | Pin and verify downloaded binaries and models; mirror release; third-party actions pinned by SHA; `lockfile-lint` workflow optional |
| V13 API | yes | Update check hits one fixed endpoint after consent |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Tampered or retagged native binary / model | Tampering | Mirror + SHA-256 in code (binaries) and registry (models); revision-pinned HF URLs |
| Spoofed update notice opens a hostile URL | Spoofing | Open only `https://github.com/Metdez/Prompt-engineer/releases/...`; ignore API-provided hosts |
| Local web server abused by other local processes | Elevation | Loopback + token + off by default |
| Unsigned installer substitution | Tampering | Publish `SHA256SUMS.txt`; document `shasum -a 256` / `Get-FileHash` |
| Silent cloud egress via main-process Node HTTP | Information disclosure | OS-level block test in CI, not just the renderer guard |
| Dependency compromise via new package | Tampering | One new dep (`semver`, legitimacy OK); `npm ci` with lockfile |
| Local history in plaintext SQLite | Information disclosure | Accepted (local-first); retention settings exist (`dataRetentionEnabled`, `transcriptRetentionDays`); no cloud |

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| electron-builder auto ad-hoc signing with hardened runtime off | Ad-hoc sign applies hardened runtime, so camera/mic need entitlements | 26.0.13 (issue #9529, closed Feb 2026) | Plist must carry `device.camera` + `device.audio-input` |
| electron-builder flat `mac.identity` | `mac.sign.identity` | v27 | Stay on ^26 for v1 |
| Control-click Open to bypass Gatekeeper | System Settings > Privacy & Security > Open Anyway | macOS Sequoia | Release notes must give the new path |
| macOS-13 Intel runner | `macos-15-intel` (to about Fall 2027) | Dec 2025 | Prefer arm64 cross-build |
| `actions/*@v4` | checkout v7, setup-node v7, cache v6, upload v7, download v8 | 2026 | Use verified versions |

**Deprecated/outdated:** `electron-updater` for our unsigned Mac distribution (cannot update); upstream `release.yml` as-is (701 lines, Azure/Apple/OAuth secrets); `/releases/latest` for a pre-release channel.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Default Whisper model: recommend `base` (142 MB, upstream `recommended: true`, `settingsStore.ts:2052`) for first run, with `small` as the quality option, pending a measured spike on 15-20 technical prompts (WER + latency) on the owner's Mac and a hosted CPU Windows runner | Defaults, Open Questions | Slower/less accurate first dictation; owner decision |
| A2 | `sandbox-exec` with a loopback-only network profile can run the packaged Electron app on macOS for the block test | Leak proof | Mac block test falls back to manual `pfctl`/Little Snitch capture |
| A3 | Windows Firewall per-program outbound block does not filter loopback, so whisper/llama on 127.0.0.1 keep working | Leak proof | Smoke fails under block; use a different block method |
| A4 | A hosted `windows-latest` job has an interactive desktop where SendInput into a WinForms window works | Validation | Windows paste smoke not possible in CI; fall back to manual physical-machine check (already a Phase 10 dependency) |
| A5 | `onboarding-set-active(false)` in main is a reliable "onboarding finished" trigger for the one-time update-consent dialog | Updater | Consent dialog appears at the wrong time; use a tray menu item or first-idle trigger |
| A6 | Ad-hoc + hardened runtime + one shared plist with camera/audio-input delivers camera frames on a browser-downloaded build | Release | Phase 3 spike decides; fallback `hardenedRuntime:false` (one line) |
| A7 | OpenWhispr's fork of whisper-server carries needed patches, so rebuilding from `ggml-org/whisper.cpp` is not a drop-in | Mirror | Mirror is unnecessary; could build from source later |
| A8 | Owner accepts dropping Parakeet/sherpa/Cohere/Ribbon engines and GPU packs for v1 (whisper CPU/Metal only) | Standard Stack | Re-adding a second engine is a large PR |
| A9 | electron-builder default x64 dmg name omits the arch suffix | Pitfall 5 | Harmless if wrong (explicit `artifactName` used anyway) |
| A10 | `xattr -dr com.apple.quarantine <app>` clears the quarantine block | Release notes | Wrong command in notes; test on owner's Mac before publishing |
| A11 | Importer counts, 714/180k removal set, 549-file kept set are estimates from a regex import scan (not a build) | Strip Plan | Real churn differs; plans should re-measure |
| A12 | `gh release create --prerelease --notes-file` flags behave as written | Code Examples | Trivial fix in CI |
| A13 | `macos-15-intel` is free for public repos | Alternatives | Cost surprise only if used |
| A14 | Hosted runners can download the ~75 MB `ggml-tiny.bin` from Hugging Face reliably (cached) | Validation | Flaky smoke; mirror the tiny model to our release |
| A15 | Chromium fake-audio flags and `--log-net-log` work under Electron 43 when set via `appendSwitch` before `ready`; NetLog does not capture main-process Node `https` | Pattern 4, Leak proof | Smoke needs a different audio injection (e.g. cliBridge file transcribe `/v1/transcribe` as a fallback path that bypasses the mic) |

## Open Questions

1. **Ownership of whisper/registry data between Phase 2 and Phase 6.**
   - Known: ROADMAP row 6 gives Phase 6 "the local model-catalogue data (registry data, setup table, cleanup prompt profiles)"; DICT-02 and the whisper SHA pins are Phase 2.
   - Unclear: `model-registry/registry/whisper.json`, `src/models/modelRegistryData.json` and `localSetupTable.json` hold both speech and LLM entries.
   - Recommendation: Phase 2 owns the `whisper*` entries and `localSetupTable.json` `models.dictation`; Phase 6 owns `local-gguf` entries and `models.cleanup`. Disjoint keys merge cleanly. Record in `FORK-DIFFS.md`.

2. **S8 overlap.** Phase 1 lands camera plist/`NSCameraUsageDescription`/extraResources lines (S8); Phase 2 trims `extraResources` and edits `electron-builder.json` around them. Recommendation: Phase 2 edits only non-S8 lines; run a frozen-lines diff check (marker form is Phase 1's decision).

3. **Default Whisper size** (A1). Recommend the spike inside plan P2-04; do not block other work.

4. **Keep `cliBridge` as a gated test harness?** Recommended yes (smallest path to a packaged smoke test). If the owner prefers zero local servers, the fallback is a main-process `PE_SMOKE=1` script that calls the same IPC. Needs confirmation.

5. **Update check default.** STATE.md proposes ask-once. Confirm that the first-run native dialog is acceptable and that "no" means no network call ever.

6. **Dropping Parakeet/GPU packs (A8).** Confirm with owner; CLAUDE.md says nothing handed over is cut without asking, and these are upstream extras, not owner-handed items.

7. **First pre-release version number.** `package.json` version must equal the tag; pick the Phase 2 pre-release (suggest `v0.1.0`) and decide who bumps it.

8. **macOS Intel build verification.** Cross-built x64 cannot be run on the arm64 runner except under Rosetta; REL-05 (Phase 10) covers a clean-Mac check, but the owner has no Intel Mac stated. Rosetta smoke is a partial proxy only.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | scripts, tests | ✓ (host) | `.nvmrc` = 24 | none needed |
| `gh` CLI | publish job, mirror upload | runners ✓ (host not probed) | - | GitHub web UI |
| GitHub API / HF API | pins, release | ✓ (queried 2026-12-20) | - | - |
| Xcode / swiftc | mac helpers | `macos-latest` ✓ (upstream builds there) | - | - |
| MSVC (`cl`) | windows helpers | via `ilammy/msvc-dev-cmd@v1` | - | MinGW/Clang paths exist in build scripts |
| Windows physical machine | REL-06 (Phase 10), real-hardware paste | ✗ (STATE blocker) | - | hosted `windows-latest` covers build, smoke, firewall block |
| Owner's Mac | Mac paste/Esc/pill/mic, stock traffic capture, Gatekeeper test | ✓ (owner) | - | none for DICT-03 Mac criteria |
| Apple Developer ID / Azure signing | not used | ✗ by design | - | ad-hoc / unsigned |

**Missing dependencies with no fallback:** the owner's Mac for the Mac-only criteria (manual).
**Missing dependencies with fallback:** physical Windows (hosted runner now, borrowed machine in Phase 10).

## Project Constraints (from CLAUDE.md)

- GSD workflow for everything; research before building; Ponytail (smallest change that fully works); Mobbin first for any design (not this phase).
- The project folder name ends with a space: always quote paths. The GSD commit tool fails here; use plain `git`.
- Repo is public. Never commit `Hand signles/` or any camera frame; no voice recordings (generate TTS in CI).
- Fully local, no accounts/telemetry; camera only while recording; never name an emotion; paste hygiene (one paragraph, no trailing newline, never press Enter, raw transcript on failure); Mac and Windows only; no regulatory/compliance work.
- Do not use OpenWhispr's `openwhispr-text-edit-*` models (AGPL, ignore mode instructions). OpenWhispr defaults to cloud; our fork must default to local.
- Models: Fable orchestrates, Opus executes, Sonnet researches. Nothing handed over is cut or deferred without asking the owner; compare shipped vs requirement item by item before "done".
- Low coupling between phases; every change goes through a pull request merged to `main`.
- Do not bump Electron, TypeScript, better-sqlite3 or llama.cpp during the strip (STACK).

## Suggested Plan Decomposition (for the planner; not binding)

| Plan | Contents | Reqs | Parallel? |
|------|----------|------|-----------|
| P2-01 | Spikes and oracle: stock packaged-build traffic capture (owner Mac), force-local boot, smoke harness vs unmodified fork on Windows runner, gated cliBridge, first unsigned pre-release of the rebranded unstripped fork | FORK-02, REL-01 | first; blocks the strip spine |
| P2-02 | Release pipe: electron-builder rewrite, build-script pruning, `release.yml`, publish job, release notes + checksums, version==tag guard, dry-run | REL-01, REL-03 | parallel with P2-03/04 |
| P2-03 | Leak fixes + local defaults + notify-only updater + static no-cloud gate | FORK-02, FORK-04, REL-04 | parallel; touches `main.js:1650-1678, 2096`, `settingsStore.ts` defaults, `updater.js` |
| P2-04 | STT: whisper mirror + pins, SHA-256 on models, default-size spike, whisper-only pickers, DICT-02/06/07 verification | DICT-01, DICT-02, DICT-06, DICT-07 | parallel; touches `whisper*.js`, whisper registry data |
| P2-05..P2-08 | Strip spine (steps 3-8 above), strictly serial: they all touch `ipcHandlers.js`, `main.js`, `preload.js`, `audioManager.js` | FORK-03 | serial |
| P2-09 | Windows paste smoke, network-blocked packaged proof, owner-Mac checklist, final pre-release | DICT-03, FORK-02 | after spine |

## Sources

### Primary (HIGH confidence)
- Upstream clone at `34ff0ff` (v1.12.7), read this session: `package.json`, `electron-builder.json`, `electron-builder.unsigned-win.json`, `resources/mac/entitlements.mac.plist`, `resources/nsis/installer.nsh`, `scripts/afterPack.js`, `afterSign.js`, `download-whisper-cpp.js`, `download-llama-server.js`, `lib/download-utils.js`, `.github/workflows/release.yml` (440-701), `main.js`, `src/updater.js`, `src/helpers/{registryLoader,managedDevicePolicy,effectivePolicyManager,devicePolicyNetwork,cliBridge,whisperServer,whisperCppRelease,llamaCppRelease,downloadUtils,clipboard,database,ipcHandlers,sessionHeaders,modelDirUtils}.js`, `src/stores/settingsStore.ts` (2040-2330, 3769-3794), `src/lib/auth.ts`, `src/components/OnboardingFlow.tsx`, `src/components/onboarding/{flow,localSetupSettings}.ts`, `src/index.html`, `model-registry/registry/whisper.json`, `docs/network-allowlist.md`.
- Project docs: `ROADMAP.md`, `REQUIREMENTS.md`, `STATE.md`, `PROJECT.md`, `STACK.md`, `PITFALLS.md` (#1, #2, #11, #16, #24), `ARCHITECTURE.md` (seams S1-S11), topics 01, 02, 05, 19, 20.
- GitHub API 2026-12-20: `OpenWhispr/whisper.cpp` 0.0.12 assets and `digest`s; `ggml-org/llama.cpp` b12110 asset digests; latest versions of `actions/checkout`, `setup-node`, `upload-artifact`, `download-artifact`, `cache`, `ilammy/msvc-dev-cmd`, `softprops/action-gh-release`.
- Hugging Face API 2026-12-20: `ggerganov/whisper.cpp` tree (LFS oids and sizes), repo sha.
- npm registry 2026-12-20: electron 45.8.2, electron-builder 26.18.0, electron-updater 6.8.11, semver 7.8.6; `gsd-tools package-legitimacy check`: semver OK.
- https://github.com/electron-userland/electron-builder/issues/9529 (closed Feb 19, 2026).
- https://docs.github.com/en/rest/releases/releases#get-the-latest-release

### Secondary (MEDIUM confidence)
- https://www.electron.build/docs/features/code-signing/code-signing-mac (ad-hoc, identity null, `disable-library-validation`; page documents v27 `mac.sign.*` keys)
- https://github.com/actions/runner-images (runner labels and architectures)
- https://support.apple.com/en-us/102445 (Open Anyway steps; the page as fetched does not state the one-hour window or the Control-click change)
- GitHub changelog via search (Intel macOS support through macOS 15 image retirement, Fall 2027)
- https://codereview.chromium.org/2043353002 via search (`%noloop`)

### Tertiary (LOW confidence)
- Static-analysis counts and sizes (scratch scripts, regex-based): A11
- Windows Firewall loopback behaviour, `sandbox-exec` with Electron, Node-level coverage of NetLog: A2, A3, A15
- Search-tool provider tier for web results is not authoritative; no `research-store` caching was used (no MCP research providers are configured in `.planning/config.json`).

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH. Everything is inherited, versions and pins read from files and registries.
- Architecture / strip order: MEDIUM. Coupling is measured by import scan, not by a compiling strip branch.
- Release pipe: MEDIUM. Upstream workflow shape verified; packaged ad-hoc camera behaviour awaits Phase 3's spike.
- Leak proof method: MEDIUM-LOW until the stock-build capture and the OS-level block are actually run.
- Pitfalls: HIGH for the ones verified in code or docs (updater/prerelease, pins, S8 overlap), MEDIUM for CI-environment ones.

**Research date:** 2026-12-20
**Valid until:** 2027-01-19 (30 days; action versions and release-asset digests are the fast-moving parts)
