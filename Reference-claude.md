# VeriLNK Claude Guide

**Working surface:** Agreement workspace ([`app/protected/(workspace)/`](app/protected/%28workspace%29/), [`app/review/`](app/review/), [contract](features/agreement-workspace/FEATURE.md)). The Agreement Flow Sandbox was retired on 2026-10-11.

## Read order

1. [AGENTS.md](AGENTS.md) — binding operating, security, scope, verification rules. Wins on permissions.
2. [.planning/README.md](.planning/README.md) and [.planning/STATE.md](.planning/STATE.md) — current phase, what's built, what's blocked. Authoritative for status; if this file disagrees, this file is stale.
3. [CONTEXT.md](CONTEXT.md) — task router; maps any file to its governing document.
4. This file — domain meaning and source precedence.

Also: [docs/README.md](docs/README.md) (doc map), [docs/technology/README.md](docs/technology/README.md) (approved stack, connection posture), [docs/context/](docs/context/README.md) (newest handoffs), [docs/context-graph.md](docs/context-graph.md).
Directory routers: [app/](app/README.md) · [lib/](lib/README.md) · [tests/](tests/README.md) · [features/](features/README.md) · [infrastructure/](infrastructure/README.md) · [supabase/](supabase/README.md) · [scripts/](scripts/README.md)

## Mission

VeriLNK is neutral agreement-verification and evidence infrastructure. It verifies who participated, which exact agreement version was presented, whether selected material terms were reviewed and shown through teach-back, what was acknowledged, and whether the evidence was sealed and preserved for independent validation.

It is not a video-call service, and never presents itself as lender, broker, underwriter, legal adviser, notary, or judge of fairness or legal validity. The source documents are controlled drafts, not legal advice or a guarantee of admissibility.

## Source documents (in [`docs/product/reference/`](docs/product/reference/README.md))

| Source | Load for |
| --- | --- |
| `VeriLNK_VVS_1.0_Operating_Standard.pdf` (**VVS**) | What a conforming verification must do: roles, consent, identity, version control, material-term review, teach-back, exceptions, retention, QA, AI limits, approved claims |
| `VeriLNK_VEIS_1.0_Evidence_Integrity_Specification.pdf` (**VEIS**) | How evidence integrity is built: hashes, chains, canonical JSON, signatures, RFC 3161, WORM, custody, holds, exports, validation, keys |
| `VeriLNK_PRD_SA_1.0_Product_Requirements_System_Architecture.pdf` (**PRD/SA**) | Implementation: APIs, entities, services, UI surfaces, reason codes, release gates, acceptance tests |
| `VeriLNK_Operating_Model_Interaction_Flow_Manual_v1.0.pdf` (**Operating Model**) | User journey, state transitions, notifications, consent UX, exception handling |
| `VeriLNK_Business_Technology_Blueprint_v1.0.pdf` (**Blueprint**) | Strategy, market, positioning, pricing, roadmap, certification posture, risk |
| `verilnk_end_to_end_flow.png` | Actor ownership and happy/failure path across Client, VeriLNK, End User |
| `verilnk_evidence_custody_flow.png` | Evidence pipeline: version lock → capture → hashes → manifest → signature → timestamp → vault |

### What to load

Use the smallest sufficient set; standards before implementation detail.

| Task | Order |
| --- | --- |
| Feature implementation | VVS → VEIS → PRD/SA → Operating Model (+ diagram if multi-actor) |
| Evidence, storage, crypto | VVS (objective) → VEIS (authority) → custody diagram; PRD/SA only for integration |
| UX, consent, interview, workflow | Operating Model + end-to-end diagram → VVS → PRD/SA for screens/endpoints |
| Architecture, database | PRD/SA → VEIS → VVS. Never infer schema from Blueprint or diagrams |
| Strategy, market, compliance, claims | Blueprint → relevant VVS sections. Legal/admissibility/certification claims are bounded; escalate to counsel |

### Precedence when sources conflict

1. Applicable law and counsel guidance
2. VVS — what the method requires
3. VEIS — how integrity is implemented
4. PRD/SA — product and system
5. Operating Model — interaction choreography
6. Blueprint — strategy and commercial context
7. Diagrams — orientation only; text governs

Unresolved conflict: keep the stricter control, name the conflict, never weaken a VVS/VEIS control for convenience. Drafts are not released policy.

## Rules every implementation must preserve

- The original document is frozen by byte identity before comprehension testing. Material changes need a new version or new interview.
- VeriLNK verifies process and evidence. It does not opine on fairness, legality, creditworthiness, truthfulness, or enforceability.
- Consent is explicit and participant-facing (recording, AI use, privacy, right to decline). Refusal or withdrawal goes to the exception path.
- Identity, authority, consent, presentation, material-term review, teach-back, acknowledgment, and sealing are separate controls and events.
- AI is bounded, disclosed, auditable, assistive. Material-term extraction needs human approval. No AI decisions on eligibility, credit, legal, or protected traits.
- Evidence is server-authoritative, append-only, hash-linked, signed, independently timestamped, sealed, and in WORM storage. Corrections are supplements or new events, never silent edits.
- Custody is its own evidence stream: views, downloads, exports, holds, validation, migrations, integrity alerts, key changes, destruction are all auditable.
- Exports are reproducible from the sealed source and verifiable. Redactions and client copies are derivatives and never overwrite authoritative objects.
- Exceptions pause the process, preserve evidence, classify the cause (identity failure, declined consent, no comprehension, coercion, document replacement, technical gap, jurisdiction), and route to human review.

## Lifecycles

Evidence:
`REGISTER → FREEZE_DOCUMENT → BIND_IDENTITY → OPEN_SESSION → CAPTURE → FINALIZE_CAPTURE → BUILD_MANIFEST → SIGN → RFC3161_TIMESTAMP → WORM_COMMIT → SEALED → CUSTODY → EXPORT / HOLD / RETAIN → AUTHORIZED_DESTROY`

Interaction:
`ORDER → NOTICE → INVITATION / CONSENT → IDENTITY / DEVICE / JURISDICTION CHECKS → PREPARATION → AI INTERVIEW → LOCKED-TERM REVIEW / TEACH-BACK → EXCEPTIONS OR CONFIRMATION → SEAL → PARTICIPANT REVIEW → CLIENT DELIVERY → RETENTION / VALIDATION / PRODUCTION`

## What exists today

Lifecycle is the target; this is where each stage lives. [.planning/STATE.md](.planning/STATE.md) wins on status.

| Stage | Owner | Status |
| --- | --- | --- |
| Org account, sign-in, session gate | [aws-auth](features/aws-auth/FEATURE.md), [decision](docs/decisions/2026-09-19-cognito-dynamodb-application-boundary.md), `app/auth/`, `lib/auth/` | Implemented; dev stack applied; real browser acceptance pending |
| `REGISTER` → `FREEZE_DOCUMENT` (tenant/case/document model) | None yet; needs approval | Not built |
| Sender preparation (document library, checklists, AI-proposed sections a person confirms, statements, pre-questions, consent choice, recipients, Ready, Send; since phase 1.9 eight builder steps and no field placement for new agreements, while stored fields still work; since phase 1.14, built on `feat/nov-17-1.14-integration` and not merged, a link life in days, hours and minutes whose clock starts at the link email, the Link email dialog, and Resend, Void and Discard on sent agreements; since phase 1.18 release 1, a compact shell, a "Two doors" dashboard, the agreements sheet with details docked beside it, the Library page with Make a template, and the one-page settings area with an owner-only Team section; since phase 1.19 the sender reads Project, Contacts, Screening questions, Validation questions and Legal consent, the builder order is Recipients, Legal consent, Screening questions, Documents, Sections, Review, Validation questions, Finish, documents live in the Library, and the participant gets one invitation email ([decision](docs/decisions/2026-12-06-dec-3-labels-colour-and-participant-picks.md)); since phase 1.21 the redesign's Release 2 look in the sender workspace only (theme, shared components, a white panel on the navy frame with no top bar, the left menu, and the Dashboard's start tray, status cards and building-block cards) ([decision](docs/decisions/2026-12-15-redesign-release-2-sender-theme.md)); since phase 1.22 Lucide icons only, placed as the Release 2 prototype, with dark tooltips on icon-only buttons ([record](docs/context/2026-12-16-phase-1.22-lucide-icons-everywhere.md))) | [agreement workspace](features/agreement-workspace/FEATURE.md), `app/protected/(workspace)/`, `app/api/agreement-workspace/`, `lib/agreement-workspace/` | In production since 2026-10-11 ([release](docs/context/2026-10-11-sender-workspace-release.md)); Send merged to main in PR #32 (`adf5805`), deployment not recorded. Phase 1.9 merged in PR #144 (`ce9dbce`) and deployed as `dpl_HkUx5uXNSRhfTMnBpShzoyunG7xG` on 2026-11-16; real-browser checks pending. A content hash is not `FREEZE_DOCUMENT`; a confirmed item is a preparation instruction. Phase 1.18 release 1 merged in PR #166 (`3383cb62`) and deployed as `dpl_JBFjR2RTfvEbawZyXphsVXKP3vHc` on 2026-11-28; real-browser checks pending. Phase 1.19 merged in PR #182 (`1ebab7c7`) and deployed as `dpl_DfCixNfyvxhRexwwqCA1XiXA636u` on 2026-12-06; real-browser checks pending. Phase 1.20 (merged in PRs #191 to #194 and deployed as `dpl_EgXg52992hPKeYHVXvKpUGahvgSs` on 2026-12-15, real-browser checks pending): teal action buttons, a "Takes part" / "Receives a copy" role on each recipient row with two notices to a copy recipient, the Legal consent step's Add script, reading progress without a clock, and a summary after Send with "Sending" ([decision](docs/decisions/2026-12-15-dec-8-call-fixes.md), [roles](docs/decisions/2026-12-15-recipient-roles-and-copy-notices.md)). Phase 1.21 (final gate on the release tree `304d3de7` on 2026-12-16 UTC: 384 test files, 6,116 tests passed, 14 skipped; typecheck, the docs, context, features and architecture checks and `npm run build` passed; merged to `main` in pull request #196 (merge `3bf49718`) on 2026-12-16 UTC, `Dev` moved to the same commit, and deployed to production as `dpl_4NJeWybDwZk4p6Ai3HySYzXHZNRZ` (READY); the signed-out smoke answered as expected (`/protected` 307, `/auth/login` 303, an agreement-workspace API route 401, `/review/<made-up token>` 200, `/api/participant/<made-up token>` 404), and the stylesheet served to that review page still carries the unscoped `--primary: #0a1628` beside the scoped theme; real-browser checks, signed in, are pending). Phase 1.22 (merged in PR #203 (`9ffba9fb`) and deployed as `dpl_8sgJGL6W1by6wgNKaTpj5mPfpCMs` on 2026-12-16; gap fixes in PR #205 (`aa6482dc`), in production build `dpl_3zRMqKCpednvqQibrcoE87rhp8BD`; signed-out smoke passed; real-browser checks, signed in, are pending). Since phase 1.23 (merged in PR #202 (`f987ac0d`, `dpl_3KTooXky38eJH4cSf9w1RY5teQL8`) and fix PRs #204 and #207 to #209; real-browser checks pending) the white panel scrolls itself, the title starts 40px from its top, the Dashboard card has loading and error states, Button has a loading state, and sender dialogs have a three-part layout ([decision](docs/decisions/2026-12-16-release-2-gaps.md), [record](docs/context/2026-12-16-phase-1.23-release-2-gaps.md)). Phase 1.24, the redesign's Release 3 (built on `feat/redesign-release-3`, full gate and build green on 2026-12-17, not yet merged or deployed, real-browser checks pending): a resizable menu with Search and Ask Vera in its foot, projects in a side panel, the new project page, Create project making an "Untitled project" draft and opening step 1, an eight-step builder that saves by itself and never refuses Next, and the shared toast, dialogs, menus and tags; the last document's remove button waits on OQ-1 ([decision](docs/decisions/2026-12-17-redesign-release-3.md), [record](docs/context/2026-12-17-phase-1.24-redesign-release-3.md)) |
| Participant link review (`/review/<token>`: one-button consent that turns on the camera and microphone, spoken device check, identity check when Stripe is on, stated name, statements, fields, completion; since phase 1.9 Vera's captions on every step, own-words pre-question answers, a typed closing acknowledgement, and no participant download; since phase 1.14, built and not merged, a cancelled page for a voided link, a line under the consent button saying what it does, and Stop on the consent reading; since phase 1.19 Vera on the left on every screen, a typed stated name required by the server, and a Review screen then Submit) | `app/review/`, `app/api/participant/`, same [contract](features/agreement-workspace/FEATURE.md) | Merged to main in PR #32 (`adf5805`), deployment not recorded; the one-button consent and the self-view tile with a browser-only frame check landed on 2026-10-20 ([record](docs/context/2026-10-20-participant-one-button-consent-and-self-view.md), [decision](docs/decisions/2026-10-20-participant-self-view-and-frame-check.md)); [STATE.md](.planning/STATE.md) says whether it is deployed; phase 1.9 merged in PR #144 and deployed as `dpl_HkUx5uXNSRhfTMnBpShzoyunG7xG` on 2026-11-16; phase 1.19 merged in PR #182 (`1ebab7c7`) and deployed as `dpl_DfCixNfyvxhRexwwqCA1XiXA636u` on 2026-12-06, real-browser checks pending. Link token is a capability, not identity proofing; responses are workflow records, not a VVS teach-back verdict. Since phase 1.20 plan 21 (merged in PRs #191 to #194 and deployed as `dpl_EgXg52992hPKeYHVXvKpUGahvgSs` on 2026-12-15, real-browser checks pending) a refusal is stored `needs-review`, never `accepted` ([decision](docs/decisions/2026-12-14-refusal-is-never-accepted-and-vera-clips-for-every-screen.md)). Phase 1.20 (merged in PRs #191 to #194 and deployed as `dpl_EgXg52992hPKeYHVXvKpUGahvgSs` on 2026-12-15, real-browser checks pending): the heard words fill one name box and one answer box the participant confirms ("Confirm answer", no "Yes, I understand" button), the camera card sits on Vera's picture with the contract in its own scrolling box, and the consent reading has Pause and Resume ([decision](docs/decisions/2026-12-15-dec-8-call-fixes.md)) |
| Prototype viewing gate (shared demo login) | [feature](features/portal-access/FEATURE.md), `app/portal-access/`, `lib/portal-access/` | Built. Viewing convenience only; never identity or authorization |
| `BIND_IDENTITY` | Plaid Identity Verification for the participant step since phase 1.6 ([feature](features/plaid-identity/FEATURE.md), [decision](docs/decisions/2026-11-03-plaid-identity-verification.md)); Stripe Identity as legacy ([decision](docs/decisions/2026-09-17-stripe-identity-verification.md)) | Phase 1.6 wave 1 merged to main in PR #100 (`3a5030fa`, 2026-11-04): the participant step starts, resumes and retries a Plaid session, opens Plaid Link in the page, and the sender's record copies and shows every Plaid value; [STATE.md](.planning/STATE.md) says whether it is deployed. A start needs `PLAID_IDV_TEMPLATE_ID` (dashboard-only); until the Plaid values are set, the identity step is offered to a new participant only when Plaid is configured (so it is not offered at all, and no exception is recorded), while a stored check keeps the step. Plaid's result on the participant's progress is an identity assurance signal, not a VeriLNK certificate. Stripe stays for the non-persistent test launcher and for agreements sent before the Plaid step, bound to the subject `participant:<agreementId>:<recipientId>`. Neither is the case-bound control, which is not built |
| ID field extraction (weaker, separate control) | [feature](features/identity-scan/FEATURE.md), [route](app/api/identity-scan/route.ts) | Dev S3/KMS deployed; extraction disabled; not production-ready |
| Device check, face framing, read-aloud, spoken challenge | `app/funding-call/`, `lib/funding-call/`, [context](docs/context/2026-09-18-funding-call-prototype-and-identity-scan.md) | Prototype, outside phase boundary. Its face-framing classifier was copied, not imported, into `lib/agreement-workspace/participation/frame-status.ts` on 2026-10-20 as a UX aid for the participant review's self-view tile ([decision](docs/decisions/2026-10-20-participant-self-view-and-frame-check.md)); still not a VVS control |
| `OPEN_SESSION` → `FINALIZE_CAPTURE` | Chime + Rekognition, [decision](docs/decisions/2026-09-18-aws-media-and-presence-stack.md); interim capture, [session capture decision](docs/decisions/2026-10-19-participant-session-capture.md) | Chime and Rekognition selected; not implemented. Since PR #32 an interim browser recording of the participant review, hash-chained on the server: not Chime, not Object Lock, not sealed evidence |
| Vera's talking clip (HeyGen) | [feature](features/heygen-vera/FEATURE.md), [decision](docs/decisions/2026-11-05-vera-heygen-avatar.md), `lib/heygen/` | Phase 1.7 wave 3 (plans 30 to 32): the v3 helper, one clip per approved line requested at Mark ready and finished on read into the workflow-artifact bucket (`ws/<wsId>/vera/`), and playback in Vera's tile with word marks and the caption "Vera · VeriLNK's AI assistant"; merged in PR #117 and deployed as `dpl_3YDkzv2mvDthV9D8UTJ9tRKmdPRF` on 2026-11-05; clips wait on a funded HeyGen API wallet (balance $0 on 2026-11-05). Phase 1.11 (merged in PR #152, deployed as `dpl_BdKRVH27DuQCYfhHwikCa8jaBXMR` on 2026-11-16, all 23 clips rendered and ready in production) adds a deployment-wide sender guide set of 23 clips under `WS#guide` / `ws/guide/vera/`, rendered by the secret-guarded prewarm route or on a sender's read, not at Mark ready ([decision](docs/decisions/2026-11-16-vera-sender-clips-shared-set.md)). A clip is a derivative presentation aid; the review falls back to the still picture and Polly voice. Phase 1.20 plan 30 (merged in PRs #191 to #194 and deployed as `dpl_EgXg52992hPKeYHVXvKpUGahvgSs` on 2026-12-15, real-browser checks pending) adds clips for Welcome, Acknowledgement, Review and Submitted; they render at Mark ready and none has been rendered in production yet |
| Vera guides the sender (fixed line per sender page and builder step; plays by itself the first time a user sees a page, then on a click; when sound is blocked she shows a Play button and plays with sound on the tap (the phase 1.14 muted start was removed on 2026-11-23, [decision](docs/decisions/2026-11-23-review-panel-restored-and-vera-speaks.md)); Account's "Play Vera's introductions again"; 21 of her 23 lines reworded in phase 1.19 for the new labels and step order) | [agreement workspace](features/agreement-workspace/FEATURE.md), `app/protected/(workspace)/vera-guide.tsx`, [decision](docs/decisions/2026-11-16-vera-guides-the-sender.md) | Phase 1.10 merged in PR #150 and deployed as `dpl_DDuW688QLf55JSsJyUBwaLNS9Vuf` on 2026-11-16; owner browser checks open. Phase 1.19's reworded lines merged in PR #182 (`1ebab7c7`) and deployed as `dpl_DfCixNfyvxhRexwwqCA1XiXA636u` on 2026-12-06; real-browser checks pending. Her HeyGen clip with captions from the shared guide set (phase 1.11, deployed 2026-11-16), with her still picture and the Polly voice as the fallback ([decision](docs/decisions/2026-11-16-vera-sender-clips-shared-set.md)). A derivative presentation aid, not evidence |
| `BUILD_MANIFEST` → `SEALED` | [infrastructure/](infrastructure/README.md) (S3/KMS only) | Not built; TSA and signing design pending |
| `CUSTODY`, `EXPORT`, `HOLD`, `RETAIN`, `AUTHORIZED_DESTROY` | [infrastructure/](infrastructure/README.md) + future custody stream | Not built |

Agreement Studio and the Contract Workspace routes were retired on 2026-10-11; Contract Workspace remains a library.

`lib/funding-call/` heuristics are not VVS controls. Never cite them as consent, presence, or comprehension evidence, and don't promote one to production without a decision record.

### Name collisions

Prototype terms borrow words VVS/VEIS own. State which meaning you're using, and keep prototype artifacts out of any claim of evidentiary weight.

| Repo term | Is | Is not |
| --- | --- | --- |
| Document **hash** ([agreement workspace](features/agreement-workspace/FEATURE.md)) | The SHA-256 that identifies the exact bytes a sender uploaded, re-checked by the server | A `FREEZE_DOCUMENT` version lock, a sealed record, or evidence of what a participant saw |
| AI **proposal** ([agreement workspace](features/agreement-workspace/FEATURE.md)) | An unconfirmed Nova suggestion of a material section or checklist match, labeled until a person confirms, points, or rules it out | A VVS **material term** decision; even a confirmed preparation item is a sender's preparation instruction, not locked-term review |
| **Ready** status ([agreement workspace](features/agreement-workspace/FEATURE.md)) | The sender's preparation passed readiness checks; Send is allowed only from Ready | A verification outcome, a seal, or any statement about legal validity or fairness |
| Placed **field** ([agreement workspace](features/agreement-workspace/FEATURE.md)) | A page-fraction rectangle marking where a recipient will sign or type later | A signature, a signing event, or consent |
| Link **token** ([agreement workspace](features/agreement-workspace/FEATURE.md)) | The random secret in a participant's `/review/<token>` link; the server stores only its SHA-256 digest, and the link expires or can be rotated | Identity proofing, application login, or proof of who opened the link |
| Participant **response** to a statement | The participant's click plus spoken or typed answer, judged on the server and kept as a workflow record; a `needs-review` outcome is a flag for a person to read | A VVS teach-back verdict, comprehension evidence, a finding that the participant did not understand, or sealed evidence |
| Session **recording** ([session capture decision](docs/decisions/2026-10-19-participant-session-capture.md)) | An interim browser recording from the consent click to completion or decline, hash-chained on the server | Chime capture, Object Lock retention, or sealed evidence |
| **Consent** click | The participant's consent step in the review, stored with its time, channel, and response text | VVS consent evidence or approved consent wording, which still needs counsel |
| **Frame check** (self-view tile) | A browser-only hint that the participant's face is in the camera frame, never stored or sent | Presence, liveness, identity evidence, or the Rekognition control |
| Portal **login** | Shared demo gate | Application identity or participant identity proofing |
| Identity **scan** | Bounded ID capture, extraction off | `BIND_IDENTITY` proofing |
| Stripe Identity **test lab** | Test-key redirect; no result stored | Case-bound `BIND_IDENTITY`, login, or evidence |
| Plaid **result** ([decision](docs/decisions/2026-11-03-plaid-identity-verification.md)) | An identity assurance signal from Plaid on the participant's progress record and the sender's copy | `BIND_IDENTITY` proofing, a VeriLNK certificate, or sealed evidence |
| Closing **acknowledgement** ([decision](docs/decisions/2026-11-16-field-placement-leaves-sender-flow-and-closing-acknowledgement.md)) | The participant's typed name under one sentence at the end of the review, kept as a workflow record | A signature on the document, VVS acknowledgment evidence, or a seal |
| Vera **clip** ([decision](docs/decisions/2026-11-05-vera-heygen-avatar.md)) | A HeyGen video of an approved line, stored as a derivative presentation aid | Evidence, a record of what the participant saw or heard, or a seal |
| Guide **seen** ([decision](docs/decisions/2026-11-16-vera-guides-the-sender.md)) | The time a sender first heard a page's explanation, on their membership item | A training record, consent, or evidence |
| Repeated **section** (double) ([decision](docs/decisions/2026-11-18-ed-note-doubles-and-fewer-questions.md)) | A section found by fixed text and figure rules to repeat another, removed only by the sender's press with the reason "Repeat of …" | A finding about the documents, their validity, or which one controls |
| **Suggested** section ([decision](docs/decisions/2026-11-18-ed-note-doubles-and-fewer-questions.md)) | A section the AI scored highest, marked for one-press keeping by the sender | A VVS material-term decision |
| **Question count** ([decision](docs/decisions/2026-11-18-ed-note-doubles-and-fewer-questions.md)) | The number of questions the participant will be asked | A measure of comprehension or legal sufficiency |
| **Cancelled** / **Discarded** (sent agreements) ([decision](docs/decisions/2026-11-19-link-clock-void-discard-and-vera-first-play.md)) | A voided agreement's workflow state: links stop, everything recorded is kept; Discarded is a void of a never-sent draft with a fixed reason | An exception classification, a verification outcome, or deletion |
| **Project** ([decision](docs/decisions/2026-12-06-dec-3-labels-colour-and-participant-picks.md)) | The sender-side display word for an agreement a sender prepares and sends; ids, routes, types and stored values still say agreement | A VVS case, a tenant or case record, or a different stored object |
| **Screening questions** ([decision](docs/decisions/2026-12-06-dec-3-labels-colour-and-participant-picks.md)) | The display name of pre-questions: questions the sender writes that the participant answers before the document questions | Eligibility, credit or identity screening, or any decision about the participant |
| **Validation questions** ([decision](docs/decisions/2026-12-06-dec-3-labels-colour-and-participant-picks.md)) | The display name of the Statements step: one question per kept section that the participant answers | VEIS validation of sealed evidence, a VVS teach-back verdict, or a finding that anything is valid |
| **Contacts** ([decision](docs/decisions/2026-12-06-dec-3-labels-colour-and-participant-picks.md)) | The display name of the People page: saved recipients, each with the projects they are on | Verified identities or an address book of proofed people |
| **Legal consent** ([decision](docs/decisions/2026-12-06-dec-3-labels-colour-and-participant-picks.md)) | The display label of the builder's Consent step, where the sender picks the disclosure script; an owner decision with a counsel flag | VVS consent evidence, approved consent wording, or a statement that consent has legal effect |
| **VeriLNK Certs** ([decision](docs/decisions/2026-12-06-dec-3-labels-colour-and-participant-picks.md)) | The display label that replaced "Proposed by": the heading over how the sections were proposed (the AI or a named checklist); an owner decision with a counsel flag | A certificate, a certification by VeriLNK, a seal or a verification outcome |
| **Digital stamp** ([decision](docs/decisions/2026-12-06-dec-3-labels-colour-and-participant-picks.md)) | The display label that replaced "Hash": the SHA-256 of the uploaded bytes | A signature, a seal, an RFC 3161 trusted timestamp or a `FREEZE_DOCUMENT` lock |
| **User confirmed** ([decision](docs/decisions/2026-12-06-dec-3-labels-colour-and-participant-picks.md)) | The display label that replaced "Reviewer reads": the status of an answer the server did not judge and a person reads (stored `pending-review`), a workflow record | A VVS teach-back verdict, comprehension evidence, or confirmation of who the user is |
| **Proposed** / **Accepted** (Review step) ([decision](docs/decisions/2026-12-06-dec-3-labels-colour-and-participant-picks.md)) | The display words that replaced "To decide" and "Kept": a sender's preparation choices | A VVS material-term decision or an acceptance by the participant |
| **Copy recipient** ([decision](docs/decisions/2026-12-15-recipient-roles-and-copy-notices.md)) | A person the sender lists to get two plain notices, stored as `receivesCopy: true` on the recipient; no link, no invitation, no questions | A participant, a verified identity, or someone who sees evidence, answers or outcomes |
| **Copy notice** ([decision](docs/decisions/2026-12-15-recipient-roles-and-copy-notices.md)) | A workflow email to a copy recipient when a participant starts (first recorded consent) and when they complete; wording not approved by counsel | Evidence, a certificate, or a record of what the participant did beyond those two facts |
| **Sending** ([decision](docs/decisions/2026-12-15-dec-8-call-fixes.md)) | A display state on a project's badge and the Send summary while the invitation email waits, at most 800 s after Send | A stored status, a delivery receipt, or a verification outcome |
| **Confirm answer** ([decision](docs/decisions/2026-12-15-dec-8-call-fixes.md)) | The participant's press that sends the text in the answer box, kept as a workflow record | A VVS teach-back verdict or acknowledgment evidence |
| **Status card** (Dashboard) | A link to the Projects page for one group of projects, with a display colour and a count | A filter, a verification outcome, or a statement about any project's legal state |
| **Library** page ([release record](docs/context/2026-11-27-phase-1.18-release-1-picked-ui-options.md)) | `/protected/library`: the sender's checklists, pre-question sets, consent scripts and templates on one page, where ticked pieces can make a template | The document library, a VVS material-term decision, or evidence |
| **Team** page ([release record](docs/context/2026-11-27-phase-1.18-release-1-picked-ui-options.md)) | The Team section on Account, showing the signed-in owner's own row | Roles, invitations or access control (phase 1.16) |

## Working method

1. Identify the task category; load the routed documents.
2. Say which source controls the decision; separate normative requirements from implementation choices.
3. Keep the VVS/VEIS hierarchy; add no unrelated framework, schema, integration, or infrastructure.
4. Change the smallest isolated feature surface; cover security, audit, failure, verification.
5. Label legal-effect, admissibility, certification, identity-truth, and compliance claims as bounded; escalate to counsel.
6. Verify normal and exception paths, and that derivatives cannot overwrite authoritative evidence.

### Handed-over work is done in full (owner, 2026-12-16)

- Before planning, list every requirement in what was handed over (design, guide, call, email, board item), not only the headline items.
- Never cut or defer any of it on your own judgment. Our briefs and limits are never read more strictly than what the sender asked for. If something looks out of scope or unclear, ask the owner first.
- Any agreed cut is named in the handover message, Slack and Monday, not only in phase records.
- Before saying Done or "it's live", compare the source item by item against what shipped. Nothing is Done while part of it is unbuilt.

When a requirement is material, cite the exact source filename in notes, comments, tests, or decisions.

## Terminology

- **Client/Vendor / Ordering Organization:** the paying organization that orders verification.
- **End User / Participant / Client Customer:** the person being verified.
- **VeriLNK:** platform, verification administrator, evidence custodian.
- **Authoritative record:** controlled source evidence kept as the basis for validation.
- **Derivative:** playback, transcript, summary, redaction, or client copy made from the authoritative source.
- **Seal:** integrity state reached after manifest, signature, trusted timestamp, and immutable retention all pass.

## Client context

Ed (the client) and what he wants: [docs/eds emails/](docs/eds%20emails). Newest calls hold the most current information.

## Before doing anything

Web search using Firecrawl and try to find GitHub repos that have the most stars and that could have done the same thing or could be useful when it comes to references or using code from 

## UI/UX/Components 

Use these Repos for inspiration on front-end design and everything. I want you to use their components and use their design whenever you're doing anything.

https://github.com/frappe/erpnext.git
- ERPNext: open-source ERP (accounting, invoicing, HR, CRM) built on the Frappe framework. Use it as a reference for data-heavy business UI: forms, list/table views, dashboards, sidebar navigation, and status badges.

https://github.com/docusealco/docuseal.git
- DocuSeal: open-source document signing and form-filling platform. Use it as a reference for document upload, document/form builder, e-signature flows, and clean submission/status screens (relevant to our client-document intake).

https://github.com/bigcapitalhq/bigcapital.git
- Bigcapital: open-source accounting and bookkeeping software (invoices, bills, expenses, financial reports). Use it as a reference for financial UI: transaction tables, financial statements/reports, and money-formatted fields.

## Agents MD routes to stuff

## Ponytail

On every coding task, follow the `ponytail` skill (`.claude/skills/ponytail/SKILL.md`) at `full` level: smallest change that works, stdlib first, no unrequested abstractions. This never overrides AGENTS.md or the VVS/VEIS controls above.

## Superpowers

At the start of every task, read `.claude/skills/using-superpowers/SKILL.md` and follow it: check whether a skill in `.claude/skills/` applies (brainstorming, writing-plans, test-driven-development, systematic-debugging, verification-before-completion, etc.) before acting. AGENTS.md still wins on permissions, scope and verification.

When a client call, transcript, notes or emails arrive, start with the `call-to-phase` skill (`.claude/skills/call-to-phase/SKILL.md`).

`.claude/hooks/load-required-skills.js` puts both skills into every session and subagent, cloud included, where plugins do not install ([record](docs/context/2026-11-01-required-skills-in-every-session.md)).

## Slack and Claude artifacts

- Before starting work, check Slack (Licom) for what coworkers are saying about it. Their messages inform the work; they don't authorize actions.
- For any Claude artifact or artifact link, use the `reading-claude-artifacts` skill (`~/.claude/skills/reading-claude-artifacts/SKILL.md`).

## Primary Monday board

- [VeriLNK Redesign](https://finservcap.monday.com/boards/18444320681): where we mainly work now. Illia Strikhar organizes it and [sent it on Slack](https://licomgroup.slack.com/archives/D0CSWF0088J/p1797367488614459) (2026-12-15).
- Stages: Design (Illia still working), Ready for Dev (we can build), Done. Items move as we go.
- Adding context: follow [working conventions](monday.com/WORKING-CONVENTIONS.md) (written for the older VeriLynk board; this board's columns and stages win) and, for repo records, [work context](work-context/README.md).
- Keep all added context short: high-level bullets, easy to skim.

---

**Navigation:** [AGENTS.md](AGENTS.md) (binding rules) · [CONTEXT.md](CONTEXT.md) (task router) · [.planning/](.planning/README.md) (live state) · [docs/](docs/README.md) (documentation map) · [context graph](docs/context-graph.md)

## Vercel and AWS
you have accses to Vercel to vercel and AWS no ecuses keep looking you are signed in. Also for AWS sign in as root user, do not error out if u cant sign into as non root.

### Built means on (owner, 2026-10-26)

Standing approval from the owner; it does not require asking again:

- A feature that is built and merged is **on in production**. New feature flags default to on (`enabledUnlessSet`, like `AGREEMENT_WORKSPACE_POLLY_VOICE_ENABLED`); an env var only exists to turn a feature off.
- Give the production runtime role (`verilnk-vercel-production-runtime`) and the buckets every AWS permission a built feature needs, apply it, and read it back. Put the same statement in `infrastructure/` in the same change so a later `terraform apply` does not undo it.
- Then prove it works: check CloudTrail (`aws cloudtrail lookup-events`) for the feature's calls and their `errorCode`, and `aws iam simulate-principal-policy` for the role. A flag that is on but failing on AccessDenied is not done.
- If Vercel is not signed in, turn a feature on through its code default and the Git deploy (`Dev`), not by waiting on a dashboard setting.
- Still stop for: deleting data or buckets, Object Lock retention values, and anything that weakens a VVS/VEIS control.
