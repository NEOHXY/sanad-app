# Roles and flows

A design note for Kiro specs. Written on 19 Dec 2026. When you start a spec, add this file to Kiro's chat as context (type `#` and pick the file).

## The idea in one line

One account. Everyone starts as **public**. NGO tools live in a separate **NGO mode** that verified members switch into.

## Roles

No role picker at sign-up. Abilities unlock as people do things.

| Role | How you get it | What it unlocks |
|---|---|---|
| Public | Open the app | Report an incident, give money or goods, join a program |
| Volunteer | Join a program; the NGO approves you | That program's tasks, check-in, hours |
| NGO member | Invited by the NGO's admin | Switch into NGO mode |
| Verified NGO | Apply with registration details; reviewed | Publish money (fundraising) programs |
| Community group | Any user sets one up, for example a mosque or surau committee; no review | Volunteer calls and goods drives, never money appeals |

Inside an NGO there are only two roles:
- **Admin:** invites people, applies for verification, publishes money programs.
- **Member:** handles reports, approves volunteers, posts updates.

## Screens

**Public mode.** Tabs: Home, Give, Activity, Me.
- Home: the current crisis, a big red **Report an incident** button, and programs nearby.
- Give: **Give money**, **Give goods**, **Give time** (volunteering lives here).
- Activity: everything this person sent, gave or joined, each with its status.
- Me: profile, language, and **Switch to {NGO}** for NGO members.

**NGO mode.** Tabs: Today, Reports, Programs, Team.
- A coloured bar is always on top: "Acting as {NGO}", with a **Switch** button.
- Every publish button names who posts: "Post as {NGO}".

## Flows

All flows share one status line, with the same words and chips everywhere:

**Saved on this phone** (no signal yet) → **Sent** → **Seen** → **In progress** → **Done** (or **Closed**, with a reason)

| Flow | Who starts it | Steps in plain words |
|---|---|---|
| Report an incident | Anyone, no sign-in | What happened, where, how many people, a photo if any. AI suggests the details and the person confirms → Sent → an NGO or group marks Seen → In progress → Done |
| Give money | Public | Pick a verified program → amount → simulated payment → receipt → program updates show where it went |
| Give goods | Public | Pick a goods drive → what and how much → drop-off code → the program marks it received |
| Give time | Public | Pick a program → apply (name, phone, skills) → NGO approves → tasks and check-in → hours logged |
| Publish a program | NGO member or community group | Type (money, goods, volunteers), title, goal, place, dates → preview → publish. Money needs a verified NGO and an admin |
| Verify an NGO | NGO admin | Name, registration number, contact person, documents → Under review → Verified, or Needs more info |

## Trust

- Tapping the **Verified NGO** badge opens a sheet: who checked it, when, and the registration number. Say what it means (the organisation is real and registered) and what it doesn't (it isn't a promise about how money is spent).
- Every program page shows: the goal, what came in so far, updates, what the money or goods are for, and **Report this program**.
- Community groups show a grey **Community group** tag, never the verified badge.

## Rules to keep (ready for EARS requirements)

- WHEN a user opens Report THE SYSTEM SHALL let them send it without signing in.
- WHEN there is no signal THE SYSTEM SHALL save the report on the phone, show "Saved on this phone", and send it when signal returns.
- WHEN a user acts for an NGO THE SYSTEM SHALL show "Acting as {NGO}" on every screen in NGO mode.
- WHEN a user publishes from NGO mode THE SYSTEM SHALL label the button with the NGO's name.
- WHEN an organisation is not a verified NGO THE SYSTEM SHALL NOT let it publish a money program.
- WHEN a member who is not an admin publishes a money program THE SYSTEM SHALL send it to an admin to approve.
- WHEN a payment is made in the demo THE SYSTEM SHALL show "Demo, no real payment" on the payment screen and the receipt.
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
  - It's used by T6 (read and translate reports), T14 (refine the risk rating when online) and T20 (alerts in each reader's language).
  - Call it from the T0 backend, so the key never ships in the app or the repo.
  - Check that the credits cover Token Factory, and pick a model tested on Malay and Arabic (TODO verify).
- **Mobbin:**
  - Before building a screen, save 2 or 3 reference flows to a shared team collection, and paste the links into the ticket.
  - Borrow patterns, not looks.
  - Don't copy other apps' screens into the repo, and show them only briefly in the video.

When you make each issue, add three lines: the Kiro spec's name, the Mobbin links, and whether it uses Nebius.

## Backlog (one item = one issue ticket)

- **Priority:** P0 is in the 3-minute demo. P1 is next, once every P0 works. P2 is a stretch goal, shown only as simulated, or left on the roadmap.
- **Size** is a rough guess: S is under 2 hours, M is 2 to 4 hours, L is more than 4 hours.
- Each ticket should become one Kiro spec, and should end with the Activity tab showing its items.

### T0 · Shared data for reports and programs · P0 · M
- **What:** one shared store, so a report sent from one phone reaches the NGO's phone, and programs reach donors.
- **Done when:** a report sent on phone A shows up on phone B within a few seconds, and is still there after both apps restart.
- **Blocks:** T1 to T6.
- **Note:** pick the service as a team (TODO decide). Keep every key out of the app and the repo.

### T1 · Report an incident · P0 · M
- **What:** report with no sign-in: what happened, where, how many people, who is at extra risk, and an optional photo.
- **Done when:** WHEN there is no signal THE SYSTEM SHALL save the report, show "Saved on this phone", and send it when signal returns.
- **Depends on:** T0.

### T2 · Status line and Activity (community response tracking) · P0 · S
- **What:** the same chips everywhere: Saved on this phone, Sent, Seen, In progress, Done or Closed. Activity lists everything a person sent, gave or joined.
- **Done when:** when the NGO changes a report's status, the reporter's Activity shows the new status.
- **Depends on:** T0, T1.

### T3 · NGO mode · P0 · M
- **What:** Switch to {NGO}, the "Acting as {NGO}" bar, a Reports inbox (mark Seen, assign a volunteer, mark Done), and publishing programs with "Post as {NGO}".
- **Done when:** one person can switch between public and NGO mode in one tap, and every NGO screen shows the bar.
- **Depends on:** T0, T2.

### T4 · Give, with donation transparency · P0 · M
- **What:** a program list with badges; give money (demo), goods (drop-off code) or time (apply to volunteer). Each program page shows the goal, what came in so far, updates, and **Report this program**.
- **Done when:** a demo payment shows "Demo, no real payment", and the donor sees the program's update about what the money bought.
- **Depends on:** T0, T3.

### T5 · NGO verification (demo) · P0 · S
- **What:** an application form, then Under review, then Verified or Needs more info. A reviewer screen marked "(demo)". Tapping the badge opens a sheet saying who verified the NGO, when, and what verified means.
- **Done when:** only a verified NGO's admin can publish a money program.
- **Depends on:** T3.

### T6 · AI reads and translates reports (multilingual AI notifications, on Nebius) · P0 · M
- **What:** AI reads a report typed in Malay, English or Arabic and suggests the type, the number of people and who is at risk; the person confirms. The NGO reads it in their own language. Status alerts go out in each reader's language.
- **Done when:** a Malay report shows in English for the NGO, labelled "Translated by AI", with the original one tap away. If the AI fails or there's no signal, the plain form still works.
- **Depends on:** T0, T1.
- **Note:** use Nebius Token Factory (OpenAI-compatible API). Call it from the shared backend, so the key never ships in the app. Test that the model handles Malay and Arabic well (TODO verify).

### T7 · Mosque and surau groups · P0 · S
- **What:** a "Mosque or surau" type of community group. The demo has "Surau Taman Rimbun (demo)" posting a volunteer call and a goods drive.
- **Done when:** a mosque group can post volunteer calls and goods drives, but not money appeals unless it is also a verified NGO.
- **Depends on:** T4.

### T8 · Medical ID · P1 · S
- **What:** blood type, allergies, conditions, medicines and an emergency contact. It stays on the phone.
- **Done when:** WHEN a user sends a report THE SYSTEM SHALL ask before attaching medical info, and send only what they tick. Medical info never shows on public lists or program pages.

### T9 · Trusted contacts and "I'm safe" (trusted contact network) · P1 · M
- **What:** the user picks a few trusted contacts. "I'm safe" and "I need help" send them a message with the time and the place.
- **Done when:** the contact gets the message with the place and time. The user always presses send; nothing is sent silently.

### T10 · Signed official updates (digital signature verification) · P1 · M
- **What:** a verified NGO's updates are signed with the NGO's key. The app checks the signature, even offline, and shows "Signed by {NGO}". If the text was changed, it shows "Not verified".
- **Done when:** changing one letter of a signed update makes it fail the check.
- **Depends on:** T5.
- **Note:** a signature proves who posted it and that nobody changed it, not that it's true. Say so in the app.

### T11 · Crash SOS and welfare check · P2 · L (stretch, simulated)
Split this into three tickets:
- **T11a · Trip mode and heartbeat:** start a trip with a trusted contact and an arrival time. The phone reports to the server while the trip runs. "Monitoring on" shows only after the server confirms it.
- **T11b · Possible impact, with false-alarm prevention:** a simulated impact shows a 30-second prompt with "I'm safe" and "Get help". Cancelling stops the alert.
- **T11c · Welfare check:** if the phone goes quiet after a possible impact, the server alerts the trusted contact with the last place and how old it is. The contact marks "Reached them" or "Couldn't reach".
- **Depends on:** T0, T9.
- **Note:** the sensor readings are simulated, and the thresholds are untested. Always say "possible impact", never "crash detected".

### T12 · Insurance and Takaful help · P2 · S (information only)
- **What:** one page per crisis type: which records to keep (photos, receipts) and where to ask for help.
- **Done when:** the page makes no claims and gives no advice, and every scheme named on it has been checked (TODO verify).

### From the reference projects

These tickets fill the gaps the reference projects showed. None of them is in the 3-minute demo. Start them only once every P0 works.

**Offline and family safety**

### T13 · Phone-to-phone relay (SafeLink) · P1 · M
- **What:** a phone with no signal passes its saved reports to another phone by QR code. Whichever phone gets signal first sends them.
- **Done when:** a report saved on phone A and scanned by phone B reaches the NGO once B has signal. It shows only once, even if both phones send it.
- **Depends on:** T0, T1.
- **Note:** carry as little as possible: no phone numbers, no medical info. Never show "help is coming" just because a report was passed on. Bluetooth or Wi-Fi Direct relay needs real phones; leave that for later.

### T14 · Local risk check (SafeLink) · P1 · S
- **What:** simple rules on the phone, with no AI and no signal needed, rate each report Critical, Urgent or Normal. They use the need, the number of people, who is at risk, and words like "trapped" in all three languages. The app shows why, for example "Critical: elderly, water rising".
- **Done when:** the same report gets the same rating offline and online. The person can change the rating, and a low rating never blocks sending.
- **Depends on:** T1. T6 can refine the rating when online.

### T15 · SMS fallback (iCalamity) · P1 · S
- **What:** when there's no data but SMS works, offer "Send by SMS". It's a short message with the report code, the need, the number of people and the place, to the NGO's hotline or a trusted contact.
- **Done when:** the SMS app opens with the message filled in, and the user presses send. Activity marks it "SMS started", because the app can't confirm the SMS went through.
- **Depends on:** T1, T9.
- **Note:** don't assume 999 accepts SMS. The app never sends an SMS by itself.

### T16 · Family check-in (iCalamity) · P1 · M
- **What:** a family circle built on trusted contacts. Anyone can ask "Are you safe?", and each person answers in one tap: "I'm safe" or "I need help". A family board shows each person's last answer and when they gave it.
- **Done when:** an answer on one phone shows on the family board on another. Someone who hasn't answered shows "No answer yet", never "Safe".
- **Depends on:** T0, T9.

### T17 · Last known location (iCalamity) · P1 · S
- **What:** with the user's OK, check-ins and reports keep the last place shared, with how old and how exact it is, for example "12 min ago, about 30 m".
- **Done when:** family and the NGO handling the case see the last place and its age. With no GPS fix it says "Place unknown". Nobody else sees it.
- **Depends on:** T16. T11c uses it too.

**Warnings**

### T18 · Early warnings (ISDApp) · P1 · M
- **What:** a verified NGO or a demo authority posts a warning: the area, the level, what to do, and until when. People in that area see a banner on Home.
- **Done when:** a warning shows only inside its area and only until it ends. It carries "Signed by {sender}" from T10.
- **Depends on:** T5, T10.
- **Note:** in the demo the sender is marked "(demo)". Real official warnings need a source we're allowed to use (TODO verify).

### T19 · Weather alerts (ISDApp) · P2 · M
- **What:** official weather warnings for the user's area, each with its source and time.
- **Done when:** every alert names its source and time. With no feed, the screen says so instead of guessing.
- **Note:** first find out which official feed exists and its terms of use (TODO verify). Never make up a forecast.

### T20 · Proactive notifications (ISDApp) · P1 · M
- **What:** push notifications for a warning in your area, a status change on your report, and a new volunteer call that fits your skills. The last one also closes the skill-matching gap.
- **Done when:** each kind can be turned off in Me, and the same event never notifies twice.
- **Depends on:** T0, T2, T18.

**Maps and evacuation**

### T21 · Risk map (A-Prometheus) · P2 · M
- **What:** a map with areas marked by risk, such as flooded or landslide-prone, drawn by a verified NGO or a demo authority. Reports show as pins rounded to about 200 m.
- **Done when:** each area shows who drew it and when, and exact homes never show.
- **Depends on:** T5, T22.
- **Note:** real hazard data needs a source we're allowed to use (TODO verify).

### T22 · Hazard reports (A-Prometheus) · P1 · S
- **What:** a quick report type for hazards: road flooded, bridge closed, landslide, fallen power line. Each shows as "Reported" until a verified NGO confirms it.
- **Done when:** a confirmed hazard shows who confirmed it and when. An old hazard fades after a set time unless someone confirms it again.
- **Depends on:** T1, T5.

### T23 · Evacuation centres (A-Prometheus) · P1 · M
- **What:** relief and evacuation centres posted by NGOs. Each is Open, Full or Closed, lists what it has (water, food, medical) and shows how far it is. Home shows the nearest open centre.
- **Done when:** a Full or Closed centre never shows as the nearest open one, and each status shows when it was last updated.
- **Depends on:** T0, T3.
- **Note:** real centre lists need an official source (TODO verify). Demo centres are marked "(demo)".

### T24 · Safe routes (A-Prometheus) · P2 · L
- **What:** a suggested route to the nearest open centre that avoids confirmed hazards.
- **Done when:** the route never crosses a confirmed hazard, and the screen says "Advice only. Follow the authorities."
- **Depends on:** T22, T23.
- **Note:** needs road data, a routing service and signal. Leave it on the roadmap if time runs out.

**Fair sharing of aid**

### T25 · Resource allocation (Padayon) · P1 · M
- **What:** NGO mode shows needs (from reports and program goals) beside the goods received, and lets the NGO split goods across places. When one NGO takes a need, the others see "Taken by {NGO}", so two groups don't send the same thing.
- **Done when:** a need taken by one NGO shows as taken to every other NGO within a few seconds.
- **Depends on:** T3, T4.

### T26 · Fair distribution (Padayon) · P2 · M
- **What:** a view of which areas have had help and which haven't, and for how long, with risk groups first. Each hand-out gets a receipt code, so the same household isn't counted twice.
- **Done when:** an area with open reports and no help for a set time is flagged. The public view shows counts per area, never names.
- **Depends on:** T25.

### Who does what

These are proposed owners; swap freely when you make the tickets. Each person owns one area, so tickets that depend on each other mostly stay with one person.

| Person | Area | P0 | P1 | P2 |
|---|---|---|---|---|
| Neoh | Public side and offline | T1, T2, T7 | T8, T9, T13, T15, T16, T22 | — |
| Celine | NGO, giving and places | T3, T4, T5 | T17, T23, T25 | T21, T24, T26 |
| Kai Li | Data, AI, trust and warnings | T0, T6 | T10, T14, T18, T20 | T11, T12, T19 |

**Where people hand over to each other:**
- Kai Li's T0 comes first, because everyone else's P0 tickets depend on it.
- Neoh's T9 (trusted contacts) is needed by Kai Li's T11, Neoh's T15 and T16, and Celine's T17.
- Kai Li's T10 (signatures) is needed by T18 (warnings).

**Build order for the demo:** T0 → T1 → T2 → T3 → T4 → T5, T6 and T7. Then the P1 tickets, then the P2 tickets.

## Not now (roadmap)

- Real payments. Sanad shouldn't hold money; link to the NGO's own official payment page.
- Real document review by an authority.
- More roles inside an NGO.
- Real crash detection on real drives (T11 stays simulated).
- Phone-to-phone relay over Bluetooth or Wi-Fi Direct (T13 uses QR codes only).

## Open questions

- Which shared backend to use for T0, and so for the Nebius call in T6. TODO decide.
- Which official sources we may use for warnings, weather, hazard areas and evacuation centres (T18, T19, T21, T23). TODO verify what each one publishes and its terms of use.
- Which push notification service to use for T20. TODO decide.
- Which Nebius model reads Malay and Arabic well enough. TODO verify.
- Malaysian rules for charity fundraising and public collections, and which registration numbers to show. TODO verify.
- Who reviews NGOs outside the demo?
- Should reporting without sign-in have a limit, to stop spam?

## Demo data

All names are made up and marked "(demo)": for example Kasih Relief (demo) and Taman Rimbun residents (demo). No real NGO names, no real amounts and no invented statistics.
