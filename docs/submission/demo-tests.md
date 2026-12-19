# Demo tests (S8)

Run these on the real server with the web simulator before recording. From final.md section 12 and Appendix A. ★ = show on the video.

How to fill it in: write **Pass** or **Fail**, the time you ran it (MYT), and the clip name if you recorded it. If a ★ test fails, don't show it as live: move that part to "Roadmap" in the README and say so in the video.

Set-up for every test: restart the server (or reset the demo data), open three windows side by side: **Simulator**, **Contact Inbox**, **Coordinator view**. Start a trip with the default contact.

## Starred tests (on the video)

| # | Steps | Expected | Result | Time | Clip |
|---|---|---|---|---|---|
| ★1 | Speed 65 → **Simulate impact** → tap **I'm safe** at about 20 s | Prompt closes. No alert in the inbox or the coordinator view, even after 60 s | | | |
| ★2 | Speed 65 → **Simulate impact** → don't answer | One R1 alert at the first worker tick after 30 s. Inbox and coordinator view show it at the same time. Text says crash not confirmed | | | |
| ★3 | Speed 65 → **Abrupt slowdown** → **Stop sending (close app)** | R2 alert after 60 s of silence. Inbox shows the last fix with accuracy and age | | | |
| ★4 | Speed 65, normal → **Stop sending (close app)** | **No alert**, even after 2 minutes (control case) | | | |
| ★5 | From ★2 or ★3: family **Acknowledge** → coordinator **Acknowledge** → tick the four checks → **Verify** → **Assign** a volunteer → **Resolve** with a note | Both views show the same status and the same timeline, line by line | | | |

## Other tests (run, don't need to show)

| # | Steps | Expected | Result |
|---|---|---|---|
| 6 | Remove the Nebius key, then raise an alert | Template text stays. The failure is logged. No extra notification | |
| 7 | Raise an alert, then tap **I'm safe** | Exactly one correction. No second incident | |
| 8 | Raise an alert, then **End Trip** | Monitoring stops. The alert stays open in both views | |
| 9 | Start a trip with the server stopped | Simulator shows "Local only, not monitored" with Retry | |
| 10 | Impact → **I'm safe** at 20 s → **Stop sending** | No R1 and no R2 alert | |
| 11 | Normal motion, battery 5 %, weak signal → **Stop sending** | No alert | |
| 12 | Battery 5 %, speed 65 → **Abrupt slowdown** → **Stop sending** | R2 still fires after 60 s. Battery and signal shown as context | |
| 13 | **Simulate impact** → wait for R1 → **Stop sending** for 60 s | One incident with both reasons, one notification | |
| 14 | Switch EN / BM on each page, with Nebius off | One language at a time. Text readable | |
| 15 | Manual **SOS** in the simulator | Both views show "Help requested by driver" at once. No R1 or R2 reason | |

## Unit tests

| Folder | Command | Result |
|---|---|---|
| `server/` | `npm test` | |
| `server/incidents/` | `npm test` | |

Paste the last line of each run here (for example "tests 11, pass 11").

## Proof for the form

- Nebius: one log line where the model's text was used, and one where the template was kept. Save both as screenshots.
- Commit hash of what you tested: `git rev-parse HEAD` → ______
