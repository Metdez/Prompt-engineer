# Prompt Engine

Prompt Engine is a desktop dictation app for people who prompt AI tools by voice. Hold a hotkey and talk; release it, and a sharper version of what you said is pasted into whatever text field has focus: Claude Code, a chat box, an editor.

While you talk it also watches how you say it. A hand gesture, a loud voice, a puzzled look or a long pause each switch on a **mode** that adds instructions to your prompt, so "fix the login bug" can become "fix the login bug; plan first and wait for my go-ahead" without you saying the second half.

Everything runs on your computer. There is no account, no cloud and no telemetry.

> **Status:** early (version 0.1.0). macOS and Windows only.

## Modes

| Mode           | Hand gesture                  | Also triggered by                | What it adds to your prompt                                    |
| -------------- | ----------------------------- | -------------------------------- | -------------------------------------------------------------- |
| Swarm          | Two fingers up                | Loud voice, lots of movement     | Act without asking; use parallel sub-agents and web search     |
| Research first | "L" shape (thumb + index out) | Furrowed brow, head tilt, pauses | Look up how popular projects solve it; give options and a pick |
| Keep going     | OK sign or thumbs-up          | Smile, nod                       | Continue in the current direction without re-explaining        |
| Plan first     | Open palm                     | —                                | Plan and wait for a go-ahead; write no code yet                |
| Grill me       | "Call me" (thumb + pinky)     | —                                | Question the idea and its assumptions before doing anything    |
| Review it      | Thumbs-down                   | —                                | List bugs and risks, most serious first; change nothing yet    |

A held hand gesture always wins. You can teach the app your own gestures and attach them to more prompt snippets in **Settings**. One sensitivity slider controls how readily modes fire.

## Privacy

- Speech-to-text ([whisper.cpp](https://github.com/ggml-org/whisper.cpp)) and the prompt rewrite (a small local [Qwen](https://huggingface.co/unsloth/Qwen3.5-2B-GGUF) model through [llama.cpp](https://github.com/ggml-org/llama.cpp)) run on your machine.
- The camera is on only while you hold the hotkey. No image or video is stored or sent anywhere; the app keeps only numbers such as "hand shape" or "how loud".
- The pasted text never mentions your mood or expression.
- With default settings the app is built to make no network requests. It goes online only to download a model you chose, or to check for a new version if you said yes when it asked.

## Install

No installer has been published yet, so for now [run it from source](#run-from-source). Once releases appear on the [Releases page](https://github.com/Metdez/Prompt-engineer/releases), [docs/INSTALL.md](docs/INSTALL.md) explains how to get past the "unsigned app" warnings on macOS and Windows.

On first launch, Prompt Engine asks for **Microphone**, **Camera** and (on macOS) **Accessibility**, which it needs to paste. It then recommends local models for your computer and downloads them once (roughly 1.5 GB).

## Run from source

### 1. Prerequisites

| Need           | macOS                                       | Windows                                                                                                                                                                             |
| -------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node.js **24** | `nvm install 24` (the repo has an `.nvmrc`) | `nvm install 24` ([nvm-windows](https://github.com/coreybutler/nvm-windows)) or the installer from nodejs.org                                                                       |
| Git            | included with the Command Line Tools        | [git-scm.com](https://git-scm.com)                                                                                                                                                  |
| C compiler     | `xcode-select --install`                    | [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with "Desktop development with C++"; run the commands below from a **Developer PowerShell** |

The compiler builds a few small native helpers (hotkey listener, fast paste). Node 22 or older will not work.

### 2. Get the code and install

```bash
git clone https://github.com/Metdez/Prompt-engineer.git
cd Prompt-engineer
npm ci
```

`npm ci` also rebuilds the native `better-sqlite3` module for Electron.

### 3. Download the local engines (once)

```bash
npm run download:whisper-cpp
npm run download:llama-server
```

These put the `whisper-server` and `llama-server` programs in `resources/bin/` (not committed to git). `npm run dev` fetches the smaller pieces it needs (face and hand models, voice-activity model, fonts) by itself.

### 4. Start

```bash
npm run dev
```

This starts the Vite dev server and Electron together. The first start compiles the native helpers, so it takes a minute. Onboarding then asks for permissions and offers to download the speech and rewrite models.

On macOS, grant the permissions to the app that runs it: **Electron** when you start it from a terminal, or your terminal/editor if macOS asks on its behalf.

### Where your data lives

| What                          | macOS                                                     | Windows                               |
| ----------------------------- | --------------------------------------------------------- | ------------------------------------- |
| Settings, history (dev runs)  | `~/Library/Application Support/Prompt Engine-development` | `%APPDATA%\Prompt Engine-development` |
| Settings, history (installed) | `~/Library/Application Support/Prompt Engine`             | `%APPDATA%\Prompt Engine`             |
| Downloaded models             | `~/.cache/prompt-engine`                                  | `%USERPROFILE%\.cache\prompt-engine`  |

> ⚠️ `npm run clean` deletes build output **and the development database** (your dev-run history and settings). Don't run it if you want to keep them.

## Develop

| Command             | What it does                                         |
| ------------------- | ---------------------------------------------------- |
| `npm run dev`       | Run the app with hot reload                          |
| `npm test`          | All tests (`node:test`, no browser or camera needed) |
| `npm run typecheck` | TypeScript check                                     |
| `npm run lint`      | ESLint                                               |
| `npm run build:mac` | Build the macOS installer into `dist/`               |
| `npm run build:win` | Build the Windows installer into `dist/`             |

Run `npm run download:whisper-cpp` and `npm run download:llama-server` before a build if you haven't yet; the `prebuild:*` scripts also do it.

Some upstream tests for cloud features still fail while those features are being removed; nothing under `test/promptengine/` should fail.

### Where things are

| Path                            | What                                                                                                 |
| ------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `src/promptengine/`             | Everything new in Prompt Engine: signal capture, gestures, the mode engine, the prompt layer, its UI |
| `src/promptengine/contracts.ts` | The small interfaces where the new code meets the rest of the app                                    |
| everything else                 | The OpenWhispr app this is forked from, being stripped down to dictation                             |
| `test/promptengine/`            | Tests for the new code, run on JSON fixtures                                                         |
| `FORK-DIFFS.md`                 | Every change made to the forked code, and why                                                        |
| `.planning/`                    | Requirements, roadmap, research and decisions                                                        |
| `docs/`                         | Install guide and other docs; `docs/upstream/` keeps OpenWhispr's original docs                      |

### Contributing

Work lands as small pull requests into `main`. Keep changes minimal, add a test for new logic, and run `npm test` and `npm run typecheck` before opening a PR. Never commit camera frames, photos or anything that identifies a person.

## License

MIT. Prompt Engine is a fork of [OpenWhispr](https://github.com/OpenWhispr/openwhispr) (MIT); see [LICENSE](LICENSE) and [NOTICE](NOTICE) for attribution and third-party licenses.
