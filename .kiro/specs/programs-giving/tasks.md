Written after the first version of the code, to document it and plan the remaining work.

# Tasks: SANAD Programs, giving and QR receipts (T14)

`[x]` means the work is visible in `server/programs`. It does not mean the tests were run. Test results: TODO verify.

- [x] 1. Three kinds of program (Req 1)
  - [x] 1.1 Tables, create and list programs, kinds fundraising, volunteering, charity (Req 1.1)
  - [x] 1.2 Fundraising needs a goal, items, or both (Req 1.2)
  - [ ] 1.3 Volunteering: require a place as well as start time and people needed (Req 1.3). Place is optional in the code today.
  - [x] 1.4 Charity: venue and start time required, theme and details optional (Req 1.4)
  - [x] 1.5 Share card endpoint `GET /api/programs/:id/card`, read at that moment (Req 1.5)

- [x] 2. Who may publish (Req 2)
  - [x] 2.1 Money program needs a verified organisation (Req 2.1)
  - [x] 2.2 Money program needs an admin (Req 2.2)
  - [x] 2.3 Goods drives, volunteer calls and events open to any member (Req 2.3)
  - [x] 2.4 Organisation, role and verified status come from the actor, not the body (Req 2.4)
  - [ ] 2.5 Wire real sign-in from T1 in the main server, and stop trusting `x-demo-actor` outside the demo (Req 2.4)
  - [ ] 2.6 Test `fromAccounts` against the real T1 accounts module, not a fake (Req 2.4)

- [x] 3. Give items or cash (Req 3)
  - [x] 3.1 Pledge without sign-in (Req 3.1)
  - [x] 3.2 Item quantity from 1 up to still needed (Req 3.2)
  - [x] 3.3 Refuse too many with 409 and `still_needed` (Req 3.3)
  - [ ] 3.4 Also return `still_needed` (0) when the item is fully pledged (Req 3.3)
  - [x] 3.5 Still-needed check inside a write transaction (Req 3.4)
  - [ ] 3.6 Add a test with two pledges for the last items (Req 3.4)
  - [x] 3.7 Cash only for money programs, labelled "Simulated payment" (Req 3.5)

- [x] 4. The server adds it up (Req 4)
  - [x] 4.1 Totals computed from pledge and sign-up rows, none stored or accepted (Req 4.1, 4.2)
  - [x] 4.2 SSE stream pushes new totals after publish, pledge, sign-up, scan and given (Req 4.3)
  - [ ] 4.3 Measure that a pledge reaches open clients within seconds, and decide what to do with more than one server instance (Req 4.3). TODO verify.

- [x] 5. QR receipt (Req 5)
  - [x] 5.1 Pledge returns pledge ID, token and `SANAD1:` QR text (Req 5.1)
  - [x] 5.2 QR image endpoint and receipt page (Req 5.1)
  - [x] 5.3 Receipt shows Pledged, Received, Given with times (Req 5.2)
  - [ ] 5.4 Decide how a cash pledge shows the drop-off step. Today it is received at once and a scan returns "already" (Req 5.2)
  - [x] 5.5 Receipt readable only with the token (Req 5.3)
  - [x] 5.6 Receipt labelled "Simulated record" (Req 5.4)

- [x] 6. Drop-off and given to a family (Req 6)
  - [x] 6.1 Scan by a member of the program's organisation marks received, with who and when (Req 6.1)
  - [x] 6.2 Refuse a scan from a non-member (Req 6.2)
  - [x] 6.3 Second scan changes nothing and says "already" (Req 6.3)
  - [x] 6.4 Mark given with who, when and a note up to 200 characters (Req 6.4)
  - [ ] 6.5 Stop names in the note, or show a clear warning on the server side (Req 6.4)
  - [x] 6.6 Refuse given before received (Req 6.5)

- [ ] 7. Language (Req 7)
  - [x] 7.1 EN / BM switch on `/programs`, `/receipt` and `/dropoff`, one language at a time (Req 7.1)
  - [ ] 7.2 Add EN and BM text for every error code the API can return (Req 7.1)
  - [ ] 7.3 Decide how organiser-typed program text is shown in the other language (Req 7.1). TODO verify.

- [ ] 8. Screens and publishing
  - [x] 8.1 Programs list, give form, join, receipt and drop-off pages (UI 2.8, 2.10, 2.11)
  - [ ] 8.2 A publish screen ("Post as {NGO}") that calls `POST /api/programs` (Req 1, 2). Not in the code.

- [x] 9. Tests (Done when)
  - [x] 9.1 `test/programs.test.js` has 10 tests covering the rules above, including the HTTP check that a pledge reaches two listeners and a scan marks it received
  - [ ] 9.2 Run `npm test` and record the result. TODO verify.
  - [ ] 9.3 Add tests for join over HTTP, an expired program, a cash scan, and a receipt of another pledge with the wrong token

- [ ] 10. Hand-over
  - [ ] 10.1 Mount the router in the T0 server
  - [ ] 10.2 Merge with T1's minimal `programs` routes, as the README describes
  - [ ] 10.3 Add the Mobbin links to `requirements.md` (TODO in that file)
