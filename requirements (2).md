# Requirements Document — SANAD Crash SOS (Hackathon MVP)

**Final revised specification | 19 December 2026 | Four-hour build | Target submission 15:00 MYT**

## Introduction

SANAD is a community-led crisis response platform. This hackathon build adds **Crash SOS**, an extension of Safety Journey: "When your phone goes silent, your community checks on you." The wider SANAD product retains its multi-hazard and humanitarian scope. Crash SOS is the new feature being prioritised for today's build.

The authoritative codebase is [NEOHXY/sanad](https://github.com/NEOHXY/sanad). Review the current branch before implementing the spec. Existing features must be preserved. This document specifies the agreed target and does not certify current implementation status.

A driver starts a monitored trip while online. The phone sends heartbeats to an independent server. If the phone reports a possible impact, or goes silent after abnormal motion, a server-side worker raises a welfare-check alert to a trusted contact (family or jemaah). The contact can escalate to a community coordinator (mosque volunteer team or NGO). A human always decides further action.

This is a prototype using synthetic data only. It is NOT crash detection, does not contact emergency services, and makes no reliability claim. All thresholds are unvalidated demo assumptions.

## Product integration and scope

| Area | Today's scope |
|---|---|
| Rakyat portal | Preserve the existing help board, manual SOS, safety updates, medical profile and existing crisis flows. Add the monitored driving journey and Crash SOS prompt. |
| Crisis types | Preserve existing fire, flood, landslide, medical, missing-person and other supported help categories. Each can use the existing manual report or emergency flow. R1 and R2 apply only to monitored driving journeys. |
| Organisation and community | Preserve existing coordinator, signed bulletin and supply workflows. Add Contact Inbox, case referral, volunteer assignment and Coordinator View for Crash SOS. |
| Communication | Preserve the repository's existing QR and SMS workflows. The new MVP uses the shared server and test inbox. New SOS-specific QR import, Nearby relay, LoRa and satellite are deferred. |
| Long-term plan | SANAD 2.1 remains the product roadmap, including wider donation, medical and insurance assistance, social aid, volunteer matching, resource management, all nine design inspirations and arrival-time monitoring. No additional implementation of those modules is required today. |

### End-to-end workflow

```mermaid
flowchart TD
    A["Rakyat"] --> B["Existing manual crisis report"]
    A --> C["Crash SOS driving journey"]
    B --> D["Existing SANAD help workflow"]
    C --> E["Shared API and SQLite"]
    E --> F["Independent worker"]
    F --> G["R1 and R2 evaluation"]
    G --> H["One alert episode"]
    H --> I["Immediate bilingual template"]
    H --> J["Asynchronous Nebius text"]
    I --> K["Trusted Contact Inbox"]
    J --> K
    K --> L["Community Coordinator"]
    L --> M["Acknowledge, assign, resolve"]
    M --> E
```

The existing manual crisis workflow remains available independently. Only enabled, online-started journeys are monitored by the new backend. When disconnected, the server sees only previously received evidence and location. If no abnormal evidence reached the server, today's R1/R2 engine cannot infer a crash from silence alone.

## Glossary

- **Driver**: user who starts a monitored trip in the app (Flutter) or web simulator.
- **Trusted Contact**: one opted-in person who receives alerts in the Contact Inbox.
- **Coordinator**: authorised community responder (mosque volunteer team / NGO) in the Coordinator View.
- **Heartbeat**: periodic status report from the driver client.
- **Impact Event**: immediate upload when the client detects a peak acceleration above threshold.
- **Alert Episode**: one alert record per trip incident, with reasons, status history and delivery attempts.
- **Worker**: server process that evaluates active trips on a fixed interval, independent of any client.
- **Demo Clock**: server clock that can be advanced manually for demonstrations.

## Configuration (all values configurable, defaults below)

| Key | Default |
|---|---|
| HEARTBEAT_INTERVAL_S | 5 |
| WORKER_INTERVAL_S | 10 |
| IMPACT_G_THRESHOLD | 4.0 |
| IMPACT_MIN_SPEED_KMH | 20 |
| CANCEL_WINDOW_S | 30 |
| R2_SPEED_KMH | 40 |
| R2_SILENCE_S | 60 |
| PRE_EVENT_WINDOW_S | 15 |
| NOTIFY_AI_TIMEOUT_S | 5 |
| CONTACT_ACK_TIMEOUT_S | 300 |

## Requirements

### Requirement 1: Start a monitored trip

**User Story:** As a driver, I want to start a monitored trip with a trusted contact, so that someone is notified if my phone goes silent after something abnormal.

#### Acceptance Criteria

1. WHEN the driver submits a trip THE SYSTEM SHALL persist the journey and return a monitoring receipt containing the trip ID.
1a. THE driver SHALL set a default trusted contact and an optional backup contact once in their profile. Starting a trip from Home SHALL use the defaults in one tap; the driver MAY change them per trip. IF the default contact has not acknowledged an alert within CONTACT_ACK_TIMEOUT_S THEN THE SYSTEM SHALL also notify the backup contact.
2. THE arrival deadline and grace period SHALL be optional fields. THE SYSTEM SHALL store them but SHALL NOT evaluate arrival timeouts in this MVP (roadmap).
3. WHEN the client receives the receipt THE CLIENT SHALL display "Monitoring active".
4. IF the client receives no receipt THEN THE CLIENT SHALL display "Local only — not monitored" with a retry option, and SHALL NOT claim server protection.
5. THE CLIENT SHALL keep a manual SOS button available in every trip state.
6. THE CLIENT SHALL offer voice input as an optional alternative: during the impact prompt the driver may say "I'm safe / Saya selamat" or "Help / Tolong", and for manual SOS the driver may describe the emergency by voice. Recognised text SHALL be shown for confirmation before an SOS description is sent. Buttons SHALL always remain available; voice SHALL never be the only path.

### Requirement 2: Heartbeats

**User Story:** As the server, I want regular heartbeats, so that I know the last trustworthy state of the driver.

#### Acceptance Criteria

1. WHILE a trip is active THE CLIENT SHALL send a heartbeat every HEARTBEAT_INTERVAL_S containing trip ID, sequence number, capture time, latitude, longitude, accuracy (m), speed (km/h), heading, peak acceleration (g), battery (%), signal quality and an optional scripted `abrupt_slowdown` flag.
2. WHEN a heartbeat is received THE SYSTEM SHALL record the server receipt time.
3. IF a reading is unavailable THEN THE SYSTEM SHALL store it as null and SHALL NOT substitute a value.
4. IF a heartbeat's sequence number is lower than or equal to the latest stored for the trip THEN THE SYSTEM SHALL store it for audit but SHALL NOT use it to update live state.
5. THE SYSTEM SHALL expose the last received location with its accuracy, capture time and age in seconds.

### Requirement 3: Possible impact prompt (client)

**User Story:** As a driver, I want a chance to cancel a false alarm, so that my contact is not worried unnecessarily.

#### Acceptance Criteria

1. WHEN peak acceleration exceeds IMPACT_G_THRESHOLD AND the last speed exceeds IMPACT_MIN_SPEED_KMH THE CLIENT SHALL immediately upload an Impact Event and show a CANCEL_WINDOW_S visual and audible prompt with "I'm safe" and "Get help now".
2. WHEN the driver taps "I'm safe" THE CLIENT SHALL send a cancellation immediately and display "Cancellation pending" until the server acknowledges it.
3. WHEN the driver taps "Get help now" AND the server receives the request THE SYSTEM SHALL create a high-priority Alert Episode immediately. IF the request cannot reach the server THEN THE CLIENT SHALL show that it is not delivered and preserve the existing manual SOS options.
4. THE manual SOS SHALL bypass the countdown. THE CLIENT SHALL preserve existing manual SOS entry points for all supported emergencies. The demo must not call actual emergency services.

### Requirement 4: Independent worker

**User Story:** As a judge, I want to see alerts generated after the driver app is closed, so that I can verify monitoring does not depend on the phone.

#### Acceptance Criteria

1. THE Worker SHALL evaluate every active trip every WORKER_INTERVAL_S using server receipt times.
2. THE Worker SHALL continue running when no driver client is connected.
3. THE SYSTEM SHALL provide a Demo Clock endpoint to advance time, clearly labelled "Simulated time" in all views.

### Requirement 5: Rule R1 — possible impact

#### Acceptance Criteria

1. WHEN an Impact Event has been received AND no matching cancellation has been received within CANCEL_WINDOW_S of its receipt THE Worker SHALL create a high-priority Alert Episode with reason "R1: possible impact, no cancellation received".
2. IF a cancellation is received within CANCEL_WINDOW_S THEN THE SYSTEM SHALL NOT notify the contact.
3. WHEN a cancellation is received THE SYSTEM SHALL mark all abnormal-motion evidence (impact readings and `abrupt_slowdown` flags) captured at or before the cancellation as resolved, so that R2 SHALL NOT later fire on the same event. New abnormal evidence after the cancellation is evaluated normally.
4. THE alert text SHALL state that the driver may have lost connectivity and that a crash has not been confirmed.

### Requirement 6: Rule R2 — abnormal motion then silence

#### Acceptance Criteria

1. THE SYSTEM SHALL compute the pre-event speed as the highest valid speed in the heartbeats received within PRE_EVENT_WINDOW_S before the first abnormal reading, so that a speed that has already dropped after the slowdown does not disable R2.
2. WHEN the pre-event speed is above R2_SPEED_KMH AND unresolved abnormal evidence exists (peak acceleration above IMPACT_G_THRESHOLD OR `abrupt_slowdown` is true) AND no fresh heartbeat has been received for R2_SILENCE_S THE Worker SHALL create a high-priority Alert Episode with reason "R2: abnormal motion then silence".
3. R2 SHALL fire even if the separate Impact Event was never received.
4. WHEN the client stops sending heartbeats after normal motion (speed above R2_SPEED_KMH, no impact, no abrupt slowdown) THE Worker SHALL NOT create an R2 alert. *(This is the control case and must be demonstrated.)*
5. WHEN battery is low, signal quality is weak or a signal reading is unavailable in the last received heartbeat THE SYSTEM SHALL record that information as context. Low battery or weak signal alone SHALL NOT trigger an alert. IF valid unresolved abnormal-motion evidence and R2's speed and silence conditions are satisfied THEN THE Worker SHALL still evaluate R2 at its configured deadline. Battery or signal context SHALL NOT suppress or delay R1 or R2.
6. WHEN evaluating R2 THE Worker SHALL use the speed evidence captured before the abnormal event and the receipt time of the latest valid heartbeat for the silence timer. IF required evidence was never received THEN THE Worker SHALL NOT fabricate it.

### Requirement 7: One alert per incident

#### Acceptance Criteria

1. THE Worker SHALL evaluate R1 and R2 independently using their respective server-side deadlines. WHEN the first rule qualifies THE SYSTEM SHALL create the incident alert at the next worker evaluation. IF the other rule later qualifies for the same incident THEN THE SYSTEM SHALL append its reason to the same Alert Episode and SHALL NOT send a second initial notification.
2. WHEN both rules qualify during the same worker tick THE SYSTEM SHALL create one Alert Episode with both reasons. THE SYSTEM SHALL match evidence to the same abnormal-event episode. A distinct event after explicit resolution may create a new episode.
3. THE SYSTEM SHALL use idempotent writes so repeated events or retries do not create duplicate episodes or duplicate notifications.
4. WHEN the server acknowledges End Trip THE SYSTEM SHALL stop normal monitoring for that trip. IF an existing high-priority alert is unresolved THEN THE SYSTEM SHALL retain it in the Contact Inbox and Coordinator View. The trip-ending action SHALL NOT close the alert, erase its history, or mark the driver safe. Contact or coordinator resolution and an acknowledged safety confirmation remain distinct recorded actions.

### Requirement 8: Bilingual notification (Nebius)

**User Story:** As a trusted contact, I want a clear message in my language, so that I understand what is known and what is not.

#### Acceptance Criteria

1. WHEN an Alert Episode is created THE SYSTEM SHALL build a structured fact set: driver name, rule reasons, last update time (MYT), location accuracy, location age, and a private map link only if a valid fix exists.
2. THE SYSTEM SHALL deliver a fixed template message (English and Malay) to the Contact Inbox AND to the linked community coordinator queue at the same time, immediately, before any AI call. This applies to manual SOS, "Get help now", R1 and R2.
2a. THE coordinator queue SHALL label automatic alerts (R1/R2) as "Auto alert · unconfirmed" and manual requests as "Help requested by driver". THE driver SHALL consent at trip start to emergency sharing with the verified mosque team.
3. AFTER the template is delivered THE SYSTEM SHALL call a Nebius Token Factory model asynchronously, using only that fact set, to produce improved English and Malay text, and SHALL update the same inbox entry (not create a new notification).
4. THE prompt SHALL forbid adding facts, injuries, severity judgements or a confirmed crash.
5. IF the model call fails or exceeds NOTIFY_AI_TIMEOUT_S THEN THE SYSTEM SHALL keep the template text and log the failure. AI SHALL never delay or block an alert.
6. THE SYSTEM SHALL record each delivery attempt with channel, language source (AI or template) and result, and SHALL show failed delivery rather than fabricate a receipt.
7. THE API key SHALL be stored server-side only.
8. EVERY screen SHALL show one language at a time with an EN / BM switch; the two languages SHALL NOT be stacked on the same screen. THE Contact Inbox and Coordinator View SHALL show a street map (road names and landmarks) with the last received fix, its accuracy circle, a readable address, coordinates, a Directions button and a Copy location button, labelled as the last known spot and not a confirmed crash site.
9. THE English and Malay templates SHALL be available without a model call. IF a model response is malformed or cannot preserve the structured facts THEN THE SYSTEM SHALL retain the existing template. Any model-generated text is supplementary. THE SYSTEM SHALL keep the structured facts, rule reasons and incident status authoritative.

### Requirement 9: Community Response Tracking (Contact Inbox)

**User Story:** As a trusted contact, I want clear actions, so that the community response is visible and recorded.

#### Acceptance Criteria

1. THE Contact Inbox SHALL show the alert message, rule reasons, last known location, accuracy, time and age.
2. THE Contact Inbox SHALL offer status actions in this order: Contact Acknowledged → Checking on Driver → Coordinator Notified → Safe / Assistance Required.
3. THE SYSTEM SHALL record contact acknowledgement separately from safety confirmation.
4. THE SYSTEM SHALL store every status change with actor and timestamp in an incident timeline.
5. IF the driver reconnects THEN THE SYSTEM SHALL NOT close a high-priority alert automatically; explicit resolution is required.
6. THE Contact Inbox and Coordinator View SHALL read and write the same incident record and status field; THE SYSTEM SHALL NOT keep a separate copy per view.

### Requirement 10: Coordinator View

**User Story:** As a mosque volunteer coordinator, I want to see referred incidents, so that I can organise support.

#### Acceptance Criteria

1. WHEN an Alert Episode is created THE SYSTEM SHALL show the incident in the Coordinator View immediately (same time as the contact). The contact's "Coordinator Notified" action becomes "Update the mosque team" and adds to the shared timeline.
2. THE Coordinator SHALL be able to acknowledge, assign a named volunteer, and resolve the incident with a note.
3. THE Coordinator View SHALL show only incident ID, reasons, last known location, timeline and status — no medical data.

### Requirement 11: Late cancellation

#### Acceptance Criteria

1. WHEN a cancellation or "I'm safe" arrives after the contact was notified THE SYSTEM SHALL send exactly one correction message and retain the full audit history.
2. THE SYSTEM SHALL NOT create a duplicate incident.

### Requirement 12: Web simulator fallback

#### Acceptance Criteria

1. THE SYSTEM SHALL provide a web Driver Simulator labelled "Simulator" with a speed slider, "Simulate impact", "Abrupt slowdown", battery and signal controls, "Stop sending (close app)" and "End Trip".
2. THE simulator and the Flutter client SHALL call exactly the same backend endpoints and payloads. THE only extra endpoint SHALL be the Demo Clock, which neither driver client may depend on.

### Requirement 13: Safety, privacy and honesty

#### Acceptance Criteria

1. THE SYSTEM SHALL use fictional names and coordinates only.
2. THE SYSTEM SHALL NOT call emergency services or send to real phone numbers; the default channel is the in-app Contact Inbox.
3. THE SYSTEM SHALL keep precise location visible only to the trip's contact and assigned coordinator.
4. THE SYSTEM SHALL label every simulated value or time as simulated.
5. THE SYSTEM SHALL never display an inferred crash location; it shows only the last received fix with its age.

## Implementation handoff and priorities

Use the agreed four-hour scope. Keep a single Node.js + Express + SQLite server with a 10-second in-process worker and independent demo clock. Use the same server for Contact Inbox, Coordinator View and Driver Simulator. Reuse the existing Flutter application and integrate only the required new journey screens and endpoints. Verify current repository structure before editing.

| Time (MYT) | A — server and rules | B — Flutter | C — pitch and integration |
|---|---|---|---|
| 10:45–11:15 | P0: Start Kiro, generate design and tasks, prepare API and database | P0: Use Kiro to start journey UI | Request sponsor credits, prepare demo story |
| 11:15–12:45 | P0: Heartbeats, worker, R1/R2, resolution, deduplication, simulator and inbox | Journey screen, simulation controls and countdown | Slides and Mobbin reference (P1) |
| 12:45–13:30 | Nebius bilingual adaptation, templates and logs | Connect to shared API | Coordinator tab and shared timeline |
| 13:30–14:15 | Run integrated acceptance tests and record demo | Test app and server flows | Record demo and collect sponsor evidence |
| 14:15–14:50 | Document working, simulated and deferred functions | Regression check of existing flows | Complete seven-slide pitch |
| 14:50–15:00 | Final build and submission verification | Verify build | Submit before 15:00 |

Kiro is a P0 implementation tool from the start. Place this document at `.kiro/specs/crash-sos/requirements.md` and generate `design.md` and `tasks.md` before coding. Prioritise Req 1–2, 4–7 and 12, plus the minimal Req 3 controls and inbox path required to prove both rules. Complete the agreed coordinator and localisation requirements as designed. If Flutter has not connected by 12:45, use the real server with the labelled web simulator for the demo. Sponsor evidence must represent tools actually used, and the team should not claim an unavailable integration.

Use the seven-slide structure: problem, independent server and community response, demo, explainable rules and limits, community network, sponsor usage, and full SANAD roadmap. Keep the pitch free of subjective self-ratings.

## Demo acceptance script

★ = shown live in the pitch.

| # | Input | Expected |
|---|---|---|
| 1 | Start trip, no server | "Local only" |
| 2 ★ | Impact at 0 s, "I'm safe" at 20 s | No alert |
| 3 ★ | Impact, no response | One R1 alert at first worker tick after 30 s |
| 4 ★ | 65 km/h + abrupt slowdown, then close app | R2 alert after 60 s; contact sees last fix |
| 5 ★ | 65 km/h normal motion, then close app | No R2 alert (control) |
| 6 | Impact, "I'm safe" at 20 s, then close app | No R1 and no R2 alert |
| 7 | Kill Nebius key | Template message stays, failure logged |
| 8 ★ | Alert fires → contact and coordinator see it at the same time → coordinator verifies, assigns, resolves | Same record and timeline in both views |
| 9 | "I'm safe" after notification | One correction, no duplicate |
| 10 | Low battery or weak signal after normal motion, then stop | No R2 alert |
| 11 | Low battery or weak signal, valid abnormal evidence, qualifying pre-event speed, then stop | R2 still runs after 60 seconds of silence; context is recorded |
| 12 | R1 impact timeout then R2 silence for the same event | One alert episode with both reasons, one initial notification |
| 13 | End Trip while an alert is awaiting resolution | Journey monitoring stops; existing alert remains open |
| 14 | Switch EN and BM; disable Nebius | Each screen shows one language; templates remain readable and no extra notification appears |
| 15 | Open existing fire/flood/manual SOS and preserved help or supply screens | Existing functionality remains available; no synthetic driving alert is generated for a manual fire/flood report |

## Pre-submission checklist (sponsor evidence)

- [ ] `.kiro/specs/crash-sos/` (requirements, design, tasks) committed to the repo
- [ ] Nebius: one real model output and one template fallback, logged
- [ ] Mobbin: reference screens named on the sponsor slide
- [ ] README states what ran live, what is simulated and what is roadmap
- [ ] Five starred demo cases pass and targeted regression tests pass for rule precedence, cancellation, End Trip, battery/signal context, EN/BM localisation and preserved multi-hazard flows
- [ ] Use fictional data only; demonstrate the same incident timeline across roles
- [ ] Pitch states that total loss of connectivity before abnormal evidence reaches the server cannot generate a real-time crash alert with this MVP
- [ ] Submit before 15:00 MYT and verify receipt; retain the wider SANAD 2.1 product plan separately
