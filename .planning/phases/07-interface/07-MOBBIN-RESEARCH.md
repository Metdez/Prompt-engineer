# Phase 7 Interface: Mobbin UI/UX research

**Researched:** 2026-12-20 with the Mobbin MCP (`search_screens`, `search_flows`). Every image below was viewed. URLs are the `mobbin_url` the tool returned (query string `?utm_...` dropped; the path alone opens the screen).

**Honesty notes**
- Mobbin covers web and mobile apps only. It has no desktop dictation overlays, no Wispr Flow / Superwhisper / Granola-desktop screens (the query "Wispr Flow settings" returned 0 screens; "Wispr Flow onboarding" returned unrelated CRM flows). Every reference is an analogue.
- Previews are low-res (about 300 px wide for iOS, 768 px for web). All **px, type-size and weight figures are my estimates from the image, marked [INFERRED]**. Colour hex values are not given; colours are described in words. Measure with the high-res `image_url` before locking tokens in UI-SPEC.md.
- Reference IDs are cited as `R<n>`. 49 references in total (see count at the end).

---

## Surface 1: Status pill / toast with icon, short label, one inline action

Our overlay box is 208x120 with 184 px usable width (07-RESEARCH.md), non-focusable. So the pill is tiny, dark, one line, and any action must be a text button the user can reach after the window is made interactive.

| # | App | What the screen shows | Link |
|---|---|---|---|
| R1 | Granola (iOS) | Black dynamic-island pill: app mark left, two lines ("Taking notes…" white, "1:39" grey), a square icon button and a "End" text button right. | https://mobbin.com/screens/68a8fed7-ea39-426f-8353-f114d87780dd |
| R2 | Grok (iOS) | Black pill: mark, "Grok" over "Listening…" (grey), then mic, speaker and X round buttons. | https://mobbin.com/screens/61145e30-2d3f-4722-bd57-031946bcac2e |
| R3 | Fabric (iOS) | Black rounded-rectangle recording bar: translate and mic chips, tiny waveform, red dot, `00:00:30` timer, white "Stop" button. | https://mobbin.com/screens/325b348f-5710-41f7-a879-dd9e18c494b3 |
| R4 | Quicken (web) | Dark grey snackbar bottom-left: "Transaction created." then "Undo" (bold) then X. | https://mobbin.com/screens/e9042731-b020-4b97-b8b7-b5ad5a97db06 |
| R5 | Stripe (web) | Dark grey toast bottom-centre: green check icon + one sentence, no button. | https://mobbin.com/screens/1a41247c-87af-4de2-aa2e-34f13e1f9a54 |
| R6 | Basecamp (web) | Dark pill toast top-centre, check icon + "Project access updated!", sits at the top edge. | https://mobbin.com/flows/dfac03e6-ff6c-424b-b538-ace77d60e408 (screen 4) |
| R7 | Pi (web) | Dark-green toast top-centre: info icon + "Push notifications enabled". Confirms a setting change, same shape. | https://mobbin.com/screens/d3b63589-6b10-4b9e-b5bf-a41f97ec7d71 |

**Patterns worth borrowing**
- **Anatomy is always icon, one short label, optional trailing text action.** R1/R4: leading icon about 16-20 px, label 13-14 px regular/medium, action in bold or a filled chip. [INFERRED sizes]
- **Fully rounded pill, near-black fill, white text.** R1-R3 use a pill with radius at half the height; height about 44-56 px on phone, which scales to about 32-36 px for a 184 px-wide box. [INFERRED]
- **Secondary text goes grey, primary white.** R1 and R2 show status ("Listening…", "1:39") in mid grey under a white title. Useful for "Swarm" (white) plus a dimmed second line ("Copy original").
- **Action is a text/ghost button, not an icon.** R4 "Undo", R3 "Stop", R1 "End". Matches our "Copy original". Keep one action only.
- **Padding rhythm** about 12 px left/right, 8 px between icon and label, 8-12 px before the action. [INFERRED]
- **Motion** (not visible in stills, [INFERRED]): dynamic-island pills grow from the idle size; do the same, scale+fade in about 150-200 ms, hold about 3-4 s, fade out. Pause the timer while the pointer is over the pill.
- **Error/empty state:** none of the seven shows a failure variant. Use the same shape with a neutral icon and the label "Pasted raw transcript" (no emotion words).
- **Do not copy:** R3's red recording dot and R1/R2's mic/speaker controls (our overlay is passive).

**Recommendation.** One pill, dark solid fill with a 1 px inner border, 32-36 px high, mode icon in the mode's dark-solid colour (Swarm `#f0b429`, Research `#5bb8f0`, Keep going `#e089b8`), white label ("Swarm"), grey 11-12 px second text, and a trailing "Copy original" text button. Colour is never the only carrier: icon plus label always present (matches the CVD note in 07-RESEARCH.md). Render in-box, not through the 400x500 upstream toast store.

---

## Surface 2: Modes settings list and sensitivity slider

### 2a. List of toggleable items with icon, name, description, edit affordance

| # | App | What the screen shows | Link |
|---|---|---|---|
| R8 | Revolut (web, dark) | Dark settings page. Rows grouped in rounded dark cards: leading small icon, bold name, grey 2-line description, blue toggle right. Group headings above each card. Closest to our dark-first UI. | https://mobbin.com/screens/ce116c56-86ae-436c-affa-b6f8108c2f81 |
| R9 | Pi (web) | Light, airy toggle list: name, grey one-line description, green toggle right, no card borders, big spacing between rows. | https://mobbin.com/screens/d3b63589-6b10-4b9e-b5bf-a41f97ec7d71 |
| R10 | Customer.io (web) | Cards each holding title, description, "Enabled for only you…" footnote and a toggle; nested sub-toggles indented in the same card. | https://mobbin.com/screens/a1452449-634b-45f7-8340-447391cf7577 |
| R11 | Fresha (web) | Automation cards in a grid: orange outline icon, bold title, grey description, small green "Enabled" chip with channel icons at the bottom; a dashed "Create new" card at the end. Strong "item with colour + status" pattern. | https://mobbin.com/screens/eeaa7e62-4228-4b29-a344-ef42e2933e23 |
| R12 | Confluence (web) | Table of rules: name link, owner, scope, updated, a green/black toggle at the right and a kebab "…" actions column. | https://mobbin.com/screens/0ce7d82a-499b-41a6-8d90-6dfbd6e092e5 |
| R13 | Stripe (web) | Automations table: name, trigger, blue toggle + "Active" label + kebab; page-level "Create automation" button top right. | https://mobbin.com/screens/1a41247c-87af-4de2-aa2e-34f13e1f9a54 |

**Patterns worth borrowing**
- **Row structure (R8, R10):** icon (about 16-20 px) left, name 14 px medium/600, description 12-13 px regular in secondary grey, wrapping to 2 lines max, toggle right-aligned and vertically centred. Row height about 56-72 px with 12-16 px vertical padding. [INFERRED]
- **Group in cards, not hairlines, in dark mode (R8):** each group sits in a slightly lighter dark surface with about 8-12 px radius; 24-32 px gap between groups; group label 12-13 px, grey, 600. [INFERRED]
- **Toggle on = brand blue/green, off = flat grey (R8, R13).** Ours: on = accent `#6c50e9` (or the mode colour; recommend the accent so six rows don't become a rainbow of switches).
- **Colour chip + status (R11):** the Fresha card puts a small outlined coloured icon at top and a tiny green "Enabled" chip. For us: a 28-32 px rounded-square chip filled with the mode colour at about 16-20% opacity, mode icon in the solid colour. [INFERRED]
- **Edit affordance:** R12/R13 use a kebab at row end; R11 makes the whole card clickable. For six fixed items prefer a visible ghost "Edit" text button (or chevron) next to the toggle, not a hidden kebab, since the snippet is the main thing users change. The kebab can hold "Reset to default".
- **"Edited" state:** none of these shows a modified-from-default marker. Add a small "Edited" tag beside the name [INFERRED, no reference].
- **Empty/disabled:** R10 greys the whole row (title and description) when its parent toggle is off; use the same for disabled modes, keep Edit available.
- **Avoid:** R12's dense table (too wide for a small window); R9's very large spacing (wastes height).

### 2b. Single slider with live preview

| # | App | What the screen shows | Link |
|---|---|---|---|
| R14 | Gorgias (web) | Card per slider: bold label + info icon, thick purple filled track with a round thumb, end labels ("EDUCATIONAL" / "PROMOTIONAL") in small caps under the ends and three tick marks, a tinted hint box below ("Drive purchases by…") that changes with the value. A live chat preview at right. | https://mobbin.com/screens/2f8f10a1-0886-4e2b-a978-65150b784bdb |
| R15 | Linktree (web) | Modal slider: preview image on top shows the effect, one-sentence helper text, thin grey track with a white thumb, moon icon left and sun icon right as end labels. | https://mobbin.com/screens/64236091-2077-40c0-bbfa-8c60020129eb |
| R16 | Telegram (web) | Settings row "Sound Volume 50%": thin blue filled track, round thumb, value right-aligned in blue, caption "Drag and release or click to test the volume." | https://mobbin.com/screens/6e673605-09a9-4893-b0e3-0046589cc26f |
| R17 | Dialpad (web) | Hardware settings: slider with a small live level meter (purple bars) to its right and a "Test" link. | https://mobbin.com/screens/f672a5ee-aa70-4709-be44-4cb2b65da073 |

**Patterns worth borrowing**
- **Plain-language end labels instead of numbers (R14, R15):** "Fewer" / "More often" at the ends; show the current value as a word in the caption, not a number.
- **Hint box under the slider that rewrites as the value moves (R14):** "Modes fire often; even small gestures count." Gives immediate meaning without a chart.
- **Live meter beside the control (R17):** a thin segmented level bar (5-12 bars) next to the slider; ours shows the current signal against the threshold tick. Place a small tick on the meter at the trigger point and move it with the slider.
- **Value shown right of label (R16)** for exactness; helper text below tells the user how to test. Ours: "Hold the hotkey and try it" (no emotion words).
- **Sizing:** track 4-6 px, thumb 16-20 px, full row width, 16 px above the caption. [INFERRED]
- **Avoid:** R14's two stacked sliders; we have exactly one.

**Recommendation.** "Modes" page: page title 18-20 px/600, one card per group ("Hand gestures", "Delivery"), six rows as in R8 with a 28 px colour chip, mode name, one-line description and a trailing ghost "Edit" plus toggle. Above the list, one "Sensitivity" card in the R14 layout: label, native range input, end labels "Fewer" / "More often", a one-line hint that rewrites with the value, and an R17-style segmented live meter with the threshold tick. Edited snippets get an "Edited" tag.

---

## Surface 3: Camera "teach / enrol" capture flow

| # | App | What the screen shows | Link |
|---|---|---|---|
| R18 | Lovi (iOS) | Full-black screen, tall oval of tick marks around the live area; ticks turn green in a growing arc as the user moves; instruction pill at the bottom ("Move your head slowly to complete the circle"); top row: help "?" button, a status pill with brightness icon ("OK"), close X. | https://mobbin.com/screens/ed814783-bd75-45a5-a516-6d63412df5dc |
| R19 | ChatGPT (iOS) | White sheet, big dark circle with a thick black arc showing progress, small caption above ("Turn your head slightly right") and a direction arrow; back and close buttons at the top. | https://mobbin.com/screens/53e9deec-8468-4c8b-b391-1fbd2db0f4e7 |
| R20 | Grab Driver (iOS) | Circular live preview with a dashed guide oval, instruction under it, a neutral icon plus short encouragement ("You're almost there."). | https://mobbin.com/screens/d28ec3c7-374f-4e25-81b8-47c420804902 |
| R21 | Tabby (iOS) | Dark circular viewport ringed by fine ticks, a neutral face-frame glyph inside, white bottom sheet with a small icon and one instruction line. | https://mobbin.com/screens/aa05ce2b-6620-465c-b9e9-1a1e093b89ce |
| R22 | Coinbase (iOS web) | Black card: "Keep your face within the oval", large oval guide, "Press the button when you're ready", red/white record button. | https://mobbin.com/screens/d50e1bb9-e318-4474-bf19-2eb8bde8f485 |
| R23 | pliability (iOS) | Black camera screen, red dashed ring with "Out of Frame" inside, "Get in position: 3" countdown chip at top, instruction card at the bottom, small flip-camera icon. Shows the error/quality state. | https://mobbin.com/screens/df180f34-d2f5-4f02-9fad-3e3921b0da70 |
| R24 | Instagram (iOS) | "Gesture Control" camera mode: a large translucent hand outline inside corner brackets tells the user what shape to show. | https://mobbin.com/screens/c14255e8-9b22-430f-a05e-f42d19c30114 |
| R25 | Fetch (iOS) | Receipt scan: orange ring overlay, and a row of green check chips ("Store", "Date", "Total") ticking off as parts are captured. | https://mobbin.com/screens/f76b8e29-cb6e-43f7-a9c2-12081dc5354f |
| R26 | happn (iOS) | Pre-capture explainer: photo example, title "What do you have to do?", one-sentence instruction, single "Got it" button. | https://mobbin.com/screens/1f53bbe1-2a57-4bbd-8186-0e96e2a7ddb4 |

**Patterns worth borrowing**
- **Pre-capture explainer (R26):** one example image (for us the HandGlyph skeleton, never a photo), one sentence, one button. Cuts the failure rate of the live step.
- **Progress as a ring of ticks that fill (R18, R21):** about 60-100 ticks, each 2-3 px wide, 8-12 px long, filled green-to-accent as samples arrive. 20-30 samples maps cleanly to about 24 or 30 ticks, one tick per frame. Colour is not the only signal: also show a "12 / 24" counter. [INFERRED]
- **Counter as a chip, not a bar (R23):** "Get in position: 3" as a rounded chip above the viewport. Ours: "12 / 24".
- **One live instruction line, updated as quality changes (R18, R19, R20):** text sits in a rounded pill or sheet below the viewport, 15-17 px medium; copy is imperative and neutral ("Hold the shape steady", "Move your hand into the frame", "Show the whole hand").
- **Quality hints without emotion language (R20, R23):** "Out of frame", "Hold steady", "You're almost there". Reuse the neutral ones; never "great smile"-style praise. The R20 smiley icon should not be copied: it implies reading emotion.
- **Brackets/outline guides (R24, R22):** a corner-bracket frame plus a hand outline tells the user where to put the hand. Draw the live skeleton overlay on the mirrored preview.
- **Retake / done:** the references mostly auto-advance; none shows a clear retake. Add: after the last sample, show a "Review" state with "Retake" (ghost) and "Save gesture" (primary), plus "Cancel" always visible top-right. [INFERRED, no reference]
- **Chip checklist (R25):** useful for a post-capture quality summary ("Hand visible", "Held steady", "Distinct from other gestures").
- **Layout for a small desktop dialog:** square/circular preview about 280-320 px, ring 8-12 px outside it, instruction under the preview, footer with Cancel/Retake left and primary right. [INFERRED]
- **Motion:** ring ticks fill with about 100 ms ease-out; a quick pulse on completion; respect reduced motion by dropping the pulse. [INFERRED]
- **Error/empty states:** R23 red dashed ring for "Out of frame"; for us a neutral grey ring plus the text, no red.

**Recommendation.** `TeachGestureDialog` (Radix Dialog, about 480x560): step 1 explainer (R26 layout, HandGlyph example); step 2 capture with a mirrored 4:3 or round preview, tick ring (24-30 ticks) and "n / 24" chip, one instruction line, a Cancel button; step 3 review with Retake / Save and a name field. Preview mirrored for display only; nothing is stored as an image. A persistent "Camera on" status (see Surface 4) shows in the dialog header while it is open.

---

## Surface 4: Camera and microphone permission priming, privacy status row

| # | App | What the screen shows | Link |
|---|---|---|---|
| R27 | Lightyear (iOS) | Centre-aligned: large outline camera icon, bold question title "May we use your camera?", one sentence of why, full-width violet primary button "Allow access". | https://mobbin.com/screens/b1dcf3c2-d916-4472-82c3-d1046498a348 |
| R28 | Zing / Nutmeg / Rover (iOS, Onfido) | "Allow camera access" left-aligned title, grey subtext, large camera glyph with green check, bottom text "We can't verify you without your camera", primary button. Same screen in three skins: Zing https://mobbin.com/screens/9f8b4171-f5c4-49d7-9e56-4054302946d0, Nutmeg https://mobbin.com/screens/bed136a7-1f48-4981-88e0-b627a3060f19, Rover https://mobbin.com/screens/de1776fc-d076-474b-9021-cbef02448dfb | (see left) |
| R29 | Toggl Track (iOS) | The real iOS system prompt over the app's own camera view: "Would Like to Access the Camera" with the app-supplied reason string. Shows why the usage-description string matters. | https://mobbin.com/screens/7dc0b644-3ca3-4768-986b-81b4efcba791 |
| R30 | Tana (web desktop) | Small centred card on a blurred background: serif title "Turn on your mic and camera"; two rows, each with an icon tile, bold name and a one-line reason ("Off by default; turn it on per-call."); one wide blue button "Allow mic and camera". Best match for our priming card. | https://mobbin.com/screens/55dad85f-97df-4a49-9a76-cbc1ceddf713 |
| R31 | Maze (web) | Modal: "Allow microphone & camera recording"; paragraph; "Learn more about your data privacy" link; illustration of the browser prompt with an arrow pointing at "Allow"; footer "These permissions are required for this interview" plus Continue. | https://mobbin.com/screens/1dc25cfe-d879-4e16-9545-4bbb744396ee |
| R32 | Maze (web) | "Check microphone & camera": live camera preview left, device selects right, thin teal mic-level bar, same Continue. | https://mobbin.com/screens/fbafc511-1873-4b45-834d-74f0e84884be |
| R33 | Whereby (web) | Card with two crossed-out icon buttons (camera and mic with red x badges) and a single "Request permissions" button. Shows the denied state. | https://mobbin.com/screens/06b1ce57-f135-4a91-9787-68767154428a |
| R34 | Upwork (web) | Denied state inside a dark panel: "To record, Upwork needs access to your audio and video" plus green "Update permissions"; below, two pills "Update permissions" / "Permission needed" with a gear icon. | https://mobbin.com/screens/b43f28b9-afb8-4202-9c74-ac1fe8b5e1ab |
| R35 | Slack (web) | Audio & video test table: Microphone / Speaker / Camera each with a "Pass" in green, "Permission denied" in red, "Run test" top-right. Good model for a status row set. | https://mobbin.com/screens/e012d0fc-f07e-4058-9047-c864cdf47952 |
| R36 | Dialpad (web) | Hardware settings: camera device select with a small live preview thumbnail at right and a mic level meter. | https://mobbin.com/screens/f672a5ee-aa70-4709-be44-4cb2b65da073 |
| R37 | Google Meet (web) | Choice screen: primary "Use microphone and camera", secondary outline "Use microphone" / "Use camera", text link "Continue without microphone and camera"; line "You can still turn off … anytime". | https://mobbin.com/screens/c3704811-4396-48aa-9343-09d448b8f0d7 |

**Patterns worth borrowing**
- **Priming card anatomy (R30, R27):** about 360-420 px wide card, 24 px padding, 20-22 px/600 title, 13 px grey body, rows of 32 px icon tile + 14 px bold name + 12 px grey reason, 16-20 px between rows, one full-width primary button 40 px high. [INFERRED]
- **Explain per device (R30):** one row for mic ("Hears your voice to transcribe it, on this computer") and one for camera ("Watches only while you hold the hotkey. Numbers only, no pictures saved"). Direct and non-emotional.
- **Always offer the way out (R37):** "Continue without camera" text link under the primary button; our camera is optional by design (audio-only fallback).
- **Show what the OS dialog will look like (R31):** one small illustration of the system prompt with the "Allow" button highlighted; helps on macOS where a restart may be needed after a flip.
- **Denied/blocked state (R33, R34):** the same card swaps its button to "Open System Settings" and keeps a text line "Camera is off. Dictation still works." Avoid red; use neutral grey badge and an icon with a slash.
- **Status-per-row (R35):** left name, right status word with colour and an icon (never colour alone). Our camera row states: "Off", "On while you hold the hotkey", "Blocked by system settings".
- **Preview with level meter (R32, R36):** thin segmented bar, 6-8 px high, 120-200 px wide. [INFERRED]
- **Privacy status row, not found directly.** None of the references shows a persistent "camera only on while recording" row; closest is R35/R36 (status plus device). Recommend [INFERRED]: a card with a lock/shield icon, headline "Camera is on only while you hold the hotkey", sub line "No pictures or video are saved or sent. Only numbers leave the capture code.", a toggle "Use camera", and a small live dot (steady grey when idle, accent when recording).

**Recommendation.** Onboarding "Camera" step = R30 card (two rows, one primary "Allow mic and camera", one text link "Skip camera"). Settings > Privacy = R35-style rows with status words plus the privacy statement above. The dictation panel shows a small camera indicator with a text alternative ("Camera on"), not colour only.

---

## Surface 5: Onboarding for a hotkey utility, and history with tags and search

### 5a. Onboarding (3-5 steps)

| # | App | What the screen shows | Link |
|---|---|---|---|
| R38 | Calendly (web) | Onboarding flow of 22 screens; step 1 of 5 shown with a thin progress bar and "STEP 1 OF 5" label top right, two card choices, multi-select option cards (emoji + label) and a single blue "Next". Right half shows a decorative preview. | https://mobbin.com/flows/d8faa194-6219-4930-9069-fa0ce6022935 |
| R39 | Calendly (web) | "Get started" side panel on the dashboard: five rows with an illustration, title, "1 video" / "2 tasks" count, and a "Don't show again" button. Pattern for a post-onboarding checklist. | same flow (screen 22) |
| R40 | Sana (web) | Keyboard shortcuts overlay: a three-column grid of key-cap chips (⌘ ⇧ O) + bold action + grey one-line description. Closest to teaching a hotkey. https://mobbin.com/flows/78ced3b8-7e22-4181-bbda-5210b09f9a49. ChatGPT's two-column version is similar: https://mobbin.com/flows/64f9b6fd-4864-46d8-8ef5-4dce24e82f1f | (see left) |

**Patterns worth borrowing**
- **Linear steps with an explicit counter (R38):** "STEP 2 OF 5" 11-12 px caps label above a 3-4 px progress bar; one decision per screen; single primary "Next" bottom right; "Back" as ghost. [INFERRED sizes]
- **Key-cap chips (R40):** 24-28 px high rounded rectangles, 11-12 px/600 text, 1 px border, slightly lighter fill, 4 px gap. Use for the hotkey step ("Hold [Alt] [Space] and talk") with a try-it area that lights the chip while held.
- **Checklist of what's left (R39):** done rows get a check; optional rows show "Skip".
- **Gap in references.** Mobbin returned no dictation/hotkey-utility onboarding, so the step order is [INFERRED]: Welcome (what it does) -> Microphone -> Hotkey try-it -> Camera (last, skippable) -> Modes demo -> Done. Max 6 steps per UI-05.
- **Window size:** a small centred 520-600 px window, not a full-screen sheet. [INFERRED]

### 5b. History list with coloured tag and search

| # | App | What the screen shows | Link |
|---|---|---|---|
| R41 | Perplexity (web) | Dense history rows: small type icon + grey type label ("Search", "Computer") then prompt text, right-aligned relative time ("1h ago"), coloured pill tags at the right for category ("Health & Wellness" orange/yellow), filters in a top bar and sort at the right. | https://mobbin.com/screens/2450a35c-b175-4212-94fe-b8098298b1e4 |
| R42 | ElevenLabs (web) | History with a full-width search field (magnifier left), "Newest first" select at right, filter chips below ("+ Finetune", "+ Created after"), grouped rows with a time under each title. | https://mobbin.com/screens/2119b1d1-9c49-4900-ab31-987d0e602cdb |
| R43 | Google AI Studio (web) | "My history" table: Name, Type, Updated columns, small search box top right. Minimal. | https://mobbin.com/screens/a4dd9528-5fce-4115-a1b2-3d3fc316beb2 |
| R44 | Slite (web) | Large page title, full-width search "Search history…", plain rows with time at the right (e.g. "9:45 AM"). | https://mobbin.com/screens/c27018e5-68d8-461c-af2b-fffe2339bc2c |

**Patterns worth borrowing**
- **Row (R41):** one line of prompt text truncated with an ellipsis, a right-aligned relative time in grey 12 px, and the tag pill right before the time. Row height about 40-48 px. [INFERRED]
- **Tag pill (R41):** radius full, 11-12 px/500, 6-8 px horizontal padding, tinted background (mode colour at about 15% alpha) with solid-colour text, leading 12 px mode icon. Always icon + name.
- **Search + sort + filter chips (R42):** search 36 px high full width, then chips; ours: "All, Swarm, Research first, Keep going, Plan first, Grill me, Review it". Clearing a chip returns all.
- **Spoken vs Sent:** none of the references shows two versions of one entry. Pattern to use: expand a row to reveal two labelled blocks "You said" / "Pasted" with a Copy button each [INFERRED].
- **Empty state:** none visible; use one sentence and the hotkey chips ("Hold [Alt][Space] and talk. Your dictations show up here.").

---

## Surface 6: Short text / template editor with reset to default

| # | App | What the screen shows | Link |
|---|---|---|---|
| R45 | Klaviyo (web) | Split view "Edit your disclosure text": editor (small toolbar, then text area) on the left and live preview on the right; a bordered button with a reset icon, "Revert to default", at the bottom right of the editor. Closest match. | https://mobbin.com/screens/5942762a-b160-48bd-99ef-f865f662ef7f |
| R46 | WRITER (web) | "Add a snippet" modal: SHORTCUT, DESCRIPTION, SNIPPET (rich-text area), TAGS as removable chips; "Cancel" ghost + violet "Add snippet". Small uppercase field labels with tiny info icons. | https://mobbin.com/screens/f1b46dfb-bc1c-44ba-ba82-79f2f257cfc6 |
| R47 | Notion Mail (web) | "Edit snippet" modal: Shortcut field with leading `/`, content area, "Cancel" / blue "Save" in the footer. | https://mobbin.com/screens/767afc7a-3428-4a79-9445-a12bd60a13cc |
| R48 | Customer.io (web) | New snippet page: Name field with a `{{snippets.` prefix, dark monospaced editor with line numbers, Cancel and dark "Save changes" top right. | https://mobbin.com/screens/605522b4-83b8-4ecc-b89b-7ca6e961d3f5 |
| R49 | HBO Max (web) | Subtitle style editor: live preview image on top with a "Reset to Default" button directly under it, then selects, then Save / Cancel. | https://mobbin.com/screens/d0a47903-29b5-430d-80ef-0297bb00e075 |

**Patterns worth borrowing**
- **Reset sits beside the editor, not in the page footer (R45):** ghost button with a circular-arrow icon, "Reset to default", right-aligned under the textarea; disabled when the text equals the default.
- **Preview next to the field (R45, R49):** for us the "preview" is the hidden instruction as it will be sent, in a read-only grey block, plus the fixed fallback snippet that is pasted when the model is off. Make clear which one is which.
- **Small field labels (R46):** 11-12 px/600 uppercase grey over the field with an info icon for tooltips. [INFERRED sizes]
- **Footer actions (R46, R47):** Cancel (ghost) left of primary Save; on dark, primary = accent `#6c50e9`.
- **Character feedback:** none of the references shows a counter; add "n / 280 characters" under the field [INFERRED] to keep snippets short.
- **Edited marker:** add "Edited" tag to the row and an enabled Reset (not in references, [INFERRED]).

**Recommendation.** Edit dialog (about 520 px wide): header = mode chip + name, textarea 5-6 lines (13-14 px, 1.5 line-height), "Reset to default" ghost button with the reset icon under the textarea, a muted two-line help text "Added to your prompt when this mode fires.", footer Cancel / Save. No preview pane (window is small); show the default text in a collapsible "Default" block instead.

---

## Cross-cutting takeaways for UI-SPEC.md

1. **Dark surfaces:** layered cards (R8) rather than hairline dividers; secondary text mid-grey; accent only on primary buttons and toggles.
2. **Never colour alone:** every mode appears as icon + label + colour (R41 tags, R35 status words).
3. **Neutral copy:** the reference apps add smiley/praise (R20); we use instruction-only strings ("Hold steady", "Show the whole hand").
4. **Small windows:** prefer modal cards of 480-600 px (R30, R46) over full pages; avoid multi-column tables (R12, R41's filter bar).
5. **Gaps Mobbin could not fill** (decide with the owner or from Wispr Flow/Superwhisper app material): the live overlay itself, a hotkey try-it step, a persistent "camera only while recording" row, the Spoken vs Sent history row, and a retake/done step in capture.

## Reference count

49 numbered references (R1-R49) from 14 searches: S1 = 7, S2 = 10 (R8-R17), S3 = 9, S4 = 11 (R27-R37; R28 groups three skins), S5 = 7 (R38-R44; R40 groups two apps), S6 = 5. Ones I did not use despite viewing: WhatsApp, LinkedIn, ChatGPT voice, Later, Monarch, Telegram toggles, Revolut notification grouping beyond R8, HoneyBook, Klaviyo/WeTransfer customise panels, Magnific, Canva, Finch, MoonPay, Bump, Coinbase variants.
