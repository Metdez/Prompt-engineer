# 02 — OpenWhispr strip plan

Source: shallow clone `openwhispr-src` at commit `34ff0ff` (v1.12.7, Electron `^43.8.3`, MIT — `package.json:116`, `LICENSE:1`). Read-only; nothing run. Line counts are `wc -l` over JS/TS/TSX/Swift/C/JSON (rough, include tests where noted). **Counts verified; coupling judgments are from grep of imports, not from a build — mark as unverified until a strip branch compiles.**

## Size reality check

| Area | Lines |
|---|---|
| `src/` total | ~489k (helpers 158k, components 133k, locales 99k, stores 21k, services 28k, hooks 11k) |
| `test/` | ~514k (22 MB) — delete with each feature |
| `openwhispr-mobile/` | ~298k, 79 MB, separate app |
| `main.js` / `preload.js` | 2,903 / 1,880 |
| **`src/helpers/ipcHandlers.js`** | **23,725 lines, 584 `ipcMain.handle/on`, 123 top-level requires** |
| `database.js` | 15,296 |
| `audioManager.js` | 8,680 |

The 385k figure in PROJECT.md roughly matches `src/` minus locales. Most of the mass is **non-core** but the *wiring* is in a handful of monoliths (ipcHandlers, preload, main, database, settingsStore 5.4k, SettingsPage 3.8k, ControlPanel 1.7k, audioManager) that every feature touches.

## Removable areas

| Area | Files / dirs | ~Lines | Cut points (what core imports) | Risk |
|---|---|---|---|---|
| Mobile app | `openwhispr-mobile/` | 298k | None — separate package | **Low** |
| Docs/eval/CI junk | `docs/`, `agent-skills/`, `design/`, `examples/`, `nix/`, `flake.*`, `scripts/{help-eval,benchmark-*,*-eval,mdm}`, `README` assets | ~5k+ | none | Low |
| Meeting recording | `helpers/meeting*.{js,ts}`, `audioTapManager`, `linuxPortalAudioManager`, `windowsLoopbackAudioManager`, `diarization*`, `speaker*`, `liveSpeaker*`; `components/notes/Meeting*`; `native/meeting-aec-helper`; `resources/*{audio-tap,system-audio,meeting-chat,mic-listener}*`; `stores/meeting*` | ~13k helpers + UI | `ipcHandlers.js:47,85–92,362–433,483–489,1018` (≈40 requires + closures inside the class), `main.js:352–370`, 7+ `compile:*`/`download:*` scripts in `package.json` | **Med** |
| Notes / folders / spaces | `components/notes/` (24k), `stores/note*`, `Notes/Folders/SpacesService`, `noteSearch`, `noteFilesSync`, qdrant+embeddings (`qdrantManager`, `vectorIndex`, `localEmbeddings`, `semanticSearchLifecycle`, ~1.1k) | ~30k | `main.js:2077–2090` (Qdrant sidecar boot), `database.js` tables `notes/folders/spaces/note_*` (`:1503,1603,2697`), `ipcHandlers` note handlers | **Med** |
| Agent / chat / connectors / skills | `components/{agent,chat,connectors,skills}` (3.9k+11.5k+11.1k+4.2k), `helpers/connectors/`, `agentWindowManager`, `agent*Policy`, `stores/{chat,agent,skill,connector}*` | ~35k | `App.jsx:18,114,644–653` (`isAgentAllowed`, agent pill), `main.js:339`, voice pill has `isAgentThinking` coupling (`App.jsx:482`), dictation-agent mode in `audioManager`/`dictationAgentInference.js` | **Med–High** (agent is entangled with the dictation pill) |
| Cloud STT providers (BYOK + hosted) | `helpers/{assemblyAi*,corti*,deepgram*,elevenLabs*,gemini*,openaiRealtime*,sarvam*,tinfoil*,zoomScribe*,hosted*,cohere*}`, `managedTranscription*`, `transcriptionFallback` | ~10.5k | `audioManager.js` (8.7k, routes by provider — highest-risk edit), `ipcHandlers.js:507–509,9053` (Mistral/xAI/Anthropic URLs), settingsStore routing `:721–925` | **High** |
| Cloud LLM reasoning providers | `ReasoningService`, `BaseReasoningService`, `services/ai/`, `enterpriseAiProviders`, `ReasoningModelSelector`, `OpenAICompatiblePanel`, `SelfHostedPanel` | ~8k est. | `localReasoningBridge.js` is the **keeper**; `getCleanupSystemPrompt` in `config/prompts.ts` (404 lines) is the mode-injection point | **Med–High** |
| Auth/accounts | `lib/auth*.ts`, `useAuth`, `SignInDialog`, `AuthenticationStep`, `CompactAuthenticationFlow`, `Email/ForgotPassword/Reauth`, `tokenStore`, `authSessionUrl`, `oauth*`, `device_accounts` tables | ~2.5k direct, much more via account-scoping (`accountScopeBinding`, `authAccountScope`) | `main.js:3,1131–1226` (auth bridge, deep links), `OnboardingFlow.tsx:4,22,61–62,129–133` (auth step is part of onboarding), `sessionHeaders.js:2–3` | **High** (account scope is threaded through DB + stores) |
| Sync / cloud API / workspaces / teams / sharing | `SyncService`, `cloudApi`, `cloudSync*`, `Workspaces/Teams/Spaces/Guests/Invitations/NoteSharing/SharedDictionary` services, `components/workspace`, `settings/{Team*,Workspace*}` | ~7.4k + ~15k UI | Every service imports `cloudApi`; `syncAfterLocalWrite` called from local-write paths | **High** |
| Billing/subscriptions/referral/leaderboard/wrapped | `settings/billing`, `use*Billing*`, `useUsage`, `useAccountPlan`, `UpgradePrompt`, `Referral*`, `Leaderboard*`, `wrapped/`, `affiliate*`, `meetingUsageMeter` | ~9k | `ControlPanel.tsx` nav + `UpgradePrompt` gates | **Low–Med** (UI-leaf heavy) |
| Enterprise / policy / MDM | `enterprise*`, `managed*`, `*olicy*.js`, `workspacePolicy*`, `stores/policy*`, `resources/macos-managed-policy.swift`, `scripts/mdm` | ~11.8k | **Policy store gates core**: `App.jsx:18` and `OnboardingFlow.tsx:133` read `policyStore`; `localModelPolicyGate`, `localSpeechGate`, `localServerPolicy`, `audioFeaturePolicy` sit **on the local-model path**; `effectivePolicyManager` + `main.js:1288,1688` await policy before startup | **High** — replace with a stub "allow everything" store, don't delete first |
| Calendars | `*alendar*`, `google/microsoft*OAuth`, `resources/macos-calendar-listener*` | ~3.8k | `main.js:348–351`, `ipcHandlers.js:490–491`, tokens tables `database.js:1939,1995,2130` | Low–Med |
| Insights/“analytics” | `helpers/analytics.js`, `AnalyticsService.ts`, `InsightsView`, `analytics_events*` tables | ~2k | `AnalyticsService` imports `cloudApi` (syncs usage to server) | Low |
| Locales | 12 languages in `src/locales` | 99k | `i18n.ts` | Low (keep `en`, delete rest) |

## Telemetry / startup network (answers the brief's open question)

- **No third-party telemetry SDK found.** Grep for posthog/sentry/mixpanel/amplitude hit only `package-lock.json` plus incidental words. `src/helpers/analytics.js` is **local usage maths** (word counts, WPM, minutes saved), not a sender. **Unverified:** I did not grep `package-lock.json` entries to see whether any such package is a real dependency.
- `telemetryEnabled` exists as a setting, **default `false`** (`settingsStore.ts:2204`), toggle at `SettingsPage.tsx:3357`; I found no consumer outside settings plumbing (grep).
- **But** `AnalyticsService.ts` uploads usage events to the OpenWhispr cloud when signed in (`cloudPost`, batch 200). Gated by sign-in, not by `telemetryEnabled`.

**Outbound destinations**, from `docs/network-allowlist.md` + code:

| Destination | When | Core flow? |
|---|---|---|
| `github.com` / `*.githubusercontent.com` (electron-updater; `electron-builder.json:305–309` points at **OpenWhispr/openwhispr**) | Startup +3 s, then every 4 h (`updater.js:637–648`); release-only (skips dev) | **Yes — must repoint to our repo or disable** |
| `raw.githubusercontent.com` model registry (`registryLoader.js:9`) | At launch, then every 15 min; off via `OPENWHISPR_MODEL_REGISTRY_MODE=bundled` (`registryLoader.js:65`) | Yes, default on |
| `huggingface.co` + `cdn-lfs*` | Local model downloads (whisper GGML, GGUF) | Yes, user-initiated |
| `github.com` releases | whisper.cpp / llama.cpp / sherpa-onnx / qdrant binaries (build-time `download:*` scripts; GPU packs at runtime) | Build + optional runtime |
| `api.openwhispr.com`, `auth.openwhispr.com` | Doc says "every install using Cloud (the default after onboarding)" | **Yes by default — the biggest leak** |
| `docs.openwhispr.com`, `openwhispr.com` | Agent help, OAuth callback | Agent only |
| OpenAI/Anthropic/Deepgram/Gemini/Groq/xAI/Mistral/ElevenLabs/Corti/Tinfoil/OpenRouter etc. | Only with BYOK | No |

Note `OPENWHISPR_API_URL` defaults to `""` in the renderer (`constants.ts:178`) but `AUTH_URL` hardcodes `https://auth.openwhispr.com` (`lib/auth.ts:31`, `authSessionUrl.js:4`).

## "Local only" already exists

`managedDevicePolicy.js:146` / `effectivePolicyManager.js:106` implement a `localOnly` policy that strips network features (`devicePolicyNetwork.js:26`, `ipcHandlers.js:2609`, `main.js:1288`). It's driven by managed (MDM) config. **Unverified** whether it can be forced from an env var or build constant without MDM; if a one-line force is possible it is the cheapest "feature-flag off" lever and a safe interim state.

## Recommended strip order (independent first)

1. **Delete outright, zero coupling:** `openwhispr-mobile/`, `docs/`, `design/`, `examples/`, `agent-skills/`, nix files, non-`en` locales (+ trim `i18n.ts`), eval/benchmark scripts.
2. **Fix outbound leaks first (tiny diffs, big privacy win):** repoint/disable `publish` + updater; set registry mode bundled; force local/guest onboarding (`OnboardingFlow.tsx:176–179` already has a `localOnly → guest` path).
3. **Leaf UI deletes:** billing, referral, leaderboard, wrapped, insights (cut at nav entries in `ControlPanel.tsx`/`ControlPanelSidebar`).
4. **Calendars**, then **meeting recording** (delete files, then remove the ~40 requires/closures in `ipcHandlers.js`, `main.js:352–370`, and package.json compile/download scripts). Native helpers shrink the CI matrix — real payoff.
5. **Notes/spaces/qdrant, then agent/chat/connectors/skills.** Do agent after you've decoupled the voice-pill `isAgentThinking` state.
6. **Cloud STT/LLM providers:** only after step 7's replacement exists for routing — hand-edit `audioManager.js` routing to local-only.
7. **Last, hardest:** policy → stub store; auth/sync/workspaces (account scoping runs through DB and stores).
8. Delete matching `test/` dirs per step; run `eslint` + `vite build` + a dictation smoke test after each.

**Flag-off then delete vs. delete outright:** neither alone. Use *delete outright* for leaves (1, 3, mobile, meetings files) where the compiler/lint reports dangling imports. Use *stub then delete* (replace module with a no-op/“allow all” shim, make the app run, then remove) for **policy, auth, cloudApi** — these are read by core paths, and flag-off alone leaves the code. Each step = one PR.

## Is stripping worth it? Honest recommendation

**Strip the network surface and the heavy, separable features; do not try to reach a pretty minimal codebase.** Dormant code is not neutral here: default cloud mode talks to `api.openwhispr.com`, the updater points at upstream, native-helper builds (meetings, audio-tap, mic-listener, parakeet CoreML) multiply CI time on Mac/Win, and the brief's "nothing leaves the machine" claim is only credible if the code can't phone home. But the realistic floor is large — `ipcHandlers.js` (23.7k) and `audioManager.js` (8.7k) must be hand-pruned, not deleted, and a full strip to ~100k lines is multi-week with regression risk on hotkey/paste/STT paths that are the actual product.

Suggested scope for v1: steps 1–5 plus the leak fixes (2) and a local-only routing edit; defer auth/sync/policy removal behind a stub. That captures ~70–80% of lines removed and 100% of outbound traffic, at medium risk. Also: this tracks upstream poorly after a hard strip — accept that the fork diverges and cherry-pick only hotkey/paste fixes.

## Unverified / not checked

- Whether the app boots with sign-in absent and `localOnly` forced (not run).
- Runtime network capture (no sandbox execution allowed).
- Exact `ipcHandlers.js` class-internal coupling between meetings/notes/agent (counted requires only).
- Line counts per area are estimates from file globs; some files are shared.
