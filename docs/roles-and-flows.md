# Roles and flows

A design note for Kiro specs. Written on 19 Dec 2026. When you start a spec, add this file to Kiro's chat as context (type `#` and pick the file).

## The idea in one line

One account. Everyone starts as **public**. NGO tools live in a separate **NGO mode** that verified members switch into.

## Roles

No role picker at sign-up. Abilities unlock as people do things.

| Role | How you get it | What it unlocks |
|---|---|---|
| Public | Open the app | Send an SOS, check in, give money or goods, join a program |
| Volunteer | Join a program; the NGO approves you | That program's tasks, check-in, hours |
| NGO member | Invited by the NGO's admin | Switch into NGO mode |
| Verified NGO | Apply with registration details; reviewed | Publish money (fundraising) programs |
| Community group | Any user sets one up, for example a mosque or surau committee; no review | Volunteer calls and goods drives. Money appeals only once verified, like an NGO |
| Zakat body | Verified, like an NGO | Approve programs to take Zakat |

Inside an NGO there are only two roles:
- **Admin:** invites people, applies for verification, publishes money programs.
- **Member:** handles cases, approves volunteers, posts updates.

## Screens

The screens are drawn in [SANAD UI v2](https://claude.ai/artifact/QSU4Lb9RaBRVTpBua3UGHi). This section was the first idea; where it differs from the UI, the UI wins.

**Public mode.** Tabs: Home, Give, Activity, Me.
- Home: the current crisis, a big red SOS button, and programs nearby.
- Give: **Give money**, **Give goods**, **Give time** (volunteering lives here).
- Activity: everything this person sent, gave or joined, each with its status.
- Me: profile, language, and **Switch to {NGO}** for NGO members.

**NGO mode.** Tabs: Today, Cases, Programs, Team.
- A coloured bar is always on top: "Acting as {NGO}", with a **Switch** button.
- Every publish button names who posts: "Post as {NGO}".

## Flows

All flows share one status line, with the same words and chips everywhere:

**Saved on this phone** (no signal yet) → **Sent** → **Seen** → **In progress** → **Done** (or **Closed**, with a reason)

| Flow | Who starts it | Steps in plain words |
|---|---|---|
| Crash SOS | Anyone, no sign-in | Possible crash → "Are you okay?" countdown → SOS with the last place → family, the nearby mosque, and a 999 button → a volunteer takes it → help with costs and insurance |
| Flood check-in | Anyone in a warning area | Warning → "Are you safe?" → how urgent, and what's needed → map → the NGO sends help → aid arrives → the person taps Received |
| Give money | Public | Pick a verified program → Zakat or Sadaqah → amount → simulated payment → receipt → program updates show where it went |
| Give goods | Public | Pick a goods drive → what and how much → drop-off code → the program marks it received |
| Give time | Public | Pick a program → apply (name, phone, skills) → NGO approves → tasks and check-in → hours logged |
| Share a program | Anyone | Share → a card with the current numbers → WhatsApp, Telegram, Facebook, Threads or Instagram → the link opens the program |
| Publish a program | NGO member or community group | Type (money, goods, volunteers, event), title, goal, place, dates → preview → publish. Money needs a verified organisation and an admin |
| Verify an NGO | NGO admin | Name, registration number, contact person, documents → Under review → Verified, or Needs more info |

## Trust

- Tapping the **Verified NGO** badge opens a sheet: who checked it, when, and the registration number. Say what it means (the organisation is real and registered) and what it doesn't (it isn't a promise about how money is spent).
- Every program page shows: the goal, what came in so far, updates, what the money or goods are for, and **Report this program**.
- Community groups show a grey **Community group** tag, never the verified badge.

## Rules to keep (ready for EARS requirements)

- WHEN a user opens SOS or check-in THE SYSTEM SHALL let them send it without signing in.
- WHEN there is no signal THE SYSTEM SHALL save it on the phone, show "Saved on this phone", and send it when signal returns.
- WHEN the person taps "I'm okay" during the countdown THE SYSTEM SHALL send nothing.
- WHEN an SOS is sent THE SYSTEM SHALL NOT dial 999 by itself; it opens the dialer, and the person presses call.
- WHEN the phone records a voice clip THE SYSTEM SHALL show "Recording" and a Stop button.
- WHEN someone is not a trusted contact or the responder on a case THE SYSTEM SHALL NOT show them that person's exact place, name or medical info.
- WHEN a user acts for an NGO THE SYSTEM SHALL show "Acting as {NGO}" on every screen in NGO mode.
- WHEN a user publishes from NGO mode THE SYSTEM SHALL label the button with the NGO's name.
- WHEN an organisation is not verified THE SYSTEM SHALL NOT let it publish a money program.
- WHEN a member who is not an admin publishes a money program THE SYSTEM SHALL send it to an admin to approve.
- WHEN someone gives Zakat THE SYSTEM SHALL accept it only for a program a zakat body approved, and keep it apart from Sadaqah.
- WHEN a payment is made in the demo THE SYSTEM SHALL show "Demo, no real payment" on the payment screen and the receipt.
- WHEN a share card shows money THE SYSTEM SHALL take the numbers from the server at that moment.
- WHEN the AI translates or drafts text THE SYSTEM SHALL label it, and keep the original one tap away.
- WHEN a user taps a verified badge THE SYSTEM SHALL show who verified the NGO, when, and what verified means.

## Tools we must use

We have credits for all three, and the video must show how each is used.

- **Kiro:**
  - One ticket is one Kiro spec: requirements, then design, then tasks.
  - Generate the steering docs in Kiro once the Flutter project exists.
  - Add a hook that runs the tests after Kiro's agent edits code.
  - Commit `.kiro/` with each ticket.
- **Nebius:**
  - Use Token Factory, which has an OpenAI-compatible API at `https://api.tokenfactory.nebius.com/v1/`.
  - T3 is the one AI function. Through it, Nebius reads and translates check-ins (T10), puts warnings in each reader's language (T9), and drafts insurance notes (T17).
  - Call it from the T0 backend, so the key never ships in the app or the repo.
  - Check that the credits cover Token Factory, and pick a model tested on Malay and Arabic (TODO verify).
- **Mobbin:**
  - The screens are drawn in SANAD UI v2. In each ticket, link the Mobbin flows behind its screens.
  - Before adding any new screen, save 2 or 3 reference flows to the shared team collection first.
  - Borrow patterns, not looks. Don't copy other apps' screens into the repo, and show them only briefly in the video.

When you make each issue, add four lines: its screen numbers in SANAD UI v2, the Kiro spec's name, the Mobbin links, and whether it uses Nebius.

## Backlog (one item = one issue ticket)

The UI is done. These tickets build the functions behind it: data, server functions, alerts and AI. They follow the UI's four rows:
1. **Highway crash:** SOS → family and mosque → volunteer → recovery.
2. **Flood:** warn → check in → map → allocate → aid → give.
3. **Zakat and Sadaqah,** for both situations.
4. **Supporting screens.**

- **Priority:** P0 is in the 3-minute demo. P1 comes once every P0 works. P2 is a stretch goal, or the roadmap.
- **Size** is a rough guess: S is under 2 hours, M is 2 to 4 hours, L is more than 4 hours.
- **Smallest version:** 18 P0 tickets is a lot for one day. Build every ticket's smallest version first, then grow them.

### Foundation

### T0 · Backend and shared data · P0 · M · Kai Li
- **What:** the one backend everyone builds on.
- **Functions:**
  - A database with live updates, so a change on one phone shows on another within seconds.
  - Records for people, trusted contacts, organisations, SOS alerts, check-ins, cases (anything that needs help), programs, donations, warnings and resources.
  - The status line above, the same for every case.
  - File storage for photos and voice clips.
  - Server functions for what the phone can't do safely: calling Nebius, timers and alerts.
  - Access rules on the server, so each person reads only what they're allowed to.
- **Smallest version:** the database and file storage, with demo data loaded by one script.
- **Done when:** a case made on phone A shows on phone B within a few seconds, and is still there after both apps restart. No key is in the app or the repo.
- **Blocks:** everything. Until it's ready, build on demo data.

### T1 · Accounts, roles and organisations · P0 · M · Celine
- **What:** who someone is, and what they may do.
- **Functions:**
  - Sign-in. An SOS or a check-in never waits for it.
  - Organisations of three kinds: NGO, mosque or surau, and zakat body. Two roles inside each: admin and member.
  - Verification (demo): apply → Under review → Verified, or Needs more info. A reviewer screen marked "(demo)".
  - NGO mode: "Acting as {NGO}" and "Post as {NGO}".
  - Server checks: only a verified organisation's admin can publish a money program. A mosque group that isn't verified can post volunteer calls and goods drives only.
- **Smallest version:** fixed demo accounts (a member of the public, Kasih Relief (demo), Surau Taman Rimbun (demo)) and the publish check.
- **Done when:** the server refuses a money program from an organisation that isn't verified, even if someone changes the app.
- **Depends on:** T0.

### T2 · Safety profile: trusted contacts, medical ID, consent · P0 · S · Neoh
- **What:** what the SOS and the check-in need to know in advance.
- **Functions:**
  - Trusted contacts, invited by link. A contact gets alerts only after they accept.
  - Medical ID: blood type, allergies, conditions such as asthma, and medicines.
  - Consent switches: share my place in an SOS or a check-in, record a voice clip in an SOS, attach medical info.
  - Read rules: only the person. Trusted contacts and the responder on their case can read it too, but only while the case is open.
- **Smallest version:** one demo profile with two contacts and asthma listed.
- **Done when:** a stranger's account can't read the profile, and a contact can read it only while an SOS is open.
- **Depends on:** T0, T1.

### T3 · AI on Nebius: read, translate, draft · P0 · M · Kai Li
- **What:** one server function that other tickets call. It runs on Nebius Token Factory.
- **Functions:**
  - Read free text in Malay, English or Arabic, and suggest the fields: what happened, how many people, what they need. The person confirms.
  - Translate a case or a warning into the reader's language, labelled "Translated by AI", with the original one tap away.
  - Draft insurance notes from the person's answers (for T17).
- **Smallest version:** translate only.
- **Done when:** a Malay check-in shows in English for the NGO, labelled "Translated by AI". If the AI fails, everything still works without it.
- **Depends on:** T0.
- **Note:** call it only from the server, never from the app. Don't send phone numbers or medical info to the AI.

### Situation 1 · Highway crash

UI row 1: SOS → family and mosque → volunteer → recovery.

### T4 · Crash SOS: countdown, last place, send · P0 · M · Kai Li
- **What:** after a possible crash, ask "Are you okay?". If there's no answer, send an SOS to the cloud.
- **Functions:**
  - Start with a **Simulate crash** button (demo) or the SOS button. Real crash detection isn't built.
  - A countdown (length TODO decide). "I'm okay" stops it and sends nothing. "Get help", or no answer, sends the SOS.
  - Save the SOS on the server with the time, the last place (how old and how exact), the address of that place, and medical info if the person allowed it.
  - Keep updating the last place while the SOS is open.
  - With no signal, keep it on the phone, show "Saved on this phone", and send it when signal returns.
- **Smallest version:** the countdown, and saving the SOS with the place.
- **Done when:** the SOS reaches the server with the place and its age, and "I'm okay" during the countdown sends nothing.
- **Depends on:** T0, T2.
- **Note:** always say "possible crash", never "crash detected". Turning a place into an address needs a service (TODO decide).

### T5 · SOS photos and voice clip · P0 · M · Kai Li
- **What:** a record of what happened, kept with the SOS.
- **Functions:**
  - Photos: the person, or someone with them, takes photos on the SOS screen. They upload to the SOS.
  - Voice clip: if the person turned it on in their profile, the phone records for a set time after the SOS is sent (TODO decide), with a "Recording" sign and a Stop button. It uploads to the SOS.
  - Only trusted contacts and the responder on the case can open them.
  - Delete them a set time after the SOS closes (TODO decide).
- **Smallest version:** photos only.
- **Done when:** a photo taken on phone A opens on the trusted contact's phone, and a stranger's account can't open it.
- **Depends on:** T4.
- **Note:** never record without the "Recording" sign. Recording with the screen off needs an Android foreground service (TODO verify on the test phone).

### T6 · Alert family, mosque and police · P0 · M · Neoh
- **What:** the SOS reaches the people who can help.
- **Functions:**
  - Trusted contacts who have Sanad get the alert in the app: who, where, when, and a map.
  - The nearby mosque or surau: the server finds mosque groups within a set distance (TODO decide) and alerts their members. They see the place and time. Medical info shows only to whoever takes the case (T7).
  - A live SOS link for people without Sanad: a web page with the last place, its age, the photos and the status. It stops working when the SOS closes.
  - **Call 999:** opens the phone's dialer with 999 filled in. The person presses call.
  - "I'm safe" from the person closes the SOS and tells everyone.
- **Smallest version:** the in-app alert to one trusted contact.
- **Done when:** an SOS from phone A shows on the contact's phone B within a few seconds, with the place and its age.
- **Depends on:** T2, T4. T18 adds push, so alerts arrive when the app is closed.
- **Note:** the app never dials 999 by itself, and nobody calls 999 while testing. Texting contacts who don't have Sanad needs an SMS service on the server and the person's OK in their profile (TODO decide).

### T7 · Responders take cases · P0 · M · Celine
- **What:** mosque volunteers and NGO members see open cases and take them. The flood uses this too.
- **Functions:**
  - A list of open cases near the responder, most urgent first (the priority comes from T12).
  - "I'm going": the case shows "Taken by {name}" to everyone else, so two people don't go to the same case.
  - Status updates (On the way, Arrived, Done) reach the person and their trusted contacts.
  - The person's medical info opens for the responder who took the case, and closes when the case ends.
- **Smallest version:** take a case, and mark it Done.
- **Done when:** if two responders tap "I'm going" at the same time, only one gets the case, and the other sees who took it.
- **Depends on:** T1, T4.

### T8 · Recovery: help with costs after a crash · P0 · S · Kai Li
- **What:** after the crash, a verified NGO or mosque raises money for the person's costs, such as medical bills.
- **Functions:**
  - Make a fundraising program from a closed SOS. The person must agree first, in their own app.
  - Hide the person's details unless they agree to show them.
  - From then on it's a normal program (T14). It can take Zakat if a zakat body approves it (T15).
- **Smallest version:** one demo help request, linked to the demo crash.
- **Done when:** the program can't be published until the person agrees.
- **Depends on:** T4, T14.

### Situation 2 · Flood

UI row 2: warn → check in → map → allocate → aid → give.

### T9 · Flood warnings by area · P0 · M · Neoh
- **What:** a verified organisation or a demo authority warns everyone in an area.
- **Functions:**
  - Post a warning: the area on a map, the level, what to do, and until when.
  - The server finds people whose saved area or last shared place is inside it, and alerts them. Home shows a banner.
  - The warning ends by itself at its end time.
  - Each person reads it in their own language (T3).
- **Smallest version:** one demo warning that shows a banner on phones inside the area.
- **Done when:** a phone outside the area never shows it, and it goes away after its end time.
- **Depends on:** T0, T1.
- **Note:** the sender in the demo is marked "(demo)". Real warnings need a source we may use (TODO verify).

### T10 · Check in: "Are you safe?" · P0 · M · Neoh
- **What:** after a warning, everyone answers in one tap, and people who need help say how urgent it is.
- **Functions:**
  - Three answers: "I'm safe", "I need help", and "I'm safe and can help".
  - "I need help" asks how urgent it is (Critical, Urgent, Can wait), health needs such as asthma, how many people, and what they need (water, food, medicine, a way out). Free text is also allowed, which T3 reads and translates.
  - "I'm safe and can help" asks what they can offer: a boat, a car, space, food or skills. These become resources on the map.
  - The person's place is attached if they allow it.
  - Family see each other's last answer and when it was given. Anyone who hasn't answered shows "No answer yet", never "Safe".
  - With no signal, keep it on the phone and send it when signal returns.
- **Smallest version:** the three answers, how urgent, and the place.
- **Done when:** an answer on phone A shows on the family board on phone B, and as a case in the NGO's list.
- **Depends on:** T2, T9.

### T11 · Map of people and resources · P0 · M · Neoh
- **What:** one map of who needs help, who can help, and where help is.
- **Functions:**
  - People who need help, coloured by priority.
  - People nearby who are safe and offered to help.
  - Resources: relief centres (Open, Full or Closed), supply points, and offers from T10.
  - A "near me" search by distance, run on the server.
  - Who sees what: NGO members and responders see exact places; family see their own family; everyone else sees rounded counts per area, with no names.
- **Smallest version:** pins for people who need help and for demo centres, seen from an NGO account.
- **Done when:** a member of the public can't get an exact place or a name from the map, even by calling the server directly.
- **Depends on:** T10.
- **Note:** demo centres are marked "(demo)". Real centre lists need an official source (TODO verify).

### T12 · Prioritise and allocate · P0 · M · Celine
- **What:** the NGO sees who needs help most, and sends what it has.
- **Functions:**
  - A priority for each case, from clear rules: the urgency the person chose, health needs such as asthma, how many people, and how long they've waited. It shows the reason, for example "Critical: asthma, 3 people".
  - The rules can raise a priority but never lower what the person chose. Only an NGO member can lower it, with a reason.
  - Stock: what the NGO has, plus offers from people who can help.
  - Allocate: send stock or a helper to a case. Stock goes down, and other NGOs see "Taken by {NGO}".
- **Smallest version:** the sorted list with reasons, and allocating one item.
- **Done when:** the same case always gets the same priority, and stock never goes below zero.
- **Depends on:** T7, T10.

### T13 · Aid delivered · P0 · S · Celine
- **What:** close the loop when help arrives.
- **Functions:**
  - The helper marks "Delivered" with a short receipt code.
  - The person taps "Received", or reports that nothing came.
  - A view of areas with open cases and no help for a set time, so no one is forgotten.
- **Smallest version:** Delivered, then Received.
- **Done when:** a case closes only when the person taps Received, or when an NGO member closes it with a reason.
- **Depends on:** T12.

### Both situations

### T14 · Give: programs, donations and progress · P0 · M · Celine
- **What:** programs people can give to or join, and the money and goods that come in.
- **Functions:**
  - Three kinds of program: fundraising, volunteering, and charity events. Each has a title, a photo, an organiser, and the details its share card needs (T16).
  - Give money (demo payment), goods (a drop-off code) or time (apply to volunteer; the organiser approves).
  - The server adds up the total raised from the donations. Nobody types it in.
  - Updates from the organiser about what the money bought.
  - **Report this program**.
- **Smallest version:** one fundraising program, a demo payment, and the progress bar.
- **Done when:** a demo payment moves the progress bar on every phone, and the payment screen and receipt say "Demo, no real payment".
- **Depends on:** T1.

### T15 · Zakat and Sadaqah · P0 · S · Celine
- **What:** give the right way, in both situations, within the Muslim community.
- **Functions:**
  - Choose Zakat or Sadaqah before paying, with one line about each.
  - Zakat goes only to programs run or approved by a zakat body. The program shows which body approved it, and which asnaf group it helps.
  - Zakat and Sadaqah totals are kept apart for each program, and on each receipt.
  - Mosque groups share programs with their members.
- **Smallest version:** the choice, and separate totals on one demo program.
- **Done when:** the app won't take Zakat for a program that no zakat body approved.
- **Depends on:** T14.
- **Note:** in Malaysia, zakat is run by each state's religious authority (TODO verify which bodies may collect it, and how a program gets approved). There's no zakat calculator in the app; link to the zakat body's own (TODO verify). Demo bodies are marked "(demo)".

### T16 · Share cards · P0 · M · Neoh
- **What:** a card anyone can share for a program, with the Sanad logo at the top or bottom.
- **Functions:**
  - Fundraising card: a photo of the incident, the target amount, the amount raised, and a progress bar.
  - Volunteering card: a photo, the place, the time, how many people are needed, and the organiser.
  - Charity event card: the venue, the time, the theme, the organiser, and the event details.
  - Make the card image from the program's current data, so the numbers are never out of date.
  - A public link for each program. It opens a web page showing the card, so WhatsApp, Telegram, Facebook and Threads show a preview. Instagram gets the image, and the link goes in the text.
  - Share through Android's share sheet, which lists the apps on the phone.
- **Smallest version:** the fundraising card as an image, shared through the share sheet.
- **Done when:** a card shared to WhatsApp shows the same amount as the app at that moment, and its link opens the program.
- **Depends on:** T14.
- **Note:** the organiser confirms they may use the photo. No faces of people in need without their OK. The link needs a web address (TODO decide).

### T17 · Insurance and Takaful help · P0 · M · Kai Li
- **What:** help people claim what they're owed, when they're in shock and may forget details. After a crash: medical and motor. After a flood: home and car.
- **Functions:**
  - A checklist of what insurers usually need: when, where, what happened, photos, injuries, others involved, witnesses, and the police report number (TODO verify the list with insurers).
  - Kinds of insurance and Takaful, and what each usually covers.
  - Insurers' and Takaful operators' contact numbers, each with its source and the date it was checked.
  - **What to tell the agent:** the person answers the checklist, and T3 drafts a clear description in their language, marked "Drafted by AI, check before you send". It never adds facts.
  - The notes stay private to the person, with a button to copy or share them.
- **Smallest version:** the checklist and the AI draft.
- **Done when:** the draft names every missing item, and has nothing the person didn't say.
- **Depends on:** T3, T4.
- **Note:** information only, not advice. Sanad isn't an insurer or an agent. Add no contact number or cover detail until it's checked against an official source (TODO verify). Check the deadline for a police report after a crash (TODO verify).

### Later (P1 and P2)

| Ticket | What | Priority | Owner |
|---|---|---|---|
| T18 · Activity and push | Activity lists what each person sent, gave or joined, with its status. Push for SOS alerts, warnings and status changes; each kind has an off switch, and one event never notifies twice. | P1 · M | Celine |
| T19 · Offline: SMS and QR | With no data, offer "Send by SMS" with a short code; the person presses send. Pass saved check-ins from phone to phone by QR code. | P1 · M | Neoh |
| T20 · Signed updates | Warnings and NGO updates carry a signature the app checks offline: "Signed by {NGO}". A signature proves who posted it, not that it's true. | P1 · M | Kai Li |
| T21 · Official centres and safe routes | Official relief-centre lists and risk areas, and a route that avoids confirmed hazards, marked "Advice only. Follow the authorities." | P2 · L | Celine |
| T22 · Weather alerts | Official weather warnings with their source and time. Never a made-up forecast. | P2 · M | Kai Li |
| T23 · Hazard reports | Road flooded, bridge closed, landslide. Each shows "Reported" until a verified NGO confirms it. | P2 · S | Neoh |

### Who does what

These are proposed owners; swap freely when you make the tickets.

| Person | Area | P0 | Later |
|---|---|---|---|
| Kai Li | Backend, crash SOS, AI and insurance | T0, T3, T4, T5, T8, T17 | T20, T22 |
| Neoh | Safety profile, alerts, flood check-in, map and share cards | T2, T6, T9, T10, T11, T16 | T19, T23 |
| Celine | Roles, responders, allocation, giving and Zakat | T1, T7, T12, T13, T14, T15 | T18, T21 |

**Where people hand over to each other:**
- Kai Li's T0 comes first. Until it's ready, everyone builds on demo data.
- Celine's T1 and Neoh's T2 come next; most tickets need them.
- Kai Li's T4 (SOS) feeds Neoh's T6 (alerts) and Celine's T7 (responders).
- Neoh's T10 (check-in) feeds Celine's T12 (allocate).
- Celine's T14 (give) feeds Kai Li's T8 (recovery) and Neoh's T16 (share cards).
- Kai Li's T3 (AI) is used by T9, T10 and T17.

**Build order for the demo:** T0 → T1 and T2 → T4, T10 and T14 → the smallest version of every other P0 → grow each one → Later.

### Where the earlier list went

This backlog replaces the earlier T0–T26 list. Nothing was dropped:

| Earlier | Now |
|---|---|
| T0 Shared data | T0 |
| T1 Report an incident | T4 (SOS), T10 (check-in) |
| T2 Status line and Activity | T0 (status line), T18 (Activity) |
| T3 NGO mode, T5 NGO verification, T7 Mosque groups | T1 |
| T4 Give | T14 |
| T6 AI on Nebius | T3 |
| T8 Medical ID, T9 Trusted contacts | T2 |
| T10 Signed updates | T20 |
| T11 Crash SOS | T4, T5, T6 |
| T12 Insurance and Takaful | T17 |
| T13 QR relay, T15 SMS fallback | T19 |
| T14 Local risk check | T12 |
| T16 Family check-in, T17 Last known location | T10, T4 |
| T18 Early warnings | T9 |
| T19 Weather alerts | T22 |
| T20 Notifications | T18 |
| T21 Risk map, T23 Evacuation centres, T24 Safe routes | T11 (demo centres), T21 |
| T22 Hazard reports | T23 |
| T25 Resource allocation | T12 |
| T26 Fair distribution | T13 |

## Not now (roadmap)

- Real payments. Sanad shouldn't hold money; link to the NGO's own official payment page.
- Real Zakat payments, through the zakat body's own system.
- Real document review by an authority.
- More roles inside an NGO.
- Real crash detection on real drives (T4 uses a Simulate crash button).
- Phone-to-phone relay over Bluetooth or Wi-Fi Direct (T19 uses QR codes only).

## Open questions

- Which backend to use for T0. It needs live updates, file storage, server functions and push (T18). TODO decide.
- Which Nebius model reads Malay and Arabic well enough (T3). TODO verify.
- Which service turns a place into an address (T4), and which sends SMS from the server (T6). TODO decide.
- How long the SOS countdown is, how long a voice clip runs, and how long photos and clips are kept (T4, T5). TODO decide.
- The web address for share links (T16). TODO decide.
- Which official sources we may use for warnings, relief centres and weather (T9, T11, T21, T22). TODO verify what each one publishes and its terms of use.
- Malaysian rules for charity fundraising, and which registration numbers to show (T1, T14). TODO verify.
- Which bodies may collect Zakat, and how a program gets approved for it (T15). TODO verify.
- What insurers need after a crash or a flood, their contact numbers, and the police report deadline (T17). TODO verify.
- Who reviews organisations outside the demo?
- Should SOS and check-in without sign-in have a limit, to stop spam?

## Demo data

All names are made up and marked "(demo)": for example Kasih Relief (demo), Taman Rimbun residents (demo) and Surau Taman Rimbun (demo). No real NGO names, no real amounts and no invented statistics.
