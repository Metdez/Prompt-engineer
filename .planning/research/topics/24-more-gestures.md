# 24 — Three more gestures (research, 2026-12-20)

**[V]** = verified in a source I read today. **[I]** = my inference from landmark geometry. **[U]** = could not verify. This extends 07 and 08. It does not repeat them.

## Recommendation

| Rank | Gesture | Detection | Natural meaning | Mode it suits |
|---|---|---|---|---|
| 1 | **Thumb_Down** 👎 | built-in label plus own geometry check | "no, wrong" | **Rethink:** discard the last approach and take a different one |
| 2 | **Open_Palm** ✋ (palm to camera, fingers up) | built-in label plus palm-facing and stillness guards | "stop, hold on" | **Plan only:** make no changes yet, lay out the plan, wait for approval |
| 3 | **Call-me** 🤙 (thumb + pinky) | custom k-NN (07 route b) | "call me, talk to me" | **Ask me first:** clarifying questions before acting. It is the opposite pole of Swarm, which acts without asking. |

**Backups:** (a) **Pointing_Up**, meaning "one thing, keep scope narrow", needs the strongest guard. (b) **ILoveYou** 🤟, meaning "love it, polish and wrap up". It is built-in and rarely made by accident, but the meaning fits a mode less well.

## Hold times and guards

Rules from 08 still apply: fire on a rising edge, 500–800 ms cooldown, count once per recording, use the strongest window.

- **Thumb_Down: 600 ms.** Require the thumb tip below the thumb MCP and below the wrist by at least half a thumb length. Require the other four fingers curled. This is the only pair separated purely by orientation from the taken Thumb_Up **[I]**.
- **Open_Palm: 800 ms.** Needs the most guarding:
  - Palm normal toward the camera. Use the index-MCP × pinky-MCP cross product and handedness.
  - Fingers within about ±30° of vertical.
  - Wrist speed below about 0.5 hand-lengths per second.
  - Reject if the hand is in the lowest quarter of the frame, where a hand resting over the keyboard sits.
- **Call-me: 700 ms.** Thumb and pinky extended, index, middle and ring clearly curled. Require a margin on the pinky (tip-to-palm distance well above the curled value). This keeps a half-curled pinky on Thumb_Up from firing it **[I]**.

All thresholds are starting values to tune on logged near-misses, as 08 advises **[U]**.

## What I could and could not verify

- **MediaPipe's classifier uses landmarks only.** It takes the 21 screen and 21 world landmarks plus handedness, never pixels. It outputs 7 gestures plus "none of the above" **[V]**, from Google's model card, mirrored at `litert-community/MediaPipe-GestureRecognizer` on Hugging Face.
- **The only published accuracy is aggregate.** The card gives a specificity-sensitivity F1 of 95.5% across skin tones (94.3–97.8%) and 93.9% across gender expressions **[V]**. It states the model "has not been tested in 'in-the-wild' … low light, motion blur" **[V]**. There is no per-class table or confusion matrix.
- **I found no public report** of Pointing_Up/Victory, Closed_Fist/Thumb_Up or ILoveYou/horns confusion. I searched issues in `google-ai-edge/mediapipe` with `gh` and searched the web, then read the hits. All the confusions below are **[I]**: they follow from finger-extension patterns, not from data.
- **macOS caution.** Issue #6413, closed 2026-12-03, reported the Python `mediapipe` GPU delegate on Apple Silicon (1.1.1–1.2.3) detecting 0 of 4 sample gesture photos. CPU recognised 4 of 4. A maintainer said it is fixed in 1.3.0 **[V]**. It is unverified whether the JS `tasks-vision` GPU path is affected **[U]**. Add this to 07's spike: test `delegate:"CPU"` on a Mac.

## HaGRID

- **Classes [V]** (README and arXiv 2206.08219, 2412.01508):
  - v1 has 18: call, dislike, fist, four, like, mute, ok, one, palm, peace, peace_inverted, rock, stop, stop_inverted, three, three2, two_up, two_up_inverted.
  - v2 adds 15: grabbing, grip, hand_heart, hand_heart2, holy, little_finger, middle_finger, point, take_picture, three3, three_gun, thumb_index, thumb_index2, timeout, xsign.
  - Plus `no_gesture`, which holds natural postures such as hands near the face, relaxed hands and holding objects.
  - Two-handed classes: hand_heart, hand_heart2, thumb_index2, timeout, holy, take_picture, xsign.
- **Accuracy [V]:** the headline numbers are aggregates. YOLOv10x detection reaches 89.4 mAP. The ResNet152 full-frame classifier reaches 98.6 F1. I found no per-class table in the README or the v2 paper text.
- **"No gesture" helps [V]:** adding diverse natural hands cut false positives about 6× (v2 abstract). This supports a "none" reject in our k-NN. Use "none" samples from real desk behaviour.
- **License [V]:** CC BY-SA 4.0 variant. Do not bundle the data.
- **Use:** HaGRID is useful as a vocabulary check. Its authors picked `call`, `dislike`, `palm`/`stop`, `one` and `timeout` as intuitive control gestures. It gives no per-class winner.

## Candidate scorecard

Finger flags are T/I/M/R/P, 1 = extended **[I]**.

| Candidate | Built-in? | Distance from the four taken | Accident risk while talking | Verdict |
|---|---|---|---|---|
| **Thumb_Down** | yes | Same finger flags as Thumb_Up, thumb flipped | Low | **Pick 1** |
| **Open_Palm** | yes | 11111 against Victory 01100 and L 11000, at least 3 flags. OK differs by the thumb-index touch. | **High** without guards | **Pick 2** |
| **Call-me** | no (likely None) | 10001. Nearest is Thumb_Up (pinky only) and L (index vs pinky). | Low to medium: a mug or phone grip with the pinky out | **Pick 3** |
| ILoveYou | yes | 11001, one flag from L (pinky) | Low | Backup |
| Pointing_Up | yes | 01000, one flag from Victory and L | Medium to high: index-up emphasis | Backup |
| Closed_Fist | yes | 00000, one flag from Thumb_Up | **High**: resting fist | Reject |
| Three / four fingers | no | 01110 is one flag from Victory. The ring finger is hard to isolate. | Low | Reject: weak reliability |
| Rock horns | no | 01001, one flag from ILoveYou | Low | Reject: ILoveYou overlap, plus culture |
| Pinch | no | Same touch as OK | High | Reject |
| Finger gun | no | Same flags as L and near Pointing_Up | Medium | Reject: confusion plus gun meaning |
| Crossed fingers | no | Self-occluded fingers | Low | Reject: landmarks unreliable |
| Time-out "T" | no | Two hands | Low | Reject for now: the second hand is often out of frame |
| Praying hands | no | Overlapping hands | **High** (clasped hands while thinking) | Reject |
| Finger-to-temple | no | Hand near face | **High** (scratching, chin) | Reject: HaGRID treats hands near the face as no-gesture |

## Accidental activation (Midas touch)

- Jacob's "Midas touch" problem, where natural movements are read as input, is the standard framing. Mitigations include dwell, clutching and confirmation gestures **[V]**, per arXiv 2309.10899.
- A background-activity dataset study (arXiv 1509.06109) ran a proven recognizer over 52 person-hours of people talking and eating in a living room and found "a very large number of false positives" **[V]**. Scratching read as a wave, and repositioning read as a point. The authors advise gestures that rarely occur naturally.
- Our hold-to-talk gate already acts as a clutch. Add the hold times above.
- **Conversational frequency: no usable numbers found [U].** I only saw that palm-up open hand is a recurrent conversational gesture (Müller) and that index-finger pointing is the commonest pointing form (MDPI 2025). Both were search-snippet level, not read in full. No per-minute rates. That is why Open_Palm needs the palm-facing check: conversational palm-up has the palm up, and a keyboard hand has the palm down **[I]**.

## Cultural notes (Wikipedia, read today **[V]**)

- **OK (taken):** vulgar in Turkey, Greece, Tunisia, parts of the Middle East, Germany and Latin America. Offensive to the crowd in 1950s Brazil.
- **Thumbs-up (taken):** an insult in Iran.
- **V (taken):** with the palm inward it is rude in the UK, Ireland, Australia, NZ and South Africa. Accept both orientations, since this is a recognition issue.
- **Rock horns:** read as "cuckold" in Colombia, Greece, Italy, Portugal, Spain and Mexico. A further reason to avoid it.
- **Crossed fingers:** rude in Vietnam, and a sign of lying in German-speaking countries.
- **Open palm:** the Greek *moutza* is a palm pushed at a person. Here the "target" is a webcam, so the risk is low. Worth a settings note.
- **Thumb_Down, Call-me, ILoveYou:** I did not check cultural meanings **[U]**.
