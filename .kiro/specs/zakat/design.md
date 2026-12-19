# Design: Zakat and Sadaqah (T15)

Written after the first version of the code, to document it and plan the remaining work.

## Overview

A small Express router in `server/zakat` plus a static page. It links to the state zakat body's own pages, gives a quick Zakat estimate on savings, and lists Sadaqah programs from T14. It has only GET routes and no database. Needs Node 22.13 or newer; the only dependency is express.

## Architecture

| File | Part |
|---|---|
| `router.js` | `zakatRouter({ programs, includeDemo = true, verified })` returns an Express router. |
| `bodies.js` | Zakat body data (`DEMO_BODY`, `CANDIDATES`, `VERIFIED`), `problems(body)` and `listBodies()`. |
| `estimate.js` | `estimateSavings({ savings, nisab, heldFullYear })`. |
| `programs-stub.js` | `createStub()` with two "(demo)" programs, used when no `programs` service is passed. |
| `public/zakat.html`, `zakat.js`, `zakat.css` | The page, served at `/zakat`. Assets are at `/zakat-assets`. |
| `public/demo-body.html` | Stand-in page for the demo body's own site. |
| `dev-server.js` | Runs the router alone on port 3015 (or `PORT`), with a stand-in `/programs/:id` text route. |

Mounting: `app.use(require('./zakat/router')({ programs: t14Programs }))`. Whether it is mounted in the main server: TODO verify.

## Data model

No stored data. Everything is read-only and held in code.

**Zakat body:** `id, name, state, demo, links { home, pay, asnaf, calculator }, nisab { amount_rm, label, source, checked_on } | null, source, checked_on`.
- `DEMO_BODY`: "Lembaga Zakat Negeri Contoh (demo)", links under `/zakat/demo-body/demo`, nisab RM 20,000 labelled "Demo value, not a real nisab".
- `CANDIDATES`: one entry, Pusat Zakat Melaka, with all links, nisab, source and date empty (TODO verify). Never shown.
- `VERIFIED`: empty. A real body shows only after it is moved here with checked values.

**Program (from T14):** `id, title, organiser, organiser_type, situation, goal_rm, raised_rm, simulated, link`. The router returns it with `kind: 'sadaqah'`.

## API endpoints

All GET.

- `GET /zakat`: the page.
- `GET /zakat-assets/*`: files from `public/`.
- `GET /api/zakat/bodies` returns `{ bodies: [...] }` (bodies with no problems, `VERIFIED` first, then the demo body).
- `GET /api/zakat/estimate?savings=&body=&nisab=&held=yes|no` returns `{ status, amount_rm, savings_rm, nisab_rm, rate_percent, nisab_from, body }`. `status` is `due`, `below_nisab`, `no_haul` or `need_nisab`. `nisab_from` is `you`, the body id, or null. `body` is `{ id, name, demo, calculator, pay }` or null. `held` is a full year unless it is `no`.
- `GET /api/zakat/sadaqah` returns `{ from_stub, programs: [...] }` from `programs.list({ purpose: 'sadaqah' })`.
- `GET /zakat/demo-body/:id/:page?` serves the demo stand-in page, only for a demo body.

## Rules

- A real body is shown only if `home`, `pay` and `asnaf` are https URLs, and `source` and `checked_on` are set. Its name must not contain "(demo)". A demo body must contain "(demo)" and keep its links under `/zakat/demo-body/`.
- A body nisab must be above 0. A real body's nisab needs its own `source` and `checked_on`.
- Estimate: sen-based. Due = round(savings × 250 / 10000) when savings >= nisab and held a full year. Below the nisab gives 0. Not held a full year gives 0. No nisab (empty or 0) gives `need_nisab`. A typed nisab overrides the body's. Text such as `RM 21,234.57` is accepted.
- Sadaqah: a program is dropped unless it has `id`, `title` and `link`, its `organiser_type` is `verified_ngo`, `mosque_group` or `community_group`, and its link starts with `/programs/` or `https://`. `simulated` is true unless the program says `false`.
- Page: Pay and Asnaf links open in a new tab with `noopener noreferrer`. With `?group=<name>` the share button reads "Share with members" and the share text adds the group name. Sharing uses `navigator.share`, then falls back to copying text and link. EN / BM strings are in `zakat.js`; the language is kept in `localStorage`.

## Error handling

- Bad amount: estimate returns 400 with `{ status: 'invalid' }`; the page says "Check the amounts."
- Unknown body id: estimate returns 404 `{ error: 'unknown zakat body' }`.
- Programs service throws: `/api/zakat/sadaqah` returns 502 `{ error: 'programs unavailable' }`; the other routes still work. The page shows "No programs yet." when the call fails or returns none.
- Unknown demo body: 404 "Not found".
- Any non-GET request to a zakat path gets the Express default 404.
- Estimate call fails in the page: treated as invalid input.

## Privacy

- No sign-in, no database, no cookies. Savings, nisab and body choice travel only as query strings of GET calls and are not stored by the code.
- Query strings can appear in server access logs. Logging is not configured here; TODO verify in the main server.
- The page escapes text it inserts as HTML.
- No route accepts a payment or an application.

## Testing

Tests use `node:test` (`npm test`).
- `test/estimate.test.js`: 7 tests (rate, at nisab, below nisab, no haul, no nisab, sen rounding with RM text, bad input).
- `test/router.test.js`: 8 tests (only GET routes, POST gets 404, links open the body's own page, hidden unchecked bodies, estimate sources and 400/404, Sadaqah filtering, demo stub, 502 on a broken programs service).
- No test run results are recorded here. There are no tests for the page script or the stand-in page.

## Gaps

Requirements the code does not meet yet:
- No real zakat body is shown. `VERIFIED` is empty and Pusat Zakat Melaka has no checked links or nisab (Req 2.8, 3.7; TODO verify).
- When no body is available, the pay and asnaf buttons have no link, but the page does not stop showing them (Req 2.7 partly).
- "Share with members" only shares text and a link through the device. There is no member list or group membership check, and `?group` is any text in the URL (Req 6).
- The page says "Give" opens the T14 program page, but T14 is not in this folder, so the live link and `raised_rm` totals are untested (Req 5.2, 5.9). When the programs call fails, the page shows "No programs yet." and not an "unavailable" message (Req 5.7).
- The grey group tag and the no-verified-badge rule for community groups (Req 5.6) are not checked, because `zakat.css` was not read for this spec (TODO verify). No test covers the page.
- No test covers the tab attributes, the language switch or escaping (Req 1.5, 7, 8.3).
- Mounting in the main server is not shown here (TODO verify).
- Estimate covers savings only. Other Zakat types are not asked for.
