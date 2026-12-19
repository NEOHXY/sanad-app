# Submission form: draft answers

Draft only. **Nobody has submitted anything yet.** Target 3:00 pm MYT, hard deadline 3:30 pm.

TODO: check each field's word or character limit on the real form and cut to fit. Short versions are given where a field may be small.

## Project name

Sanad

## Track

Community-Led Crisis Response

## Tagline

When your phone goes silent, your community checks on you.

## One-line summary

Sanad is a community crisis app for Malaysia: if a driver's phone goes silent after a jolt or a sharp stop, our server alerts their family and the local mosque volunteer team at the same time, even if the phone is destroyed.

## Description

**Long version (about 230 words)**

In a crash on a quiet road, the phone that should call for help can be the first thing to break. Sanad moves the check off the phone.

A driver starts a monitored trip in one tap. The phone sends heartbeats to an independent server. If the phone reports a possible impact and the driver doesn't tap "I'm safe" within 30 seconds, or if it goes silent after a sharp stop at speed, the server alerts the trusted contact and the mosque volunteer team at the same time. Silence after normal driving raises no alert.

The alert never claims a crash. It shows the last known spot, its accuracy and its age. The family checks first; the mosque coordinator verifies four things, assigns a volunteer and closes the case, on one shared timeline. Alerts arrive at once from a fixed English and Malay template; an open model on Nebius then rewrites the wording from the facts only, and the template stays if it fails.

Live today: the server, the two rules, the web driver simulator, the family inbox and the mosque view. The wider app (recovery support, insurance help, flood check-in, aid, giving with QR receipts, and zakat through the state zakat body) is a clickable UI prototype.

Hard limit: if the phone dies before any abnormal reading reaches the server, Sanad cannot alert. All demo data is made up.

**Short version (about 70 words)**

If a driver's phone goes silent after a jolt or a sharp stop, Sanad's server alerts their family and the mosque volunteer team at the same time, even if the phone is destroyed. Alerts show only the last known spot and never claim a crash; a person verifies. Live: server, rules, simulator, family inbox, mosque view. Prototype: floods, aid, giving and zakat. Built with Kiro and Nebius.

## Tools used

Keep only what we really used.

```
Kiro: spec-driven development (.kiro/specs/crash-sos: requirements, design, tasks) for the server and rule engine
Nebius Token Factory: open-model rewrite of each alert in English and Malay from the alert's facts; fixed template fallback
Node.js, Express, SQLite: independent monitoring server, 10-second worker, demo clock
HTML, JavaScript: web driver simulator, family Contact Inbox, mosque Coordinator view
OpenStreetMap: street map for the last known spot
Mobbin: UI research for the SOS, countdown and map screens   <- only if used
Claude: UI prototype (SANAD UI v2) and docs   <- TODO: team decides whether to list it
```

## Links

| Field | Value |
|---|---|
| GitHub repo | https://github.com/NEOHXY/sanad-app (set to **Public** first) |
| Demo video | TODO: YouTube Unlisted link, checked in a private window |
| UI prototype | https://claude.ai/artifact/QSU4Lb9RaBRVTpBua3UGHi (TODO: check it opens when logged out) |
| Commit hash | TODO: `git rev-parse HEAD` after the last merge |

## Team

TODO: team name and members exactly as registered.

## Before pressing Submit

- [ ] Name is "Sanad", not "∞Bridge" or "GOTONG".
- [ ] Repo is Public and `.kiro/specs/crash-sos/` is in it.
- [ ] README says what is live, simulated and roadmap, and states the hard limit.
- [ ] The five ★ tests passed ([demo-tests.md](demo-tests.md)).
- [ ] Video is 2 to 3 minutes, names Kiro and Nebius, and opens in a private window.
- [ ] Description only calls live what passed the tests.
- [ ] Submit by 3:00 pm MYT; take a screenshot of the confirmation.
