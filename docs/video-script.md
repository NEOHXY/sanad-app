# Demo video: shot list and spoken lines (2:45)

Timing from final.md §11. Live parts use the ★ tests in final.md §12. Prototype parts use [SANAD UI v2](https://claude.ai/artifact/QSU4Lb9RaBRVTpBua3UGHi); the screen numbers (1.13, 2.1 and so on) are from final.md §6.

**Draft.** `TODO verify` marks a line that is true only if its proof exists. If the proof is missing, use the "if not" line or cut it.

The blocks follow §11, with one small shift: the flood part ends 3 seconds early, at 2:22, so the hard limit fits on the end card. The total is still 2:45.

## Before you record

- Live part: one screen capture, three windows side by side: **Simulator**, **Contact Inbox**, **Coordinator view**. Use the one server that runs S1 to S6 together, with the worker. TODO verify: which server and port that is once the join is merged. S2's own server on port 3006 has no worker, so ★2 and ★3 can't fire there.
- Skip the waits with the demo clock or a cut. Keep the "Simulated time" label in view, and add a caption: "Sped up".
- Put a corner label on every shot: **LIVE BUILD** or **UI PROTOTYPE**.
- Show only made-up people: Aina (demo), Mum (demo), Ayah (demo), Ustaz Kamal (demo). No real names, numbers or crash footage.
- Run each ★ test once before you record it. If a ★ test fails, don't show it as live. Cut it, and say that part is on the roadmap.

## Shot list

| Time | Label | On screen | Spoken |
|---|---|---|---|
| 0:00–0:15 | none | Title card: "SANAD. When your phone goes silent, your community checks on you." Then a drawn road at night. | A driver crashes on a quiet highway at night. The phone breaks. Nobody knows. An alert that lives on the phone can die with the phone. |
| 0:15–0:27 | LIVE BUILD | Simulator: start a trip. "Monitoring active" appears. | SANAD moves the check to a server. Aina starts a trip, and her phone sends a heartbeat every few seconds. This is live. The phone is our web simulator. |
| 0:27–0:37 | LIVE BUILD | ★1: speed 65 → **Simulate impact** → 30-second prompt → **I'm safe** at about 20 s. Inbox and Coordinator view stay empty. | A hard jolt. SANAD asks: are you OK? She taps "I'm safe". Nobody is alerted. |
| 0:37–0:55 | LIVE BUILD | ★2: **Simulate impact**, no answer. After 30 s, the same alert appears in the Inbox and the Coordinator view together. Zoom on "crash not confirmed" and the last known spot. | This time, no answer. After 30 seconds, the server alerts her mum and the mosque team at the same time. It never says "crash". It shows the last known spot, how accurate it is, and how old. |
| 0:55–1:07 | LIVE BUILD | ★3: speed 65 → **Abrupt slowdown** → **Stop sending (close app)**. Demo clock skips ahead. The R2 alert appears with the last fix. | Now a sharp stop, and then the phone goes dead. The app is gone, but the server still raises the alert after 60 seconds of silence. |
| 1:07–1:15 | LIVE BUILD | ★4: speed 65, normal → **Stop sending (close app)**. Demo clock skips ahead. No alert. | Silence after normal driving raises nothing. A tunnel or a flat battery won't scare the family. |
| 1:15–1:30 | LIVE BUILD | ★5: Inbox: **Acknowledge**. Coordinator view: **Acknowledge** → tick the four checks → **Verify** → **Assign** a volunteer → **Resolve** with a note. Show the same timeline in both windows. | A person decides what happens next. The mosque coordinator checks four things, sends a volunteer and closes the case. Mum and the mosque see one shared timeline. |
| 1:30–1:45 | UI PROTOTYPE | Screens 1.13 Recovery support → 1.14 Insurance helper. | After that, the family gets one place for medical aid, insurance steps, fundraising and zakat help. From here on, these are our clickable prototype screens, not the live build. |
| 1:45–2:22 | UI PROTOTYPE | Screens 2.1 Issue warning → 2.2 Flood check-in with asthma → 2.3 Responder map → 2.4 Allocate → 2.9 Share card → 2.10 Give items → 2.11 QR receipt → row 3 Zakat. | The same network runs floods. Mosques post signed warnings. Residents check in: safe, or need help, with health needs like asthma. Responders see who needs help first. Relief centres share stock, and donors give exactly what is still needed, with a receipt. Zakat goes through the official state zakat body. SANAD never holds zakat money. |
| 2:22–2:32 | none | Card: "How we built it", one line per tool we really used. Kiro: spec, design, tasks [TODO verify: `.kiro/` committed]. Nebius Token Factory: English and Malay alert text, template fallback [TODO verify: one real output and one fallback in the logs]. Claude Code: family inbox and mosque view [TODO verify: add trip API and simulator once S2 and S4 are merged]. Mobbin: screen research [TODO verify: Mobbin links in issues #4 to #6]. Under it, short clips: Kiro with `.kiro/specs/crash-sos/` open, and the two Nebius log lines. | We wrote the spec first, for Kiro. Claude Code wrote the family inbox and mosque view. Nebius rewrites each alert in English and Malay. |
| 2:32–2:45 | none | Card with three lines. Live: server, rules, simulator, family inbox, mosque view. Prototype: everything else. Limit: no alert if the phone dies or loses signal before any abnormal reading reaches the server. End: "SANAD. No one left behind." | Live today: the server, the rules and both views. The rest is a prototype. Our hard limit: if the phone dies or loses signal before any abnormal reading reaches the server, no alert can be raised. |

**If not:**

- No `.kiro/` on GitHub: drop the Kiro sentence and don't show Kiro.
- No real Nebius output in the logs: say "Each alert goes out at once in English and Malay, from a fixed template." Don't name Nebius.
- No Mobbin links in the issues: drop the Mobbin line from the card.
- S2 and S4 merged: say "Claude Code wrote the trip API, the simulator, the family inbox and the mosque view."
- ★5 didn't pass: show screens 1.9 to 1.12 from the prototype instead, and label them UI PROTOTYPE.

## Before you upload

- [ ] Length 2:00 to 3:00.
- [ ] Every live shot passed its ★ test, and shows LIVE BUILD. Every prototype shot shows UI PROTOTYPE.
- [ ] The video names the tools we really used, says what is live and what is prototype, and states the hard limit.
- [ ] No statistics. No real names, phone numbers, places or crash footage.
- [ ] Uploaded to YouTube as Unlisted or Public, and plays in a private window.
- [ ] Link pasted into [submission.md](submission.md).
