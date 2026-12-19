# Demo video script (2:45)

From final.md section 11. Upload to YouTube as **Unlisted**, then open the link in a private window to check it plays.

- About 330 words of voice-over. Read at a calm pace; it fits in 2:45 with pauses.
- Record the live part as one screen capture with three windows side by side: **Simulator**, **Contact Inbox**, **Coordinator view**. Speed up the waiting with a cut or the demo clock, and say so on screen ("sped up").
- Every live clip shows the "Simulator" label. Every demo name is made up.
- On-screen labels: put **LIVE BUILD** in a corner for 0:15 to 1:20, and **UI PROTOTYPE** for 1:20 to 2:20.

| Time | On screen | Voice-over |
|---|---|---|
| 0:00 – 0:15 | Title card: "Sanad. When your phone goes silent, your community checks on you." Then a dark road at night (stock or drawn, no real crash footage) | A driver crashes on a quiet road at night. The phone is smashed. Nobody knows. An alert that lives on the phone dies with the phone. |
| 0:15 – 0:30 | Simulator: start trip, "Monitoring active" | Sanad moves the check to a server. The driver starts a trip in one tap, and the phone sends a heartbeat every few seconds. This part is live. The phone here is our simulator. |
| 0:30 – 0:45 | ★1: impact → 30 s prompt → "I'm safe" → nothing in the inbox | A hard jolt. Sanad asks "Are you OK?" for 30 seconds. She taps "I'm safe". Nobody is alerted. |
| 0:45 – 1:00 | ★2: impact, no answer → alert appears in the inbox and the coordinator view together | This time, no answer. After 30 seconds the server alerts her mother and the mosque team, at the same time. It says a crash is **not** confirmed, and shows only the last known spot, its accuracy and age. |
| 1:00 – 1:12 | ★3: speed 65, sharp stop, "Stop sending" → R2 alert after 60 s (sped up) | Now the worst case: a sharp stop, then the phone goes dead. The app is gone, but the server still raises the alert after 60 seconds of silence. |
| 1:12 – 1:20 | ★4: normal driving, "Stop sending" → no alert | Silence after normal driving raises nothing. A tunnel or a flat battery won't scare the family. |
| 1:20 – 1:45 | ★5 is live, then UI prototype: mosque verifies (four checks) → assigns a volunteer → closes the case → recovery support → insurance helper | The mosque coordinator checks four things, sends a trained volunteer and closes the case. The family and the mosque see one shared timeline. After that, the family gets one place for medical aid, insurance steps and zakat help. Those screens are our clickable prototype. |
| 1:45 – 2:20 | UI prototype: flood warning → check-in with asthma → responder map → allocate → share card → give items → QR receipt → zakat on the state zakat body's site | The same network runs floods. Mosques post signed warnings. Residents check in, safe or need help. Responders see who needs help most, centres share stock, and donors give exactly what is still needed, with a receipt. Zakat goes through the official state zakat body. Sanad never holds zakat money. |
| 2:20 – 2:35 | Card: "Built with Kiro and Nebius". Show `.kiro/specs/crash-sos/` in Kiro, then one Nebius log line and one template-fallback line | We wrote the spec first in Kiro, and built the server from its tasks. An open model on Nebius rewrites each alert in English and Malay, from the facts only. If it fails, the fixed template stays. |
| 2:35 – 2:45 | Card with three lines: Live: server, rules, inbox, coordinator view. Prototype: everything else. Limit: no alert if the phone dies before any abnormal reading reaches the server. | Live today: the server, the two rules and both views. Our honest limit: if the phone dies before anything abnormal reaches the server, Sanad can't know. Sanad. No one left behind. |

## Before you upload

- [ ] Only show as LIVE what passed in [demo-tests.md](demo-tests.md). Cut or relabel the rest.
- [ ] Name Kiro and Nebius by name, on screen and in the voice-over. Name Mobbin only if we used it.
- [ ] No real names, phone numbers or places. No real crash footage.
- [ ] No numbers about crashes or deaths unless we cite the source on screen. (There are none in this script.)
- [ ] Length 2:00 to 3:00.
- [ ] Unlisted, and plays in a private window.
