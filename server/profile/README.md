# T2 · Safety profile: trusted contacts, medical ID, consent

Spec: issue #11, `docs/roles-and-flows.md` → "### T2". Sign-in and roles come from T1 (`server/accounts`);
this module adds no auth of its own. Every `/api/profile` route needs `Authorization: Bearer <token>`
from T1's `POST /api/auth/signin`.

## Who sees what

| Viewer | Contacts | Medical ID | Consent |
|---|---|---|---|
| The person (owner) | all, with invite codes | yes | yes |
| Verified responder assigned to their case | accepted only | only if "attach health needs" is on | no |
| Mosque team coordinator (T1 `isCoordinator`), with "share with mosque team" on | accepted only | **never** | yes |
| Anyone else | 403 | 403 | 403 |

A responder is anyone in an organisation that is verified right now (T1). A coordinator assigns
them to a person's case (the incident ID goes in `case_ref`).

## Routes

- `GET /profile` — page (EN/BM), demo sign-in.
- `GET /api/profile/me`
- `PUT /api/profile/me/contacts/:slot` (`default` | `backup`) `{ name, phone }` → status `invited`, returns `invite_code`
- `DELETE /api/profile/me/contacts/:slot`
- `POST /api/profile/invites/:code/accept` · `/decline` — the signed-in user's phone must match the invite
- `PUT /api/profile/me/medical` `{ blood_type, allergies, conditions, medicines }`
- `PUT /api/profile/me/consent` `{ share_with_mosque_team, share_place_in_checkin, attach_health_needs }` (booleans)
- `GET /api/profile/:userId/coordinator` — coordinator view, no medical fields
- `POST /api/profile/:userId/responders` `{ responder_id, case_ref }` · `DELETE …/responders/:responderId` — coordinator only
- `GET /api/profile/:userId` — owner or assigned verified responder; else 403

For SOS and check-in code: `store.alertContacts(db, userId)` returns only contacts who accepted.

## Tests

`node --test profile/test/*.test.js` (also in `npm test`).
