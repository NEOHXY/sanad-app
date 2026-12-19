# Tasks: Accounts, roles and organisations (T1)

Written after the first version of the code, to document it and plan the remaining work.

`[x]` means the work is visible in `server/accounts/`. `[ ]` means it is not done or not seen. Numbers in brackets are requirement numbers from `requirements.md`.

1. Sign-in
   - [x] 1.1 Sign in with name and phone, return a token, store only its hash (Req 1.2)
   - [x] 1.2 Same phone returns the same account (Req 1.3)
   - [x] 1.3 No role asked at sign-up; new users have no organisations (Req 1.4)
   - [x] 1.4 `auth.optional` middleware, so SOS and check-in work without sign-in (Req 1.1)
   - [ ] 1.5 Confirm T0's SOS and check-in routes use `optional` once mounted (Req 1.1). TODO verify

2. Organisations and roles
   - [x] 2.1 Create an NGO or mosque organisation; creator becomes admin (Req 2.1)
   - [x] 2.2 Admin creates a one-use invite for admin or member (Req 2.2)
   - [x] 2.3 Refuse used and expired invites (Req 2.3)
   - [x] 2.4 Refuse changes that leave no admin (Req 2.4)
   - [x] 2.5 Non-members see only public fields of an organisation (Req 2.5)
   - [ ] 2.6 Decide if the public view may include `id`, `tag` and the badge's `reg_no` (Req 2.5). TODO decide

3. Verification (demo)
   - [x] 3.1 Admin applies with a registration number, status becomes Under review (Req 3.1)
   - [x] 3.2 Reviewer approves; record who and when (Req 3.2)
   - [x] 3.3 Reviewer asks for more info with a required note; admin may apply again (Req 3.3)
   - [x] 3.4 Refuse reviews from non-reviewers (Req 3.4)
   - [x] 3.5 Unverified organisations return `community_group` and no badge (Req 3.5)
   - [x] 3.6 Reviewer screen marked "(demo)" (Req 3.6)
   - [ ] 3.7 App shows the grey "Community group" tag from `tag` (Req 3.5). Needs the app. TODO verify

4. NGO mode
   - [x] 4.1 `GET /api/me` lists organisations the user may act for (Req 4.1)
   - [x] 4.2 `actingAs` checks membership on the server (Req 4.2)
   - [ ] 4.3 App shows "Acting as {NGO}" and "Post as {NGO}" (Req 4.3). Needs the app. TODO verify
   - [ ] 4.4 Use `actingAs` in the T0 routes that post as an organisation (Req 4.2). TODO verify

5. Money programs
   - [x] 5.1 Refuse a money program from an unverified organisation, even by direct API call (Req 5.1)
   - [x] 5.2 Refuse a money program from a non-admin (Req 5.2)
   - [x] 5.3 Accept goods, volunteer and event programs from any member (Req 5.3)
   - [x] 5.4 Refused programs write nothing and return a reason code (Req 5.4)

6. Mosque team coordinators
   - [x] 6.1 Admin of a verified mosque group names a coordinator (Req 6.1)
   - [x] 6.2 Refuse for NGOs and unverified groups (Req 6.2)
   - [x] 6.3 `isCoordinator` helper for other parts of the server (Req 6.3)
   - [ ] 6.4 Call `isCoordinator` from the S6 coordinator routes. TODO verify (Req 6.3)

7. Tests
   - [x] 7.1 11 tests over HTTP, including "DONE WHEN" (Req 1 to 6, Done when)
   - [ ] 7.2 Run `npm test` and record the result. TODO verify
   - [ ] 7.3 Add tests for: removing a member, reviewer queue contents, `isCoordinator` after a group loses verification (Req 2.4, 3, 6.3)

8. Integration and hardening
   - [ ] 8.1 Mount the router in the T0 server with the demo clock. TODO verify
   - [ ] 8.2 Make sure `demoRoutes` is off outside the demo
   - [ ] 8.3 Decide on session expiry and a rate limit on sign-in and invite codes. TODO decide
   - [ ] 8.4 Decide whether to clear old review fields on re-apply. TODO decide
