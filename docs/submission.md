# Submission form: answers to paste

**Draft. Nothing has been submitted.** Target 3:00 pm MYT, hard deadline 3:30 pm MYT.

Before you paste:

- Delete every `[TODO verify …]` note. If the proof isn't there, delete the claim with it.
- Only call something live if its ★ test passed (final.md §12), or, for the parts after Crash SOS, if it is mounted in `server/src/app.js` and its tests pass (see the table in the README).
- TODO verify: check each field's word limit on the real form. A short description is below in case a field is small.

## Project name

SANAD

## Track

Community-Led Crisis Response

## Tagline

When your phone goes silent, your community checks on you.

## One-line summary

SANAD is a community crisis app for Malaysia: if a driver's phone goes silent after a possible impact or a sudden stop, our server alerts their family and the local mosque volunteer team at the same time; flood warnings and check-ins, giving with QR receipts and share cards run on the same server, and the rest of the aid and zakat network is a clickable prototype.

## Description

SANAD connects Rakyat (the public) with mosques, NGOs and community volunteers before, during and after a crisis. Today we built Crash SOS end to end, and the first flood and giving parts on the same server.

**Working build: Crash SOS.** A driver starts a monitored trip. The phone sends heartbeats to an independent server. The server checks every trip every 10 seconds, with or without the phone. It raises an alert in two cases. R1: the phone reports a possible impact, and nobody taps "I'm safe" within 30 seconds. R2: the phone goes silent after a sudden stop at speed. The alert goes to the trusted contact and the mosque volunteer team at the same time, even after the phone stops working. Silence after normal driving raises no alert.

The alert shows the last known location, its accuracy and its age. It never claims a confirmed crash. The family marks each step they take. The mosque coordinator verifies with four checks, assigns a volunteer and closes the case. Both see one shared record and timeline. The alert goes out at once from a fixed English and Malay template. An open model on Nebius then rewrites the wording from the facts only; if it fails, the template stays. [TODO verify: S7 merged and a real Nebius output logged; otherwise cut these two sentences down to "The alert goes out at once in English and Malay."] A volunteer page takes the case from "on my way" to a report. The family gets a script to read to the 999 operator, with the facts from the alert; they place the call themselves. A driver with no signal can show the SOS as a QR code for a passer-by to upload. In the demo, the phone is a labelled web simulator, and all people and places are made up.

**Also running on the same server.** Demo sign-in (name and phone, no SMS code) with verified organisations, and a safety profile with trusted contacts and a medical ID. Flood warnings from a verified organisation, "I'm safe" or "I need help" check-ins with health needs that work offline, a responder map, and hazard reports that stay "Reported" until a verified NGO confirms them. Programs where donors give only what is still needed, with a QR receipt from pledge to drop-off, and share cards that show the same figures as the app. Push alerts and payments are simulated and labelled: no push service is chosen yet, and no money moves.

**Clickable UI prototype (not built yet).** A photo or voice note with the SOS, recovery support for the family (medical aid, an insurance checklist, fundraising and zakat help), relief-centre stock allocation, and zakat. Zakat goes through the official state zakat body. SANAD never holds zakat money.

**Hard limit.** If the phone dies or loses signal before any abnormal reading reaches the server, no alert can be raised. SANAD never calls 999 by itself.

We wrote the requirements first. Kiro turned them into a design and task list after the first code was built.

### Short version (if the field is small)

If a driver's phone goes silent after a possible impact or a sudden stop, SANAD's server alerts their family and the mosque volunteer team at the same time. The alert shows only the last known spot and never claims a crash; the mosque team verifies, sends a volunteer and closes the case. Live today: the server, the rules, a web driver simulator, the family inbox, the mosque view and volunteer tasks, plus flood warnings, check-ins, hazard reports, giving with QR receipts and share cards on the same server. Push and payments are simulated. Recovery support, allocation and zakat are a clickable prototype.

## Tools used

Paste this block. Delete any line whose proof is missing.

```
Claude Code — wrote the trip API, web driver simulator, shared incident record, family Contact Inbox and mosque Coordinator View (S2, S4, S5, S6), joined them to the server and worker; wrote volunteer tasks, accounts, safety profile, push alerts and the 999 script card, flood warnings, flood check-in, programs and QR receipts, share cards, offline QR relay and hazard reports (T1, T2, T6, T7, T9, T10, T14, T16, T18, T19, T23) with their tests; and drafted the README and docs
Claude (claude.ai) — clickable UI prototype, SANAD UI v2   [TODO verify: confirm with whoever made it]
Kiro — turned our written requirements into a design and tasks in .kiro/specs/crash-sos, after the first code was built
Nebius Token Factory — open model rewrites each alert in English and Malay from fixed facts; fixed template as fallback   [TODO verify: one real output and one fallback in the logs; name the model]
Node.js, Express, SQLite — independent monitoring server and shared incident record
HTML, JavaScript, Leaflet, OpenStreetMap — the web pages (simulator, inbox, mosque view, warnings, check-in, hazards, programs and more) and the street map
```

## Note for the judges (if the form has a field for it)

Before the event, we built an earlier prototype of the same idea with Claude Code (github.com/NEOHXY/sanad). It is not part of this entry. This repo is a fresh build, started on 19 Dec 2026 at the event.

## Links

| Field | Value |
|---|---|
| GitHub repo | https://github.com/NEOHXY/sanad-app (Public: opens without signing in) |
| Commit hash | TODO: run `git rev-parse HEAD` on `main` after the last merge |
| Demo video | TODO: YouTube Unlisted or Public link, checked in a private window |
| UI prototype | https://claude.ai/artifact/QSU4Lb9RaBRVTpBua3UGHi (TODO verify: opens when logged out) |

## Team

TODO: team name and members, exactly as registered.

## Checklist (final.md §13)

- [ ] Project name **SANAD** (not "∞Bridge"); track **Community-Led Crisis Response**
- [ ] One-line summary (§1), description (§2), tools used (§3)
- [ ] GitHub repo set to **Public**; `.kiro/specs/crash-sos/` committed
- [ ] Demo video 2–3 min on YouTube (Unlisted/Public), checked in a private window
- [ ] Optional: commit hash (`git rev-parse HEAD`)
- [ ] Video names the tools and says what is live vs prototype
- [ ] Submit by 3:00 pm; hard deadline 3:30 pm MYT
