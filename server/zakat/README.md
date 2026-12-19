# Zakat & Sadaqah (T15)

UI row 3. Spec: [docs/roles-and-flows.md](../../docs/roles-and-flows.md) T15, final.md section 6 "Both · Zakat & Sadaqah" and safety rule 8.

**Sanad never holds Zakat money.** This module has only GET routes. Every Zakat button opens the state zakat body's own page.

## Run on its own

```
cd server/zakat
npm install
npm start          # http://localhost:3015/zakat
npm test           # 15 tests
```

`?group=Surau%20Taman%20Rimbun%20(demo)` shows "Share with members" for a mosque group. Needs Node 22.13 or newer.

## Mount in the main server

```js
app.use(require('./zakat/router')({ programs: t14Programs }));
```

Leave out `programs` and a "(demo)" stub stands in until T14 lands.

## What it does

| Part | How |
|---|---|
| State zakat body | `bodies.js`. A real body shows only once its `home`, `pay` and `asnaf` links are https and it has `source` and `checked_on`. Until then it stays hidden in `CANDIDATES`. The demo body opens a local stand-in page marked "(demo)". |
| Pay Zakat, Apply as asnaf | Links to the body's own pages. Nothing is paid or stored in Sanad. |
| Quick estimate | `estimate.js`: savings held at or above the nisab for a full year owe 2.5%. The nisab comes from the body, or the person types the figure the body shows. Never guessed. Worked in sen. |
| Sadaqah | Flood family programs from T14, labelled Sadaqah, never Zakat. Demo payments show "Simulated". |

## Endpoints

- `GET /zakat`: the page (EN / BM).
- `GET /api/zakat/bodies` → `{ bodies: [{ id, name, state, demo, links: { home, pay, asnaf, calculator }, nisab: { amount_rm, label, source, checked_on } | null, source, checked_on }] }`
- `GET /api/zakat/estimate?savings=&body=&nisab=&held=yes|no` → `{ status: due | below_nisab | no_haul | need_nisab, amount_rm, savings_rm, nisab_rm, rate_percent, nisab_from, body }`. 400 for bad amounts, 404 for an unknown body.
- `GET /api/zakat/sadaqah` → `{ from_stub, programs: [{ id, title, organiser, organiser_type, situation, goal_rm, raised_rm, simulated, link, kind: 'sadaqah' }] }`
- `GET /zakat/demo-body/demo/:page`: demo stand-in for the body's site.

## What T14 needs to give

`programs.list({ purpose: 'sadaqah' })` returns programs with `id, title, organiser, organiser_type` (`verified_ngo`, `mosque_group` or `community_group`), `goal_rm`, `raised_rm` (added up by the server), `simulated` and `link` (`/programs/:id` or an https page). See `programs-stub.js`. Programs with another organiser type or link are left out.

## Before the demo (TODO verify)

- Which state body to show, for example Pusat Zakat Melaka, and its pay and asnaf pages. Check them on the body's own site, fill in `links`, `source` and `checked_on`, and move the entry from `CANDIDATES` to `VERIFIED`.
- How that body sets the nisab. Add `nisab` with its own `source` and `checked_on` only after checking; otherwise people type it in.
- The demo nisab (RM 20,000) is made up and labelled "Demo value, not a real nisab".
