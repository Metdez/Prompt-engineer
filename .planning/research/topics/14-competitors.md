# 14 — Competitors & User Research (voice dictation for AI prompting)

Researched 2026-12-20 via Firecrawl. Most price/feature claims come from vendor pages and **competitor-written comparison blogs** (Voibe, LumeVoice, Infina, SpeakoFlow, Ottex all sell rival products — treat as biased). Reddit threads were only visible as search excerpts (Firecrawl can't scrape reddit.com), so sentiment is from snippets, not full threads. `[U]` = unverified.

## Headline: no direct competitor found
Searches for dictation + webcam/face/gesture/emotion → prompt returned **nothing**. Closest adjacent: Stream's *Vision Agents* (open-source agent using MediaPipe to read your face and adapt its **spoken voice**; [r/computervision](https://www.reddit.com/r/computervision/comments/1te1uyj/opensource_agent_that_uses_mediapipe_to_read_your/)) — a conversational voice agent, not dictation-into-any-field. Closest on "prompt mode": OpenLess and SpeakoFlow (below), both voice-only. The multimodal-signal angle looks open. Caveat: absence in search ≠ proof; re-check GitHub before launch.

## Feature table
| App | Platforms | Price | Local/cloud | Default hotkey | Prompt/rewrite/command/context |
|---|---|---|---|---|---|
| **Wispr Flow** | Mac, Win, iOS, Android | Free 2,000 wds/wk; Pro $15/mo or $144/yr | Cloud only; sends active-window context | Hold Fn (Mac) / Ctrl+Win (Win); +Space hands-free ([LumeVoice](https://lumevoice.com/blog/typeless-vs-wispr-flow/)) | Per-app tone, Command Mode (paid), dictionary, snippets, IDE variable/file tagging in Cursor/Windsurf ([docs](https://docs.wisprflow.ai/articles/2612050838-supported-unsupported-keyboard-hotkey-shortcuts), [review](https://filipkonecny.com/blog/wispr-flow-for-developers/)) |
| **Superwhisper** | Mac, Win, iOS | Free (local Whisper, 2 modes); Pro $8.49/mo, $84.99/yr, $249.99 lifetime ([source](https://toolguide.io/en/tool/superwhisper/)) | Local or cloud, BYO key | `[U]` | Custom "Modes" with prompts, context, Claude/GPT cleanup |
| **Aqua Voice** | Mac, Win, iOS/Android | Free 1–2k wds; Pro ~$10/mo | Cloud, own "Avalon" model | `[U]` | Screen-context awareness, streaming, saved writing rules; loved by PH reviewers ([PH](https://www.producthunt.com/products/aqua/reviews)) |
| **Willow Voice** | Mac, Win, iOS, Android | Free basic; Pro $15/mo ($12 annual) | Cloud; offline on Mac/iOS documented | `[U]` | Tone presets, "Scribe" rewrites (20/wk free) |
| **Typeless** | Mac, Win, Linux, mobile | Free weekly cap; $12/mo annual, $30/mo | Cloud (despite "on-device" marketing, per [Voibe](https://www.getvoibe.com/resources/typeless-review/)) | Fn (Mac) / Right Alt (Win), tap-tap | Tone per app, "Ask anything", edit selection |
| **FluidVoice** | Mac (Win/Linux beta) | Free, GPLv3 | Local; optional local LLM cleanup | `[U]` | Command mode `[U]` |
| **Handy** | Mac, Win, Linux | Free, MIT | Local (Whisper, Parakeet…) | `[U]` configurable; push or toggle | Optional LLM post-processing, word list, history ([repo](https://github.com/cjpais/Handy)) |
| **VoiceInk** | Mac (+iOS) | $25 once; GPLv3 | Local Whisper/Parakeet | `[U]` | Power Mode = per-app context profiles; no inline commands |
| **OpenWhispr** | Mac, Win, Linux, iOS | Local free; cloud 2,000 wds/wk free, $8/mo | Local default (Parakeet, Whisper, Cohere) + llama.cpp cleanup; MIT | `[U]` | Cleanup, agent, meetings ([docs](https://docs.openwhispr.com/guides/local-models)) |
| **MacWhisper** | Mac | ~$59 once | Local | n/a | File transcription first; no inline commands |
| **SpeakoFlow** | Win, Mac, Linux | Free, MIT | Local (Parakeet streaming) | Fn / Ctrl+Win; +Shift = cleanup; +Ctrl = "ask about selection" | Dictionary, replacements, local 795 MB cleanup model, tuned for terminals ([post](https://www.speakoflow.com/blog/voice-dictation-for-ai-prompting)) |
| **OpenLess** | Mac, Win | Free, AGPL | Local/BYO | Hold key | Explicit **AI-prompt mode** turning speech into structured prompts |
| **Claude Code `/voice`** | any terminal | Included | Cloud (Anthropic) | Hold Space | Needs claude.ai login; not over API key/Bedrock/SSH |

## What users love / hate
**Love (Wispr/Aqua):** speed, cleanup of filler, per-app tone, accuracy on jargon; Aqua reviewers cite "fast performance" (10 mentions) and "high accuracy" (8) in 16 PH reviews.
**Complaints, ranked by evidence:**
1. **Privacy/cloud** — audio and active-window screenshots sent to servers; r/Productivitycafe poster "switched specifically because of the privacy thing"; r/privacy and r/alternativeto threads on the same.
2. **Reliability/support** — Trustpilot 2.7/5 ([Voibe](https://www.getvoibe.com/resources/wispr-flow-review/), competitor-authored); r/macapps "garbage dumpster fire… no support"; r/WisprFlow "quality going downhill for months".
3. **Resource use** — ~800 MB RAM / ~8% CPU idle on a 2021 MBP (one Reddit benchmark, via Voibe); Electron Windows build reported freezing VS Code.
4. **Price** — $144/yr, no lifetime; Typeless $30/mo; free word caps (2,000/wk).
5. **Hotkey/paste bugs** — Superwhisper threads: shortcut conflicts, paste fails if Paste is remapped, "Super mode" unreliable 8/10 times.
**Why they switch:** local/offline, one-time price, open source, lighter footprint. Alternatives lists name Handy (free), VoiceInk ($25), Superwhisper, OpenWhispr.

## TABLE-STAKES (Wispr user expects day one)
- Hold-to-talk **and** tap-to-toggle hands-free; Esc to cancel; sub-second paste into any field incl. terminals.
- Filler-word/"um"/self-correction cleanup (the "Flow" feel).
- Custom dictionary + text replacements/snippets (file and library names for coders).
- Per-app awareness of at least tone/terminal vs chat.
- History with re-copy; reliable clipboard restore.
- Visible recording indicator (bubble/pill) and mic picker.
- Rebindable hotkeys; no conflict with system shortcuts (see Superwhisper pain).
- Command/edit-selection by voice (Command Mode) — expected by Pro users; at minimum "ask about selected text".
- Multilingual (Wispr: 100+) — acceptable to defer, but say so.

## DIFFERENTIATORS we have
- **Camera + gesture + loudness signals → prompt behaviour**: no competitor found.
- **Named modes (Swarm / Research first / Keep going)** grounded in published prompting practice, not generic tone presets.
- 100% local with open source MIT; stronger than Wispr/Typeless on trust.
- Built for Claude Code workflows (works over SSH/API-key setups where `/voice` doesn't).
- Trainable custom gestures → snippets/skills.

## ANTI-FEATURES (avoid)
- Screenshotting windows for "context" (Wispr's biggest trust hit) — and a webcam raises the bar further: no frame ever stored, camera on only while recording, visible camera indicator.
- Telemetry/analytics defaults, accounts, word caps, paywalled hands-free.
- Naming or showing emotion (already out of scope).
- Silent misfires: liberal triggers without an obvious toast/undo will read as "buggy" (Superwhisper "Super mode unreliable" precedent).
- Heavy idle RAM: Electron + MediaPipe + llama.cpp must idle near zero; unload models when not recording.
- Hotkey requiring right-side-only modifier surprises (documented OpenWhispr limit).

## 5 things most likely to make a Wispr user try — and keep — us
1. **Novelty hook, demonstrable in 10 seconds**: yell/frown/swarm-gesture and watch the prompt change; screenshot/GIF-able.
2. **Privacy story is now a headline, not a footnote**: "nothing leaves your machine, camera only while holding the key" — answers Wispr's #1 complaint.
3. **Free, no word cap, MIT** vs $144/yr.
4. **Familiar muscle memory**: hold-key push-to-talk + toggle + cleanup + dictionary, so switching costs zero.
5. **Prompts measurably better for Claude Code** (spoken text rewritten with mode intent, file names correct via dictionary) — retention comes from output quality; misfire control (sensitivity slider, toast, history) keeps trust.

## Open risks
- Accuracy/latency of local STT + local LLM vs Wispr cloud is the likeliest churn cause; benchmark early.
- Windows quality (Electron freezes, permissions) is a known sore spot for Wispr — avoid inheriting it.
