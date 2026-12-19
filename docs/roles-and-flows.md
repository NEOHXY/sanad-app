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
| Community group | Any user sets one up; no review | Volunteer calls and goods drives, never money appeals |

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
| Report an incident | Anyone, no sign-in | What happened, where, how many people, a photo if any → Sent → an NGO or group marks Seen → In progress → Done |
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

## Suggested specs, in order

1. **Report an incident** with the status line, including "Saved on this phone".
2. **Give:** program list with badges, simulated donation, goods pledge, volunteer sign-up.
3. **NGO mode:** switching, Reports inbox, publishing programs.
4. **Verification:** application form and a reviewer screen marked "(demo)".

Each spec should end with the Activity tab showing its items.

## Not now (roadmap)

- Real payments. Sanad shouldn't hold money; link to the NGO's own official payment page.
- Real document review by an authority.
- More roles inside an NGO.

## Open questions

- Malaysian rules for charity fundraising and public collections, and which registration numbers to show. TODO verify.
- Who reviews NGOs outside the demo?
- Should reporting without sign-in have a limit, to stop spam?

## Demo data

All names are made up and marked "(demo)": for example Kasih Relief (demo) and Taman Rimbun residents (demo). No real NGO names, no real amounts and no invented statistics.
