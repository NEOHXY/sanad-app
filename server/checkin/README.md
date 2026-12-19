# Flood check-in (T10)

"I'm safe" or "I need help" during a flood warning (UI 2.2). Built on T9 warnings (`server/warnings`) and T1 accounts (`server/accounts`). Spec: [docs/roles-and-flows.md](../../docs/roles-and-flows.md) "### T10".

## Run

Mounted in `server/src/app.js`. `npm start` at the repo root, then open `/checkin` (one browser = one phone; open a second browser or a private window for phone B). Tests: `npm test` (`server/checkin/test/checkin.test.js`).

## Rules

- **Never waits for sign-in.** A person is their T1 user (Bearer token) or a device id the phone makes once (`X-Device-Id`, 8–80 letters, digits, `-` or `_`).
- **I need help:** `urgency` (`now | today | can_wait`, required), who is with you (`with: { adults, children, elderly, disabled }`), `water` (`none | ankle | knee | waist | chest | above_head`), health needs.
- **I'm safe and can help:** `offers` from `boat | car | space | food | other`. These show as resources on the responder map.
- **Consent:**
  - Place: kept with `share_place: true`. If signed in, also kept when T2's "share my place in a check-in" (`server/profile`) is on, unless the answer says `share_place: false`.
  - Health typed with the answer: only with `share_health: true`.
  - Medical ID: a signed-in person's T2 medical ID is never copied into the check-in. T11 reads it live, only while T2's "attach health needs" is on.
- **Who sees what:**
  - Family board: each member's last status, urgency, water, offers, note and time. Never health or the exact place.
  - Responder map (`/api/checkin/map`): exact place, no health. Verified responders only, meaning a signed-in member of a verified T1 organisation.
  - Health: only on T11's map (`server/responder`), and only for the organisation that took the case.
  - Public: totals only (safe / need help / can help).
- **No answer yet:** a family member with no answer shows `{ en: 'No answer yet', bm: 'Belum menjawab' }`, never "Safe".
- **No signal:** the page keeps answers in a local outbox (localStorage) and sends them when it is back online. Each answer has a `client_id`; a resend returns the first answer (`duplicate: true`, 200), not a new one. `answered_at` is the phone's time. The latest answer *made* wins, even if an older one arrives later. A time ahead of the server is set to now. Answers older than 7 days are refused (a demo choice).
- If a place is shared, the answer is linked to the T9 warnings covering it (`warning_ids`).

## API

- `POST /api/checkin` `{ status: 'safe'|'need_help', client_id?, answered_at?, name?, note?, urgency?, with?, water?, share_health?, health?: { needs: [...], note? }, offers?, share_place?, place?: { lat, lng } }` → 201 (or 200 for a resend)
- `POST /api/checkin/families` `{ name?, member_name? }` → `{ id, name, code }`
- `POST /api/checkin/families/join` `{ code, member_name }` → `{ id, name }`
- `GET /api/checkin/family` (signed in) → `{ source: 't2_contacts', members }`: you, your T2 contacts who accepted, and the people who added you and whom you accepted. Same `label` rule.
- `GET /api/checkin/families/:id` (members only; the code-joined group, for phones without sign-in) → `{ id, name, code, members: [{ name, is_me, answer | null, label: { en, bm } }] }`
- `GET /api/checkin/map?warning_id=` (verified responder token) → `{ advice, needs: [...], resources: [...] }`: each person's latest answer that has a shared place. Needs are sorted by urgency, then oldest first.
- `GET /api/checkin/totals?warning_id=` → `{ warning_id, safe, need_help, can_help }`
- Demo only: `POST /api/demo/checkin/responder` → a T1 session token for the fictional verified sender "Flood Watch Kampung Sungai (demo)", so the page can show the responder map.

## Stubs until other tickets land

| Ticket | Stub here | Swap in |
|---|---|---|
| T2 safety profile | done: signed-in family board = T2 contacts; medical ID and place consent from T2. The code-joined group stays for phones without sign-in. | — |
| T11 responder map | `GET /api/checkin/map` and the map on `/checkin` | T11 reads the same API |
| T20 signatures | none | signed updates |

## Cut

- No push to family when someone answers; the board refreshes every 10 s.
- Responders don't take or close a check-in here; that is T11 and T12 (allocate).
- No translation of notes (T3).
