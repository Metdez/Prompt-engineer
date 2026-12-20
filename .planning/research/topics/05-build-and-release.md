# 05 — Building and releasing the fork

Source read: `/private/tmp/claude-501/s/124784097978/scratchpad/openwhispr-src` (v1.12.7, Electron ^43.8.3, electron-builder ^26.4, electron-updater ^6.8.11, Node 24 per `.nvmrc`). Nothing was run. **[V]** = verified in code or on a fetched page this session. **[U]** = unverified (from background knowledge).

## 1. How the build works

**Scripts** (`package.json:10-85`): `build:mac:arm64` / `build:mac:x64` / `build:win` each run a long `prebuild:*` chain, then `vite build` (renderer in `src/`), then `electron-builder`. The chain is `compile:native` → `download:*` for every bundled binary. `postinstall` runs `patch-package` plus `electron-builder install-app-deps`, which rebuilds `better-sqlite3` for Electron. **[V]**

**Native helpers.**
- **macOS Swift:** `scripts/lib/build-macos-swift-binary.js` runs `swiftc` on `resources/macos-*.swift`. Targets are `arm64-apple-macosx11.0` or `x86_64-apple-macosx10.15`, picked with `--arch` or `TARGET_ARCH`. Output goes to `resources/bin/`. It is cross-compiled per arch on a single `macos-latest` runner. **[V]**
- **macOS helpers we need:** `macos-globe-listener` (key-up events) and `macos-fast-paste` (Cmd+V via CGEvent). `macos-disclaim-exec.c` is in `resources/`. I did not trace what it does. **[V]** that the file exists.
- **Windows C:** `scripts/build-windows-key-listener.js` first tries to compile with `cl` (MSVC), then gcc/clang, and falls back to downloading a prebuilt `.exe`. The prebuilt comes from **`OpenWhispr/openwhispr` releases tagged `windows-key-listener-v*`**, built by `.github/workflows/build-windows-key-listener.yml` (`scripts/download-windows-key-listener.js:22-24`). `windows-fast-paste` follows the same pattern. **[V]**
- **Trap:** if the fork compiles locally with MSVC, the repo-pointing download is never needed. The release job uses `ilammy/msvc-dev-cmd@v1`, so MSVC is on `PATH`. The download fallback still points at the upstream repo and must be repointed or removed. **[V]**

**Downloaded binaries** (`scripts/download-*.js`, GitHub releases API, auth via `GITHUB_TOKEN`):

| Binary | Source | Pin |
|---|---|---|
| whisper.cpp (`whisper-server`) | **`OpenWhispr/whisper.cpp`** releases (a fork — upstream-owned) | `src/helpers/whisperCppRelease.js:1`, tag `0.0.12` |
| llama-server | `ggml-org/llama.cpp` releases | `src/helpers/llamaCppRelease` (`LLAMA_CPP_TAG`) |
| sherpa-onnx (Parakeet/Nemo) | `k2-fsa/sherpa-onnx` v`SHERPA_ONNX_VERSION` | `scripts/download-sherpa-onnx.js:21` |
| parakeet-coreml (arm64 only) | Swift package in `resources/macos-parakeet-coreml`, compiled by `build-macos-parakeet-coreml.js`, **vendors deps at build** | — |

yt-dlp, qdrant, meeting-aec-helper, minilm, diarization models and brand fonts are meetings or cloud-adjacent. **Cut them with the strip.**

**Pitfalls.**
- The whisper.cpp binaries come from a third-party fork. Prefer pinning to upstream `ggml-org/whisper.cpp` or mirroring the release to our own org.
- `extraResources` globs in `electron-builder.json:119-160` list ~30 helpers. Trim to the globe listener, fast-paste, whisper, llama, sherpa/parakeet and the `windows-key-listener*` / `windows-fast-paste*` entries.
- `"extraResources": [".env", ...]` ships a `.env` the release workflow writes from OAuth secrets (`release.yml` "Create runtime env"). All of those OAuth ids are cloud-only. Delete that step and the `.env` entry, or the build fails when the file is missing.
- `files` in `electron-builder.json` excludes `react`, `vite`, and similar from `node_modules`, so the renderer must be fully bundled by Vite. MediaPipe (`@mediapipe/tasks-vision`) and its `.task` and `.wasm` files must go through Vite assets or `extraResources`. They are not copied automatically.

## 2. Rebrand checklist (`electron-builder.json`)

- `appId` `com.gizmolabs.openwhispr` (line 2); `productName` (line 8); `protocols` (`openwhispr://`, lines 9-12). Drop the protocol if there is no OAuth.
- `mac.identity` is `"Gizmo Labs Inc. (T832773L2J)"` with `notarize: true` (~lines 183-184). **Unsigned/ad-hoc: set `identity: null` and `notarize: false`.**
- `mac.extendInfo`: rewrite `NSMicrophoneUsageDescription` and `NSAccessibilityUsageDescription`. **Add `NSCameraUsageDescription`.** Remove calendar and audio-capture strings.
- `resources/mac/entitlements.mac.plist` has audio-input, JIT, unsigned-memory, disable-library-validation and calendars. **It has no `com.apple.security.device.camera`.** Add it for hardened-runtime builds. **[V]**
- `win.azureSignOptions`, `forceCodeSigning: true`, and `afterSign` (which throws unless signatures verify) are Gizmo Labs-specific. **`electron-builder.unsigned-win.json` already exists**: it extends the main config with `azureSignOptions: null` and `forceCodeSigning: false`. Use it as the base for the Windows build. **[V]**
- `publish` block: `owner: OpenWhispr, repo: openwhispr, releaseType: draft`.
- Icons: `src/assets/icon.icns|ico|png`, `iconTemplate@3x.png` (tray), `openwhispr.icon` and `Assets.car` (compiled macOS 26 icon via `scripts/compile-macos-icon.js`; keep or drop `Assets.car` and `CFBundleIconName`). `resources/mac/dmg-background.png`, `resources/nsis/installer.nsh`.
- `package.json` `name`, `description`, `author`, `repository`.

## 3. Auto-update

`src/updater.js` uses **electron-updater** with the **GitHub provider**: `setFeedURL({provider:"github", owner:"OpenWhispr", repo:"openwhispr"})`. **Change `owner` and `repo` to `Metdez/Prompt-engineer`.** **[V]** On macOS it sets `autoUpdater.channel = "latest-arm64" | "latest-x64"` and reads `latest-<arch>-mac.yml`. The release workflow stages those per-arch manifests (`release.yml` "Stage release artifacts"). Mimic that, or the two arches race on `latest-mac.yml`. There is no custom update server.

**Mac auto-update needs a signed app. [V-ish]** Search results (Electron issue #25626 and others) say macOS auto-update requires code signing, because Squirrel.Mac validates the signature. Plan on **manual updates on Mac** until there is a Developer ID. Windows NSIS updates work unsigned, but SmartScreen warns again on each installer. Recommend **disabling the updater initially** (or making it a "new version available, open the Releases page" notification) so no one sees a failed update.

## 4. Workflows

| File | Needed? |
|---|---|
| `release.yml` (701 lines) | **Base for ours.** Strip: `prepare`'s `MICROSOFT_CALENDAR_CLIENT_ID` check and model-registry pin (`model-registry:pin-release`); `build-linux`; the 8-shard `tests` job; the `.env` step; and Azure signing. |
| `build-and-notarize.yml` | PR/branch CI. Keep a trimmed build-only version. |
| `build-windows-key-listener.yml`, `build-windows-fast-paste.yml` | Only if we publish prebuilt helpers. Skip, since MSVC is available on the runner. |
| `sign-llama-vulkan-windows.yml`, `model-registry*.yml`, `build-windows-meeting-chat|mic|system-audio|text-monitor`, `build-meeting-aec-helper`, `build-linux-text-monitor`, `mobile-ci`, `update-nix`, `update-winget`, `llm-canary`, `stt-canary`, `ci-changes` | Cloud/meetings/other: **delete**. |
| `codeql.yml`, `lockfile-lint.yml` | Optional. |

**Secrets** used upstream (`release.yml`, `build-and-notarize.yml`): `GH_TOKEN`; Apple `APPLE_CERTIFICATE_BASE64`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_API_KEY_BASE64`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER`, `APPLE_TEAM_ID`; Azure `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`; and ~10 OAuth ids (Google, Gmail, Microsoft, Slack, Linear, Salesforce, GitHub App). **For our unsigned build we need none of them.** The built-in `GITHUB_TOKEN` with `permissions: contents: write` is enough.

## 5. Unsigned-distribution reality (late 2026)

**macOS Gatekeeper [V, Apple Support page].** For apps from an unknown developer the user must go to System Settings → Privacy & Security → Security → "Open Anyway", enter their password, and confirm. The button is "available for about an hour after you try to open the app". Since Sequoia, Control-click → Open no longer overrides Gatekeeper ([OSNews](https://www.osnews.com/story/140446/macos-sequoia-makes-it-harder-to-override-gatekeeper-security/), [iClarified](https://www.iclarified.com/94521/apple-will-make-it-harder-to-run-unnotarized-apps-in-macos-sequoia)). A downloaded quarantined app can also show "is damaged and can't be opened". `xattr -dr com.apple.quarantine /Applications/<App>.app` fixes it. **[U]** I did not verify this against a source. Document both paths in the README.

**Apple Developer Program: $99/yr [U]**. Notarization in CI needs a Developer ID Application cert (.p12 as a base64 secret), an App Store Connect API key (.p8), and the six `APPLE_*` secrets above. The upstream `build-macos` job in `release.yml:461-640` is a working template. electron-builder does the notarization with `notarize: true`. Typical notarization takes minutes. Account enrollment can take days for an individual.

**macOS TCC for ad-hoc apps [V, multiple sources].** TCC stores the app's *designated requirement*. For ad-hoc signatures that is just `cdhash H"…"`, which **changes on every build**, so **Accessibility, Mic and Camera grants reset on every update** ([Hermes issue #43365](https://github.com/NousResearch/hermes-agent/issues/43365), [Nick Liu](https://nick-liu.com/posts/tcc-cdhash-trap/), [MeshAgent #451](https://github.com/Ylianst/MeshAgent/issues/451)). The first-run prompts themselves still work. Users must re-grant Accessibility after each update, and paste silently fails until they do. Mitigations: (a) a Developer ID makes the DR `identifier + Team ID` and grants persist; (b) a stable self-signed cert in the keychain would too, but only on the machine that has it, so it is no help for CI-built downloads; (c) show an onboarding "re-grant Accessibility" check (`systemPreferences.isTrustedAccessibilityClient`) after update. Mic and camera prompts use `NS*UsageDescription` and entitlements. Both need correct `Info.plist` strings, so the camera string and entitlement above are mandatory.

**Windows SmartScreen.** An unsigned installer shows "Windows protected your PC": More info → Run anyway ([example](https://www.codecraftednexusllc.com/windows-security-notice.html)). Reputation accrues slowly. **Azure Artifact Signing (formerly Trusted Signing): Basic $9.99/mo, 5,000 signatures; Premium $99.99/mo** ([Microsoft pricing](https://azure.microsoft.com/en-us/pricing/details/artifact-signing/)). Individual developers need to be in the USA or Canada and have a paid Azure subscription, per a [Microsoft Q&A](https://learn.microsoft.com/en-us/answers/questions/6020935/artifact-signing) answer. That is secondary-source, so check current eligibility before relying on it. electron-builder supports it via `azureSignOptions` (already in the config). A self-signed cert does not help SmartScreen; users would have to trust it manually.

## 6. Minimal release workflow (unsigned; `.github/workflows/release.yml`)

```yaml
name: Release
on: { push: { tags: ["v*.*.*"] } }
permissions: { contents: write }
jobs:
  mac:
    strategy: { matrix: { arch: [arm64, x64] } }
    runs-on: macos-latest
    env: { TARGET_ARCH: "${{ matrix.arch }}", CSC_IDENTITY_AUTO_DISCOVERY: "false", GH_TOKEN: "${{ secrets.GITHUB_TOKEN }}" }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version-file: .nvmrc, cache: npm }
      - run: npm ci
        env: { SKIP_INSTALL_APP_DEPS: "1" }
      - run: npx electron-builder install-app-deps --arch=${{ matrix.arch }}
      - run: npm run build:mac -- --${{ matrix.arch }} --publish always   # prebuild:mac compiles Swift + downloads whisper/llama/sherpa
  win:
    runs-on: windows-latest
    env: { GH_TOKEN: "${{ secrets.GITHUB_TOKEN }}" }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version-file: .nvmrc, cache: npm }
      - uses: ilammy/msvc-dev-cmd@v1
      - run: npm ci
        env: { SKIP_INSTALL_APP_DEPS: "1" }
      - run: npx electron-builder install-app-deps
      - run: npm run build:win -- --publish always --config electron-builder.unsigned-win.json
```

Notes:
- electron-builder's `--publish always` uploads to a GitHub release for the tag, using `publish.releaseType`. Set that to `release`, not the upstream `draft`.
- Upstream avoids the three-way race to create the release by staging artifacts and running a separate `publish` job (`release.yml:666-701`). Copy that if the parallel uploads collide.
- Add `package.json` version = tag check from upstream `prepare`.
- Pin `actions/*` versions to ones that exist. Upstream uses `checkout@v7`, `setup-node@v7`, `cache@v6`, `upload-artifact@v7`, `download-artifact@v8`. I did not verify those exist, so use the versions you know.
- The workflow is **untested**; the prebuild chain will fail until the cloud-only `download:*` steps are stripped from `package.json`.

## 7. What "live" realistically means

Without paid certificates: a public GitHub Release with a signed-by-nobody `.dmg` (arm64 + x64) and an NSIS `.exe`, plus a README with two install instructions (Open Anyway / "Run anyway") and a note that Accessibility has to be re-granted after each update. The founders and technical early users accept that. Mainstream users will not. Upgrade path, in order of value: Apple Developer ID ($99/yr, which also makes Mac auto-update and TCC persistence work) first, then Azure Artifact Signing (~$10/mo) for Windows.
