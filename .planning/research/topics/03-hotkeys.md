# 03 — Hotkeys (tap combo + push lone modifier)

Paths below are relative to the read-only OpenWhispr clone: `/private/tmp/claude-501/s/124784097978/scratchpad/openwhispr-src`. "VERIFIED" = read in source or fetched from a primary doc. "UNVERIFIED" = from memory, not fetched or run.

## 1. Can OpenWhispr do both bindings at once today? No — one global mode.

- A slot is a *list* of hotkeys: `this.slots = new Map()`, `{ hotkeys: [...], callback, accelerators }` (`src/helpers/hotkeyManager.js:130-134`, "Each slot holds a list of hotkeys (#936)"). So `dictation` can hold `["Alt+Space","RightAlt"]` and both register.
- **Activation mode is one value for the whole manager**, not per hotkey: `this.activationMode` (`hotkeyManager.js:626-627`, `getNativeListenerKeys` at `:672-695`, mode switch at `:847-919`). In `getNativeListenerKeys`, `pushToTalk = slotName === "dictation" && activationMode === "push"` sends **every** dictation hotkey to the native listener and treats it as hold.
- Result: with mode `push`, `Alt+Space` becomes hold-to-talk too. With `tap`, `RightAlt` toggles. There is no "this key holds, that key toggles". Only `dictation` can hold; every other slot is tap (`hotkeyManager.js:624-625`, `:668-669`).
- The native listeners already emit the raw down/up events needed:
  - macOS `resources/macos-globe-listener.swift:200` (keycode 61 = `RightOption`) and `:290-310` (`RIGHT_MOD_DOWN/UP:<name>`) via `NSEvent.addGlobalMonitorForEvents(.flagsChanged)`.
  - Windows `resources/windows-key-listener.c:256` maps `RightAlt`/`RightOption` to `VK_RMENU`; `WH_KEYBOARD_LL` hook at `:485`.
- Lone modifier must be right-side: `RIGHT_SIDE_MODIFIER_PATTERN` (`hotkeyManager.js:55-61`). `isModifierOnlyHotkey` needs a `+` (`:78-81`), so a bare `Alt` is not a valid hotkey. Matches PROJECT.md.

### Minimum change (small, ~30–60 lines, no new native code)
1. Make mode a property of the **hotkey**, not the manager. Store per-hotkey mode, e.g. `slot.modes[i]`, or two slots: `dictation` (push, `RightAlt`/`RightOption`) and `dictationToggle` (tap, `Alt+Space`). Two slots is smaller: `registerSlot` already exists, and `_findSlotConflict` already blocks duplicate keys across slots (`:276-279`).
2. In `getNativeListenerKeys` replace the `slotName === "dictation" && activationMode === "push"` test with the per-slot/per-hotkey mode. `Alt+Space` then stays on `globalShortcut` (tap) on both OSes and only `RightAlt` goes to the native listener.
3. In the callback dispatch (`logHotkeyEvent` `:626-627` and the renderer path that reads `activationMode`, also in `src/helpers/windowManager.js`, `src/stores/settingsStore.ts`, `src/components/settings/HotkeysSection.tsx`), resolve mode from the firing hotkey.
4. Remove `Alt+Space` from the validator's reserved list: `src/utils/hotkeyValidator.ts:262` lists `"Alt+Space"` (in the Windows/shared reserved block). Otherwise the UI rejects it. Also check that the mac list (`:141-142` has `Command+Space`, `Command+Alt+Space` only) accepts it — it does.
5. Edge: holding Right Option then tapping Space is physically `Alt+Space`. It will fire the toggle while push is active. Fix: ignore the toggle while the push key is down (one boolean) or accept the cancel.

The Hotkey UI (`HotkeysSection.tsx`) needs a second capture field. I did not read it in depth.

## 2. macOS: `Alt+Space`

- Electron accepts `Alt` as an accelerator alias for Option; `normalizeToAccelerator` already maps `RightOption`→`Alt` (`hotkeyManager.js:96-101`). `globalShortcut.register` returns false silently if another app owns the combo (Electron docs, [global-shortcut.md](https://raw.githubusercontent.com/electron/electron/main/docs/api/global-shortcut.md), VERIFIED). So check the return value and surface a conflict message.
- Typing: Option+Space produces a non-breaking space (U+00A0) in macOS text fields (UNVERIFIED here; well known). A registered global hotkey consumes the keypress before the focused app (Carbon hotkey semantics, UNVERIFIED), so no NBSP should be inserted while we hold it. **Test on a real Mac**, since users who rely on Option+Space for NBSP lose it.
- Conflicts with defaults:
  - **Superwhisper default Toggle Recording is ⌥Space** (VERIFIED: [essential-settings](https://superwhisper.com/docs/get-started/essential-settings.md)). The two apps clash if both are installed.
  - Alfred default is Option+Space (UNVERIFIED, from memory). Raycast's default is Option+Space too (UNVERIFIED; one search result says users change it to Cmd+Space, which confirms it is configurable but not the default).
  - Spotlight is Cmd+Space, and the validator already lists it (`hotkeyValidator.ts:141`). No clash.
- Right Option as hold: works through the existing `flagsChanged` monitor. Needs Input Monitoring/Accessibility permission (the app already needs Accessibility for paste). Right Option alone types nothing; Option+letter combos could fire the hold accidentally when the user types special characters with the right Option key.

## 3. Windows: `Alt+Space`

- Alt+Space opens the window's system menu (Restore/Move/Size/Close). It is delivered as `WM_SYSKEYDOWN`/`WM_SYSCOMMAND` to the focused window; an app that registers it as a hotkey takes it first. `RegisterHotKey` accepts `MOD_ALT` + `VK_SPACE`, and fails only if the combo is already registered ([MS docs](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-registerhotkey), VERIFIED; the page says Win-key combos are reserved for the OS and nothing about Alt+Space). So `globalShortcut.register("Alt+Space")` should work and suppress the menu (Electron wraps `RegisterHotKey`; UNVERIFIED by running). A low-level hook is **not** needed for the toggle.
- Do **not** route it through OpenWhispr's low-level hook: every path in `windows-key-listener.c` ends in `CallNextHookEx` (`:303-370`), so it observes but never swallows. A hook-only binding would still open the system menu. VERIFIED by reading.
- Conflicts: PowerToys Run's activation shortcut is user-configurable ([docs](https://learn.microsoft.com/en-us/windows/powertoys/run); the default Alt+Space is UNVERIFIED from this page). Flow Launcher, Wox and similar also default to Alt+Space (UNVERIFIED). Expect a silent-fail registration for these users and show the error.
- Right Alt as hold: `VK_RMENU` exists, but **AltGr keyboards** (German, Polish, etc.) send Ctrl+Alt for Right Alt. The listener has `IsAltGrCtrl` handling (`:299-302`), so typing `@` or `€` should not trigger. Test on a European layout.

## 4. What competitors choose, and why

| App | Hands-free / toggle | Push-to-talk | Source |
|---|---|---|---|
| Wispr Flow Mac | Fn+Space | Fn | VERIFIED: [docs](https://docs.wisprflow.ai/articles/6391241694-how-to-set-up-flow-shortcuts) |
| Wispr Flow Mac, no Fn | Ctrl+Opt+Space | Ctrl+Opt | same |
| Wispr Flow Windows | Ctrl+Win+Space | Caps Lock (Ctrl+Win selectable) | same |
| Superwhisper | ⌥Space (Toggle Recording) | separate Push to Talk binding; a quick tap acts as toggle | VERIFIED: [essential-settings](https://superwhisper.com/docs/get-started/essential-settings.md) |
| Handy | configurable; hold, toggle, hold-only, or toggle-only modes | same field | VERIFIED README ([raw](https://raw.githubusercontent.com/cjpais/Handy/main/README.md)); the default key was not found, UNVERIFIED |
| FluidVoice | user picks one global hotkey; left/right modifiers are distinguished; Hold Space to Mute | | VERIFIED README ([raw](https://raw.githubusercontent.com/altic-dev/FluidVoice/main/README.md)); no default stated |

Why: Fn/Globe and Caps Lock are keys nothing else uses, give clean key-up for hold, and type nothing. Wispr Flow's Windows default avoids Alt+Space (the system menu). Wispr Flow's no-Fn fallback is a chord for the same reason. Handy documents that Fn-based shortcuts only work on Apple keyboards (a hardware limitation) and suggests standard modifiers for external keyboards. Superwhisper shows our exact pairing — a toggle combo plus a separate hold key — is a proven pattern.

## 5. Recommended defaults

| | macOS | Windows |
|---|---|---|
| Hands-free toggle | **Option+Space** | **Alt+Space** |
| Push-to-talk (hold) | **Right Option** | **Right Alt** |

Matches the brief. Both rebindable. Conflicts each avoids and keeps:
- Avoids Spotlight (Cmd+Space), Fn/Globe (emoji picker or dictation by default; also fails on non-Apple keyboards), Caps Lock (changes typing state), Ctrl+Win (OS-reserved on Windows).
- Keeps: Superwhisper, Alfred and Raycast clash on Mac, and PowerToys Run and Flow Launcher clash on Windows, for Option/Alt+Space. First-run should detect a failed `register()` and offer `Control+Option+Space` / `Ctrl+Alt+Space` as the fallback. Option+Space NBSP is lost on Mac.
- Ship `Right Option/Alt` hold + a double-tap or Space-free alternative if the right key is missing (some laptops lack a right Alt).

## Surprises / open items
- The Alt+Space blocklist in the validator would reject the requested default, so remove the entry before anything else.
- Nobody confirmed Alt+Space is swallowed by Electron on Windows; needs a 5-minute test on a real Windows box.
- Not read: the renderer-side dispatch of press/release into start/stop (`windowManager.js`), which is where the per-hotkey mode lookup must land.
