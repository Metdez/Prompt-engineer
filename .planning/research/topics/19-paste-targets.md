# 19 — Getting text into the focused field (paste targets)

Legend: **[V]** verified in source/issue read this session · **[U]** unverified (from general knowledge; test before relying).

## 1. What OpenWhispr does today (read-only, clone at `/private/tmp/claude-501/s/124784097978/scratchpad/openwhispr-src`)

**macOS (`resources/macos-fast-paste.swift`)** **[V]**
- Always sends Cmd+V via CGEvent (`keyDown.flags = .maskCommand`, posted to `.cgSessionEventTap`, :256-271). Exits if `!AXIsProcessTrusted()` (:4). **No terminal switch on macOS**. All Mac terminals take Cmd+V, so none is needed.
- Writes the transcript as an `NSPasteboardItem` with a lazy data provider, tagged `org.nspasteboard.TransientType`, `.currentHostOnly` (no Universal Clipboard) (:194-225). The data is supplied only when a reader asks, so the app sees when the target actually read it.
- Restore timing (`src/helpers/clipboard.js:52-61`): restore ≥450 ms after Cmd+V (`darwin`), or ~50 ms after the read is seen. Windows PowerShell fallback 500 ms. Linux 800 ms, KDE Wayland 1200 ms. The restore is skipped if the clipboard changed meanwhile (:1012).
- Chromium browsers get *typing* instead of paste (Unicode CGEvents, 20-char chunks, `postToPid`, :60-130). It refuses to type if the text has a newline, a control character, or is over 2000 chars. The comment says why: a typed Return submits forms and runs terminal commands. It also refuses under IME layouts.

**Windows (`resources/windows-fast-paste.c`)** **[V]**
- `SendInput` Ctrl+V, or **Ctrl+Shift+V** when the foreground window class is in `TERMINAL_CLASSES` (`ConsoleWindowClass`, `CASCADIA_HOSTING_WINDOW_CLASS`, mintty, PuTTY, Alacritty, WezTerm, Hyper, kitty…) or the exe is `termius/tabby/wave/rio.exe` (:36-58, :248-270). It releases stuck modifiers first and calls `SetForegroundWindow` on the window captured at record start.
- **Gap:** VS Code and Cursor integrated terminals share `Chrome_WidgetWin_1`, and Chromium's own terminal widget is not in the list, so they get Ctrl+V. Ctrl+V works in the VS Code terminal [U], but check it. Classic `cmd.exe`/conhost also accepts Ctrl+V on Win10+ [U].

**Linux** is a large heuristic pile (window class → Ctrl+Shift+V or Shift+Insert, `clipboard.js:1944-2136`). Out of scope (Mac and Windows only).

**No secure-input handling, no concealed-type use, no Enter-after-paste** anywhere in the code. `grep` for secure input found nothing relevant.

## 2. OpenWhispr issues that matter to us (all open unless noted)
- **#3602** — Claude Code collapses any paste >800 chars or with >2 line breaks into `[Pasted text #1]`, so a ~1 min dictation can't be reviewed before sending. Proposal: paste ≤700-char word-boundary chunks 150 ms apart and restore the clipboard once. The reporter measured 2,091 chars in 0.87 s as three pastes. **[V]** the issue text; the 800-char constant is the reporter's claim, **[U]** against Claude Code source. https://github.com/OpenWhispr/openwhispr/issues/3602
- **#829** — Windows: pastes over ~200 chars "succeed" per logs but nothing arrives (Notepad, Windows Terminal, VS Code). Suspected clipboard race; "Keep transcription in clipboard" is the workaround. No maintainer triage seen. https://github.com/OpenWhispr/openwhispr/issues/829
- **#1174** — Optional Enter after paste. A commenter said they'd start work. Comments list the terminal/REPL risk: an accidental Enter runs the command. https://github.com/OpenWhispr/openwhispr/issues/1174
- **#3034** — Warp on GNOME/Wayland: paste "succeeds", the prompt stays empty, and the restore then wipes the transcript. Lesson: **never restore the clipboard unless the paste is confirmed**. https://github.com/OpenWhispr/openwhispr/issues/3034
- **#2059** — Windows: dictation into elevated windows silently fails (UIPI). **#3884** — a macOS 27.3 user reports Accessibility grant only sticking after enabling a "System & App Protection Override" setting. Single report; **[U]** whether it generalizes.

## 3. Multi-line paste into terminals and chat UIs
- **Bracketed paste** (`ESC[200~ … ESC[201~`) lets a TUI tell pasted text from typed text, so pasted newlines don't submit. iTerm2, Ghostty, Warp, Terminal.app, Windows Terminal and the VS Code terminal all support it [U, general knowledge]. It only works if the *app* enables it.
- **Claude Code reality [V from issues]:** pasted text with a trailing newline auto-submitted in iTerm2 (anthropics/claude-code#40909, v2.1.87, closed as stale, not fixed). A v2.1.105 regression on Windows mintty stripped newlines or submitted early (#47658, closed). Another reporter says VS Code terminal is affected, and "Windows only, macOS OK" (a comment, **[U]**). Takeaway: **bracketed paste is not a guarantee. Strip trailing newlines from our output.**
- Claude Code collapses big pastes to `[Pasted text #N +M lines]` (#113779, #1598 titles/excerpts) **[V]**. It also treats pasted text as untrusted data for outward actions (HarnessMD/munder-difflin#694: the agent refused to post to Slack on pasted-only instructions) **[V, third-party report]**. **Implication:** a rewritten prompt that arrives as a collapsed paste may be handled more cautiously than typed text, and our "Swarm / act without asking" mode text may get ignored when the whole prompt is a paste. Needs a real test.
- Codex CLI, Cursor chat/terminal, ChatGPT web, Slack: newline-on-paste behavior **[U]**. The Slack and ChatGPT composers insert a newline on pasted line breaks and don't send, from general experience; test them.
- iTerm2 has "strip trailing newlines" paste options (a commenter in #40909 cited it, but the OP couldn't find it in 3.6.9, so **[U]**).

## 4. Clipboard managers and the pasteboard
nspasteboard.org **[V]** (http://nspasteboard.org): `org.nspasteboard.TransientType` ("only momentarily… should not be recorded"), `ConcealedType` (confidential), `AutoGeneratedType`, `source`. **Maccy ignores all three by default; Paste, Alfred, Keyboard Maestro are listed as supporters.** Raycast isn't on the list [U], so its handling needs a test. Write all three markers (`Transient` + `AutoGenerated`; add `Concealed` only if we want it masked rather than skipped). OpenWhispr sets only Transient, which is enough for Maccy. For Windows, the equivalent is the clipboard format `ExcludeClipboardContentFromMonitorProcessing` and `CanIncludeInClipboardHistory = 0` [U, from Microsoft docs, not fetched] — this keeps the text out of Win+V history and cloud sync.

## 5. Secure input
macOS Secure Event Input (password fields, Terminal.app "Secure Keyboard Entry", some iTerm2 setups) stops *other apps from observing* key events. It does not obviously block synthesized CGEvent paste **[U]**. Fields can reject programmatic paste, and password managers clear the clipboard. Detection: `IsSecureEventInputEnabled()` (Carbon) **[U]**; show a toast "Copied — press Cmd+V" instead of pasting, and don't restore. Test it on a real password field. Typing simulation can't bypass this either.

## 6. Paste vs typing
Paste: fast, one undo step, a clipboard race. Typing (CGEvent unicode / SendInput): no clipboard touched, but ~4 ms/char measured in #3602 on Linux, breaks under IMEs, and **a typed `\n` is Enter and submits**. Use typing only as the last fallback and never for text with newlines. Chunked paste (#3602) is a fix for the `[Pasted text]` collapse but costs several undo steps and 150 ms gaps.

## 7. Recommendations
1. **Keep OpenWhispr's paste core.** Keep the lazy transient pasteboard item and the "restore only after the read is seen" logic. Add `AutoGeneratedType`. Fix the Windows terminal list (VS Code/Cursor, Windows Terminal profile exes) only if tests show a problem.
2. **Output format: single paragraph by default, no trailing newline, no leading/trailing whitespace.** Allow at most one blank-line-separated block when a mode snippet is appended. Terminal prompts submit on Enter and collapse at >2 line breaks, so each added line adds risk. Keep outputs short, under about 700 chars where possible, so they stay inline in Claude Code. If longer, paste once and let it collapse; chunking is a v2 option.
3. **Never auto-press Enter.** The user reviews and submits, and the toast says which mode fired. Terminals and REPLs run commands on Enter (#1174 comments). The prompt text is the product, and sending is the user's act.
4. **Failed or unconfirmed paste → leave the text on the clipboard, don't restore, and tell the user** (#3034 lesson).
5. Hold the paste if modifiers are still held (OpenWhispr does this at `clipboard.js:1894`). This matters for us: Right Option push-to-talk means Option may still be down on release.
6. Warn at onboarding that Accessibility permission is required on macOS, and that elevated Windows apps can't be targeted.

## 8. Test matrix (manual, per release; each with 1-line, 3-line, 1000-char, trailing-newline inputs)
| Target | Mac | Win | Key check |
|---|---|---|---|
| Claude Code in iTerm2 | ✔ | – | newline submit (#40909), placeholder collapse |
| Claude Code in Terminal.app, Ghostty, Warp | ✔ | – | bracketed paste, Warp paste binding |
| Claude Code in VS Code and Cursor integrated terminal | ✔ | ✔ | Ctrl+V vs Ctrl+Shift+V on Win |
| Claude Code in Windows Terminal, Git Bash (mintty) | – | ✔ | #47658 regression class |
| Codex CLI | ✔ | ✔ | multi-line, newline submit |
| ChatGPT web (Chrome, Safari), claude.ai | ✔ | ✔ | typed fallback not used |
| Slack, Cursor chat | ✔ | ✔ | Enter-sends behavior |
| Password field, secure-input terminal | ✔ | ✔ | graceful fallback, no restore |
| Maccy, Raycast, Paste, Win+V | ✔ | ✔ | history not polluted |
| Elevated app | – | ✔ | clear error (#2059) |

**Not verified:** Codex/Cursor/ChatGPT/Slack newline behavior, Warp/Ghostty/Windows Terminal specifics, Raycast and Windows clipboard-history exclusion formats, secure-input effect on CGEvent paste, the 800-char constant against Claude Code source.
