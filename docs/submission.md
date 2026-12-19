# Submission form: answers to paste

**Draft. Nothing has been submitted.** Target 3:00 pm MYT, hard deadline 3:30 pm MYT.

Before you paste:

- Delete every `[TODO verify …]` note. If the proof isn't there, delete the claim with it.
- Only call something live if its ★ test passed (final.md §12).
- TODO verify: check each field's word limit on the real form. A short description is below in case a field is small.

## Project name

SANAD

## Track

Community-Led Crisis Response

## Tagline

When your phone goes silent, your community checks on you.

## One-line summary

SANAD is a community crisis app for Malaysia: if a driver's phone goes silent after a possible impact or a sudden stop, our server alerts their family and the local mosque volunteer team at the same time; the wider aid, donation and zakat network is shown as a clickable prototype.

## Description

SANAD connects Rakyat (the public) with mosques, NGOs and community volunteers before, during and after a crisis. Today we built one part of it for real: Crash SOS.

**Working build: Crash SOS.** [TODO verify: S2, S3 and S4 merged and ★1 to ★4 passed. Anything that didn't pass moves to the prototype paragraph.] A driver starts a monitored trip. The phone sends heartbeats to an independent server. The server checks every trip every 10 seconds, with or without the phone. It raises an alert in two cases. R1: the phone reports a possible impact, and nobody taps "I'm safe" within 30 seconds. R2: the phone goes silent after a sudden stop at speed. The alert goes to the trusted contact and the mosque volunteer team at the same time, even after the phone stops working. Silence after normal driving raises no alert.

The alert shows the last known location, its accuracy and its age. It never claims a confirmed crash. The family marks each step they take. The mosque coordinator verifies with four checks, assigns a volunteer and closes the case. Both see one shared record and timeline. The alert goes out at once from a fixed English and Malay template. An open model on Nebius then rewrites the wording from the facts only; if it fails, the template stays. [TODO verify: S7 merged and a real Nebius output logged; otherwise cut these two sentences down to "The alert goes out at once in English and Malay."] In the demo, the phone is a labelled web simulator, and all people and places are made up.

**Clickable UI prototype (not built yet).** For crashes: a photo or voice note with the SOS, a script to read to the 999 operator, and recovery support for the family (medical aid, an insurance checklist, fundraising and zakat help). For floods: signed warnings with a risk map, "I'm safe" or "I need help" check-ins with health needs, a responder map, relief-centre stock allocation, share cards, item donations and QR receipts. Zakat goes through the official state zakat body. SANAD never holds zakat money.

**Hard limit.** If the phone dies or loses signal before any abnormal reading reaches the server, no alert can be raised. SANAD never calls 999 by itself.

We wrote the requirements first. Kiro turned them into a design. [TODO verify: keep these two sentences only if `.kiro/specs/crash-sos/` is committed and Kiro made it. Don't write "built with Kiro" unless Kiro wrote code.]

### Short version (if the field is small)

If a driver's phone goes silent after a possible impact or a sudden stop, SANAD's server alerts their family and the mosque volunteer team at the same time. The alert shows only the last known spot and never claims a crash; the mosque team verifies, sends a volunteer and closes the case. Live today: the server, the rules, a web driver simulator, the family inbox and the mosque view. Floods, aid, giving and zakat are a clickable prototype.

## Tools used

Paste this block. Delete any line whose proof is missing.

```
Claude Code — wrote the trip API, web driver simulator, shared incident record, family Contact Inbox and mosque Coordinator View (S2, S4, S5, S6), and drafted the README and docs   [TODO verify: drop any part that isn't merged]
Claude (claude.ai) — clickable UI prototype, SANAD UI v2   [TODO verify: confirm with whoever made it]
Kiro — turned our written requirements into a design (and tasks) in .kiro/specs/crash-sos, after the first code was built   [TODO verify: .kiro/ committed on main; Kiro made it; add "tasks" only if tasks.md exists]
Nebius Token Factory — open model rewrites each alert in English and Malay from fixed facts; fixed template as fallback   [TODO verify: one real output and one fallback in the logs; name the model]
Mobbin — UI research for the countdown, family inbox and mosque screens   [TODO verify: Mobbin links in issues #4, #5 and #6]
Node.js, Express, SQLite — independent monitoring server and shared incident record
HTML, JavaScript, Leaflet, OpenStreetMap — web driver simulator, family inbox, mosque view and street map
```

## Note for the judges (if the form has a field for it)

Before the event, we built an earlier prototype of the same idea with Claude Code (github.com/NEOHXY/sanad). It is not part of this entry. This repo is a fresh build, started on 19 Dec 2026 at the event.

## Links

| Field | Value |
|---|---|
| GitHub repo | https://github.com/NEOHXY/sanad-app (TODO: the team sets it to Public before submitting) |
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
