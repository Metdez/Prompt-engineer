# 15 — UI patterns for Prompt Engine surfaces

**Method.** Mobbin MCP worked (no auth problems; ~12 searches). Caveat: Mobbin's index is web/iOS SaaS, not native desktop overlays. It had no Wispr Flow, Superwhisper, Raycast, Siri, Granola or Arc screens (a "Wispr Flow settings" query returned 0). Two Firecrawl searches for those apps returned only generic listicles. So native-pill specifics below are **UNVERIFIED (from memory/convention)**. Mobbin-cited examples were viewed as images. Mobbin links are canonical `mobbin.com/screens/<id>`.

## 1. Floating recording indicator ("pill")

**Reference examples (Mobbin, viewed)**
- Fabric voice note — dark bottom-center pill: mic name chip, mini waveform, red dot, timer `00:00:04`, white Stop button; live transcript caption floats above. https://mobbin.com/screens/7865a0a4-8161-46b0-b5bf-f772cb6d2024
- OpenAI Platform audio playground — light pill, red timer chip + waveform + Generate / keyboard / mic / ✕ icons. https://mobbin.com/screens/bb0ea9be-97d2-4c70-a50a-178e5e919d96
- Todoist "Ramble" — modal with inline red waveform and mic-source dropdown top-right; tips list beneath. https://mobbin.com/screens/514ad767-e56f-49ce-97a3-3c7b73ef657c
- Mistral Le Chat — composer swaps to a centered level-meter, red dot + timer, send arrow, ✕ to cancel. https://mobbin.com/screens/7411b9f0-68ad-4585-98bb-d3b13384de4b
- Substack voiceover — corner card: waveform, "● Recording 0:00:03", Stop / Cancel buttons. https://mobbin.com/screens/bea3047e-0234-42c0-911b-436848a0bca6
- Native dictation tools (Wispr Flow, Superwhisper, macOS Dictation, Siri, Raycast, Granola, Arc): all use a small always-on-top, non-activating overlay near screen bottom-center or at the caret. **UNVERIFIED** here; verify by screenshotting each app before final design.

**Common pattern:** dark, rounded-full capsule; live waveform (the "I hear you" cue); timer; one-tap cancel; state shown by colour of a single dot (red = recording). Never steals focus (critical for us: paste target must stay focused).

**Recommended for us (Electron `BrowserWindow`: `transparent`, `frame:false`, `focusable:false`, `alwaysOnTop:'screen-saver'`, `setIgnoreMouseEvents(true)` except the cancel button)**
- **Size/position:** 220×40 px capsule (radius 20), bottom-center, 24 px above the Dock/taskbar of the active display. Window 260×72 so shadow and the mode chip animate without clipping.
- **Layout, left→right (8 px gaps, 12 px padding):** camera dot (8 px) · waveform (88×20, 14 bars, 2 px wide, 3 px gap, driven by the same mic RMS used for Swarm loudness) · **mode chip** · ✕ (16 px, shown on hover only).
- **Camera indicator:** green 8 px dot with 1.6 s soft pulse = camera live (a trust signal, like macOS's own camera dot). Camera off = no dot. Do not render the video; offer an opt-in 96×72 mirrored preview only in Settings → Gestures.
- **Mode chip:** 24 px tall pill, icon + label ("Swarm", "Research", "Keep going"), hidden while no mode is armed. When a mode arms: chip scale 0.9→1 and fade, 160 ms ease-out; swap with a 120 ms cross-fade when the armed mode changes; add a 1-frame haptic-style tint flash on the capsule border. This is the *mode*, never an emotion label (project constraint).
- **States:** *idle* = not shown. *Listening* = above. *Processing* (LLM rewrite) = waveform collapses to 3 dots, 1 s shimmer, camera dot gone (camera is off post-release). *Done* = check icon, 300 ms, then dissolve; the toast takes over. *Error* = amber dot + 1-line message ("Mic blocked – open Settings"), persists 4 s, click opens settings.
- **Motion:** enter 180 ms slide-up 8 px + fade; exit 140 ms fade. Respect `prefers-reduced-motion` (static bars at amplitude steps, no pulse).
- Position setting: bottom-center (default) / near-caret is out of scope for v1.

## 2. Toast after paste ("Swarm added") with Undo

**Reference examples (Mobbin, viewed)**
- Todoist — dark bottom-left toast "Date updated to Tomorrow 17:00 · Undo · ✕". https://mobbin.com/screens/75c4093b-73e7-4344-b2e7-54e90d94e58c
- Quicken — dark bottom-left "Transaction created. Undo ✕". https://mobbin.com/screens/e9042731-b020-4b97-b8b7-b5ad5a97db06
- Netflix — white pill bottom-center, bold subject + "has been removed from My List." + ⟲ Undo. https://mobbin.com/screens/5211d5f6-c653-4210-aead-047adec26c9a
- Pinterest — small dark pill "Update removed! · Undo". https://mobbin.com/screens/70234394-ca14-4def-8aa4-e9784fdccae1
- Coda — white card, message + blue "Undo" link + ✕. https://mobbin.com/screens/580abcac-fdb0-4c72-b6ea-b529d42bfa1e
- Gamma — light-blue top toast with info icon "Deleted card · Undo". https://mobbin.com/screens/c757ea3f-1183-4d0d-bbb7-9f8c73c35e67

**Pattern:** one short sentence, a text-button Undo at the right, optional ✕, ~4–6 s auto-dismiss, bottom corner or bottom-center, pauses on hover.

**Recommended:** the toast replaces the pill's "done" state in the same bottom-center slot (one overlay window, no layout jump). 320×44 capsule, same dark surface as pill. Content: mode icon · "**Swarm** added" (weight 600 on the mode name) · divider · **Undo** (text button, ⌘Z/Ctrl+Z hint in tooltip). Undo = select-all-in-field is unsafe; instead restore the **clipboard pre-paste text** and send the target app's own undo keystroke, and show "Pasted without mode" fallback if undo fails (**design decision; check feasibility with the paste-helper owner**). Duration 5 s with a 2 px progress hairline along the bottom; hover pauses; Esc dismisses; no stacking (a new one replaces the old, 120 ms cross-fade). Click on mode name opens that entry in History. Announce via `aria-live="polite"` in the overlay.

## 3. History list with tags and search

**Reference examples (Mobbin, viewed)**
- ElevenLabs Music History — search bar, "Newest first" sort, filter chips (+ Finetune / Created after / Created before), grouped rows with inline actions (star, download, ⋮). https://mobbin.com/screens/2119b1d1-9c49-4900-ab31-987d0e602cdb
- Slite Agent history — minimal: big title, full-width search, plain rows with right-aligned timestamps. https://mobbin.com/screens/c27018e5-68d8-461c-af2b-fffe2339bc2c
- Gumloop Tasks — status tabs (All/Completed/Failed), search, filter popover, table with colour-pill status. https://mobbin.com/screens/f49253e9-bf1f-4093-8cbd-79a225f0fc8d
- Dialpad Conversation history — dense filter-chip row + date-range popover. https://mobbin.com/screens/846d5be9-9e61-4280-bd1b-96e709ddf8e7
- Rocket Money transactions — search + filter dropdowns + category pill column. https://mobbin.com/screens/86f8c8d6-956f-441e-865e-b8bec0fbf9ec
- SchoolAI session history — compact title search + Filter button. https://mobbin.com/screens/34ce9f1d-3297-4672-9e1d-48efe8163054

**Pattern:** search-first, chips for facets, newest-first, one-line rows with right-aligned time, row hover reveals actions.

**Recommended:** 720 px content column inside a 960×640 settings window. Top: search field (36 px, `⌘F` focus) + segmented filter chips **All · Swarm · Research · Keep going · No mode** (single/multi-select, counts as muted superscript). Rows 56 px: line 1 = final prompt, 1-line ellipsis (14/20 type); line 2 = muted 12 px: time · target app · mode chip (colour-coded, icon+label; never an emotion word). Group headers sticky ("Today", "Yesterday", date). Hover shows Copy · Re-paste · ⋮ (Delete). Click expands inline to show the full prompt and a **"Spoken"** vs **"Sent"** diff (local data only). Empty state: "Hold Right ⌥ and talk." Virtualise past 500 rows; search = SQLite FTS5. Footer: "Stored on this Mac · Clear all".

## 4. Settings

### 4a. Hotkey recorder
- Height "Keyboard shortcuts" (searchable list with Edit): https://mobbin.com/screens/227ea05e-2f27-4ad6-8bbf-fa8915d896f3
- Fabric global shortcuts as read-only keycap fields (⌘+⌥+V): https://mobbin.com/screens/a64127bb-005b-4293-b841-13a3045bab2c
- Amie shortcuts with keycap chips right-aligned: https://mobbin.com/screens/bd60d05d-f8f8-4a5f-801b-533c35f06c9f
- Zoho CRM (keycap pairs + Reset shortcuts): https://mobbin.com/screens/8291b6de-66e5-495e-91a8-c8a2b6525956
- Tines (cheat-sheet dialog): https://mobbin.com/screens/a84bf456-a340-41f4-aead-9bf4e2a6dc7e

**Recommended:** two rows ("Hands-free toggle", "Push-to-talk hold"), each: label left, 160×32 field right showing keycaps (⌥ Space). Click → field turns accent-outlined, text "Press keys…", Esc cancels, Backspace clears. Commit on key-up. Inline conflict message under field in amber ("⌥ Space is used by Spotlight/Alfred"). Lone-modifier rows show "Right ⌥" with a side badge (OpenWhispr restriction from PROJECT.md). "Reset to default" text button.

### 4b. Sensitivity slider
- Greptile "Strictness Level" Low/Medium/High slider with a one-line consequence caption ("will comment on P2s less often"): https://mobbin.com/screens/0ee5dce0-0769-4561-8ac2-48af574f84c3
- ClassDojo mic Sensitivity with a live level meter above: https://mobbin.com/screens/b4f2025f-6e40-4337-80b7-6f979a5e6d70
- Zoom Audio: Test Mic + live input-level bar under selector: https://mobbin.com/screens/b7f94844-0c48-4ddf-9b31-a25850bf5636

**Recommended:** 3-stop snapped slider (Calm · Balanced · Eager; default Eager because detection is liberal), caption sentence that changes per stop, plus a **live meter** with a threshold tick showing loudness / motion / face signals in real time while the settings window is open (camera only then). Three small meters, 6 px tall, so users see why a mode fired.

### 4c. Per-mode snippet editor
- Google AI Studio side-sheet: textarea + **Reset to default** + Cancel/Save: https://mobbin.com/screens/675981da-f3cf-42a5-b10f-0655500284f9
- WRITER custom-instructions modal: name + counter ("77 / 2,000 words"): https://mobbin.com/screens/1c8c326f-d18e-4937-b956-175348ad608e
- Mistral Instructions: tone select + textarea + live preview pane: https://mobbin.com/screens/d9c57bf8-bf3d-4263-8755-b5068a08607f
- Langdock: Active toggle + expandable textareas: https://mobbin.com/screens/c696bfb8-ec3c-4a85-9d07-4f673183166b

**Recommended:** master/detail. Left 200 px list: Swarm, Research first, Keep going, then gestures. Right: header (mode icon, name, enabled switch), monospace 13/20 textarea (min 220 px, resize), char counter, "Edited" badge + **Reset to default**, and a two-line explainer: "Used as hidden instructions for the local model; if the model is off, appended as-is." Autosave on blur with "Saved" ✓ (no Save button). A "Preview" button runs a sample sentence through the rewrite.

### 4d. Model download manager
- Cloudflare Models grid with filters (reference for card metadata): https://mobbin.com/screens/01b3e03d-5b54-42b3-adcc-21d2f97d1393
- Twenty AI model list with checkbox + provider column: https://mobbin.com/screens/ecb8c8e1-26f5-431e-9360-8839dbf6d48e
- Relevance AI model picker with detail pane: https://mobbin.com/screens/94a61b0c-d8b5-4254-8147-426391e60452
- Langdock model wizard: https://mobbin.com/screens/47aa5026-77de-4689-a007-a7c5ae800b2e
(None show download progress — Mobbin has no strong local-model-download reference; design from convention. Ollama/LM Studio style is **UNVERIFIED** here.)

**Recommended:** rows 64 px: name, size on disk, one-line use ("Speech · 142 MB", "Rewrite LLM · 2.1 GB"), status on right: **Download** → determinate progress bar 4 px with "62% · 38 MB/s · Pause ✕" → **Installed ✓** + ⋮ (Delete, Show in folder). One radio per category marks "Active". Show total disk used. Resume on restart; checksum failure = error row with Retry.

### 4e. Gesture library + "Teach a gesture"
- Magnific camera/capture UI (shutter button, framing overlay): https://mobbin.com/screens/78a81d70-2934-45c2-9b15-e0487bda5f71
- Zoom camera-select popover (device list + mirror): https://mobbin.com/screens/d878cbe0-4ffe-4af4-b9ee-56a757714b5a is *not verified*; use the flow https://mobbin.com/flows/86d3c708-470b-466e-9514-406f141b34a1
- Otter profile-photo camera modal (Use camera → Take photo → Save): https://mobbin.com/flows/50432bf6-b1a4-4b31-bd16-5be4e96c10dd

**Recommended:** grid of cards 160×176: hand photo/icon, name, mapped snippet name, enable toggle; "+ Teach a gesture" dashed card. Capture modal 560×520: step 1 name + pick snippet; step 2 live **mirrored** preview 480×360 with hand-landmark overlay, "Hold the gesture steady" ring that fills over 1.5 s, capture 20–30 frames at 3 fps with counter (n/30), vary angle prompt; step 3 test: preview lights green when recognised, "Save". Camera light + "Frames are used on this device and discarded; only the model is kept" caption. Note: custom gestures need MediaPipe Model Maker training; frame store is transient — confirm with the signal-layer researchers whether in-app training is feasible or the flow imports a `.task` file.

## Decision summary
1. One overlay window hosts pill → toast; the pill never takes focus.
2. Camera-live dot + mode chip are the novel elements; keep them 8 px / 24 px, and never use emotion words.
3. Undo is a design risk (needs clipboard/paste-helper support); verify before promising it.
4. Settings: live signal meters beside the sensitivity slider make liberal detection understandable.
5. Mobbin lacks native-desktop dictation overlays; screenshot Wispr Flow/Superwhisper directly before final pixel specs.
