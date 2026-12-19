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

### Suggested split for three people

| Lane | Tickets | Load |
|---|---|---|
| A · Public side | T1, T2, T8, T9 | 2 M + 2 S |
| B · NGO and giving | T3, T4, T5, T7, T10 | 3 M + 2 S |
| C · Data and AI | T0, T6, then T11 and T12 | 2 M, plus the stretch items |

Build order for the demo: T0 → T1 → T2 → T3 → T4 → T5, T6 and T7 → the P1 tickets → the P2 tickets.

## Not now (roadmap)

- Real payments. Sanad shouldn't hold money; link to the NGO's own official payment page.
- Real document review by an authority.
- More roles inside an NGO.
- Real crash detection on real drives (T11 stays simulated).

## Open questions

- Which shared backend to use for T0, and so for the Nebius call in T6. TODO decide.
- Which Nebius model reads Malay and Arabic well enough. TODO verify.
- Malaysian rules for charity fundraising and public collections, and which registration numbers to show. TODO verify.
- Who reviews NGOs outside the demo?
- Should reporting without sign-in have a limit, to stop spam?

## Demo data

All names are made up and marked "(demo)": for example Kasih Relief (demo) and Taman Rimbun residents (demo). No real NGO names, no real amounts and no invented statistics.
