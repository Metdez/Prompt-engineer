# Phase 7: Interface - Research

**Researched:** 2026-12-20
**Domain:** Electron + React UI layer (overlay, settings, Teach-a-gesture, onboarding, history) built against contract fakes, in a fork of OpenWhispr
**Confidence:** MEDIUM (upstream UI facts HIGH, read this session; contracts K1-K6 do not exist yet, so shapes are MEDIUM; visual/screen-reader behaviour in the live Electron overlay is LOW until human-checked)

<user_constraints>
## User Constraints (from CONTEXT.md)

No `07-CONTEXT.md` exists (`.planning/phases/07-interface/` was empty at research time). There are no locked decisions from discuss-phase. The constraints below are derived from `CLAUDE.md`, `.planning/ROADMAP.md` (Phase 7) and `.planning/REQUIREMENTS.md`, and the planner must treat them as locked.

### Locked Decisions (derived)
- Phase 7 owns only `src/promptengine/ui/**`, `test/promptengine/ui/**`, `.planning/design/**` (ROADMAP path-ownership table). No edits to upstream files in Phase 7; mount seams (S10) are Phase 9.
- Technical research only. The visual design contract (UI-SPEC.md) is produced separately by `gsd-ui-phase`.
- UI is built and verified in a dev-only sandbox against fixtures and fake contracts. No camera, no Phase 2-6/8 code is required.
- Fully local; camera only while recording (Teach flow and live meters are the only exceptions and need owner confirmation, see Open Questions Q1); no image or video ever stored or sent; only numbers leave the capture code.
- Never name an emotion or describe the user's state in any string, signal label, toast, history row or log.
- One sensitivity slider. Liberal detection.
- Mac and Windows only. No regulatory or compliance work.
- No new npm packages unless justified (this research recommends none).

### Claude's Discretion
- Component structure under `src/promptengine/ui/`, store shapes, token mechanism, icon approach, sensitivity control form, toast host approach, test layout. All researched and recommended below.

### Deferred Ideas (OUT OF SCOPE)
- None recorded. (Nothing handed over may be cut or deferred without asking the owner, per CLAUDE.md.)
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| UI-02 | Mode indicator and toast on the dictation panel, naming the mode only | `PEOverlay` + PE-owned in-box `ModeToast` (208x120 window, 184px usable); persistent live region; `ModeMeta` data; palette and icon tables; Pitfalls 1, 2, 7 |
| UI-03 | Modes settings page: enable/disable, sensitivity, per-mode snippet editing | `PromptEngineSettings` container, `ModesEditor`, native `<input type="range">`, edited/reset logic, Standard Stack component inventory |
| UI-04 | Camera on/off + privacy status; settings page also surfaces hotkey/model rows | `CameraPrivacyCard`, render-prop slots for Phase 8/2/6 rows, honest-description copy + lexicon test |
| UI-05 | Onboarding additions incl. camera permission, 6 steps max, camera last | `CameraStep`, `ModesDemoStep` standalone; proposed step order; `OnboardingStepId` closed union is Phase 9 |
| UI-06 | History shows the mode used | `ModeTag`, `ModeFilterChips`, additive `mode`/`via` fields (S6); Spoken vs Sent already present via `raw_text` |
| PRMT-07 | Per-mode snippets editable in settings | `ModesEditor` snippet textarea, sparse-override storage recommendation, empty-snippet semantics (Open Q) |
| GEST-04 | "Teach a gesture" flow: 20-30 landmark frames, mirrored live preview, numbers only saved | `TeachGestureDialog`, K6 gaps and additive proposals, `HandGlyph`, `holdProgress`, photo import path, Pitfalls 3-5 |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

Actionable directives that bind this phase (copied from `CLAUDE.md` and `.claude/CLAUDE.md`):

- **Fully local.** No cloud, accounts or telemetry. Nothing leaves the machine.
- **Camera only while recording.** No image or video is ever stored or sent; only numbers leave the capture code.
- **Never name an emotion** or describe the user's state in pasted text (and, per STACK.md, in UI strings, signal names, history, logs). Neutral signal names only.
- **Liberal detection.** One sensitivity slider tunes it.
- **Paste hygiene.** One paragraph, no trailing newline, never press Enter; on failure paste raw transcript. (UI must not alter this; the toast's "Copy original" supports the raw path.)
- **Mac and Windows.** No Linux in v1.
- **No regulatory or compliance work.**
- **GSD workflow** discuss -> plan -> execute -> verify; **research before building**; **design starts with the Mobbin MCP** (not available to this researcher; flagged in Open Questions).
- **Ponytail on all code:** smallest change that fully works; keep the codebase organised.
- **Low coupling:** phases and plans independent; Phase 7 meets other phases only at contracts and fakes.
- **Every change goes through a pull request** merged to `main`.
- Gotchas: project folder name ends with a space (quote paths; GSD commit tool fails, use plain `git`); repo is public, `Hand signles/` is git-ignored and must never be committed, nor any camera frame; do not use `openwhispr-text-edit-*` models; fork must default to local.
- Tests: keep `node:test` (do not add vitest/jest). Typecheck is `strict:false`.

## Summary

Phase 7 can be built entirely inside `src/promptengine/ui/**` with zero upstream edits and zero new packages. The upstream fork already supplies almost every primitive needed (Button, Card, Dialog, Tabs, Select, Textarea, Toggle with `role="switch"`, Tooltip, Progress, SidebarModal, Settings* layout components, the HistoryView row pattern, `useCopyFeedback`). Missing: a slider (use a native `<input type="range">`, which has built-in keyboard and screen-reader support), a Camera/Hand/ChevronsRight icon (upstream uses a vendored Nucleo icon module, not lucide-react; STACK.md's "keep lucide-react" is wrong for this fork, so hand-draw the 1-3 missing glyphs with the existing `glyph()` helper), and every PE-specific component. Tokens go in a plain-CSS `src/promptengine/ui/tokens.css` (`--pe-*`) because `src/styles/theme-tokens.css` is generated from Figma JSON and must not be hand-edited.

The riskiest UI facts are all about the overlay, not the settings pages. The dictation window is a fixed 208x120 transparent, non-focusable, always-on-top box with a 184px usable width; upstream's `toast()` store grows the window to 400x500 whenever a toast is open, and upstream warns that resizing a transparent window flashes a stale compositor frame, so a toast on every dictation would flash. Recommend a PE-owned `ModeToast` rendered inside the existing box (about 40px tall above the pill), bypassing the `toast()` store. Because the overlay cannot take focus, keyboard and screen-reader access to "Copy original" must also exist in History; and the live region must be mounted before its text changes.

Two contract gaps need sign-off from Phase 1/3 before the Teach flow can be built against a stable K6: no way to attach the preview `<video>`, and `onFrame.landmarks` is a normalised 42-d vector (good for a skeleton glyph, not for an image overlay). Both have small additive fixes. Finally, the palette: the three locked mode colours plus three proposed (plan_first blue `#268beb`, grill_me orange `#ee6a1c`, review_it silver `#c4c9d4`) were checked with a colour-vision-deficiency simulation; the dark-solid set has a minimum pairwise OKLab delta-E of 0.074 (the locked swarm/keep pair under tritan), which is thin, so every mode must also carry a distinct icon and a text label, and the planner should pin values with a recomputing node test.

**Primary recommendation:** Build `src/promptengine/ui/**` as a self-contained module (own tokens, strings, icons, store, sandbox with fakes), reuse upstream UI primitives by import, add no packages, and ship an in-box overlay toast plus a native range slider; flag the K6 additions and the PRIV-01 camera-outside-recording question to the owner before plans are locked.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Mode indicator + toast on pill | Renderer (dictation-panel window) | Main process (window interactivity, clipboard) | Rendering is React in the panel; clicking "Copy original" needs `setMainWindowInteractivity(true)` and `writeClipboard` via main |
| Live-region announcement for the toast | Renderer (panel) | OS accessibility layer | Cross-window screen-reader behaviour in a non-focusable window is unverified |
| Mode metadata (name, icon key, colour, order) | Contract data (`contracts.ts`, Phase 1) | UI (`modeMeta.ts` maps data -> style) | UI must read ids from the contract; a 7th mode must render with a neutral fallback |
| Settings (enable, sensitivity, snippets) | Renderer (control panel) | Settings store (Phase 1, localStorage `pe.settings.v1`) | UI reads/writes the store; never owns persistence |
| Snippet defaults | Phase 6 data | UI shows "edited" state and Reset | Defaults must stay separate from user overrides so default updates reach unedited users |
| Teach a gesture capture | Renderer (K6 `GestureTeacher`, Phase 3) | Phase 4 library (`validateSamples`, `validateAdd`, `parseLibraryFile`) | UI renders progress and results only; no classification or validation logic in UI |
| Gesture library import | Phase 4 `parseLibraryFile` | UI (size pre-cap, file picker) | Untrusted input validation is owned by Phase 4; UI passes text via `onImport` prop |
| Camera permission status | Main process (`systemPreferences.getMediaAccessStatus`) | Renderer (`CameraStep`) via props/callbacks | API is main-only; Phase 9 wires |
| Live signal meters | Phase 5 `explain()` trace via Phase 9 facade | UI (`SignalMeter` with dumb props) | Thresholds live only in `engine/defaults.ts`; UI takes `{id,label,value 0..1,tick?}` |
| History mode column | Database (additive `mode`/`via` columns, S6) | UI `ModeTag` | UI reads fields; schema is a seam edit |
| Onboarding step order | Upstream `flow.ts` (closed union, Phase 9) | UI step components | Phase 7 builds components standalone |

## Standard Stack

### Core (all already in the fork; no installs)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| React | 19 (fork) | UI | Inherited [VERIFIED: `.claude/CLAUDE.md` stack table] |
| Tailwind CSS v4 | 4.x (fork) | Utility classes in components that match upstream | Inherited; PE tokens added as plain CSS vars, not `@theme` |
| Radix primitives (dialog, dropdown-menu, popover, progress, select, tabs, label, slot, accordion, direction) | as pinned in fork `package.json` | Teach dialog (focus trap, Esc), selects, tabs | Already in the fork [VERIFIED: fork package.json read this session] |
| shadcn-style `src/components/ui/*` | fork | Button, Badge, Card, Checkbox, Dialog, Input, Label, Select, Skeleton, Tabs, Textarea, Toggle, Tooltip, Progress, Toast, SidebarModal, Settings* | Reuse by import; do not fork copies |
| zustand | `^5.0.11` | `liveStore` for overlay state (`LiveState`, last `PromptResult`) | Fork precedent (38 stores; `cleanupFailureStore.ts` is the pattern) |
| `node:test` + `happy-dom ^21.0.4` + `tsx` | fork | Tests | Fork harness `test/lib/rendererTestHarness.js` |

### Supporting
| Item | Purpose | When to Use |
|------|---------|-------------|
| Native `<input type="range">` | Sensitivity control | UI-03; built-in arrow/Home/End/PageUp keys and `aria-valuetext` |
| `@fontsource-variable/inter` (already loaded globally in `src/main.jsx:23`) | The one bundled face | Set via `.pe-root` font-family; global swap of `--font-family-sans` is Phase 2's call |
| Existing upstream icons (`Zap`, `Search`, `Bug`, `FileSearch`, `ListChecks`, `MessageCircleQuestion`, `Video`, `Copy`, `Check`, `Sparkles`, `Settings`) | Mode and UI icons | Import from `src/components/icons/` |
| Hand-drawn glyphs via upstream `glyph()` helper in `primitives.tsx` | `ChevronsRight`, `Camera`, `Hand` | Only for icons the Nucleo module lacks |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Hand-drawn glyphs in PE `icons.tsx` | `lucide-react` 1.94.0 (ISC) | Adds a dependency and a second icon style to a fork that deliberately vendors Nucleo; STACK.md's assumption that lucide is already present is false [VERIFIED: fork package.json has no lucide-react] |
| Native range input | Add `@radix-ui/react-slider` | New package + new legitimacy gate for a 1-control job; native input is accessible by default |
| Own `ModeToast` in the 208x120 box | Upstream `toast()` store | Upstream path resizes the transparent window to 400x500 on every toast (flash risk) |
| Plain-CSS `--pe-*` tokens | Extend `@theme` / `theme-tokens.css` | The tokens file is generated from `design/tokens/colors.json`; hand edits are overwritten |

**Installation:** none. `npm install` is not part of this phase.

**Version verification:** `npm view lucide-react version` returned 1.94.0 (ISC) this session; considered and rejected, so nothing is installed.

## Package Legitimacy Audit

No external packages are installed by this phase.

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| lucide-react (considered) | npm | not checked | not checked | not checked | not run through seam | Rejected, not installed. Name found via STACK.md (project doc, non-authoritative for this fork) so any use would be `[ASSUMED]` until verified |
| @radix-ui/react-slider (considered) | npm | not checked | not checked | not checked | not run | Rejected, not installed |

**Packages removed due to [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

The `gsd_run query package-legitimacy check` seam was not run because no package is recommended. If the planner reverses either rejection, it must run the seam first and add a `checkpoint:human-verify` task.

## Architecture Patterns

### System Architecture Diagram

```
 Phase 9 wiring (not Phase 7)                      Phase 7 module: src/promptengine/ui/**
 ------------------------------                    ----------------------------------------------
 K1-K4 pipeline  --PromptResult-->  liveStore.ts  -->  PEOverlay (dictation panel, 208x120 box)
 Phase 3 capture --LiveState----->  (zustand)          |- CameraDot  (text alt "Camera on", not colour alone)
                                                       |- ModeChip   (icon + label from ModeMeta)
                                                       |- ModeToast  (in-box, <=184px, "Copy original")
                                                       '- LiveRegion (persistent, visually hidden, role=status)

 Settings store (Phase 1) <--read/write--> PromptEngineSettings (control panel)
   pe.settings.v1                          |- ModesEditor      (enable, snippet textarea, edited/Reset)
                                           |- SensitivityControl + SensitivityMeters (dumb props from Phase 9 facade <- Phase 5 explain())
                                           |- GestureLibrary   (HandGlyph thumbnails; hides gesture:_* ids)
                                           |- TeachGestureDialog (Radix Dialog) --K6 GestureTeacher--> Phase 3
                                           |     start -> attachPreview(video) -> onFrame(cb) -> captureSamples(n,onProgress) -> stop
                                           |     validateSamples/validateAdd come from Phase 4, not UI
                                           |- CameraPrivacyCard (status + honest description)
                                           '- render-prop slots: hotkeys (Phase 8), models (Phase 2/6)

 Onboarding (Phase 9 edits flow.ts)  --> CameraStep, ModesDemoStep  (standalone components)
 History list (Phase 9 mount)        --> ModeTag, ModeFilterChips   (reads additive mode/via fields)

 Dev sandbox (dev only, not shipped): sandbox/index.html + sandbox.tsx + fixtures + fakes
   (fake window.electronAPI, fake GestureTeacher, fixture LiveState/PromptResult/settings)
```

### Recommended Project Structure
```
src/promptengine/ui/
├── tokens.css            # --pe-* variables, .pe-root font stack, reduced-motion rules for keyframes
├── modeMeta.ts           # contract mode list -> {label, iconKey, colours}; neutral fallback
├── strings.ts            # all PE English UI strings (typed); lexicon-tested
├── icons.tsx             # re-exports upstream icons + hand-drawn ChevronsRight/Camera/Hand
├── liveStore.ts          # zustand: LiveState + last PromptResult
├── overlay/              # PEOverlay, CameraDot, ModeChip, ModeToast, LiveRegion
├── settings/             # PromptEngineSettings, ModesEditor, SensitivityControl, SensitivityMeters,
│                         # SignalMeter, GestureLibrary, TeachGestureDialog, HandGlyph, CameraPrivacyCard,
│                         # holdProgress.ts
├── history/              # ModeTag, ModeFilterChips
├── onboarding/           # CameraStep, ModesDemoStep
└── sandbox/              # index.html, sandbox.tsx, fixtures/, fakes/  (dev only)
test/promptengine/ui/     # node:test suites
```
Vite `root` is `src` and there is no custom build `input`, so `src/promptengine/ui/sandbox/index.html` is served by the dev server (127.0.0.1:5183) and is not part of the production build [VERIFIED: vite.config.mjs and notes read this session].

### Pattern 1: Mode style is data, never hardcoded ids
**What:** `modeMeta.ts` maps each id found in the contract's mode list to `{iconKey, dark, lightText, chipDark, chipLight}`, with a neutral fallback style for any id it does not know.
**When to use:** every place a mode is rendered (chip, toast, history tag, editor row, demo).
**Example:**
```ts
// Source: derived from ARCHITECTURE.md §3.1 (planned shape); ids are NOT yet final (Phase 1)
import type { ModeId } from "../contracts";
type ModeStyle = { iconKey: string; dark: string; chipDark: string; lightText: string; chipLight: string };
const FALLBACK: ModeStyle = { iconKey: "sparkles", dark: "#c4c9d4", chipDark: "#22252b", lightText: "#475162", chipLight: "#f1f3f6" };
const STYLES: Record<string, ModeStyle> = { /* keyed by contract id, values from the palette table below */ };
export const modeStyle = (id: ModeId): ModeStyle => STYLES[id] ?? FALLBACK;
```
Colour is applied inline via CSS custom properties from this data, so a 7th mode needs no CSS edit.

### Pattern 2: In-box overlay toast with a persistent live region
**What:** Mount a visually hidden `role="status"` (`aria-live="polite"`) element in `PEOverlay` once; change its text when a result arrives. Render the visible `ModeToast` in the existing 208x120 box (about 40px tall, <=184px wide, above the pill). Do not call upstream `toast()`.
**Why:** upstream `ToastCard` mounts the role and content simultaneously (ToastCard.tsx:208-209), which many screen readers do not announce; and `toast()` resizes the window.
**Example:**
```tsx
// Pattern only; strings from strings.ts, never an emotion word
<div className="sr-only" role="status" aria-live="polite">{announce}</div>
```

### Pattern 3: Pure `holdProgress` for the Teach hold-steady ring
**What:** compute 0..1 progress from `onFrame` samples (steady = landmark vector within epsilon of a rolling anchor for N ms). Pure function, no DOM; tested on JSON fixtures.
```ts
export function holdProgress(frames: { t: number; v: number[] }[], holdMs = 400, eps = 0.06): number {
  if (frames.length < 2) return 0;
  const last = frames[frames.length - 1];
  let start = last.t;
  for (let i = frames.length - 2; i >= 0; i--) {
    const d = Math.hypot(...last.v.map((x, k) => x - frames[i].v[k]));
    if (d > eps) break;
    start = frames[i].t;
  }
  return Math.min(1, (last.t - start) / holdMs);
}
// shortcut: Euclidean epsilon on a 42-d vector, tune against real hardware in Phase 9
```

### Pattern 4: Sparse snippet overrides
Store only user edits (`{[modeId]: string}`); resolve `edited ? override : default`. Defaults come from Phase 6 data. "Reset" deletes the key. This lets updated defaults reach unedited users. Needs Phase 1/6 sign-off (K5 currently shows a full `snippets` record).

### Anti-Patterns to Avoid
- **Hardcoding `swarm|research|keep_going`:** ids are undecided (`research` vs `research_first`); read from the contract.
- **Hand-editing `theme-tokens.css`:** it is generated by `scripts/generate-theme-tokens.js`.
- **Using upstream `toast()` for per-dictation mode toasts:** resizes the transparent window.
- **`dangerouslySetInnerHTML` for snippets or labels:** render as text only.
- **Showing a decoded or previewed imported photo:** pass the `File` straight to `teacher.fromImage`; never decode or draw it.
- **Registering a global Esc for toast dismissal:** steals Esc from the target app.
- **Colour as the only cue** for a mode or for camera state (WCAG 1.4.1).
- **Naming states** ("frustrated", "you seem...", "frown", "smile") in meters or strings.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Modal focus trap, Esc, focus return | Custom modal | Radix `Dialog` (upstream `ui/dialog.tsx`, `SidebarModal`) | Correct focus management; `onOpenChange(false)` must call `teacher.stop()` |
| Switch control | New switch | Upstream `Toggle` (`role="switch"`) | Already accessible |
| Slider | Custom pointer-drag slider | Native `<input type="range">` | Keyboard and AT support built in |
| Copy to clipboard from the overlay | `navigator.clipboard` | `window.electronAPI.writeClipboard` (preload.js:512, `ipcRenderer.invoke("write-clipboard", text)`) | Works in the unfocused window; `navigator.clipboard` does not |
| Copy feedback state | Own timer logic | `hooks/useCopyFeedback.ts` | Existing |
| Settings row layout | Bespoke layout | `SettingsSection/SettingsGroup/SettingsRow/SettingsPanel` | Visual match |
| History row | New row component | Pattern of `ui/TranscriptionItem.tsx` (has `raw_text`) | Spoken vs Sent already modelled |
| Import validation | zod schema in UI | Phase 4 `parseLibraryFile` | One owner for untrusted-input rules (cap ~1 MB, version 1, <=50 templates, 42 finite numbers in [-1,1], id `^gesture:[a-z0-9_-]{1,32}$`, label <=40) [CITED: Phase 4 RESEARCH, other agent] |
| Gesture sample validation | UI-side duplicate checks | Phase 4 `validateSamples` / `validateAdd` | "looks like <label>" messages come from there |
| Contrast / CVD pass | Eyeballing | The recomputing node test below | Numbers were computed this session; pin them |

**Key insight:** this phase is mostly composition. Anything with a rule (validation, thresholds, persistence, classification) belongs to another phase; the UI renders dumb props and calls callbacks.

## Common Pitfalls

### Pitfall 1: Toast resizes a transparent window
**What goes wrong:** upstream `resolveMainWindowSizeKey` returns `WITH_TOAST` (400x500) when `toastCount > 0`; resizing a transparent window flashes a stale frame.
**Why:** `src/utils/windowSizeLadder.js:24` is `if (toastCount > 0) return "WITH_TOAST";` and windowConfig warns about the flash.
**How to avoid:** PE-owned in-box toast inside the 208x120 box (`PILL_WINDOW_SIZE = { width: 208, height: 120 }`). Needs `setMainWindowInteractivity(true)` while visible; Phase 9 spike "toast host".
**Warning signs:** window outline flash on every dictation.

### Pitfall 2: Live region not announced
**What goes wrong:** role and text added in the same render are skipped by screen readers.
**How to avoid:** persistent, always-mounted visually hidden live region; change text only. Human-check with VoiceOver and NVDA (cross-window behaviour in a `focusable:false` Electron window is unverified).

### Pitfall 3: Camera stays on after the Teach dialog closes
**What goes wrong:** LED stays lit; breaks PRIV-01.
**How to avoid:** stop on dialog close, unmount, `pagehide` and error; a visible "Camera is on" indicator; explicit opt-in start button (never auto-start on page open). Test with a fake teacher that asserts `stop()` calls.

### Pitfall 4: Mirroring applied to model input
**What goes wrong:** swapped handedness and blendshapes.
**How to avoid:** mirror only the preview via CSS `scaleX(-1)` on a wrapper holding both video and overlay canvas; labels outside the wrapper; the model gets un-mirrored frames (STACK.md "Mirroring").

### Pitfall 5: Hand overlay needs raw points the contract does not give
**What goes wrong:** `onFrame.landmarks` is a normalised 42-d vector (wrist-subtracted, scaled), unusable as image-space points.
**How to avoid:** either request raw `{x,y}[21]` as an additive K6 field, or draw a standalone `HandGlyph` skeleton from the 42-d vector (also serves library thumbnails with no image). Recommend the glyph; it needs no contract change for display.

### Pitfall 6: Tertiary text fix collides with secondary
**What goes wrong:** topic 16 says change `text-tertiary` `#969393` to `#656565`, but light `--color-text-secondary` is already `#656565`; they would be identical.
**How to avoid:** inside `.pe-root`, define PE text roles (`--pe-text-2: #4a4a4a` 8.86:1, `--pe-text-3: #656565` 5.83:1 on white) or open a seam PR to `design/tokens/colors.json` (Phase 1/2 ownership). Dark tertiary `#868686` fails on the tertiary surface (4.16:1 on `#262626`), so PE dark text-3 should be `#9a9a9a` (5.38:1 on `#262626`).

### Pitfall 7: Chips on a transparent window
**What goes wrong:** contrast depends on the user's wallpaper.
**How to avoid:** every chip gets an opaque chip background (values below) so contrast is deterministic.

### Pitfall 8: Keyframe animations ignore the global reduced-motion rule
**What goes wrong:** upstream's global rule only drops transform transitions (index.css:186-200), so a pulsing camera dot still animates.
**How to avoid:** any `@keyframes` gets its own `@media (prefers-reduced-motion: reduce) { animation: none }`.

### Pitfall 9: Settings section is a multi-file upstream edit
**What goes wrong:** ARCHITECTURE says "one nav line"; actually `SettingsSectionType` is a closed union (`src/lib/settingsNav.ts:8-22`), with `Record<SettingsSectionType,true>` exhaustiveness in `settingsNavigationStore`, `SECTION_ICONS` in `SettingsModal`, a switch in `SettingsPage`, and locale keys `settingsModal.sections.<id>`.
**How to avoid:** Phase 7 exports one `PromptEngineSettings` component; Phase 9 does the multi-file edit and must budget for it. Record in the Phase 9 handoff.

### Pitfall 10: Emotion words in the disclaimer
**What goes wrong:** the honest-description copy ("It does not identify emotions...") contains "emotion", tripping a naive lexicon test.
**How to avoid:** lexicon test bans state-naming words (angry, frustrated, confused, excited, annoyed, upset, mood, "you seem", "I can tell", frown, smile) across all strings, with one allowlisted key for the privacy disclaimer. Meter labels: Voice level, Pauses, Movement, Brow, Mouth, Head tilt, Hand sign.

## Code Examples

### Contrast + CVD validator (dependency-free, run in node:test)
```js
// Source: WCAG 2.x relative luminance; Machado et al. 2009 matrices applied in linear sRGB [ASSUMED for linear-space application]
const lin = (c) => (c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const L = (h) => { const [r, g, b] = rgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
// CVD: multiply linear rgb by the severity-1.0 matrix, convert to OKLab, delta-E = euclidean distance.
// Test: every pair of the 6 dark solids has dE >= 0.05 in normal/protan/deutan/tritan (threshold [ASSUMED]);
// every text/chip pair has contrast >= 4.5; every non-text indicator >= 3.
```

### Snippet edited/reset
```ts
const resolve = (id: string, defaults: Record<string, string>, overrides: Record<string, string>) =>
  Object.prototype.hasOwnProperty.call(overrides, id) ? overrides[id] : defaults[id];
const isEdited = (id: string, o: Record<string, string>) => id in o;
```

### SSR + happy-dom test pattern (from fork harness)
```js
// Source: test/components/choiceControls.test.js and test/lib/rendererTestHarness.js (read-only, this session)
// createRendererServer(t, { mockModules }) loads modules via Vite SSR at "/promptengine/ui/X.tsx"
// (root is src, alias "@" -> src). installHappyDom(t) then React.act + createRoot to render and assert.
```
Exported harness names: `createRendererServer`, `installHappyDom`, `installBrowserGlobals` [VERIFIED: test/lib/rendererTestHarness.js, read this session].

## Upstream Facts and Verbatim Values (read this session)

| Fact | Verbatim | Path |
|------|----------|------|
| Pill window size | `const PILL_WINDOW_SIZE = { width: 208, height: 120 };` | `src/helpers/windowConfig.js:137-155` |
| Size ladder with toast | `WITH_TOAST: { width: 400, height: 500 }` | `src/helpers/windowConfig.js:137-155` |
| Window flags | `backgroundThrottling: false`, `frame:false`, `alwaysOnTop:true`, `transparent:true`, `focusable:false` | `src/helpers/windowConfig.js` (~179-204) |
| Pill footprint | `VOICE_PILL_FOOTPRINT = { idle: {width:40,height:40}, recording: {width:120,height:36} }`, `VOICE_PILL_CANCEL = { size: 28, gap: 8 }` | `src/helpers/voicePillPresentation.js:9-19` |
| Toast resize trigger | `if (toastCount > 0) return "WITH_TOAST";` | `src/utils/windowSizeLadder.js:24` |
| Toast action shape | `icon?: "retry" \| "transcript" \| "settings" \| "copy";`, `feedback?: { successLabel; failureLabel }`, `dismissOnClick?`, `iconOnly?` | `src/components/ui/useToast.ts:13-20` |
| Toast a11y | `role={role}` / `aria-live={role === "alert" ? "assertive" : "polite"}` | `src/components/ui/ToastCard.tsx:208-209` |
| Light text tokens | `--color-text-secondary: #656565; --color-text-tertiary: #969393;` | `src/styles/theme-tokens.css:34-35` |
| Dark text tokens | `#a3a3a3` secondary, `#868686` tertiary | `src/styles/theme-tokens.css:90-91` |
| Token import | `@import "./styles/theme-tokens.css";` | `src/index.css:5` |
| Inter load | `import "@fontsource-variable/inter/opsz.css";` | `src/main.jsx:23` |
| Test script | `node --import tsx --test "test/**/*.test.js" "model-registry/test/*.test.cjs"` | `package.json` |
| CSP | `img-src 'self' data: ...` (blocks blob images) | `index.html` |
| Settings nav union | closed `SettingsSectionType` | `src/lib/settingsNav.ts:8-22` |

Upstream has no `lucide-react`; icons are a vendored Nucleo module at `src/components/icons/` (`createIcon`, `glyph()` helper in `primitives.tsx`) [VERIFIED: package.json and source read this session]. There is no Slider or Switch Radix package; `Toggle` is custom with `role="switch"`.

## Tokens and Palette

### Contrast numbers recomputed this session (WCAG formula; reproduces topic 16)
| Pair | Ratio | Result |
|------|-------|--------|
| `#969393` on `#fff` (current tertiary) | 3.05 | FAIL AA |
| `#969393` on `#f7f7f7` / `#e6e6e6` | 2.84 / 2.44 | FAIL |
| `#656565` on `#fff` / `#f7f7f7` / `#e6e6e6` | 5.83 / 5.44 / 4.67 | pass |
| `#4a4a4a` on `#fff` | 8.86 | pass |
| `#707070` on `#fff` / `#f7f7f7` / `#e6e6e6` | 4.95 / 4.62 / 3.97 | fails on `#e6e6e6` |
| dark `#868686` on `#0f0f0f` / `#1a1a1a` / `#262626` | 5.26 / 4.78 / 4.16 | fails on `#262626` |
| dark `#a3a3a3` on `#0f0f0f` / `#262626` | 7.60 / 6.00 | pass |
| dark `#9a9a9a` on `#262626`; `#909090` | 5.38; 4.74 | pass |
| white on accent `#6c50e9` | 5.30 | pass |
| `#b4a8ff` on `#0f0f0f` | 9.11 | pass |

### Mode palette (dark solids on `#1a1a1a` surfaces; chips carry their own opaque background)
| Mode (id TBD) | Dark solid | on `#1a1a1a` | on `#0f0f0f` | on `#262626` | Dark chip bg | Light text | Light chip bg | Light ratio | Icon |
|---|---|---|---|---|---|---|---|---|---|
| Swarm (locked) | `#f0b429` | 9.34 | n/a | n/a | n/a | `#9a5b00` | `#fff8e6` | 5.12 | `Zap` |
| Research first (locked) | `#5bb8f0` | 7.92 | n/a | n/a | n/a | `#0b6a9e` | `#eef7fd` | 5.42 | `Search` |
| Keep going (locked) | `#e089b8` | 6.99 | n/a | n/a | n/a | `#a3407a` | `#fcf0f7` | 5.30 | hand-drawn `ChevronsRight` |
| Plan first (proposed) | `#268beb` | 4.95 | 5.45 | 4.31 (fails as text; use chip bg) | `#0f2133` (4.65) | `#0a5cb0` | `#eef5fe` | 6.03 | `ListChecks` |
| Grill me (proposed) | `#ee6a1c` | 5.56 | 6.13 | 4.84 | `#2b180c` (5.42) | `#a8420a` | `#fff1e8` | 5.51 | `MessageCircleQuestion` |
| Review it (proposed) | `#c4c9d4` | 10.49 | 11.55 | 9.12 | `#22252b` (9.25) | `#475162` | `#f1f3f6` | 7.21 | `Bug` or `FileSearch` |

Dark chip contrast for locked three: Swarm 8.51, Research 7.41, Keep 6.81.

### CVD results (Machado 2009 matrices, applied in linear sRGB, OKLab delta-E)
- Locked three alone: minimum pair 0.074 (swarm/keep, tritan).
- Teal for plan_first FAILS (keep/plan 0.006 deutan; research/plan 0.022 tritan). Violet avoided (hue collides with accent).
- Recommended six dark solids: overall minimum 0.074 (the locked swarm/keep pair under tritan). Per-condition minima: normal 0.133 (research/plan), protan 0.094 (research/review), deutan 0.091 (research/keep), tritan 0.074.
- A free (unconstrained) six could reach about 0.123 but needs retuning the locked three and uses red-orange.
- **Light-mode text colours do not pass CVD separation.** Darkened light-mode text hues converge: with the light text set, minimum delta-E is 0.017 (swarm/grill, deutan); swapping grill for red or retuning swarm did not exceed 0.022 (research/plan under tritan). Light-mode safety therefore rests on redundancy: distinct icon plus text label on every chip. This is a finding to carry into UI-SPEC.
- Risks: plan blue is near the brand blue `#4577e9`; grill orange is near warning amber `#d97706`; neither may be the only cue.
- Camera dot: `#22c55e` dark (7.64 on `#1a1a1a`) and `#049041` light (4.14 on white; fails 4.5 as text, acceptable as non-text >=3 but must have a text alternative).
- Threshold 0.05 for delta-E is [ASSUMED]; the planner should pin final values via the recomputing node test.

### Token mechanism
Plain CSS in `src/promptengine/ui/tokens.css` (`--pe-*`, `.pe-root` font stack `"Inter Variable", system-ui, -apple-system, "SF Pro Text", "Segoe UI Variable Text", "Segoe UI", sans-serif`), imported from the TSX; mode colours set inline from `ModeMeta` data. No `@theme` and no `index.css` edit. Onboarding uses a separate `--onboarding-*` var set whose `--onboarding-text-tertiary` (`#969393`) also fails AA; fix inside the PE steps only.

## Accessibility

| Area | Requirement | Approach |
|------|-------------|----------|
| Overlay focus | `focusable:false` window cannot be tabbed to | No keyboard path inside the overlay; the same action ("Copy original") must exist in History (Spoken vs Sent); this also covers WCAG 2.2.1 reasoning [inference] |
| Screen-reader toast | Status messages (WCAG 4.1.3) | Persistent live region, polite, mounted before text changes |
| Esc | Do not steal Esc from the target app | No global Esc registration; toast auto-dismisses (default duration 3500 ms upstream) |
| Meters | Not live-announced | `role="meter"` with `aria-valuenow/min/max`; text value; no `aria-live` |
| Camera dot | 1.4.1 colour not sole cue | Text alternative "Camera on" plus icon |
| Non-text contrast | 1.4.11 >= 3:1 | Verified in table above |
| Teach dialog | Focus trap, Esc, focus return | Radix Dialog; `onOpenChange(false)` calls `teacher.stop()` |
| Sensitivity | Keyboard + SR | Native range, `aria-valuetext` giving 3 zones Calm / Balanced / Eager (design decision for UI-SPEC) |
| Reduced motion | Any keyframes | Own `prefers-reduced-motion` rule (Pitfall 8) |

Apple HIG accessibility page did not load; HIG-derived claims are [ASSUMED]. Cross-window live-region behaviour in Electron is unverified: needs a human VoiceOver and NVDA pass at end of phase.

## K6 Contract Gaps (additive, need Phase 1/3 sign-off)

Shapes come from ARCHITECTURE.md §3.1 (planned; `contracts.ts` does not exist yet). K6 `GestureTeacher {start, onFrame(cb with FrameFeatures & {landmarks:number[]|null; recognized:string|null}), captureSamples(n), fromImage(Blob), stop}`.

1. **Preview video:** propose `attachPreview(el: HTMLVideoElement)` so UI never touches a `MediaStream`.
2. **Raw landmarks:** `landmarks` is a normalised 42-d vector; for an overlay, add raw `{x,y}[21]`, or use `HandGlyph` from the vector (recommended, no contract change).
3. **Progress:** `captureSamples(n, onProgress?)` for the n/30 counter.

Also related contract facts to preserve: `LiveState {camera: "live"|"off"|"unavailable"; armed: ModeId}`, `PromptResult {text, rawTranscript, decision, via: "llm"|"snippet"|"passthrough", at}`, `PESettings {version:1, enabled, sensitivity (0..1, default 0.6), cameraEnabled, camDeviceId?, llmRewrite, snippets, gestureMap, disabled}` in localStorage `pe.settings.v1`, `GestureTemplate {id: gesture:${string}, label, vectors:number[][] (42-d), snippetId?}`, `GestureLibraryFile {version:1, templates}` in `pe.gestures.v1` [CITED: ARCHITECTURE.md §3.1, planned not implemented].

## Component Inventory

**Reuse (import from upstream):** Button, Badge, Card, Checkbox, Dialog, DropdownMenu, Input, Label, Popover, Progress, RadioGroup, Select, Skeleton, Tabs, Textarea, Toggle, Tooltip, Toast/ToastCard (not for the overlay), DownloadProgressBar, ModelCardList, HotkeyInput/HotkeyListInput, StepProgress, MicrophoneSettings, LiveWaveform, PermissionCard, InfoBox, Alert, EmptyStateCard, SidebarModal, SettingsSection/Group/Row/Panel/PanelRow/SectionHeader.

**New in `src/promptengine/ui/`:** PEOverlay, CameraDot, ModeChip, ModeToast, LiveRegion, PromptEngineSettings, ModesEditor, SensitivityControl, SensitivityMeters, SignalMeter, GestureLibrary, TeachGestureDialog, HandGlyph, CameraPrivacyCard, ModeTag, ModeFilterChips, CameraStep, ModesDemoStep, `icons.tsx`, `modeMeta.ts`, `strings.ts`, `liveStore.ts`, `holdProgress.ts`.

**Mount seams (Phase 9, not Phase 7):** dictation-panel `App.jsx` `<PEOverlay/>`; control-panel nav (`ControlPanelView` union via `useControlPanelNavItems`); settings section (Pitfall 9); onboarding `flow.ts` closed `OnboardingStepId` union (persisted `onboardingSessionV2`); History list.

## Onboarding (UI-05)

`CompactOnboardingFrame` is 480x624 with `--onboarding-*` vars; `CompactPermissionsStep` has an internal non-exported `PermissionRow` and no camera string or row exists. Build `CameraStep` and `ModesDemoStep` standalone. Proposed order (<=6 steps): Welcome + model download, Mic, Paste (macOS accessibility, optional), Hotkey, Camera (optional, last permission, equal-weight "Voice only for now"), Demo. "Camera last" is interpreted as last permission; the demo follows. The demo should use deterministic snippet-path output (raw transcript + default snippet) so it does not depend on the 1.3 GB rewrite model having downloaded.

Electron `systemPreferences.getMediaAccessStatus` works on Windows and macOS (values not-determined, granted, denied, restricted, unknown); `askForMediaAccess` is macOS only (`microphone`/`camera`) [CITED: electronjs.org systemPreferences docs]. Deep links `x-apple.systempreferences:...?Privacy_Camera` and `ms-settings:privacy-webcam` are unverified [ASSUMED].

## History (UI-06)

`HistoryView` groups rows via `TranscriptionItem`; `types/electron.ts:450-471` `TranscriptionItem` has `raw_text` (Spoken vs Sent). Additive `mode`/`via` fields arrive through seam S6. Build `ModeTag` (icon + label) and `ModeFilterChips`; filtering client-side. Upstream has no history search, so none is required here. Competitor note: Wispr Flow's bar shows only input level, with hide options and Esc to cancel; Superwhisper offers Classic/Mini/None recording window styles with mode shown in the classic window [CITED: docs.wisprflow.ai; superwhisper.com/docs/get-started/interface-rec-window]. Mobbin research was not available to this researcher.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Assume lucide-react exists (STACK.md) | Vendored Nucleo icons + hand-drawn glyphs | Found this session | No new dependency |
| Topic 15 toast 320x44 resizing | In-box 184px toast | Found this session | Avoids transparent-window flash |
| Topic 16 tertiary -> `#656565` | PE-scoped text roles (`#4a4a4a` / `#656565`) | Found this session | Avoids colliding with secondary |
| `GPU` MediaPipe delegate in some topic examples | CPU only | STACK.md resolved | Not a Phase 7 concern; do not add GPU toggles |

**Deprecated/outdated:** MediaPipe Model Maker (no "train a model" UI; Teach captures landmark frames). Upstream default cloud mode (UI must not show cloud options).

## Runtime State Inventory

Omitted: not a rename or migration phase.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | tests, sandbox | yes | v22.23.4 (project wants 24 per `.nvmrc`) | Use `nvm`/Node 24 in CI; 22 is sufficient for `node:test` and `tsx` |
| npm | install | yes | 10.9.9 | none needed |
| git | workflow | yes | 2.50.1 | none needed |
| vite, happy-dom, tsx | sandbox, tests | no (not installed locally until Phase 1 imports the fork) | n/a | Blocked until Phase 1 lands the fork; Wave 0 gap |
| Camera | Teach flow real run | not required | n/a | Fake `GestureTeacher` in sandbox and tests |
| Mobbin MCP | Design research | not available to this researcher | n/a | Owner/orchestrator run it for UI-SPEC |
| Screen readers (VoiceOver, NVDA) | live-region check | manual only | n/a | Human check end-of-phase |

**Missing dependencies with no fallback:** none for planning. Execution of tests needs Phase 1's fork import (Wave 0).
**Missing dependencies with fallback:** all above.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | `node:test` via `node --import tsx --test`, `happy-dom ^21` for DOM, Vite SSR via `test/lib/rendererTestHarness.js` |
| Config file | none; script in `package.json` (glob currently `test/**/*.test.js`, Phase 1 widens to `.test.{js,ts}`) |
| Quick run command | `node --import tsx --test "test/promptengine/ui/**/*.test.js"` |
| Full suite command | `npm test` |

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| UI-02 | Chip shows icon + label from ModeMeta; unknown id uses fallback; toast names mode only; live region mounted before text change | component (happy-dom) | `node --import tsx --test "test/promptengine/ui/overlay.test.js"` | Wave 0 |
| UI-02 | No string contains a state-naming word (lexicon, one allowlisted key) | unit | `node --import tsx --test "test/promptengine/ui/strings.test.js"` | Wave 0 |
| UI-02 | All mode colours meet contrast and CVD thresholds; icons distinct | unit | `node --import tsx --test "test/promptengine/ui/palette.test.js"` | Wave 0 |
| UI-03 | Enable toggle, range value maps to settings, aria-valuetext zones | component | `.../settingsModes.test.js` | Wave 0 |
| PRMT-07 | Snippet edit stores override, Reset deletes key, unedited shows default | unit + component | `.../snippets.test.js` | Wave 0 |
| UI-04 | Camera card shows live/off/unavailable; honest description present; slots render | component | `.../cameraCard.test.js` | Wave 0 |
| GEST-04 | `holdProgress` fixtures; Teach dialog with fake teacher: preview attach, n/30 counter, `stop()` on close/unmount/pagehide; only numbers passed on save; `gesture:_*` hidden | unit + component | `.../teach.test.js`, `.../holdProgress.test.js` | Wave 0 |
| UI-05 | CameraStep permission states (not-determined/granted/denied/restricted); "Voice only" equal weight; demo uses snippet-path output | component | `.../onboarding.test.js` | Wave 0 |
| UI-06 | ModeTag renders mode+via; filter chips filter fixtures; Spoken vs Sent shown | component | `.../history.test.js` | Wave 0 |

### Sampling Rate
- **Per task commit:** quick run command above
- **Per wave merge:** `npm test`
- **Phase gate:** full suite green before `/gsd-verify-work`

### Wave 0 Gaps
- [ ] Fork imported (Phase 1) so vite, happy-dom, tsx and the harness are installed; `package.json` glob widened to `.test.ts` if TS tests are used
- [ ] `test/promptengine/ui/` files above
- [ ] `src/promptengine/ui/sandbox/fakes/` (fake `window.electronAPI`, fake `GestureTeacher`) and fixtures
- [ ] Test fixtures contain landmark JSON only, never images

### Verifiable without a camera
Everything above (fake teacher, fixture frames, fixture `LiveState`/`PromptResult`), plus the palette math and lexicon. **Manual only, end-of-phase:** VoiceOver and NVDA live-region behaviour in the real overlay; visual check of the sandbox on macOS and Windows; real-camera hold-steady tuning (Phase 9); in-Electron toast-host spike.

## Security Domain

### Applicable ASVS Categories (level 1)
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | no accounts |
| V3 Session Management | no | n/a |
| V4 Access Control | no | single local user |
| V5 Input Validation | yes | snippet length cap (~1000 chars [ASSUMED]); import size pre-cap, validation owned by Phase 4 `parseLibraryFile` |
| V6 Cryptography | no | none in this phase |
| V8 Data Protection | yes | no frames/photos stored; no logging of landmark vectors |
| V12 Files | yes | imported library file size cap; photo `File` passed to teacher, never decoded in UI |
| V14 Configuration | yes | no network calls from UI; CSP unchanged |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| XSS via snippet or label text | Tampering | render as text only, no `dangerouslySetInnerHTML` |
| Malicious imported library JSON | Tampering / DoS | size pre-cap, `onImport` to Phase 4 validator, ids hidden/validated there |
| Camera left on after UI closes | Information disclosure | stop on close/unmount/pagehide/error; explicit opt-in start; visible indicator |
| Frame or photo persisted | Information disclosure | numbers only; fixtures are landmark JSON; `Hand signles/` stays git-ignored |
| Landmark vectors in logs | Information disclosure | no `console.log` of vectors; test asserts |
| Emotion naming in UI | Policy violation | lexicon test across `strings.ts` |

## Open Questions

1. **PRIV-01 tension (needs owner decision).** Settings live meters and the Teach flow open the camera outside a recording. Recommended: explicit opt-in start button ("Test signals", "Teach a gesture"), stop on close/unmount, visible "Camera is on" indicator. Owner should confirm this is acceptable under "camera only while recording".
2. **Mode ids and mode-list shape.** `research` vs `research_first`, and six vs seven modes, are Phase 1 decisions. UI reads from the contract with a neutral fallback.
3. **K6 additions** (preview attach, raw landmarks or glyph-only, progress callback): Phase 1/3 sign-off.
4. **Meter data source.** Phase 9 facade from Phase 5 `explain()`; Phase 7 takes dumb props.
5. **Tertiary text fix location:** PE-scoped override vs seam PR to `design/tokens/colors.json`; global font swap ownership (Phase 2).
6. **Snippet storage:** sparse overrides vs full record (K5 shows full); empty-snippet semantics; max length; whether to keep a confirmation line (Phase 1/6).
7. **Sensitivity control form:** native range with 3 zones vs 3 snapped stops (UI-SPEC decision).
8. **Toast host:** in-box PE toast vs upstream toast with resize flash; Phase 9 spike; keyboard-reachable "Copy original" in History.
9. **Emotion-lexicon allowlist** for the privacy disclaimer (single key).
10. **Onboarding step order interpretation** ("camera last" = last permission).
11. **Camera deep links** unverified on both OSes.
12. **Node:** local Node 22 vs required 24.
13. **Electron non-focusable live-region behaviour**, HIG claims: unverified.
14. **Mobbin research** not run by this researcher; the UI-SPEC step must do it.
15. **Phase 4 negative-class ids `gesture:_*`** must be hidden from the library UI; built-in vectors for thumbnails come from Phase 4 data, fallback is the mode icon.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | CVD simulation by applying Machado matrices in linear sRGB is the right method | Tokens | Palette separations are slightly off; mitigated by icon+label redundancy |
| A2 | Delta-E threshold 0.05 in OKLab is adequate | Tokens | A pair may be harder to tell apart than assumed |
| A3 | Snippet max length about 1000 chars | Security | Too tight/loose; low impact |
| A4 | Camera deep links `Privacy_Camera` and `ms-settings:privacy-webcam` work | Onboarding | Button opens wrong pane; fall back to text instructions |
| A5 | Apple HIG accessibility guidance matches the approach | Accessibility | Minor |
| A6 | Screen readers announce a persistent live region in a non-focusable Electron window | Accessibility | Toast silent for AT users; History fallback exists |
| A7 | lucide-react and Radix slider names/packages (considered, rejected) | Stack | None; not installed |
| A8 | "Camera last" means last permission step, demo after | Onboarding | Reorder steps |
| A9 | `contracts.ts` shapes match ARCHITECTURE.md §3.1 | Contracts | Rework of props/types when Phase 1 lands |

## Sources

### Primary (HIGH confidence, read this session)
- Upstream clone `openwhispr-src` at commit 34ff0ff1f924b51e448237483fc3c46e6e3b1b23 (read-only, nothing executed): `src/helpers/windowConfig.js`, `voicePillPresentation.js`, `utils/windowSizeLadder.js`, `components/ui/useToast.ts`, `ToastCard.tsx`, `Toast.tsx`, `theme-tokens.css`, `index.css`, `main.jsx`, `lib/settingsNav.ts`, `package.json`, `App.jsx`, `VoicePill.tsx`, `SidebarModal.tsx`, `HistoryView.tsx`, `TranscriptionItem.tsx`, `types/electron.ts`, `hooks/useCopyFeedback.ts`, `vite.config.mjs`, `index.html`, `test/lib/rendererTestHarness.js`, `test/components/choiceControls.test.js`
- Project docs: `CLAUDE.md`, `.planning/{ROADMAP,REQUIREMENTS,STATE,PROJECT}.md`, `.planning/research/ARCHITECTURE.md`, topics 14, 15, 16, 17, 20
- Colour and contrast scripts run in the scratchpad (WCAG formula, Machado CVD matrices, OKLab delta-E)

### Secondary (MEDIUM confidence)
- Electron `systemPreferences` docs (electronjs.org) [CITED]
- Wispr Flow and Superwhisper docs pages [CITED]
- Phase 3/4/5 RESEARCH files by other agents (cross-phase facts)

### Tertiary (LOW confidence)
- Apple HIG (page did not load), Electron/VoiceOver non-focusable windows (nothing found), camera deep links

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH (read from the fork)
- Architecture: MEDIUM (contracts not yet implemented)
- Pitfalls: MEDIUM-HIGH (upstream facts verified; AT behaviour unverified)
- Palette: MEDIUM (math computed, method assumptions noted, light-mode CVD weak by nature)

**Research date:** 2026-12-20
**Valid until:** 30 days, or until Phase 1 lands `contracts.ts` (then re-check mode ids and K6 shapes)
