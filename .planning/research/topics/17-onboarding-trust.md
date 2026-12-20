# 17 — Onboarding, permissions and trust UX

Sources: OpenWhispr clone (read only), Mobbin MCP (worked), Firecrawl search. "[unverified]" = from my knowledge, not checked this session.

## 1. What OpenWhispr already does (verified in clone)
- Flow (`src/components/onboarding/flow.ts`): auth → required-models → permissions → languages → use-cases → dictation-hotkey → dictation-demo → assistant-hotkey → assistant-demo → notes → setup-choice (cloud/BYOK/local). Roughly 10+ steps, most to cut.
- Keep: `CompactPermissionsStep.tsx` (rows with icon, title, description, granted badge), `PermissionGuideOverlay`, `DemoStep.tsx` (in-app sandbox demo with confetti and a voice pill), `RequiredModelDownloadStep`, `BackgroundModelDownloadTray`, resumable session state (`onboardingSessionV2`).
- Permissions: mic is required (`areRequiredPermissionsMet(micGranted)`). **Accessibility is optional by design**: skipping sets `accessibilitySkipped` and paste falls back to clipboard-only (comment cites bug #394, stale TCC entries hard-blocking onboarding). Copy this.
- Deep links already in code: `x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility` and `...?Privacy_Microphone` (`src/helpers/ipcHandlers.js` ~9384, `clipboard.js` 2685); Windows `ms-settings:privacy-microphone`. Mic is requested through `systemPreferences.askForMediaAccess("microphone")`; status via `getMediaAccessStatus`.
- Gaps for us: no camera string. `electron-builder.json` has `NSMicrophoneUsageDescription` and `NSAccessibilityUsageDescription` only. We must add `NSCameraUsageDescription` and the camera entitlement, and `askForMediaAccess("camera")`. Camera deep links: `...?Privacy_Camera` [unverified] and `ms-settings:privacy-webcam` [unverified]; Apple's pane-URL list is at https://developer.apple.com/documentation/devicemanagement/systempreferences (system-settings extensions; the `Privacy_*` anchors are community-documented).

## 2. Permission priming best practice
Pattern seen across Mobbin camera pre-permission screens (all iOS; no desktop equivalents surfaced):
- Amazon Shopping: https://mobbin.com/screens/8ce24b39-b16a-4cdb-8dcb-cd2d2e4d9895 — title names the benefit ("Allow camera access to scan products"), one sentence of what it unlocks, link to "permissions settings" for later.
- Klarna: https://mobbin.com/screens/e79dc9e0-830c-460d-bd79-1e1fc419ab4c — primary "Allow camera access" plus a **secondary non-camera alternative** ("Choose existing photo"). This is our camera-optional pattern.
- Lightyear https://mobbin.com/screens/b1dcf3c2-d916-4472-82c3-d1046498a348 and Phantom https://mobbin.com/screens/40222384-11dc-48a2-811c-4435760c84ff: single icon, one sentence, one button. Rover/Onfido https://mobbin.com/screens/de1776fc-d076-474b-9021-cbef02448dfb is the counter-example: "we can't verify you without your camera" with no alternative.
- Google Meet camera/mic flow (https://mobbin.com/flows/b9431137-e00c-41b5-89e6-9f6717ff2064): the in-product toggle shows a warning badge when blocked; the user fixes it in context.

Rules to adopt:
1. **One permission per screen/row, asked at the moment of value**, never a wall of three. Prime in our own UI first; fire the OS dialog only after the user clicks, because the OS dialog can be answered once (macOS never re-prompts after a deny).
2. **Order: Microphone → Accessibility → Camera (optional, last).** Mic is the core; Accessibility is the "paste works" upgrade; camera is the only one that makes people pause, so ask after they've felt value. Dictating once before the camera ask is the best trust-builder.
3. **Wording = what it does + what it doesn't.** "Lets Prompt Engine paste text for you. It can't read your screen" (honest only if true — confirm our helpers read nothing).
4. **Denied state:** never dead-end. Show a calm inline row: "Camera is off. Prompt Engine works without it. Turn it on any time" with a button "Open Camera settings" (deep link) and a "Re-check" that polls `getMediaAccessStatus` on window focus. macOS often needs an app restart after Accessibility/screen grants — say so, with a Relaunch button (OpenWhispr has a `needsRelaunch` pattern for screen context).
5. Skip is always one click and recorded, with no nagging; surface the state in Settings, and a one-line notice only when the user does something that needs it (e.g. clipboard-only paste).

## 3. First-run "aha" for dictation apps
Verified pattern in OpenWhispr: a sandbox text box inside onboarding where the user presses the real hotkey and sees text land, with confetti on success (`dictationDemo`, `DemoStep.tsx`). Keep it; it proves the hotkey, mic and paste work end to end before leaving onboarding. Our aha is different: the **same sentence produces three different prompts**. Success event: the toast after paste naming the mode that fired.

## 4. Model download during onboarding
OpenWhispr gates on a required-model step and has a background download tray, plus local disk-space checks (`useLocalSetupSpace`). Adopt: show total size up front ("Speech model 150 MB · Language model ~2 GB", real numbers from the registry), progress with bytes and ETA, allow "continue while downloading" only for the demo-independent steps, resumable, and a clear failure/retry. MediaPipe models (3.8 MB + 8.4 MB, per PROJECT.md) are small — bundle them in the installer so camera setup never waits on a network.

## 5. Trust for a webcam app
What to show (design requirements; patterns are standard, my synthesis):
- **Plain claim, testable:** "Video is processed on this Mac and thrown away frame by frame. Nothing is saved or sent." Back it with a link to the source (we are MIT) and an offline check ("works with Wi-Fi off").
- **Our own camera-on indicator**, in addition to the OS green dot: a persistent pill/menubar glyph while recording, plus a tiny live preview option so people see what the camera sees. Camera is open **only while the hotkey is held or hands-free is active**; closes immediately on stop.
- **Kill switch:** a one-click camera toggle in the pill and menubar, plus a global shortcut. Camera off must be a first-class mode: voice-only still dictates, still uses loudness and pauses (mode inference from audio), and the UI never nags.
- No account, no analytics on frames; state "no telemetry" only after the analytics default in the fork is checked (PROJECT.md says not yet checked).

## 6. Emotion sensing: why it feels creepy, how to describe it honestly
- Science: Barrett et al. 2019 conclude facial movements are **not reliable or specific signals of emotion**; a scowl, smile or frown varies by context, person and culture. They suggest neutral terms like "facial configuration" or "pattern of facial movements". https://pmc.ncbi.nlm.nih.gov/articles/PMC6640856/ and summary https://www.psychologicalscience.org/publications/emotional-expressions-reconsidered-challenges-to-inferring-emotion-from-human-facial-movements.html. A 2021 meta-analysis agrees basic emotions don't reliably co-occur with predicted expressions (Durán et al., https://repositorio.uam.es/bitstreams/19b1cbc7-967c-4e9b-895e-176722d167ec/download).
- Law: EU AI Act Art. 5(1)(f) bans emotion-recognition AI in **workplace and education** (exceptions medical/safety); elsewhere it can be lawful but triggers transparency duties. Summary: https://confir.eu/ai-risk-classification/prohibited-practices. A dictation tool used at work and describing itself as "emotion detection" invites exactly this scrutiny. I did not read the Act's text itself; consult counsel before an EU launch. Whether our use counts is a legal question, not settled here.
- Why naming feels creepy (my synthesis; I did not find a user study this session): a label like "you're frustrated" is an inference about the inner self, can be wrong, is delivered without consent, and the user can't contest it. Describing an observed behavior ("you spoke loudly, moved a lot") is checkable and about actions, not feelings. Our rule already matches: never name an emotion; the toast names the **mode**, which is a thing the app did.
- **Honest description:** "Prompt Engine notices how you're delivering a prompt — volume, movement, head tilt, pauses, hand signs — and adjusts how it's written. It does not identify emotions, and it can't know how you feel." Avoid: "emotion", "mood", "frustration", "sentiment", "reads your face". Use: "delivery", "signals", "how you say it". Mode names stay action-oriented (Swarm, Research first, Keep going). Don't claim accuracy; say it's liberal and tunable.

## 7. Proposed onboarding (6 steps, ~90 s + download)
1. **Welcome + download (auto-start).** "Hold a key, talk, release. A sharper prompt lands where you're typing. Everything runs on this computer." Shows model sizes and progress, "Continue while this downloads".
2. **Microphone.** "Prompt Engine listens only while you hold the key. Audio never leaves this Mac." [Allow microphone]. Denied: "Dictation needs the mic" + [Open Microphone settings] + auto re-check.
3. **Paste (Accessibility, macOS only; Windows skips).** "Allow Prompt Engine to paste for you. Without it we copy the text and you press ⌘V." [Open System Settings] / [Copy only]. Skip is fine.
4. **Hotkey.** Show Option+Space (tap, hands-free) and hold Right Option (push-to-talk); test both inline; rebind link.
5. **Camera (optional).** Title "Add your camera?" Body: "While you talk, the camera notices how you're delivering a prompt, like movement, head tilt and hand signs, and adjusts the wording. It doesn't identify emotions. Video is processed on this Mac, never saved or sent, and the camera is on only while you hold the key." [Turn on camera] / **[Voice only for now]** equal weight. Voice-only still gets loudness and pauses. Denied: "Camera is off — everything else works." + [Open Camera settings] in Settings later.
6. **Try it (the demo).** Sandbox text box.

## 8. The under-a-minute demo (teaches 3 modes)
Prefilled sentence to read: "Add a rate limiter to the login endpoint." Three guided takes, each ~10 s, result pasted into the sandbox with the mode toast:
1. **Keep going** — "Say it calmly, give a thumbs-up." Toast: *Keep going*. Output continues the current direction.
2. **Research first** — "Say it slowly, tilt your head, pause." Toast: *Research first*; output asks for options + a recommendation.
3. **Swarm** — "Say it loudly, or make the swarm sign." Toast: *Swarm*; output dispatches parallel agents.
Show the three results side by side with "same words, different prompt". Camera off path: take 1 calm, take 2 pause, take 3 loud, plus buttons "Force mode" so the demo still teaches all three. End: "Change what each mode adds in Settings → Modes", sensitivity slider.

## 9. Open items
- Verify camera deep-link strings and the macOS camera entitlement on a real build (Electron 43).
- Check analytics defaults before printing any "no telemetry" claim.
- Mobbin returned only mobile permission-priming screens; no desktop menu-bar dictation onboarding (Wispr Flow, Superwhisper) found — worth a follow-up with a named-app query.
