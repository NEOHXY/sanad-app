# Request aid and NGO review (T24)

A person asks for aid, and a verified NGO reviews it. UI 2.5 (request), 2.6 (NGO review), 2.7 (status). Spec: issue #33, `docs/roles-and-flows.md` (T24), `final.md` sections 6 and 8.

Status: Submitted → In review → More info → In review → Approved → Delivered. In review can also end in Not approved.

## Run on its own (until the S1/T0 server is up)

```
cd server/aid
npm install
npm start     # http://localhost:3024/aid?as=u-aina  and  http://localhost:3024/aid/review?as=u-siti
npm test      # 9 tests
```

Needs Node 22.13 or newer (built-in SQLite). Open both pages side by side: each change on one shows on the other within 3 seconds.

## Rules it keeps

- **Private.** Only the person who asked and a member or admin of a **verified** NGO or mosque can read a request. A community group or an unverified organisation gets 403. Once one NGO starts a review, other NGOs no longer see it.
- **A person decides.** Approve needs all four checks ticked by the reviewer (ID, in the affected area, need matches the documents, not a duplicate). Asking for more info and not approving both need a message. No AI is called anywhere in this module: the AI never decides who gets aid.
- **Never share passwords or PINs.** Shown on both pages. The server refuses text that mentions a password, PIN, OTP, TAC or kata laluan.
- **Voice.** The page uses the browser's speech recognition; the words land in the text box so the person checks them before sending. Typing always works. The request records `description_source: typed | voice`.
- **Documents** are names only (e.g. "IC copy"). File upload comes with T0's file storage.
- All people and organisations are fictional demo data.

## T1 stub

`auth-stub.js` stands in for T1 (accounts, roles and organisations). It picks a demo person from the `x-sanad-user` header (or `?as=` on the page) and the pages show a picker. When T1 lands, pass its own `auth`:

```js
app.use(require('./aid/router')({ db, now: () => clock.now(), auth: t1Auth }));
```

`auth.identify(req)` must return `{ id, name, org: { id, name, type: 'ngo'|'mosque'|'community', verified }, role: 'admin'|'member' }` or `null`. Reviewing is allowed when `org.verified` is true, `org.type` is `ngo` or `mosque`, and `role` is set (`store.canReview`).

| Demo id | Who |
|---|---|
| `u-aina`, `u-hafiz` | People asking for aid |
| `u-siti`, `u-farah` | Member and admin of a verified NGO |
| `u-ravi` | Admin of an unverified community group (cannot see requests) |

## Endpoints

The person:
- `POST /api/aid/requests` `{ category, description, description_source?, household_size, area?, documents?: [] }` → 201. `category` is `food`, `shelter`, `medical`, `cash`, `cleanup` or `other`; `household_size` is 1 to 30.
- `GET /api/aid/requests`, `GET /api/aid/requests/:id`: own requests only.
- `POST /api/aid/requests/:id/info` `{ text?, documents?: [] }`: answers "More info" and moves the request back to In review.

Verified NGO:
- `GET /api/aid/review`, `GET /api/aid/review/:id`
- `POST /api/aid/review/:id/start`: Submitted → In review, and this NGO takes it.
- `POST .../save` `{ checks: { identity, in_area, need_matches, not_duplicate }, medical_referral?, takaful_guidance? }`
- `POST .../more-info` `{ message }`, `POST .../approve` `{ note? }`, `POST .../reject` `{ reason }`, `POST .../delivered` `{ note? }`

Wrong order or a closed request gives 409. The person's view leaves out the NGO's internal check ticks; it shows every status change, the question, the decision note, the medical referral and the Takaful guidance.

## Tables

- `aid_requests`: one row per request, with status, reviewing organisation, checks (JSON), medical referral, Takaful guidance, info request and decision note.
- `aid_documents`: `(request_id, at, added_by, label)`.
- `aid_timeline`: `(request_id, at, actor, role, action, detail)`. Every change from both sides.

## Later

- T13 adds the receipt code and the person's "Received" tap to Delivered.
- T3 can translate a Malay request into English for the NGO, labelled "Translated by AI". It must not score or rank requests.
