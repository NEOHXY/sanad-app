# Roles and flows

A design note for Kiro specs. Written on 19 Dec 2026. When you start a spec, add this file to Kiro's chat as context (type `#` and pick the file).

The team's final hackathon plan is [final.md](../final.md). Where the two differ, final.md wins for today's build, and the UI wins for screens.

## The idea in one line

One account. Everyone starts as **public**. NGO tools live in a separate **NGO mode** that verified members switch into.

## Roles

No role picker at sign-up. Abilities unlock as people do things.

| Role | How you get it | What it unlocks |
|---|---|---|
| Public | Open the app | Start a monitored trip, send an SOS, check in, give, join a program |
| Volunteer | Join a program; the NGO or mosque approves you | Tasks, check-in, hours |
| NGO member | Invited by the NGO's admin | Switch into NGO mode |
| Verified NGO | Apply with registration details; reviewed | Publish money (fundraising) programs |
| Community group | Any user sets one up, for example a mosque or surau committee; no review | Volunteer calls and goods drives. Money appeals only once verified, like an NGO |
| Mosque team coordinator | Named by a verified mosque group | Verify alerts, assign volunteers, close cases |
| Zakat body | Listed with its official links | People pay Zakat and apply as asnaf on the body's own site. Sanad never holds Zakat money |

Inside an NGO there are only two roles:
- **Admin:** invites people, applies for verification, publishes money programs.
- **Member:** handles cases, approves volunteers, posts updates.

## Screens

The screens are drawn in [SANAD UI v2](https://claude.ai/artifact/QSU4Lb9RaBRVTpBua3UGHi) (38 screens, EN/BM). final.md section 6 lists every screen by number. Where this note differs from the UI, the UI wins.

- Every screen shows one language at a time, with an **EN / BM** switch.
- **Public mode** tabs: Home, Give, Activity, Me. **NGO mode** has the "Acting as {NGO}" bar, and every publish button says "Post as {NGO}".

## Flows

Case flow: **SOS → Verify → Assign help → Follow up → Close case.** A person on the case always decides; the system never confirms a crash.

| Flow | Who starts it | Steps in plain words |
|---|---|---|
| Crash SOS | A driver | Start a monitored trip → heartbeats to the server → possible impact → 30-second "I'm safe / Get help now" → if no answer, or the phone goes silent after abnormal motion, the server alerts the family and the mosque team at the same time → the mosque verifies, assigns a volunteer and closes the case → recovery support |
| Flood check-in | Anyone in a warning area | Warning → "I'm safe" or "I need help", with urgency and health needs → responder map → allocate → aid arrives |
| Request aid | Someone affected | Category, description, household size → NGO review → approved, more info, or rejected → delivered |
| Give items or money | Public | Pick a program → items (up to "still needed") or cash (demo) → QR receipt → received and verified → given to a family |
| Zakat | Public | Quick estimate → pay or apply as asnaf on the state zakat body's own site. Sadaqah for flood families goes through programs |
| Share a program | Anyone | Share → a card with the current numbers → WhatsApp, Telegram, Facebook, Threads, Instagram, copy link or save image |
| Publish a program | NGO member or community group | Type (money, goods, volunteers, event), title, goal, place, dates → preview → publish. Money needs a verified organisation and an admin |

## Trust

- Tapping the **Verified NGO** badge opens a sheet: who checked it, when, and the registration number. Say what it means (the organisation is real and registered) and what it doesn't (it isn't a promise about how money is spent).
- Every program page shows: the goal, what came in so far, updates, what the money or goods are for, and **Report this program**.
- Community groups show a grey **Community group** tag, never the verified badge.

## Rules to keep (ready for EARS requirements)

- WHEN a user starts SOS or check-in THE SYSTEM SHALL let them send it without signing in.
- WHEN the driver taps "I'm safe" within the 30-second window THE SYSTEM SHALL NOT alert anyone.
- WHEN an alert goes out THE SYSTEM SHALL say a crash is not confirmed, and show only the last known spot with its accuracy and age.
- WHEN an alert is automatic THE SYSTEM SHALL label it "Auto alert · unconfirmed" for the mosque team.
- THE SYSTEM SHALL NOT call 999 by itself; it gives a one-tap call and a script for the operator.
- THE SYSTEM SHALL start photos and voice notes only when the person asks.
- WHEN someone is not the trip's contact, the assigned coordinator or a verified responder THE SYSTEM SHALL NOT show them an exact place or health needs. The public sees area totals.
- WHEN the AI writes text THE SYSTEM SHALL use only the structured facts; the AI never judges severity, diagnoses, or decides who gets aid. The template goes first; AI text second.
- WHEN an organisation is not verified THE SYSTEM SHALL NOT let it publish a money program.
- THE SYSTEM SHALL NOT take Zakat money; Zakat goes through the state zakat body.
- WHEN a payment or receipt is shown in the demo THE SYSTEM SHALL label it simulated.
- WHEN a share card shows money THE SYSTEM SHALL take the numbers from the server at that moment.

## Tools we must use

We have credits for all three, and the video must show how each is used. Claim only what we really used.

- **Kiro:**
  - One ticket is one Kiro spec: requirements, then design, then tasks.
  - Today's spec is final.md Appendix A, at `.kiro/specs/crash-sos/requirements.md`. Kiro generates `design.md` and `tasks.md` before coding.
  - Generate the steering docs, and add a hook that runs the tests after Kiro's agent edits code (S1). Commit `.kiro/`.
- **Nebius:**
  - Token Factory, OpenAI-compatible, at `https://api.tokenfactory.nebius.com/v1/`.
  - Today: S7 rewrites alerts in English and Malay from the facts, with the template as fallback. Later: T3.
  - Called only from the server. The key stays out of the app and the repo.
- **Mobbin:**
  - In each ticket, link the Mobbin flows behind its screens, and name them on the sponsor slide.
  - Borrow patterns, not looks. Don't copy other apps' screens into the repo.

When you make each issue, add four lines: its screen numbers in SANAD UI v2, the Kiro spec's name, the Mobbin links, and whether it uses Nebius.

## Today: the Crash SOS working build

Everything for today comes from final.md Appendix A (the Kiro spec). Build it fresh in this repo: one Node.js + Express + SQLite server with a 10-second worker and a demo clock, plus a labelled web driver simulator. No code from the earlier prototype. Everyone builds first; the pitch and the video come last.

### S1 · Kiro spec, server, database and demo clock · Today · Kai Li
- **What:** the base everyone else builds on.
- **Functions:**
  - Put final.md Appendix A at `.kiro/specs/crash-sos/requirements.md`. Kiro generates `design.md` and `tasks.md`. Commit `.kiro/`.
  - Node.js + Express + SQLite, started with one command.
  - The config table from the spec, with its defaults.
  - A demo clock endpoint, labelled "Simulated time" in every view.
  - The Nebius key read from an environment variable that's git-ignored.
  - Kiro steering: run "Generate Steering Docs" and commit `.kiro/steering/` (product, tech, structure).
  - Kiro hook: add a hook in `.kiro/hooks/` that runs the server tests after Kiro's agent edits code.
- **Done when:** the server starts, the tables exist, the demo clock moves, and the spec, the steering docs and the test hook in `.kiro/` are on GitHub.
- **Spec:** configuration, Req 4.3. Plan: "Tools we must use".

### S2 · Trips, heartbeats and the impact event (API) · Today · Neoh
- **What:** the endpoints the driver client calls.
- **Functions:**
  - Start a trip: a default contact, an optional backup, and consent to share with the mosque team. Returns a receipt with the trip ID.
  - Heartbeats every 5 seconds, with the fields in the spec. Store the server's receipt time. Missing readings stay empty. Old sequence numbers are kept for audit, but don't change the live state.
  - The last location, with its accuracy, capture time and age.
  - Impact event, cancellation ("I'm safe"), "Get help now" and manual SOS. "Get help now" and manual SOS make an alert at once.
  - End Trip.
- **Done when:** a trip, its heartbeats and an impact event are stored, and an old sequence number doesn't change the live state.
- **Depends on:** S1.
- **Spec:** Req 1, 2, 3.

### S3 · Worker: rules R1 and R2, one alert per incident · Today · Kai Li
- **What:** the server decides when to alert, even after the phone goes silent.
- **Functions:**
  - A worker checks every active trip every 10 seconds, with no phone connected.
  - R1: an impact and no cancellation within 30 seconds.
  - R2: abnormal motion, then 60 seconds of silence, after a speed above 40 km/h. Low battery or weak signal is recorded, but never triggers or delays an alert.
  - A cancellation resolves the earlier abnormal readings, so R2 can't fire on the same event.
  - One alert per incident. A second rule adds its reason to the same alert. Writes are idempotent.
  - End Trip stops monitoring but keeps an open alert. A late "I'm safe" sends exactly one correction.
- **Done when:** demo tests 2 to 6 and 9 to 13 in final.md pass.
- **Depends on:** S2.
- **Spec:** Req 4, 5, 6, 7, 11.

### S4 · Web driver simulator · Today · Neoh
- **What:** the driver's side for the demo, clearly labelled "Simulator".
- **Functions:**
  - A speed slider, **Simulate impact**, **Abrupt slowdown**, battery and signal controls, **Stop sending (close app)** and **End Trip**.
  - "Monitoring active" once the server confirms, or "Local only — not monitored" with Retry.
  - The 30-second prompt with "I'm safe" and "Get help now". "Cancellation pending" until the server confirms. The manual SOS button is always there.
  - An EN / BM switch, one language at a time.
  - It calls the same endpoints a Flutter app would.
- **Done when:** demo test 1 passes, and tests 2 to 5 can be run from it.
- **Depends on:** S2.
- **Spec:** Req 1.3–1.5, 3, 12.

### S5 · Contact Inbox (family) · Today · Celine
- **What:** the family sees the alert and acts on it.
- **Functions:**
  - A fact set: the driver's name, the rule reasons, the last update time (MYT), the location accuracy and age, and a map link only if there's a valid fix.
  - The English and Malay template goes out at once, to the inbox and the mosque team's queue at the same time, before any AI call.
  - A street map with the last fix, its accuracy circle, an address, coordinates, **Directions** and **Copy location**, labelled "Last known spot, not a crash site".
  - Actions in order: Contact Acknowledged → Checking on Driver → Update the mosque team → Safe, or Assistance Required. Each is saved with who and when.
  - The backup contact is alerted if the default contact hasn't acknowledged within 300 seconds.
  - Reconnecting never closes an alert by itself.
- **Done when:** an alert shows in the inbox and the coordinator view at the same time, from one shared record.
- **Depends on:** S3.
- **Spec:** Req 8.1, 8.2, 8.8, 9, 1a.

### S6 · Coordinator view (mosque team) · Today · Celine
- **What:** the mosque team verifies, sends a volunteer and closes the case.
- **Functions:**
  - The incident shows at once, labelled "Auto alert · unconfirmed" or "Help requested by driver".
  - Verify with a checklist: the family tried, the location is recent, it isn't a duplicate, and there's no "I'm safe".
  - Assign a named volunteer, and resolve with a note.
  - Shows only the incident ID, reasons, last known location, timeline and status. No medical data.
  - Reads and writes the same record as the inbox.
- **Done when:** demo test 8 passes: the same record and timeline in both views.
- **Depends on:** S5.
- **Spec:** Req 8.2a, 10.

### S7 · Nebius alert text in English and Malay · Today · Kai Li
- **What:** clearer alert wording from an open model, which never delays the alert.
- **Functions:**
  - After the template goes out, call Nebius Token Factory with only the fact set, and update the same inbox entry.
  - The prompt forbids new facts, injuries, severity and "confirmed crash".
  - A timeout of 5 seconds, or a bad answer, keeps the template, and the failure is logged.
  - Log every delivery: channel, source (AI or template) and result.
- **Done when:** demo tests 7 and 14 pass, and the logs hold one real model output and one fallback.
- **Depends on:** S5.
- **Spec:** Req 8.3–8.7, 8.9.

### S8 · Submit: README, video and form · Today · everyone, last
- **What:** final.md sections 11 to 13.
- **Functions:**
  - README: what ran live, what's simulated, what's roadmap, and the hard limit (no alert if the phone dies before any abnormal reading reaches the server).
  - Run the starred demo tests and record them.
  - A 2 to 3 minute video that names the tools and says what's live and what's prototype.
  - Sponsor evidence. Claim only what we really used:
    - **Kiro:** `.kiro/` (spec, design, tasks, steering, hook) committed, and Kiro shown in the video.
    - **Nebius:** one real model output and one template fallback in the logs; the key stays on the server.
    - **Mobbin:** whoever is free first saves 2 or 3 reference flows for the screens built today (countdown prompt, family inbox, coordinator view) to the team collection, and pastes the links into #4, #5 and #6. Name them on the sponsor slide. If nobody used Mobbin, don't claim it.
  - Fill in the form and submit by 3:00 pm (hard deadline 3:30 pm).
- **Done when:** the sponsor evidence above is in the repo or the video, and the form is submitted and the video opens in a private window.

## Backlog after the hackathon (one item = one issue ticket)

These build the rest of SANAD UI v2 for real. In the video they show as the clickable prototype.

- **Priority:** P0 is built first after today. P1 comes once every P0 works. P2 is a stretch goal, or the roadmap.
- **Size** is a rough guess: S is under 2 hours, M is 2 to 4 hours, L is more than 4 hours.

### Foundation

### T0 · Backend for the whole app · P0 · M · Kai Li
- **What:** grow the S1 server (Node.js, Express, SQLite) into the backend for every screen.
- **Functions:**
  - Records for people, trusted contacts, organisations, check-ins, cases, aid requests, programs, pledges, warnings and resources.
  - File storage for photos and voice notes.
  - Live updates, so a change on one phone shows on another within seconds.
  - Access rules on the server, so each person reads only what they're allowed to.
- **Done when:** a case made on phone A shows on phone B within a few seconds, and is still there after both apps restart.
- **Depends on:** S1.

### T1 · Accounts, roles and organisations · P0 · M · Celine
- **What:** who someone is, and what they may do.
- **Functions:**
  - Sign-in. An SOS or a check-in never waits for it.
  - Organisations: NGO, and mosque or surau. Two roles inside each: admin and member. Mosque team coordinators.
  - Verification (demo): apply → Under review → Verified, or Needs more info. A reviewer screen marked "(demo)".
  - NGO mode: "Acting as {NGO}" and "Post as {NGO}".
  - Server checks: only a verified organisation's admin can publish a money program.
- **Done when:** the server refuses a money program from an organisation that isn't verified, even if someone changes the app.
- **Depends on:** T0.

### T2 · Safety profile: trusted contacts, medical ID, consent · P0 · S · Neoh
- **What:** what the SOS and the check-in need to know in advance.
- **Functions:**
  - A default contact and a backup, set once (UI 1.2). A contact gets alerts only after they accept.
  - Medical ID: blood type, allergies, conditions such as asthma, and medicines.
  - Consent: share with the mosque team, share my place in a check-in, attach health needs.
  - Health info goes only to verified responders on the case, never to the coordinator view or the public.
- **Done when:** a stranger's account can't read the profile.
- **Depends on:** T0, T1.

### T3 · AI on Nebius for the whole app · P0 · M · Kai Li
- **What:** grow S7 into one AI function the other tickets call.
- **Functions:**
  - Rewrite warnings and status updates in English and Malay from structured facts, template first.
  - Translate a check-in or aid request between English and Malay, labelled "Translated by AI", with the original one tap away.
  - Turn the person's answers into an incident summary for insurers (T17).
- **Done when:** a Malay check-in shows in English for the NGO, labelled "Translated by AI". If the AI fails, everything still works.
- **Depends on:** S7.
- **Note:** the AI never judges severity, diagnoses, or decides who gets aid. Don't send phone numbers or health info to it.

### Situation 1 · Highway crash

UI row 1 (1.1 to 1.14). S1 to S7 build the server side today.

### T4 · Crash SOS in the app · P0 · M · Kai Li
- **What:** the driver screens in the Flutter app, on the S2 endpoints.
- **Functions:**
  - Home with **Safety Journey**: start a trip in one tap with the default contact (UI 1.1, 1.2).
  - Monitoring: "You are protected", live map, speed, battery and signal. SOS is the biggest button; End trip is small and separate (UI 1.3).
  - The 30-second prompt, with voice "I'm safe / Saya selamat" or "Help / Tolong" as an option. Buttons always work (UI 1.4).
  - Real phone sensors replace the simulator's controls. Thresholds stay demo values until tested.
  - Arrival-time monitoring (stored today, not checked).
- **Done when:** the app passes the same demo tests as the simulator.
- **Depends on:** S2, S3.
- **Note:** always say "possible impact", never "crash detected".

### T5 · SOS photo and voice note · P1 · S · Kai Li
- **What:** an optional photo and voice note on the SOS, started by the person (UI 1.5).
- **Functions:**
  - Take a photo or record a voice note on the SOS screen. They upload to the alert.
  - Voice SOS: describe the emergency by voice; the text shows for confirmation before it's sent.
  - Only the trip's contact and the assigned coordinator can open them.
  - Delete them a set time after the case closes (TODO decide).
- **Done when:** a photo taken on the SOS screen opens in the contact's inbox, and a stranger can't open it.
- **Depends on:** T4.

### T6 · Alerts outside the app, and 999 · P0 · M · Neoh
- **What:** grow the S5 inbox so alerts reach people anywhere.
- **Functions:**
  - Push notifications, so the family and the mosque team get alerts with the app closed.
  - Help status for the driver: Sent → received → Mum and the mosque notified → someone responding, with "This does not mean help is on the way yet" (UI 1.6).
  - **Call 999** with a script to read to the operator. The person places the call.
  - Family checking: call log, update the mosque team, "she is safe" or "needs help" (UI 1.8).
- **Done when:** an alert reaches a phone with the app closed.
- **Depends on:** S5, T18.
- **Note:** the app never calls 999 by itself, and nobody calls 999 while testing.

### T7 · Volunteer tasks · P0 · M · Celine
- **What:** the volunteer the mosque assigned gets the task in the app (UI 1.10, 1.11).
- **Functions:**
  - The task: the place, Navigate, then On my way → Arrived → Report.
  - Skills and distance shown when the coordinator assigns.
  - "Call 999 first if anyone is injured. Don't move injured people."
  - Untrained volunteers are never sent into dangerous rescues.
  - Close case: the outcome and who confirmed safety; the family sees it (UI 1.12).
- **Done when:** a task the coordinator assigns shows on the volunteer's phone, and each step shows in the shared timeline.
- **Depends on:** S6, T1.

### T8 · Recovery support · P0 · S · Kai Li
- **What:** one place for the family after a crash (UI 1.13): medical aid, insurance help (T17), a fundraiser, Zakat help (T15) and counselling.
- **Functions:**
  - A verified NGO or mosque starts a fundraiser from a closed case. The person must agree first, in their own app.
  - Hide the person's details unless they agree.
  - Links to medical aid and counselling contacts (TODO verify each one).
- **Done when:** the fundraiser can't be published until the person agrees.
- **Depends on:** S6, T14.

### Situation 2 · Flood

UI row 2 (2.1 to 2.11).

### T9 · Flood warnings · P0 · M · Neoh
- **What:** a verified organisation or a demo authority warns an area (UI 2.1).
- **Functions:**
  - Post a warning: type, level, and a risk map with the flood zone, closed roads and advisory routes.
  - People whose saved area is inside get a banner and a push.
  - The warning ends by itself at its end time.
  - Signed by the sender (T20).
- **Done when:** a phone outside the area never shows it, and it goes away after its end time.
- **Depends on:** T0, T1.
- **Note:** routes are advice only; follow Bomba and APM. The demo sender is marked "(demo)". Real warnings need a source we may use (TODO verify).

### T10 · Flood check-in · P0 · M · Neoh
- **What:** "I'm safe" or "I need help" (UI 2.2).
- **Functions:**
  - "I need help" asks: how urgent, who is with you, health needs such as asthma, and the water level.
  - "I'm safe and can help": what they can offer, such as a boat, a car, space or food. These become resources on the map.
  - The place is attached if the person allows it.
  - Family see each other's last answer. Anyone who hasn't answered shows "No answer yet", never "Safe".
  - With no signal, keep it on the phone and send it when signal returns.
- **Done when:** an answer on phone A shows on the family board on phone B, and on the responder map.
- **Depends on:** T2, T9.
- **Note:** health info goes only to verified responders.

### T11 · Responder map · P0 · M · Neoh
- **What:** need help, safe, and resources on one map, with a list sorted by urgency and an Assign button (UI 2.3).
- **Functions:**
  - Pins for people who need help, people who are safe, and resources (relief centres, supply points, offers).
  - "Near me" search by distance on the server.
  - Verified responders see exact places. The public map shows area totals only, with no names.
- **Done when:** a member of the public can't get an exact place or a name from the map, even by calling the server directly.
- **Depends on:** T10.
- **Note:** demo centres are marked "(demo)". Real centre lists need an official source (TODO verify).

### T12 · Allocate · P0 · M · Celine
- **What:** relief-centre stock against need, a suggested plan, and shortages posted to donors (UI 2.4).
- **Functions:**
  - Stock per relief centre, and needs from check-ins.
  - A suggested plan from clear rules: urgency, health needs, number of people, time waiting. It shows the reason.
  - The coordinator decides; the plan is only a suggestion.
  - Allocate: stock goes down, and other NGOs see "Taken by {NGO}".
  - Post a shortage to donors as a program (T14), with a share card (T16).
- **Done when:** stock never goes below zero, and a shortage posted here shows in Give.
- **Depends on:** T10, T11.

### T13 · Aid delivered · P1 · S · Celine
- **What:** close the loop when help arrives.
- **Functions:**
  - The helper marks "Delivered" with a receipt code; the person taps "Received" or reports that nothing came.
  - A view of areas with open cases and no help for a set time.
- **Done when:** a case closes only when the person taps Received, or an NGO member closes it with a reason.
- **Depends on:** T12.

### T24 · Request aid and NGO review · P0 · M · Celine
- **What:** apply for aid, and a verified NGO reviews it (UI 2.5 to 2.7).
- **Functions:**
  - Request aid: category, description (typed or by voice), household size. Private; only verified NGOs see it.
  - NGO review: documents, checks, medical referral, Takaful guidance. Approve, ask for more info, or reject.
  - Status: Submitted → In review → More info → Approved → Delivered.
  - "Never share passwords or PINs."
- **Done when:** a request moves through every status, and the person sees each change.
- **Depends on:** T1.
- **Note:** the AI never decides who gets aid.

### Both situations

### T14 · Programs, giving and QR receipts · P0 · M · Celine
- **What:** fundraising, volunteering and charity programs; giving items or cash; and a receipt that proves the gift arrived (UI 2.8, 2.10, 2.11).
- **Functions:**
  - Three kinds of program, each with the details its share card needs (T16).
  - Give items (rice, oil, blankets, hygiene kits) up to "still needed", or cash if you don't have the item (demo payment).
  - A QR receipt with a pledge ID: Pledged → received and verified at drop-off → given to a family.
  - The server adds up what came in. Nobody types it in.
- **Done when:** a pledge moves the progress bar on every phone, and the drop-off scan marks it received.
- **Depends on:** T1.
- **Note:** payments and receipts are simulated and labelled.

### T15 · Zakat and Sadaqah · P0 · S · Celine
- **What:** give the right way, in both situations (UI row 3).
- **Functions:**
  - A quick estimate, using the nisab the state zakat body sets (TODO verify).
  - Pay Zakat on the state zakat body's own site; Sanad never holds Zakat money.
  - Apply as asnaf if affected, through the body's own process.
  - Sadaqah for flood families through programs (T14). Mosque groups share them with their members.
- **Done when:** every Zakat button opens the zakat body's own page, and no Zakat money passes through Sanad.
- **Depends on:** T14.
- **Note:** check which state body and links to use before the demo, for example Pusat Zakat Melaka (TODO verify). Demo bodies are marked "(demo)".

### T16 · Share cards · P0 · M · Neoh
- **What:** a card anyone can share for a program, with the Sanad logo at the top or bottom (UI 2.9).
- **Functions:**
  - Fundraising card: a photo of the incident, the target, the amount raised, and a progress bar.
  - Volunteering card: a photo, the place, the time, how many people are needed, and the organiser.
  - Charity event card: the venue, the time, the theme, the organiser, and the details.
  - The image is made from the program's current data, so the numbers are never out of date.
  - A public link for each program, with a web page that gives WhatsApp, Telegram, Facebook and Threads a preview. Instagram gets the image.
  - Share sheet, Copy link and Save image.
- **Done when:** a card shared to WhatsApp shows the same amount as the app at that moment, and its link opens the program.
- **Depends on:** T14.
- **Note:** the organiser confirms they may use the photo. No faces of people in need without their OK. The link needs a web address (TODO decide).

### T17 · Insurance and Takaful helper · P0 · M · Kai Li
- **What:** help people claim what they're owed when they're in shock (UI 1.14, and the Takaful guidance in 2.6).
- **Functions:**
  - What insurers ask for: the police report, photos, number plates, receipts, when, where and what happened (TODO verify the list and the police report deadline).
  - What policies may cover, for motor, medical, home and car.
  - Insurers' and Takaful operators' contact numbers, each with its source and the date checked. None until checked.
  - Copy incident summary: T3 turns the person's answers into a clear summary, marked "Drafted by AI, check before you send". It never adds facts.
- **Done when:** the summary names every missing item, and has nothing the person didn't say.
- **Depends on:** T3.
- **Note:** information only, not claims or legal advice.

### Later (P1 and P2)

| Ticket | What | Priority | Owner |
|---|---|---|---|
| T18 · Activity and push | Activity lists what each person sent, gave or joined, with its status. Push for alerts, warnings and status changes; each kind has an off switch, and one event never notifies twice. | P1 · M | Celine |
| T19 · Offline SOS by QR, and SMS | With no signal, the SOS is saved on the phone and shown as a QR code. A passer-by scans it and uploads it when they get signal; the incident ID stops duplicates. "Send by SMS" opens a filled-in message; the person presses send. | P1 · M | Neoh |
| T20 · Signed warnings and updates | Warnings and NGO updates carry a signature the app checks offline: "Signed by {NGO}". A signature proves who posted it, not that it's true. | P1 · M | Kai Li |
| T21 · Official centres and safe routes | Official relief-centre lists and risk areas, and a route that avoids confirmed hazards, marked "Advice only. Follow the authorities." | P2 · L | Celine |
| T22 · Weather alerts | Official weather warnings with their source and time. Never a made-up forecast. | P2 · M | Kai Li |
| T23 · Hazard reports | Road flooded, bridge closed, landslide. Each shows "Reported" until a verified NGO confirms it. | P2 · S | Neoh |

### Who does what

Proposed owners; swap freely. Today, everyone builds first; S8 is done together at the end.

| Person | Today | After: P0 | After: later |
|---|---|---|---|
| Kai Li | S1, S3, S7 | T0, T3, T4, T8, T17 | T5, T20, T22 |
| Neoh | S2, S4 | T2, T6, T9, T10, T11, T16 | T19, T23 |
| Celine | S5, S6 | T1, T7, T12, T14, T15, T24 | T13, T18, T21 |

**Hand-overs today:** S1 → S2 → S3, and S4 alongside S3 → S5 → S6 and S7 → S8. Until S1 is up, build against the endpoint list in Kiro's `design.md`.

### Where the earlier list went

| Earlier | Now |
|---|---|
| T0 Shared data | S1 (today), T0 |
| T1 Report an incident | S2, T4, T10 |
| T2 Status line and Activity | S5 (timeline), T18 |
| T3 NGO mode, T5 NGO verification, T7 Mosque groups | T1 |
| T4 Give | T14 |
| T6 AI on Nebius | S7 (today), T3 |
| T8 Medical ID, T9 Trusted contacts | T2 |
| T10 Signed updates | T20 |
| T11 Crash SOS | S2 to S6 (today), T4 to T7 |
| T12 Insurance and Takaful | T17 |
| T13 QR relay, T15 SMS fallback | T19 |
| T14 Local risk check | T12 |
| T16 Family check-in, T17 Last known location | T10, S2 |
| T18 Early warnings | T9 |
| T19 Weather alerts | T22 |
| T20 Notifications | T18 |
| T21 Risk map, T23 Evacuation centres, T24 Safe routes | T9, T11, T21 |
| T22 Hazard reports | T23 |
| T25 Resource allocation | T12 |
| T26 Fair distribution | T13 |

## Not now (roadmap)

- Real payments. Sanad shouldn't hold money; link to the NGO's own official payment page.
- Zakat collection inside Sanad. Zakat always goes through the state zakat body.
- Real insurance claims, and links to emergency services.
- Real crash detection on real drives; today's thresholds are untested demo values.
- Phone-to-phone relay over Bluetooth, LoRa or satellite.

## Open questions

- Which push service to use (T18). TODO decide.
- Which map tiles and address lookup to use for the inbox map (S5), and their terms. TODO decide.
- Which Nebius model writes good Malay (S7). TODO verify.
- Which official sources we may use for warnings, relief centres and weather (T9, T11, T21, T22). TODO verify.
- Malaysian rules for charity fundraising, and which registration numbers to show (T1, T14). TODO verify.
- Which state zakat body and links to show, and how its estimate works (T15). TODO verify.
- What insurers need after a crash or flood, their contact numbers, and the police report deadline (T17). TODO verify.
- The web address for share links (T16). TODO decide.
- Who reviews organisations outside the demo?

## Demo data

All names are made up and marked "(demo)": for example Kasih Relief (demo), Taman Rimbun residents (demo) and Surau Taman Rimbun (demo). No real NGO names, no real amounts and no invented statistics.
