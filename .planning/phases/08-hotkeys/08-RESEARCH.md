# Phase 8: Hotkeys - Research

**Researched:** 2026-12-20
**Domain:** Global hotkeys in Electron 43 (macOS and Windows): toggle chord plus lone-right-modifier push-to-talk, native key helpers (Swift, C), conflict handling
**Confidence:** MEDIUM. The upstream code map is HIGH (read this session at commit 34ff0ff). Every OS behaviour that needs a real keyboard (Alt+Space on Windows, Option+Space on macOS 26, AltGr, Secure Input) is `[ASSUMED]` or `[CITED]` only and sits behind the two early spikes.

Upstream clone (read-only): `/private/tmp/claude-501/s/124784097978/scratchpad/openwhispr-src` (abbrev. `OW/`). Nothing in it was executed.

<user_constraints>
## User Constraints (from CONTEXT.md)

No `CONTEXT.md` exists for this phase (`.planning/phases/08-hotkeys/` was empty). There is no discuss-phase output, so no locked decisions, discretion areas or deferred ideas were copied. The constraints below come from `ROADMAP.md`, `REQUIREMENTS.md` and `CLAUDE.md` and are treated as locked:

### Locked Decisions
- Defaults: Option+Space (macOS) / Alt+Space (Windows) toggles hands-free recording. Holding Right Option (macOS) / Right Alt (Windows) is push-to-talk. Both active in the same session. Both rebindable. (PROJECT.md, HOTK-01..04)
- On a failed registration the app says so and offers an alternative such as Ctrl+Option+Space (macOS) / Ctrl+Alt+Space (Windows). (ROADMAP Phase 8 criterion 4)
- Pressing Space while holding the push-to-talk key must not start a toggle session. (ROADMAP Phase 8 criterion 3)
- Mac and Windows only. No Linux in v1. No regulatory or compliance work.
- Phase 8 owns only: `src/promptengine/hotkeys/**`, `hotkeyManager.js`, `hotkeyValidator.ts`, `HotkeysSection.tsx`, the native key-listener sources, `test/promptengine/hotkeys/**`. Any edit elsewhere (`main.js`, `windowManager.js`, `preload.js`, `environment.js`, `settingsStore.ts`, `ipcHandlers.js`) is a seam PR of 20 lines or fewer, logged in `FORK-DIFFS.md`. (ROADMAP "Coupling Rules" 2)
- The hotkey layer "does not know Prompt Engine exists" and talks to the app only through upstream IPC (`toggle-dictation`, `start-dictation`, `stop-dictation`). (ARCHITECTURE.md lane F)

### Claude's Discretion
- How per-slot mode is represented, how the pure state machine is shaped, which native-helper hardening to include, and what conflict states exist.

### Deferred Ideas (OUT OF SCOPE)
- Linux backends (GNOME, KDE, Hyprland, COSMIC, Wayland). Leave them untouched.
- Developer-ID signing (affects how often TCC grants reset).
- Visual design of the settings screen (Phase 7 / Phase 9). This phase hands over text only.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| HOTK-01 | Option+Space (mac) / Alt+Space (Windows) toggles hands-free recording | Toggle chord stays on `globalShortcut` (Carbon / `RegisterHotKey`). Validator already accepts it on both OSes (finding 1). Needs a per-hotkey mode branch in `createHotkeyCallback` (Pattern 1). Spikes S-MAC and S-WIN. |
| HOTK-02 | Holding Right Option / Right Alt records for as long as it is held | Already built upstream (`RIGHT_MOD_DOWN/UP` Swift, `VK_RMENU` C hook, `winPushState`). Needs: mode pinned to push, key-up reliability fixes, AltGr and Alt-tap hardening (Pitfalls 4-7). |
| HOTK-03 | Both bindings active at the same time | Upstream's slot already holds a list of hotkeys (#936). Use it: `dictationKey = "<hold>,<toggle>"`. Needs the toggle-while-held guard (Pattern 2) and the native-key filter fix at `hotkeyManager.js:680`. |
| HOTK-04 | User can rebind each hotkey; failure says so and offers an alternative | `setupShortcuts` already returns reason and suggestions, but best-effort lists drop `suggestions` (`:1182`) and the suggestion lists are wrong for this product (`:267-270`, `:1971`). Conflict states table below. |
</phase_requirements>

## Project Constraints (from CLAUDE.md)

- Fully local; nothing leaves the machine. The listener helpers must never log or emit which other keys were typed; emit only down/up/interrupt for the one watched key.
- Mac and Windows only; no Linux in v1. No compliance work.
- Ponytail: smallest change that fully works; organised codebase. Every non-trivial new logic gets a test.
- Project folder name ends with a space: quote every path. The GSD commit tool fails here; use plain `git`.
- Repo is public. Never commit a camera frame or the `Hand signles/` photos.
- Do not use OpenWhispr's `openwhispr-text-edit-*` models (irrelevant here).
- Work reaches `main` only through pull requests that pass the Phase 1 gate (JS/TS tests, typecheck, Windows build).
- Tests run on `node:test` via `node --import tsx --test`. Do not add vitest or jest. (STACK.md)
- Do not bump Electron, TypeScript or better-sqlite3 in this phase. (STACK.md)
- Never name an emotion in UI strings (applies to the conflict messages below; none do).

## Summary

The fork already contains almost everything: a slot that holds a **list** of hotkeys, a macOS Swift listener that reports right-modifier down/up, a Windows C low-level hook that reports `RightAlt` down/up, and the `globalShortcut` path for chords. The only real gap is that "activation mode" is one value for the whole manager (`hotkeyManager.js:626-627`, `:680`; `windowManager.js:134`), so a chord such as Alt+Space is forced to hold-to-talk the moment push mode is on, and a right modifier toggles when it is off.

**Smallest change (recommended, differs from topic 03):** do not add a second slot. Keep one `dictation` slot whose stored list is `"<hold key>,<toggle chord>"` (hold first), pin the manager to push, and **derive each hotkey's mode from its type**: lone right modifier or modifier-only chord means hold (native listener), a chord with a regular key means toggle (`globalShortcut`). No new storage, no new IPC, no new settings key, no startup-restore code. The existing list machinery also gives the right degrade path for free: when the Windows helper is blocked, `useWindowsDictationTapFallback` keeps the already-registered accelerators (the toggle chord) and drops the hold key. Two slots (topic 03) would need a new env key, IPC channel, preload line, store key and startup restore across five non-owned files. See Pattern 1.

Seven findings change the plan versus the earlier research:
1. `Alt+Space` at `hotkeyValidator.ts:262` is inside **`LINUX_RESERVED_SHORTCUTS`** (starts `:215`), not the Windows list. The validator already accepts Alt+Space on macOS and Windows. There is nothing to remove for v1; add a regression test instead.
2. A blocked `register()` is not the only failure on macOS. Apple's Sequoia change made Option-only / Option+Shift Carbon hotkeys fail (error -9868) for at least sandboxed apps; Apple says 15.2 beta 2 fixed it, Shottr and a Nov 2025 forum post say otherwise. The owner's Mac is **macOS 26.6**, which no source covers. Spike S-MAC decides whether Option+Space is a viable macOS default.
3. `Control+Option+Space`, the roadmap's macOS fallback, is also Apple's "Select next source in Input menu" shortcut. A system shortcut can win silently, so `register() === true` does not prove it fires.
4. On Windows a lone Right Alt tap activates the focused window's menu bar on key-up (the hook never swallows). That can swallow the later `Ctrl+V` paste. AutoHotkey's documented fix is to inject an unassigned key before the Alt release. Needs a test.
5. On AltGr layouts every `@`/`€` typed with Right Alt looks like a push-to-talk press. Add an "interrupted" signal (the Swift listener already has `FN_INTERRUPTED`; the C hook has nothing similar).
6. The macOS Swift listener reports `RIGHT_MOD_DOWN` whenever `flags.contains(.option)`, which is true while the **left** Option is held, so releasing Right Option with Left Option still down emits a spurious DOWN.
7. The hold state machine lives in three places (mac closure locals in `main.js`, `winPushState`, `macCompoundPushState`), so the toggle guard cannot see it and the mac path has no 5-minute stuck-key safety net. A small CommonJS reducer fixes both and is the unit-testable core.

**Primary recommendation:** Pin dictation to push, keep one slot with a `hold,toggle` list, classify mode by hotkey type, add a CommonJS pure reducer for the hold lifecycle plus toggle guard, run the two spikes first, and harden the two native helpers (Alt-tap mask, interrupt, AltGr, device-specific right-Option bit).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Toggle chord (Alt+Space) detection | Electron main (`globalShortcut`, Carbon / `RegisterHotKey`) | OS | Consumes the key before the focused app, so no NBSP or system menu. No native helper needed. |
| Lone right-modifier hold detection | Native helper process (Swift on macOS, C hook on Windows) | Electron main (spawn, parse stdout) | `globalShortcut` cannot register a lone modifier or see key-up. |
| Hold/toggle arbitration (toggle ignored while held, 150 ms hold gate, cooldown, stuck-key timeout) | Electron main (`src/promptengine/hotkeys/reducer.js`, pure) | Native helper | One place, no Electron import, testable on JSON event fixtures. |
| Registration, conflict detection, suggestions | Electron main (`hotkeyManager.js`) | Renderer (messages) | The manager owns `register()` results and slot conflicts. |
| Rebind UI and validation | Renderer (`HotkeysSection.tsx`, `hotkeyValidator.ts`) | Main (re-validate) | Capture needs DOM key events; main is the authority on whether it registered. |
| Permission state (Accessibility, Secure Input) | Native helper / main | Renderer (guidance) | macOS TCC and Secure Event Input are process-level. |
| Start/stop recording | Dictation panel renderer (upstream) | Main (`sendToggleDictation`, `sendStartDictation`, `sendStopDictation`) | Unchanged. Phase 8 never imports Prompt Engine. |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Electron `globalShortcut` | Electron `^43.8.3` (fork pin, STACK.md) | Toggle chord registration | Already used; `register()` returns a boolean. [CITED: electronjs.org/docs/latest/api/global-shortcut] |
| `node:test` + `node:assert/strict` | Node 22.23.4 local, `.nvmrc` 24 in CI | Unit tests | Upstream runs ~1,500 files on it. [VERIFIED: `OW/package.json:81` `"test": "node --import tsx --test \"test/**/*.test.js\" \"model-registry/test/*.test.cjs\""`] |
| `tsx` | `^4.23.1` | Loads `.ts` (validator) from tests | [VERIFIED: `OW/package.json:129` `"tsx": "^4.23.1"`] |
| `windows-key-listener.c` (MSVC `cl`) | in repo | Windows low-level hook | [VERIFIED: `OW/resources/windows-key-listener.c:485` `g_hook = SetWindowsHookEx(WH_KEYBOARD_LL, LowLevelKeyboardProc, NULL, 0);`] |
| `macos-globe-listener.swift` (`swiftc`) | in repo; local `swiftc` 6.3.3 | macOS right-modifier events | [VERIFIED: `OW/resources/macos-globe-listener.swift:290` `guard let monitor = NSEvent.addGlobalMonitorForEvents(matching: .flagsChanged, handler: { event in`] |

### Supporting
None. No new dependency.

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| One slot, mode derived from hotkey type | Two slots (`dictation` hold + `dictationToggle` tap), topic 03's choice | Explicit, but needs `TOGGLE_KEY` in `environment.js`, an IPC channel (mirror `register-meeting-hotkey`), a `preload.js` line, a store key and startup restore, all in non-owned files. Rejected as larger. |
| One slot, derived mode | Explicit per-hotkey mode stored beside each key (`slot.modes[i]`) | Needed only if a user must hold on a chord or toggle on a lone modifier. Not a v1 requirement. Mark with a `shortcut:` comment and upgrade later. |
| `globalShortcut` for the toggle | Low-level hook for Alt+Space | A hook-only binding never swallows (every path ends in `CallNextHookEx`), so Windows still opens the system menu. [VERIFIED: `OW/resources/windows-key-listener.c:370` `return CallNextHookEx(g_hook, nCode, wParam, lParam);`] |

**Installation:** none. **Version verification:** no packages are added, so `npm view` is not applicable.

## Package Legitimacy Audit

No external packages are installed by this phase. Audit not applicable.

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| (none) | - | - | - | - | - | - |

**Packages removed due to [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
                       user keys
                          |
        +-----------------+------------------+
        |                                    |
  chord with a regular key             lone right modifier
  (Option+Space / Alt+Space)           (RightOption / RightAlt)
        |                                    |
  Carbon hotkey (mac) /                mac: macos-globe-listener (Swift)
  RegisterHotKey (win)                       NSEvent flagsChanged monitor
  = Electron globalShortcut                  needs Accessibility
        |                              win: windows-key-listener.exe (C)
        |                                    WH_KEYBOARD_LL hook
        |                                    stdout: KEY_DOWN / KEY_UP
        |                                    (new: KEY_INTERRUPTED)
        |                                    |
        v                                    v
  createHotkeyCallback                 right-modifier-down/up (mac, main.js)
  (windowManager.js)                   dispatchNativeKeyDown/Up (win, main.js)
        |                                    |
        +---------------+--------------------+
                        v
        src/promptengine/hotkeys/reducer.js   (pure, CommonJS)
          events : holdDown, holdUp, holdTimer, holdInterrupt, toggle, processing
          state  : idle | armed | recording    (+ downAt, key, stoppedAt)
          effects: prepare, start, stop, cancelPrepare, toggleDictation, ignore
                        |
                        v
        windowManager.sendPrepareDictation / sendStartDictation /
        sendStopDictation / sendToggleDictation        (upstream IPC, unchanged)
                        |
                        v
              dictation panel renderer records
```

Failure branch: `register()` false, helper missing, Accessibility missing -> `hotkeyManager` returns `{reason, error, suggestions}` -> `hotkey-registration-failed` / `hotkey-fallback-used` events -> `HotkeysSection.tsx` states (table below). A failed hold never disables the toggle and vice versa.

### Recommended Project Structure
```
src/promptengine/hotkeys/
  reducer.js          # pure hold/toggle state machine, CommonJS (main process cannot require .ts)
  modes.js            # modeOf(hotkey) -> "hold" | "toggle", fallbacks per platform (pure, CommonJS)
test/promptengine/hotkeys/
  reducer.test.js     # event-sequence fixtures
  modes.test.js
  manager.test.js     # fake electron + HotkeyManager (copy the harness from hotkeySlotUnregister.test.js)
  validator.test.js   # Alt+Space valid on darwin/win32, reserved on linux; Control+Alt+Space valid
  fixtures/*.json     # event timelines (numbers/strings only, no key text)
spikes/hotkeys/       # S-WIN, S-MAC scripts (dev-only, not shipped)
test/native/windowsKeyListenerHotkey.c   # extend with RMENU / AltGr / interrupt cases
```
The reducer is `.js` on purpose. ARCHITECTURE.md names `reducer.ts`, but `main.js` is CommonJS, `package.json` has `"main": "main.js"`, and no main-process file requires a `.ts` file. [VERIFIED: `OW/package.json` `"main": "main.js"`; `grep "require(.*\.ts"` over `main.js` returned nothing.] The `.ts` helpers in `src/helpers/` are renderer-side.

### Exact change list (smallest diff)

| # | File (owner) | Symbol / lines | Change | Size |
|---|---|---|---|---|
| 1 | `src/helpers/hotkeyManager.js` (P8) | add `getHotkeyMode(hotkey)` near `isRightSideModifier` (`:59`) | `isRightSideModifier(h) \|\| isModifierOnlyHotkey(h) \|\| isGlobeLikeHotkey(h) \|\| isMouseButtonHotkey(h) ? "hold" : "toggle"` (delegate to `hotkeys/modes.js`) | ~6 |
| 2 | `hotkeyManager.js` | `:680` `const pushToTalk = slotName === "dictation" && activationMode === "push";` | add `&& this.getHotkeyMode(hotkey) === "hold"`, so Alt+Space never reaches the native listener | 1 |
| 3 | `hotkeyManager.js` | `:626-627` log-line mode | use `getHotkeyMode(key)` for the logged mode | 2 |
| 4 | `hotkeyManager.js` | `:267-270` `getSuggestions`, `:1182` `result.failures = failures.map(...)`, `:1971` `suggestions: result?.suggestions \|\| [...]` | per-platform suggestion lists (toggle: `Control+Alt+Space` first); keep `suggestions` and `reason` on each failure; default list in `notifyHotkeyFailure` becomes the platform list | ~15 |
| 5 | `hotkeyManager.js` | `constructor :133-134`, `FALLBACK_HOTKEYS :19`, `getEffectiveDefaultHotkey :1882-1897`, `DEFAULT_HOTKEY :22` | defaults `"RightOption,Alt+Space"` (mac) and `"RightAlt,Alt+Space"` (win). Hold first so `currentHotkey`/`getSlotHotkey` (= `hotkeys[0]`) is the hold key | ~8 |
| 6 | `src/helpers/windowManager.js` (seam, S9) | `createHotkeyCallback :748-808` | before the push-mode branches: `if (modeOf(triggeredHotkey) === "toggle") { reducer toggle; return; }` | ~8 |
| 7 | `windowManager.js` (seam) | `:134` `this._cachedActivationMode = "tap";` | `"push"` | 1 |
| 8 | `main.js` (seam) | `:1711` `await windowManager.setActivationModeCache(environmentManager.getActivationMode());` | `setActivationModeCache("push")` so a stale saved `tap` cannot turn Right Option into a toggle | 1 |
| 9 | `main.js` (seam) | mac `right-modifier-down/up` `:2256-2335`, win `dispatchNativeKeyDown/Up` `:2506-2548` | route through the reducer instead of closure locals (`rightModDownTime`, `rightModIsRecording`, `rightModLastStopTime`, `rightModActiveKey`, `:2251-2254`) | net about 0 (replaces ~60 lines) |
| 10 | `HotkeysSection.tsx` (P8) | whole file | slim to two fields (hold, toggle). The meeting, voice-agent, translation, transform and activation-mode rows are removed with the features Phase 2 strips | rewrite |
| 11 | native helpers (P8) | C: `LowLevelKeyboardProc`; Swift: flags monitor | Pitfalls 4-7 | ~60 |

Coordination: HotkeysSection currently imports `usePolicyStore`, `isAgentAllowed` and `buildTransformConflictSlots` [VERIFIED: `OW/src/components/settings/HotkeysSection.tsx:6-10`], which Phase 2 deletes. Land the slim `HotkeysSection.tsx` early (plan 1 of its wave) so Phase 2's deletions do not break the build.

### Pattern 1: Mode derived from hotkey type, one slot, list order = hold first
**What:** `dictationKey` is stored as a comma list (`parseHotkeyList`, `hotkeyList.js`). Upstream already registers every entry (`setupShortcuts`, `:1082-1185`) and treats each as a separate trigger. Mode is a pure function of the entry. The manager is pinned to push, which already means: native-listener keys hold, so only the globalShortcut branch in `createHotkeyCallback` needs to learn "chord means toggle".
**When to use:** always for the dictation slot in this product.
**Why not stored:** the user-facing contract is "one field to hold, one field to toggle". A chord cannot be a hold on Windows (`createHotkeyCallback` returns early in push mode: "Push mode: defer to native listener (globalShortcut can't detect key-up)", `windowManager.js:797-803`) and a lone key cannot be a toggle without the listener. Deriving removes a state that could disagree with reality.
**Limit:** `// shortcut: mode is derived from key type, so a chord cannot be a hold; add stored per-key modes if users ask.`

### Pattern 2: Toggle ignored while hold is armed, in one pure place
**What:** a reducer owns "is a hold in progress". Armed counts from key-down, not from recording start, so Right Option then Space inside the 150 ms gate is still ignored (criterion 3, literal reading).
**Why a reducer and not a boolean:** today the mac state is three `let`s inside a closure in `main.js` (`:2251-2254`), the Windows state is `winPushState` in `windowManager.js:958-1031`, and compound mac push is `macCompoundPushState`. None is visible to the toggle callback, none is unit-testable, and the mac path has no max-duration safety (Windows has `MAX_PUSH_DURATION_MS = 300000`, `windowManager.js:965`).
**Rules (all from existing constants):** `MIN_HOLD_DURATION_MS = 150`, `POST_STOP_COOLDOWN_MS = 300` (`main.js:2103-2104`), `HOTKEY_REPEAT_WINDOW_MS = 600` (`hotkeyRepeatGate.js`), ignore hold while `isDictationProcessing()`, a second hold key is ignored while another is active (`:2278`), a release with no recorded press is ignored (`:2306-2310`).

### Pattern 3: Registration result carries reason and a platform-correct suggestion
`getFailureReason` already returns `already_registered` or `registration_failed` plus suggestions (`hotkeyManager.js:236-261`). Reuse it; only fix the lists and stop `failures.map` from dropping `suggestions`.

### Pattern 4: Native helper emits state, never key identity
Both helpers print fixed tokens only. New tokens: `KEY_INTERRUPTED` (C) and `RIGHT_MOD_INTERRUPTED:<name>` (Swift), plus a one-time `ALTGR` line on Windows. They never print which other key was pressed.

### Anti-Patterns to Avoid
- **Second slot for the toggle:** larger seam footprint for no behaviour gain (Alternatives table).
- **Routing Alt+Space through the Windows hook:** the hook cannot swallow, so the system menu still opens.
- **Recomputing hold state in the dispatch code:** keep it in the reducer so the toggle guard and tests share it.
- **Trusting `register() === true` on macOS for system-owned chords** (Pitfall 3).
- **Swallowing `VK_RMENU` in the hook:** breaks AltGr typing. Mask the Alt release instead.
- **Deleting the Linux backends inside `hotkeyManager.js`:** unrelated risk. Leave them and their tests; Phase 2 excluded these files on purpose.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Several hotkeys per action | A new multi-key store | `parseHotkeyList` + slot `hotkeys[]`/`accelerators[]` | Exists, persisted, UI-ready (#936). |
| Autorepeat of a held chord | Debounce code | `createHotkeyRepeatGate` (600 ms window) | `globalShortcut` re-fires while held; the gate is tested upstream. |
| Atomic rebind with rollback | Manual unregister/restore | `setupShortcuts(..., { atomic: true })` | Restores previous bindings on any failure (`:1146-1171`). |
| Capture-mode pause of live hotkeys | Anything | Existing capture IPC | It unregisters every slot's accelerators and stops the Windows helper, then re-registers every non-dictation slot (`ipcHandlers.js:7316-7333`, `:7503-7529`). The dictation list is covered by `registerGlobalShortcut` re-registration at `:7407-7424`. [VERIFIED by reading] |
| Left/right modifier labels per OS | Label code | `formatHotkeyLabelForPlatform` | `RightOption` -> "Right Option" on darwin, "Right Alt" on win32 (tested in `hotkeyLabels.test.js`). |
| AltGr detection in the hook | New heuristic | Existing `IsAltGrCtrl` (`scanCode & 0x200`) | Matches QEMU's low-level hook, which tests the same bit. [CITED: qemu `ui/win32-kbd-hook.c` via search results] |
| Alt-tap menu suppression | Swallow the key | Inject one unassigned key before the Alt release | AutoHotkey's `#MenuMaskKey` does this. [CITED: autohotkey.com/docs/v1/lib/_MenuMaskKey.htm] |

**Key insight:** the fork's hotkey layer is already the product of many bug reports (1,500+ upstream tests, `#936`, `#2762`). The smallest correct change is a classifier, a guard and some hardening, not a new design.

## Runtime State Inventory

Not a rename or migration phase. Persisted state touched, for completeness:

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | `dictationKey` in renderer `localStorage` and `DICTATION_KEY` in the `.env` file (`environment.js:30`); `ACTIVATION_MODE` (`environment.js:35`, getter `:563-566` returns `tap` unless `push`) | New installs only (the fork has no prior users). Ignore stored `ACTIVATION_MODE`; pin push in `main.js:1711`. |
| Live service config | None | None |
| OS-registered state | macOS TCC grants (Accessibility) are per app signature; ad-hoc builds may need re-granting after an update (STATE.md) | Re-check `isTrustedAccessibilityClient` on start; the hold key shows the Accessibility state (S3). |
| Secrets/env vars | None | None |
| Build artifacts | `resources/bin/windows-key-listener.exe`, `macos-globe-listener` are built from the sources Phase 8 edits | CI must always compile them (never use the upstream download fallback; topic 18 risk 2). |

## Common Pitfalls

### Pitfall 1: Alt+Space is "reserved" only on Linux
**What goes wrong:** the plan removes a validator entry that is not in the platform list, or adds a bypass that is not needed.
**Why:** the earlier topic read line 262 as a shared or Windows block. [VERIFIED: `OW/src/utils/hotkeyValidator.ts:215` `const LINUX_RESERVED_SHORTCUTS = [` ... `:262` `  "Alt+Space",`. The Windows list is `:163-213` and contains `"Alt+Tab"`, `"Alt+F4"`, `"Alt+Left"`, `"Alt+Right"`, `"Alt+PrintScreen"` but no Alt+Space. The macOS list is `:112-161` and has `"Command+Space"` and `"Command+Alt+Space"` only.]
**How to avoid:** add `validator.test.js`: `validateHotkey("Alt+Space","darwin").valid === true`, same for `win32`, `errorCode === "RESERVED"` for `linux`, `validateHotkey("Control+Alt+Space", p).valid === true` for both. Leave the Linux entry.
**Warning signs:** a plan task titled "remove Alt+Space from reserved list".

### Pitfall 2: macOS Option-only Carbon hotkeys (Sequoia and later)
**What goes wrong:** `globalShortcut.register("Alt+Space")` returns false or never fires on some macOS versions.
**Evidence:** Apple Frameworks Engineer, Sep 2024: "This was an intentional change in macOS Sequoia to limit the ability of key-logging malware to observe keys in other applications." and "There is no workaround; macOS Sequoia now requires that a hotkey registration use at least one modifier that is not shift or option." Nov 2024: "This issue has been addressed in macOS 15.2 Beta 2 (Build: 24C5073e). The hotkey API now allows hotkeys with only Option (or Option-Shift), without also requiring Command or Control modifiers." Error `-9868` (`eventInternalErr`). [CITED: developer.apple.com/forums/thread/763878] Shottr (sandboxed) still says "it's not going to be fixed" and that "apps that are not sandboxed seem to keep working as before." [CITED: shottr.cc/kb/sequoia] A Nov 2025 forum post says it "still hasn't been solved" for one user. Nothing found for macOS 26. Superwhisper (not sandboxed) ships `⌥ Space` as its default. [CITED: superwhisper.com/docs/get-started/essential-settings.md]
**Why it matters:** the owner's Mac reports `sw_vers` 26.6. [VERIFIED: local `sw_vers -productVersion` = 26.6]
**How to avoid:** spike S-MAC first. If `register()` is false or the callback never fires, the default becomes `Control+Option+Space` (see Pitfall 3 for its own conflict) and the roadmap text changes. Do not ship Option+Space on faith.

### Pitfall 3: `Control+Option+Space` is a macOS system shortcut
**What goes wrong:** the offered fallback registers (`true`) and never fires, because input-source switching wins.
**Evidence:** Apple: "you can also press Control-Option-Space bar to select the next input source in the Input menu, or Control-Space bar to select the previous input source." [CITED: support.apple.com/en-us/guide/chinese-input-method/cim119a8d473/104/mac/14.0] Whether it is enabled by default varies by macOS version and input sources configured. [ASSUMED] that a registered Carbon hotkey loses to an enabled symbolic hotkey.
**How to avoid:** keep Control+Option+Space as the first suggestion (owner's roadmap text), add the note in state S2, and put `Control+Shift+Space` second. Optional: read `com.apple.symbolichotkeys` via `defaults read` to warn only when it is enabled [ASSUMED].

### Pitfall 4: Windows Alt-tap activates the menu bar and can eat the paste
**What goes wrong:** after a Right Alt hold, Windows treats the lone Alt press and release as "go to the menu". Seconds later `SendInput` Ctrl+V lands in menu-navigation mode and the paste is lost. The listener never swallows RMENU (`windows-key-listener.c:370`).
**Evidence:** AutoHotkey: without an intervening keypress a Win or Alt press and release "would usually activate a menu"; its fix sends a mask key (default Ctrl, suggested `vkE8`), and Alt is not masked if Ctrl was down. [CITED: autohotkey.com/docs/v1/lib/_MenuMaskKey.htm] That a real app loses the paste is [ASSUMED]; Phase 2 already adds a Notepad paste smoke test to extend.
**How to avoid:** in the hook, when `VK_RMENU` goes up and no other non-modifier key went down since it went down, inject one `KEYEVENTF_KEYUP` of `0xE8` via `SendInput` tagged `OPENWHISPR_INJECTED_EXTRA_INFO` (`:118`) so the hook ignores it. Do not inject when Ctrl is down. Test in the native C test (call `LowLevelKeyboardProc` directly, as `test/native/windowsKeyListenerHotkey.c` already does) and in a Notepad runner test.

### Pitfall 5: AltGr layouts (QWERTZ, AZERTY, Spanish, Polish...)
**What goes wrong:** Right Alt is AltGr. Typing `@` or `€` sends a synthetic Left Ctrl then `VK_RMENU`; the listener fires `KEY_DOWN` for `VK_RMENU` and the panel flashes or starts a recording.
**Evidence:** AltGr "normally send[s] 2 WM_KEYDOWN messages for: VK_LCONTROL, then VK_RMENU", the synthetic Ctrl having scan code `0x21D`. [CITED: AppleWin `HookFilter.cpp` via search results; QEMU `win32-kbd-hook.c` tests `scanCode & 0x200`]. Upstream already ignores that Ctrl: [VERIFIED: `OW/resources/windows-key-listener.c:301-304` `if (IsAltGrCtrl(kbd)) { g_altGrCtrlDown = isKeyDown; return CallNextHookEx(g_hook, nCode, wParam, lParam); }` and `:123-125` `return kbd->vkCode == VK_LCONTROL && (kbd->scanCode & 0x200);`]. That makes AltGr not satisfy Ctrl+Alt, but does not stop a lone `RightAlt` hold from firing.
**How to avoid:** (a) new `KEY_INTERRUPTED` line when a non-modifier key goes down while the watched key is down and before recording started (150 ms); the reducer maps it to `cancelPrepare`; (b) when RMENU down follows `g_altGrCtrlDown`, print `ALTGR` once so Settings can show S5; (c) offer `RightControl` as the alternate hold (exists in `ParseKeyCode`, `:257`). Feed the AltGr sequence (`VK_LCONTROL` with `scanCode 0x21D`, then `VK_RMENU`, then a letter) into `LowLevelKeyboardProc` in the C test; no German keyboard needed for the logic.
**Also:** the rebind capture field may record AltGr as Ctrl+Alt: `heldModifiersAfterKeyDown` only treats `e.key === "Alt"` as alt when a mapped key exists (`hotkeyCapturePolicy.ts`), so `e.key === "AltGraph"` falls through to `e.altKey`. [ASSUMED] result is a `Control+...` chord. Add a pure test with `{code:"AltRight", key:"AltGraph", ctrlKey:true, altKey:true}` in `hotkeyCapturePolicy.test.js` style.

### Pitfall 6: macOS right-modifier events are derived from the generic flag
**What goes wrong:** with both Option keys down, releasing Right Option emits `RIGHT_MOD_DOWN:RightOption` again (the flag is still set by the left key). Main then re-arms a hold.
**Evidence:** [VERIFIED: `OW/resources/macos-globe-listener.swift:307-312` `for (code, flag, name) in rightModifiers {` `if keyCode == code {` `emit(flags.contains(flag) ? "RIGHT_MOD_DOWN:\(name)" : "RIGHT_MOD_UP:\(name)")` `break`]. Key code `(61, .option, "RightOption")` at `:200`.
**How to avoid:** use the device-dependent bit. `NX_DEVICERALTKEYMASK` is `0x00000040`. [CITED: Flutter `modifierRightOption` and an mpv patch via search results]. Whether `NSEvent.modifierFlags.rawValue` carries it on macOS 26 is [ASSUMED]; a 2007 cocoa-dev thread says not always. Alternative with no assumption: toggle an `rightOptionIsDown` boolean on each `keyCode == 61` flagsChanged event (it fires on both press and release) and emit DOWN only on the false-to-true edge. That second option is also testable by reading the code path and is the recommended one.
**Related:** `FN_INTERRUPTED` already exists for Fn (`:330-337`). Mirror it as `RIGHT_MOD_INTERRUPTED:RightOption` from the existing `.keyDown` global monitor.

### Pitfall 7: Stuck hold and missed key-up
**What goes wrong:** a lost release leaves recording on. Windows has a 5-minute safety (`windowManager.js:965` `const MAX_PUSH_DURATION_MS = 300000;`) and a partial self-heal (`windows-key-listener.c:330-336`, checked only on the next key event). The mac right-modifier path has neither.
**How to avoid:** the reducer owns one `maxHoldMs` timer for both OSes and force-stops with `reason: "timeout"` (upstream already notifies the renderer not to paste into held keys via `_notifyPushForceStopped`, `windowManager.js:888-892`). Lock-screen and UAC-desktop cases are manual-only.

### Pitfall 8: Secure Event Input blocks shortcuts, hold may survive
**What goes wrong:** Terminal's "Secure Keyboard Entry", or a focused password field, makes macOS hide key events from other apps. Claude Code users live in terminals.
**Evidence:** Wispr Flow's help page: "if Fn+Space (hands-free) or Escape (cancel) stops responding while Fn hold-to-talk and typing still work, macOS Secure Event Input may be blocking Flow." On their Ctrl+Opt variant, "secure input blocks Ctrl+Opt+Space but not the Ctrl+Opt hold." [CITED: docs.wisprflow.ai/articles/8841649969-...] Their toggle may be an event tap, ours is a Carbon hotkey, so the toggle outcome is [ASSUMED] to differ.
**How to avoid:** manual test M6. Message S9. Optionally have the Swift helper print `SECURE_INPUT:ON/OFF` from `IsSecureEventInputEnabled()` [ASSUMED API availability] at key-down so Settings can explain a dead toggle.

### Pitfall 9: Accessibility missing silently kills the hold key on macOS
**What goes wrong:** `NSEvent.addGlobalMonitorForEvents` needs Accessibility, not Input Monitoring. [CITED: Apple Developer Forums, DTS: global monitors "require the Accessibility privilege"; `CGEventTap` listen-only uses Input Monitoring]. The helper starts only after onboarding finishes the permission step (`startMacAccessibilityFeatures`, `main.js:2444-2452`), and `checkAndNotifyAccessibility` runs 3 s later. The toggle (Carbon) needs no permission, so one binding can work while the other is dead.
**How to avoid:** surface S3 from the existing `accessibility-missing` event; do not block the toggle.

### Pitfall 10: Right Option typed characters on mac
Right Option + a letter types accented characters (`é`, `ß`). A lone-modifier hold starts a prepare phase for each. The interrupt (Pitfall 6 related) cancels it inside 150 ms. After recording started, a stray key does not cancel (avoid discarding a prompt).

### Pitfall 11: Failures lose their suggestions
**Evidence:** [VERIFIED: `OW/src/helpers/hotkeyManager.js:1182` `result.failures = failures.map((f) => ({ hotkey: f.hotkey, error: f.error }));` and `:1971` `suggestions: result?.suggestions || ["F8", "F9", "Control+Shift+Space"],`]. With a `hold,toggle` list, an Alt+Space conflict is a best-effort `failure`, so the renderer would receive `["F8","F9","Control+Shift+Space"]` instead of `Control+Alt+Space`. Pass `suggestions` and `reason` through, and fix the lists (`:267-270` currently suggest `["Control+Alt", "Alt+Command", "Command+Shift+Space"]` on macOS, which are modifier-only chords macOS cannot register: `hotkeyValidator.ts:670-676` errorCode `MODIFIER_ONLY_UNSUPPORTED`).

### Pitfall 12: `getHoldFailure` inspects only the first hotkey
`getHoldFailure` calls `_getHotkeyHoldFailure(keys[0] ?? this.currentHotkey)` off Linux (`:799-809`). That is why the list must put the hold key first. A test must assert the stored order after every rebind (the UI composes `"<hold>,<toggle>"`; when hold is cleared the toggle becomes first and is still valid).

### Pitfall 13: Right Option or Right Alt missing
Many MacBooks have no right Control; Right Command exists. Some Windows laptops omit Right Alt or Right Ctrl. Offer `RightCommand` (mac) and `RightControl` (Windows) as hold alternates in the suggestion list. Not verified per model. [ASSUMED]

### Pitfall 14: Right Option held, then Space, with the left-hand chord
The Carbon hotkey matches either Option key [ASSUMED], so Right Option + Space fires the toggle. Guard per Pattern 2. A fast Right Option + Space (< 150 ms) then ends with nothing happening: toggle ignored, hold cancelled on release. Documented limit; open question 3.

## Code Examples

### Hold/toggle reducer (new, pure, CommonJS)
```js
// src/promptengine/hotkeys/reducer.js
// Constants are upstream's: MIN_HOLD 150 (main.js:2103), COOLDOWN 300 (main.js:2104),
// MAX_HOLD 300000 (windowManager.js:965), REPEAT 600 (hotkeyRepeatGate.js).
const MIN_HOLD_MS = 150, COOLDOWN_MS = 300, MAX_HOLD_MS = 300000;

const initial = () => ({ phase: "idle", key: null, downAt: 0, stoppedAt: -Infinity });

function reduce(s, e) {
  switch (e.type) {
    case "holdDown":
      if (e.processing || s.phase !== "idle" || e.t - s.stoppedAt < COOLDOWN_MS) return [s, []];
      return [{ ...s, phase: "armed", key: e.key, downAt: e.t }, ["prepare"]];
    case "holdTimer": // fired by the caller MIN_HOLD_MS after downAt
      if (s.phase !== "armed" || e.t - s.downAt < MIN_HOLD_MS) return [s, []];
      return [{ ...s, phase: "recording" }, ["start"]];
    case "holdInterrupt": // another key went down before recording started
      if (s.phase !== "armed") return [s, []];
      return [{ ...initial(), stoppedAt: s.stoppedAt }, ["cancelPrepare"]];
    case "holdUp":
      if (s.phase === "idle" || (e.key && s.key && e.key !== s.key)) return [s, []];
      return [{ ...initial(), stoppedAt: e.t }, [s.phase === "recording" ? "stop" : "cancelPrepare"]];
    case "holdForce": // timeout, capture mode, or reset
      if (s.phase === "idle") return [s, []];
      return [{ ...initial(), stoppedAt: e.t }, [s.phase === "recording" ? "stop" : "cancelPrepare"]];
    case "toggle": // caller has already passed createHotkeyRepeatGate
      return [s, s.phase === "idle" && !e.processing ? ["toggleDictation"] : []];
    default:
      return [s, []];
  }
}
module.exports = { initial, reduce, MIN_HOLD_MS, COOLDOWN_MS, MAX_HOLD_MS };
```
Source for the rules: `main.js:2272-2321` (mac hold), `windowManager.js:958-1024` (Windows hold). Effects map to `sendPrepareDictation`, `sendStartDictation`, `sendStopDictation`, `sendCancelDictationPreparation` + `hideDictationPanel`, and `sendToggleDictation`. [VERIFIED by reading those functions]

### Toggle branch in `createHotkeyCallback` (seam, about 8 lines)
```js
// windowManager.js, inside the async callback, before the `activationMode === "push"` branches
if (getHotkeyMode(triggeredHotkey) === "toggle") {
  if (!isPress()) return;                     // existing repeat gate
  if (this.hotkeyRoute.toggle()) this.sendToggleDictation(); // reducer says ignore while a hold is armed
  return;
}
```
`isPress` and `triggeredHotkey` are the existing locals at `windowManager.js:749,753`.

### Test harness for registration and conflicts (extend the upstream pattern)
```js
// test/promptengine/hotkeys/manager.test.js  -- harness copied from OW/test/helpers/hotkeySlotUnregister.test.js:1-39
const registered = new Map();
require.cache[require.resolve("electron")] = { exports: {
  globalShortcut: {
    register(a, cb) { if (registered.has(a)) return false; registered.set(a, cb); return true; },
    unregister(a) { registered.delete(a); }, isRegistered: (a) => registered.has(a),
    unregisterAll: () => registered.clear() },
  BrowserWindow: class {} } };

test("Alt+Space taken by another app: slot fails, error names it, Control+Alt+Space is offered", async () => {
  registered.set("Alt+Space", () => {});                     // another app owns it
  const m = new HotkeyManager();
  const r = m.setupShortcuts("Alt+Space", () => {}, "dictation", { atomic: true });
  assert.equal(r.success, false);
  assert.ok(r.suggestions.includes("Control+Alt+Space"));
});
```
`withPlatform` from `hotkeyActivationMode.test.js:22-30` switches `process.platform`. The fake `register` returning `false` for a pre-registered accelerator is exactly how Electron documents a conflict: "When the accelerator is already taken by other applications, this call will silently fail." [CITED: electronjs.org/docs/latest/api/global-shortcut]

### Windows hook: drive the real callback without a keyboard
```c
// extend OW/test/native/windowsKeyListenerHotkey.c (uses DispatchKeyEventEx at :36-50)
ResetListenerState(); ParseCompoundHotkey("RightAlt");           // g_targetVk = VK_RMENU
DispatchKeyEvent(WM_KEYDOWN, VK_LCONTROL, 0x21D, 0);              // AltGr synthetic Ctrl, ignored
DispatchKeyEvent(WM_SYSKEYDOWN, VK_RMENU, 0x38, LLKHF_EXTENDED); // fires KEY_DOWN
DispatchKeyEvent(WM_KEYDOWN, 'Q', 0x10, 0);                      // new: expect KEY_INTERRUPTED
```
CI already builds and runs this file: `cl /O2 /nologo test/native/windowsKeyListenerHotkey.c ... && windows-key-listener-hotkey-test.exe` (`build-windows-key-listener.yml:47`). [VERIFIED by reading]

## Conflict UI states (text only, handed to Interface)

All strings avoid naming any user state. `{hotkey}` is rendered with `formatHotkeyLabelForPlatform`.

| ID | When | Text | Actions |
|----|------|------|---------|
| S1 | `register()` false for the toggle (macOS) | "{hotkey} is already used by another app, for example Raycast, Alfred, ChatGPT or Superwhisper. Choose a different shortcut or use Control+Option+Space." | Use Control+Option+Space; Choose another |
| S1w | same (Windows) | "{hotkey} is already used by another app, for example PowerToys Run or Flow Launcher. Choose a different shortcut or use Ctrl+Alt+Space." | Use Ctrl+Alt+Space; Choose another |
| S2 | suggesting `Control+Option+Space` (macOS) | "macOS uses Control+Option+Space to switch keyboard layouts when you have more than one. If it does not respond, choose another shortcut." | none |
| S3 | hold key on macOS and Accessibility not granted | "Hold-to-talk needs Accessibility permission, the same one pasting needs. Open System Settings > Privacy & Security > Accessibility and turn on Prompt Engine. Hands-free still works." | Open Settings |
| S4 | Windows key helper blocked or missing | "Windows or your security software blocked the key helper, so hold-to-talk is off. Hands-free with {toggle} still works." | Retry |
| S5 | `ALTGR` line seen | "Right Alt is AltGr on your keyboard layout, so typing characters such as @ can look like a hold. Choose another hold key, such as Right Ctrl." | Use Right Ctrl; Keep |
| S6 | hold key rebind rejected (mac, needs release signal) | existing `hotkey.errors.holdNeedsReleaseKey` | none |
| S7 | duplicate across fields | "That shortcut is already used by {Hold-to-talk or Hands-free}." | none |
| S8 | left-side lone modifier | existing validator text (`LEFT_MODIFIER_ONLY`) | none |
| S9 | macOS, toggle does not fire while a terminal is focused | "If the hands-free shortcut does nothing in a terminal, turn off Secure Keyboard Entry in the Terminal menu, or close password fields that stay focused." | none |
| S10 | startup fallback used | "{saved} could not be registered, so Prompt Engine is using {fallback} for now. Your saved choice is tried again next launch." | Choose another |
| S11 | helper under the toggle field (macOS) | "Option+Space no longer types a non-breaking space while Prompt Engine owns it." | none |
| S12 | helper under the hold field | "While you hold this key, pressing Space does nothing." | none |
| S13 | no right-side key on the keyboard | "No Right Option on this keyboard? Use Right Command." (Windows: "Use Right Ctrl.") | Use suggested |

S10 reuses upstream's `hotkey-fallback-used` and its rule that the saved key stays saved and is retried every launch (`hotkeyManager.js:1745-1769`).

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Carbon `RegisterEventHotKey` accepts Option-only | Rejected with -9868 on macOS 15.0; Apple says allowed again from 15.2 beta 2; later reports conflict | Sep-Nov 2024 | Option+Space needs a real test on macOS 26.6. |
| Electron window Alt+Space opened the system menu even with an accelerator registered | Electron routes it through `system-context-menu`: PR #49619, merged 2026-02-03, backports in v40.2.0, v39.5.2, v41.0.0-alpha.6 | Feb 2026 | Applies to in-window handling; our global registration is a different path. Electron 43 inclusion is [ASSUMED] (page lists no main release). [CITED: releases.electronjs.org/pr/49619] |
| One activation mode for the whole manager | Mode derived per hotkey | this phase | Pattern 1. |

**Deprecated/outdated:** topic 03's "remove Alt+Space from the Windows reserved list" (never in that list). Topic 03's `Control+Option` fallback suggestions on macOS (modifier-only, unsupported there).

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `RegisterHotKey(MOD_ALT, VK_SPACE)` via `globalShortcut.register("Alt+Space")` succeeds and suppresses the system menu on Windows | Pitfall 1 / S-WIN | HOTK-01 on Windows fails; default becomes Ctrl+Alt+Space |
| A2 | Option+Space registers and fires on macOS 26.6 for a non-sandboxed Electron app | Pitfall 2 / S-MAC | HOTK-01 on macOS fails; default becomes Control+Option+Space |
| A3 | A Carbon hotkey for Control+Option+Space loses to an enabled input-source shortcut | Pitfall 3 | Fallback is fine, only S2 wording changes |
| A4 | Windows menu-bar activation after a Right Alt hold can drop the later Ctrl+V paste | Pitfall 4 | Mask code is unnecessary (small cost) |
| A5 | AltGr capture in the rebind field yields a `Control+...` chord | Pitfall 5 | Capture works; drop the test |
| A6 | `NSEvent.modifierFlags.rawValue` carries `0x40` for Right Option on macOS 26 | Pitfall 6 | Use the edge-toggle option instead (recommended anyway) |
| A7 | Our Carbon toggle works under Secure Keyboard Entry while Wispr's hands-free chord does not | Pitfall 8 | S9 still needed; toggle is no better than theirs |
| A8 | `IsSecureEventInputEnabled()` is callable from the Swift helper | Pitfall 8 | Skip the optional indicator |
| A9 | Carbon and `RegisterHotKey` match either Option / Alt key | Pitfall 14 | Guard is simpler; test is stricter |
| A10 | Many MacBooks lack a right Control; some Windows laptops lack Right Alt | Pitfall 13 | Suggestion list wording only |
| A11 | Raycast's current default is Option+Space (sources conflict) | S1 text | Remove Raycast from the example list |
| A12 | GitHub-hosted `windows-latest` has an interactive desktop where `SendInput` reaches `RegisterHotKey` | Validation | Spike S-WIN part 3 skipped; registration and compile checks still run |
| A13 | A `macos-26` hosted runner exists | Validation | Run the macOS registration probe on the newest available image |

## Open Questions

1. **Does Option+Space work on the owner's macOS 26.6?**
   - Known: Apple forum says fixed in 15.2 beta 2; other sources disagree; sandboxed vs non-sandboxed matters.
   - Unclear: macOS 26 behaviour.
   - Recommendation: S-MAC is plan 1 of this phase; the plan after it is conditional.
2. **Does Alt+Space register and suppress the system menu on Windows?**
   - Recommendation: S-WIN on `windows-latest`, then the physical pass in Phase 10.
3. **Should Right Option + Space inside the 150 ms gate become a toggle?**
   - Recommendation: no. Keep the literal criterion (toggle ignored whenever the hold is armed). Revisit only if the owner reports it.
4. **Where does the 150 ms hold gate live after the reducer?** Recommend the caller schedules `holdTimer` with `setTimeout(MIN_HOLD_MS)` and passes `t`; the reducer stays clock-free.
5. **Should S9's Secure Input indicator ship in v1?** Recommend defer unless M6 shows the toggle fails in a secured terminal.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node | tests | yes | 22.23.4 local; `.nvmrc` 24 in CI | CI is the authority |
| `swiftc` | compile Swift listener locally | yes | 6.3.3 | CI macOS runner |
| macOS (owner) | S-MAC, manual checks | yes | 26.6 | none (the only real mac) |
| Windows machine | S-WIN physical, AltGr, Terminal paste | **no** | - | Hosted `windows-latest` for compile, native tests, registration probe; physical pass deferred to Phase 10 (REL-06) |
| MSVC `cl` | compile C helper and native test | not local; yes on `windows-latest` via `ilammy/msvc-dev-cmd` | - | CI only |
| `gh` | PR flow | yes | 2.103.2 | - |
| Raycast, Alfred, ChatGPT, Superwhisper on the owner's Mac | conflict test M2 | unknown | - | Install one or run Alfred/Raycast trial; otherwise simulate with `registered.set(...)` in unit tests |

**Missing dependencies with no fallback:** a physical Windows keyboard for AltGr and Alt-tap verification (accepted gap, ROADMAP "Honest Constraints").
**Missing dependencies with fallback:** MSVC locally (use CI).

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | `node:test` with `tsx` loader (Node 22 local, 24 in CI) |
| Config file | none; globs in `package.json` `test` script. Phase 1 widens it to `test/**/*.test.{js,ts}` (STACK.md) |
| Quick run command | `node --import tsx --test test/promptengine/hotkeys/*.test.js test/helpers/hotkey*.test.js` |
| Full suite command | `npm test` |
| Native (Windows CI) | `cl /O2 /nologo test/native/windowsKeyListenerHotkey.c /Fe:windows-key-listener-hotkey-test.exe user32.lib && windows-key-listener-hotkey-test.exe` |

### Phase Requirements to Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| HOTK-01 | `Alt+Space` registers on darwin and win32 and its callback sends exactly one toggle per press (repeat gate) | unit (fake electron) | `node --import tsx --test test/promptengine/hotkeys/manager.test.js` | Wave 0 |
| HOTK-01 | Validator accepts `Alt+Space` (darwin, win32), rejects on linux, accepts `Control+Alt+Space` | unit | `node --import tsx --test test/promptengine/hotkeys/validator.test.js` | Wave 0 |
| HOTK-01 | Real keypress toggles in TextEdit, Terminal, Chrome; no NBSP | manual (Mac) | checklist M1 | n/a |
| HOTK-01 | Windows: `RegisterHotKey` true, duplicate false, `WM_HOTKEY` on synthetic Alt+Space, no `SC_KEYMENU` | CI spike (hosted Windows) | `spikes/hotkeys/win-register.ps1` | Wave 0 |
| HOTK-02 | Reducer: down, 150 ms, up gives prepare, start, stop; up before 150 ms gives cancelPrepare; cooldown; stuck timeout | unit (pure) | `node --test test/promptengine/hotkeys/reducer.test.js` | Wave 0 |
| HOTK-02 | `modeOf("RightOption")`/`RightAlt` is hold; `getNativeListenerKeys` on win32 lists `RightAlt` but not `Alt+Space` | unit | manager.test.js | Wave 0 |
| HOTK-02 | Windows hook: RMENU down/up gives `KEY_DOWN`/`KEY_UP`; AltGr sequence; interrupt; Alt release mask | native C test | cl command above | extend existing |
| HOTK-02 | mac helper stdout parse: `RIGHT_MOD_DOWN:RightOption` / `UP` / new `INTERRUPTED` reach the reducer | unit (fake child process) | `globeKeyManager` test | Wave 0 |
| HOTK-02 | Real Right Option hold on a Mac, with Accessibility granted | manual (Mac) | M3 | n/a |
| HOTK-03 | Both bindings registered at once from `"RightOption,Alt+Space"`; slot order kept; no cross-slot conflict | unit | manager.test.js | Wave 0 |
| HOTK-03 | Toggle while hold armed is ignored (reducer) and in `createHotkeyCallback` | unit | reducer.test.js | Wave 0 |
| HOTK-03 | Space pressed during a real Right Option hold | manual (Mac) | M4 | n/a |
| HOTK-04 | Conflict: fake `register` false gives `{reason, error, suggestions}` with `Control+Alt+Space` first, failures keep suggestions | unit | manager.test.js | Wave 0 |
| HOTK-04 | Rebind rolls back on failure and keeps the previous binding (`atomic`) | unit | manager.test.js | Wave 0 |
| HOTK-04 | Capture event shape for AltRight on an AltGr layout | unit (pure) | `hotkeyCapturePolicy` style test | Wave 0 |
| HOTK-04 | Conflict messages render for S1-S13 states | unit (render) or Phase 7 sandbox | owned by Interface | n/a |

### Sampling Rate
- **Per task commit:** the quick run command above (under 10 s, no Electron).
- **Per wave merge:** `npm test` plus, on Windows CI, the native test and the S-WIN probe.
- **Phase gate:** full suite green, Windows build green, manual checklist M1-M6 signed off by the owner on the Mac.

### Wave 0 Gaps
- [ ] `test/promptengine/hotkeys/{reducer,modes,manager,validator}.test.js` and `fixtures/`
- [ ] `src/promptengine/hotkeys/{reducer,modes}.js`
- [ ] `spikes/hotkeys/win-register.ps1` (or C): register, duplicate, `SendInput` Alt+Space, observe `WM_HOTKEY` and absence of `WM_SYSCOMMAND`/`SC_KEYMENU`; Electron variant calling `globalShortcut.register("Alt+Space")` twice from two processes
- [ ] `spikes/hotkeys/mac-register.js`: `app.whenReady().then(() => console.log(globalShortcut.register("Alt+Space", () => {})))` run on the owner's Mac and on the newest hosted macOS runner
- [ ] Windows native test additions (AltGr, interrupt, Alt mask)
- [ ] Framework install: none.

### What CI can and cannot prove
- Hosted Windows can prove: the C hook logic for any key event sequence (by calling `LowLevelKeyboardProc` directly), the listener builds, `RegisterHotKey` accepts and rejects duplicates, and (if the runner exposes an interactive desktop, A12) that a synthetic Alt+Space reaches `WM_HOTKEY` without a system-menu command. A Notepad paste after a synthetic Right Alt hold can extend Phase 2's smoke test.
- Hosted macOS can prove: the Swift helper compiles, unit tests pass, and whether `register("Alt+Space")` returns true on that OS image. It cannot prove event delivery (no TCC Accessibility, no Input Monitoring).
- Needs a person: Right Option on a real Mac with Accessibility, Option+Space against Raycast/Alfred/ChatGPT/Superwhisper, Secure Keyboard Entry, AltGr keyboard layouts, Right Alt menu activation on a physical Windows keyboard, laptops without right-side keys.

### Manual checklist for the owner's Mac (about 10 minutes)
- M1: Option+Space starts and stops recording in TextEdit, Terminal and Chrome. No non-breaking space appears.
- M2: with Alfred, Raycast, ChatGPT or Superwhisper running on Option+Space, Prompt Engine shows S1 and `Control+Option+Space` works, or does not (then S2).
- M3: Right Option hold records while held, with Accessibility granted and revoked (S3 shows).
- M4: hold Right Option, tap Space: nothing toggles. Hold both Options, release Right: no spurious restart.
- M5: Right Option + `e` types an accent without starting a recording.
- M6: Terminal with Secure Keyboard Entry on: does the toggle fire? does the hold fire?

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | - |
| V3 Session Management | no | - |
| V4 Access Control | no | Native helpers run as the user; no `uiAccess`, no elevation trick. Elevated foreground windows are Phase 2's paste concern. |
| V5 Input Validation | yes | `validateHotkey` in the renderer and re-check in main (`setupShortcuts` rejects unparsable keys). The Windows helper receives the key as `argv[1]` with `strncpy` into a 256-byte buffer (`windows-key-listener.c:388-389`) and returns exit code 2 for an unknown key; spawn is shell-free (`spawn(listenerPath, [key])`). |
| V6 Cryptography | no | - |
| V7 Logging | yes | Never log typed keys. Helpers print fixed tokens only; `KEY_INTERRUPTED` carries no key identity. `logHotkeyEvent` logs only bound keys. |

### Known Threat Patterns for this stack
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Keystroke capture by the helper (key-logger perception) | Information disclosure | Emit only events for the watched key plus one boolean "interrupted"; no key codes; document in the privacy text. Hook never swallows or modifies keys except the injected mask key tagged with the project marker. |
| Injected-event feedback loop (mask key retriggers the hook) | Denial of service | Tag with `OPENWHISPR_INJECTED_EXTRA_INFO` (`windows-key-listener.c:118`, ignored at `:308`); rename the constant in our fork. |
| Helper binary replacement | Tampering | Always compile in our CI, never fall back to upstream's download (topic 18 risk 2). |
| Env-file injection through the stored hotkey | Tampering | `ENV_UNSAFE_VALUE` already rejects newline and NUL (`environment.js`, seen at the constant definition). |

## Sources

### Primary (HIGH confidence)
- Upstream source at commit 34ff0ff, read this session: `src/helpers/hotkeyManager.js` (`:1-300, :468-507, :586-1230, :1700-2149, :2236-2272`), `src/helpers/windowManager.js` (`:130-136, :700-1105, :1107-1270, :1385-1440`), `main.js` (`:1560-1600, :1700-1760, :1840-2010, :2240-2340, :2425-2470, :2490-2640`), `src/utils/hotkeyValidator.ts` (`:108-266, :540-716`), `resources/windows-key-listener.c` (full), `resources/macos-globe-listener.swift` (`:120-399`), `src/helpers/windowsKeyManager.js` (full), `src/helpers/globeKeyManager.js` (`:196-300`), `src/components/settings/HotkeysSection.tsx` (full), `src/components/ui/hotkeyCapturePolicy.ts`, `src/components/ui/HotkeyInput.tsx` (`:140-260, :370-490`), `src/helpers/ipcHandlers.js` (`:7290-7560`), `src/helpers/environment.js`, tests `hotkeyActivationMode`, `hotkeySlotUnregister`, `hotkeyEventLog`, `hotkeyValidation`, `hotkeyLabels`, `test/native/windowsKeyListenerHotkey.c`.
- Project planning: `.planning/ROADMAP.md`, `REQUIREMENTS.md`, `STATE.md`, `research/ARCHITECTURE.md`, `PITFALLS.md`, `SUMMARY.md`, `topics/03-hotkeys.md`, `topics/18-windows.md`.
- Electron globalShortcut API: https://www.electronjs.org/docs/latest/api/global-shortcut
- Electron keyboard shortcuts tutorial ("Use `Alt` instead of `Option`"; QWERTZ bug note): https://www.electronjs.org/docs/latest/tutorial/keyboard-shortcuts
- Apple Developer Forums, RegisterEventHotKey Option modifiers: https://developer.apple.com/forums/thread/763878

### Secondary (MEDIUM confidence)
- Electron PR 49619 (Alt+Space `system-context-menu`): https://releases.electronjs.org/pr/49619
- Shottr on Sequoia Option hotkeys: https://shottr.cc/kb/sequoia
- Superwhisper default toggle `⌥ Space`: https://superwhisper.com/docs/get-started/essential-settings.md
- Wispr Flow on Secure Event Input: https://docs.wisprflow.ai/articles/8841649969-fix-flow-shortcuts-blocked-by-macos-secure-keyboard-entry-secure-event-input
- AutoHotkey `#MenuMaskKey`: https://www.autohotkey.com/docs/v1/lib/_MenuMaskKey.htm
- PowerToys Run default Alt+Space: https://learn.microsoft.com/en-us/windows/powertoys/run
- Alfred default ⌥Space: https://www.alfredapp.com/help/getting-started/first-5-minutes/
- Flow Launcher default Alt+Space: https://flowlauncher.com/ (README mirrors)
- ChatGPT desktop Option+Space: https://help.openai.com/en/articles/9295241-accessing-the-launcher-chatgpt-macos-app
- Apple input-source shortcut Control-Option-Space: https://support.apple.com/en-us/guide/chinese-input-method/cim119a8d473/104/mac/14.0

### Tertiary (LOW confidence)
- AltGr scan code 0x21D: AppleWin `HookFilter.cpp` and QEMU `ui/win32-kbd-hook.c` (search snippets only; the repo's own `IsAltGrCtrl` is the VERIFIED source).
- `NX_DEVICERALTKEYMASK = 0x40`: Flutter API docs and an mpv patch (search snippets).
- NSEvent global monitors need Accessibility: Apple Developer Forums replies (search snippets).

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH. No new dependency; every component read in source.
- Architecture (single slot, derived mode, reducer): HIGH on the code map, MEDIUM on the design (not yet run).
- Pitfalls: MEDIUM. Source-backed items are VERIFIED; OS behaviours (Windows Alt+Space, macOS 26 Option, AltGr, Secure Input, menu activation) are ASSUMED or CITED from secondary pages and wait on the spikes.

**Research date:** 2026-12-20
**Valid until:** 2027-01-19 for code facts (pinned commit); OS-behaviour claims stay open until the spikes run.
