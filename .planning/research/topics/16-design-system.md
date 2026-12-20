# 16 — Visual design system (tokens)

**Method.** Read the OpenWhispr source (verified, read-only), pulled 4 Mobbin reference screens, and computed every contrast ratio and oklch value with a script (WCAG 2.x formula; oklch from sRGB via Björn Ottosson's matrices). I did **not** scrape the Linear, Raycast, Geist, Radix, Apple HIG or Fluent sites. The rationale drawn from them below is from prior knowledge and is **unverified**. Tailwind v4 `@theme` and shadcn CSS-variable behaviour are verified from the fork's own files.

## 1. What the fork already has (verified — extend, don't replace)

| Area | Fact (file in `openwhispr-src`) |
|---|---|
| CSS | Tailwind **v4** (`tailwindcss ^4.1.10`, `@tailwindcss/vite ^4.2.2`); no `tailwind.config`; tokens live in `@theme` blocks in `src/index.css` and `src/styles/theme-tokens.css` |
| Components | shadcn **new-york**, `baseColor: neutral`, `cssVariables: true`, lucide icons (`src/components.json`); Radix primitives (dialog, dropdown, popover, select, tabs, progress, label, accordion) + `cva` + `tailwind-merge` |
| Dark mode | Class-based: `@custom-variant dark (&:where(.dark, .dark *))`; `.dark {}` overrides `--color-*` |
| Colour tokens | **Generated** from Figma by `scripts/generate-theme-tokens.js` → `design/tokens/colors.json` → `theme-tokens.css`. Semantic names: `surface-{primary,secondary,tertiary}`, `text-{primary,secondary,tertiary,on-solid}`, `border-{default,hover,focus}`, and `{brand,accent,green,red,amber}-{solid,text,surface,border}` |
| Existing values | brand `#4577e9` (blue), accent `#6c50e9` (violet), light surface `#fff/#f7f7f7/#e6e6e6`, dark `#0f0f0f/#1a1a1a/#262626` |
| Type | Brand face Yowza (licensed, optional), Noto Sans fallback bundled, then `-apple-system, "Segoe UI"…`; `@fontsource-variable/inter` is also a dependency; mono = `ui-monospace, SFMono-Regular, Menlo` |
| Radius | `--radius` 6px, sm 4, lg 8, xl 10, shell 12 — already "tight macOS" |
| Motion | `--onboarding-ease-out: cubic-bezier(0.23,1,0.32,1)`; 150ms colour transitions; comment bans ease-in on UI |
| Shadows | `--shadow-modal`, glass-rim shadows, keycap bevels |

**Decision: add a small token layer (mode colours + type/space/motion) into the same `@theme` pipeline. Keep the semantic names and the `.dark` switch.** Drop Yowza (licensed; strip it) and ship system fonts, with Inter Variable as the one bundled face.

**Finding:** existing `text-tertiary` `#969393` on white is **3.05:1, which fails AA** (4.5:1). Replace it (see neutrals).

## 2. Neutral scale (12 steps, Radix-style roles)

Pure neutral (chroma 0). Steps 1–2 backgrounds, 3–5 interactive fills, 6–8 borders, 9–10 solid/low-emphasis text, 11–12 text.

| Step | Role | Light hex | Light oklch | Dark hex | Dark oklch |
|---|---|---|---|---|---|
| 1 | app bg | `#fcfcfc` | 0.99 | `#0f0f0f` | 0.17 |
| 2 | subtle bg / sidebar | `#f7f7f7` | 0.98 | `#161616` | 0.20 |
| 3 | component bg | `#f0f0f0` | 0.96 | `#1c1c1c` | 0.23 |
| 4 | hover bg | `#e8e8e8` | 0.93 | `#232323` | 0.26 |
| 5 | active/selected bg | `#e0e0e0` | 0.91 | `#2b2b2b` | 0.29 |
| 6 | subtle border | `#d4d4d4` | 0.87 | `#333333` | 0.32 |
| 7 | border / divider | `#bbbbbb` | 0.79 | `#3d3d3d` | 0.36 |
| 8 | strong border / focus-neutral | `#8d8d8d` | 0.64 | `#4f4f4f` | 0.43 |
| 9 | solid / placeholder (non-text) | `#737373` | 0.56 | `#6b6b6b` | 0.53 |
| 10 | tertiary text | `#656565` | 0.51 | `#868686` | 0.62 |
| 11 | secondary text | `#4a4a4a` | 0.41 | `#a3a3a3` | 0.72 |
| 12 | primary text | `#171717` | 0.20 | `#ededed` | 0.95 |

Maps to existing tokens: `surface-primary`=1, `surface-secondary`=2/3, `surface-tertiary`=5, `border-default`=6, `text-primary`=12, `text-secondary`=11, `text-tertiary`=10 (fixes the AA failure).

## 3. Brand accent — keep the fork's violet

`--accent-solid #6c50e9` (oklch 0.55 0.219 285) as the single chrome accent (primary buttons, focus ring, selected state, record-pill active ring). Dark-mode accent text `#b4a8ff` (oklch 0.77 0.123 290).

Why: it is already in the fork, so no re-skin. It is the one hue the three mode colours avoid (blue-violet, 285°), so chrome never gets confused with a mode. It sits off the "AI-tool blue" and off the Wispr Flow look. (Wispr/Superwhisper/Granola palette claims: unverified.)

## 4. Mode colours — colour-blind-safe, not red/green

Derived from the **Okabe–Ito** colour-blind-safe palette (Okabe & Ito 2008; https://jfly.uni-koeln.de/color/ — recalled, not re-fetched): orange, sky blue, reddish purple. The three differ in hue **and** lightness, and each pairs with a distinct icon, so colour is never the only cue (WCAG 1.4.1).

| Mode | Meaning | Icon (lucide) | Dark solid | Light text | Light chip bg | Dark chip bg |
|---|---|---|---|---|---|---|
| **Swarm** | intensity, many things at once | `zap` / burst | `#f0b429` amber-orange | `#9a5b00` | `#fff8e6` | `#2a2110` |
| **Research first** | looking, cool | `search` | `#5bb8f0` sky | `#0b6a9e` | `#eef7fd` | `#10222e` |
| **Keep going** | forward, warm-soft | `chevrons-right` | `#e089b8` rose-purple | `#a3407a` | `#fcf0f7` | `#2c1523` |

Red is avoided for Swarm because it reads as error/recording and is emotion-coded. Green is avoided for Keep going because it reads as "success/approve". The existing `green-*` and `red-*` tokens stay for semantic success and error only.

Colour-blind check: orange vs sky vs rose are separated mainly by hue on the blue–yellow axis, which deuteranopes and protanopes keep, and by lightness (dark-mode L about 0.80 / 0.75 / 0.72 — approximate). **Not simulated with a CVD tool; run Coblis or Stark before sign-off.**

Semantic: success `#049041`/`#89d298` text (existing), error `#de3b3d` solid (`#a12f2f` text on `#fff3f2`), warning = Swarm amber family (so warning vs Swarm needs an icon, or use `#d97706` and keep the two apart), info = Research blue.

## 5. WCAG contrast (computed)

| Pair | Ratio | Verdict |
|---|---|---|
| `#171717` on `#fff` (L text-12) | 17.9 | AAA |
| `#656565` on `#fff` (L text-10) | 5.83 | AA |
| `#969393` on `#fff` (old tertiary) | 3.05 | **FAIL text** |
| `#ededed` on `#0f0f0f` (D text-12) | 16.4 | AAA |
| `#a3a3a3` on `#0f0f0f` | 7.60 | AAA |
| `#868686` on `#0f0f0f` (D text-10) | 5.26 | AA |
| `#fff` on `#6c50e9` (button) | 5.30 | AA |
| `#6c50e9` on `#0f0f0f` | 3.62 | UI only — use `#b4a8ff` for text |
| `#b4a8ff` on `#0f0f0f` | 9.11 | AAA |
| Swarm `#9a5b00` on `#fff8e6` | 5.12 | AA |
| Research `#0b6a9e` on `#eef7fd` | 5.42 | AA |
| Keep going `#a3407a` on `#fcf0f7` | 5.30 | AA |
| Dark Swarm `#f0b429` on `#1a1a1a` | 9.34 | AAA |
| Dark Research `#5bb8f0` on `#1a1a1a` | 7.92 | AAA |
| Dark Keep going `#e089b8` on `#1a1a1a` | 6.99 | AA+ |
| Error `#a12f2f` on `#fff3f2` | 6.53 | AA |

## 6. Typography

**Family:** `"Inter Variable", system-ui, -apple-system, "SF Pro Text", "Segoe UI Variable Text", "Segoe UI", sans-serif`. Inter is already a dependency (`@fontsource-variable/inter`). It renders identically on both OSes, which avoids layout shifts between SF Pro and Segoe UI. Use `font-feature-settings: "cv11","ss03"` only if wanted (unverified). Mono: `ui-monospace, "SF Mono", "Cascadia Code", Menlo, Consolas` (for hotkey caps and snippets). Drop Noto Sans unless CJK is needed.

| Token | Size / line-height | Weight | Use |
|---|---|---|---|
| `text-2xs` | 11 / 14 | 500 | keycap, badge, pill timer |
| `text-xs` | 12 / 16 | 400–500 | helper text, toast sub-line |
| `text-sm` | 13 / 20 | 400 | **default settings body** |
| `text-base` | 14 / 20 | 450–500 | row titles, buttons |
| `text-lg` | 16 / 24 | 600 | section heading |
| `text-xl` | 20 / 28 | 600 | window title |
| `text-2xl` | 28 / 34 | 600 | onboarding only |

Desktop apps sit at 13–14px body, not the web's 16px; macOS system body is 13pt (Apple HIG, recalled). Weights are 400 / 500 / 600 only. Tracking −0.01em at ≥20px. Tabular numerals for timers.

## 7. Spacing (4px base) and use

| Token | px | Where |
|---|---|---|
| 1 | 4 | icon-to-label gap in pill; chip inner |
| 2 | 8 | gap between controls in a row; pill padding-y |
| 3 | 12 | pill padding-x; toast padding; list-row padding-y |
| 4 | 16 | settings row padding-x; card padding |
| 5 | 20 | — (avoid; use 16/24) |
| 6 | 24 | section gap; window gutter |
| 8 | 32 | page top padding |
| 12 | 48 | onboarding blocks |

Settings row height 40 (compact) / 48 (with description). Hit target is 28px minimum for pointer, 44px for onboarding buttons.

## 8. Radius, elevation, motion

| Token | Value | Use |
|---|---|---|
| `radius-sm` | 4 | keycap, badge |
| `radius-md` | 6 (existing) | buttons, inputs |
| `radius-lg` | 8 (existing) | cards |
| `radius-xl` | 12 (existing shell) | window panels, toast |
| `radius-full` | 9999 | floating pill, mode chip |

Shadows (existing style, one extra): `shadow-1 0 1px 2px oklch(0 0 0/.08)` (cards); `shadow-pop 0 8px 24px -8px oklch(0 0 0/.25), 0 0 0 1px oklch(0 0 0/.06)` (pill, toast, popover); `shadow-modal` (existing). On dark, use a 1px `border-6` ring plus an inner top highlight `inset 0 1px 0 rgb(255 255 255/.05)` rather than heavy shadows, because shadows vanish on dark.

Motion: `--ease-out: cubic-bezier(0.23,1,0.32,1)` (existing), `--ease-in-out: cubic-bezier(0.65,0,0.35,1)` for position moves.

| Token | ms | Use |
|---|---|---|
| fast | 100 | hover, press |
| base | 160 | toggles, tabs, focus ring |
| enter | 220 | toast/pill appear (scale .96→1 + fade) |
| exit | 140 | dismiss |
| toast dwell | 2500–3500 | after paste |

Animate only `transform` and `opacity`. Honour `prefers-reduced-motion` (swap to opacity-only, no pulse). The waveform/level meter is driven by the loudness signal, not by CSS.

## 9. Density

| Surface | Density |
|---|---|
| **Floating pill** (always-on-top, ~36px tall, ~120–220px wide) | Tight: 12/8 padding, `text-2xs/xs`, 16px icons, one glyph + timer + level bars. No chrome. It must never take focus. Translucent dark in both themes (a dark pill reads on any wallpaper; the fork's HUD inverts, so test both). |
| **Post-paste toast** (~280×48) | Mode chip (icon + name, mode colour) + one line. `radius-xl`, `shadow-pop`, no buttons. |
| **Settings window** (~720×520, sidebar 200px) | Comfortable-compact: 13px body, 40–48px rows, 24px gutters, grouped inset cards on `surface-2` (the pattern in the Mobbin Voicenotes/Revolut/Expensify screens). |

## 10. Mobbin and references

Mobbin MCP worked, **web platform only** (no macOS/desktop filter). Settings-pattern references found: [Voicenotes](https://mobbin.com/screens/ba12f8b0-30f5-4cb0-9000-5ec9a6835235), [Revolut](https://mobbin.com/screens/8e2adb3b-911a-4ac9-be46-1ee42adcb225), [Expensify](https://mobbin.com/screens/28bfa523-f979-44f2-88ea-53d792bf9c9d), [Microsoft Loop](https://mobbin.com/screens/a3557391-4d34-451b-ac9f-57e22d59bc8b). Raycast, Wispr Flow, Superwhisper and Granola were not surfaced by the query — **unverified**. Follow-up needed: a targeted pass for floating-pill and toast references.

**Unverified:** Linear, Raycast, Geist, Radix and Fluent specifics. CVD simulation. Inter feature flags.
