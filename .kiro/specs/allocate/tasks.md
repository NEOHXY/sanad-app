# Tasks: Allocate (T12)

Written after the first version of the code, to document it and plan the remaining work.

`[x]` means the work is visible in the code. Test results were not run for this document (TODO verify).

## Built

- [x] 1. Schema: centres, stock with `CHECK (qty >= 0)`, needs, allocations, programs (Req 1.5, 2.1, 5.3, 6.1)
- [x] 2. Stock per centre: read it, set it with validation (Req 1.1–1.4)
- [x] 3. Add a need from a check-in, idempotent on check-in ID, with validation, area only (Req 2.1–2.4)
- [x] 4. Need view: asked, given, still needed, waiting time (Req 2.5, 2.6)
- [x] 5. Ranking by urgency, health need, people, time waiting (Req 3.1)
- [x] 6. Plan lines with reasons, same-area first, splitting, shortages, no stock change (Req 3.2–3.5)
- [x] 7. Allocate in one transaction, conditional stock update, all lines or none (Req 1.5, 4.1–4.5, 5.1–5.3, 5.7)
- [x] 8. "Taken by {NGO}": first allocator takes the need; others get 409 and do not see it in their plan (Req 5.4–5.6)
- [x] 9. Reject unknown organisation with 403 (Req 5.8)
- [x] 10. Post a shortage as a goods program; same org, item and area updates the open program (Req 6.1, 6.3, 6.4)
- [x] 11. Public Give list and program endpoints without names or health needs (Req 6.2, 6.5)
- [x] 12. Allocate page: stock table, plan with reasons, suggestion note, shortages, post button, Allocate button (Req 3.6, 8.1)
- [x] 13. EN / BM switch, "Acting as" selector, demo label (Req 8.2–8.4)
- [x] 14. Give page and share page stub that read numbers from the server when opened (Req 6.6, partly)
- [x] 15. Page polls every 5 seconds (Req 8.6, partly)
- [x] 16. Stand-alone dev server and fictional seed data
- [x] 17. Six tests in `test/allocate.test.js` (Req 1.5, 3, 4, 5, 6.2, 6.5, 2.2, 2.3, 9)

## Remaining

- [ ] 18. Run `npm test` and record the result here (Req 9)
- [ ] 19. Mount the router in the T0 server and use its `db`, `now` and `simulated` (Req 8.5)
- [ ] 20. Replace `orgs.js` with the T1 session: signed-in member, organisation and verified flag (Req 7.3)
- [ ] 21. Decide who may allocate, set stock and post shortages, then enforce it on the server (Req 7.1, 7.4)
- [ ] 22. Limit need detail (health flag, area) to verified responders and the assigned coordinator; public sees totals only (Req 7.1, 7.2)
- [ ] 23. Connect T10: call `addNeed` on each "I need help" check-in (Req 2.1)
- [ ] 24. Connect T11: use its relief centres in place of `addCentre` and the seed (Req 1.1)
- [ ] 25. Add a stock-setting control to the Allocate page, and limit it to the centre's own organisation (Req 1.3)
- [ ] 26. Agree with T14 who owns the `programs` table and how pledges update `given_qty`; add a test that a pledge changes "still needed" (Req 6.7)
- [ ] 27. Hand the share link to T16 for the card image and link preview (Req 6.6)
- [ ] 28. Show "Simulated time" on every page when `simulated` is true (Req 8.5)
- [ ] 29. Fix README wording on posting again (goal is replaced, not raised), or change the code to raise it (Req 6.3)
- [ ] 30. Decide whether a shortage post must match the plan's shortage, and test it (Req 6.1)
- [ ] 31. Decide what happens after a partial allocation (release a need, or let others top up) (Req 5.4, 5.5)
- [ ] 32. Test a public visitor cannot read needs, plans or centres by calling the API directly (Req 7.2)
- [ ] 33. Test two simultaneous allocations for the same stock: one succeeds, stock stays at 0 or more (Req 1.5, 5.2)
- [ ] 34. Add the T12 screen numbers, Kiro spec name and Mobbin links to the issue (Mobbin: TODO add links)
