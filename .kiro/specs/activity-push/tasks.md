# Tasks: Activity and push (T18)

Written after the first version of the code, to document it and plan the remaining work.

`[x]` means the work is visible in the code. It does not mean the tests were run.

## Activity

- [x] 1. Create the activity tables and the upsert with history (Req 2.1–2.5)
- [x] 2. List a person's items newest first, with an optional kind filter and a 400 on unknown kind (Req 1.1, 1.2, 1.3, 1.7)
- [x] 3. Add `GET /api/activity/:person` (Req 1.1, 1.3, 1.7)
- [x] 4. Build the Activity page: tabs, status tags, empty message, EN/BM switch (Req 1.4, 1.5, 1.6)
- [x] 5. Add `track()` so a status change sends one status push (Req 2.2, 6.2)
- [ ] 6. Add paging or a limit to `list()` (Req 1.1)

## Push core

- [x] 7. Create the push tables (Req 3, 4, 8, 10)
- [x] 8. Add switches per kind, on by default, with validation (Req 3.1–3.4, 3.7, 3.8)
- [x] 9. Add `notify()` with the claim-before-send de-duplication (Req 4.1, 4.2)
- [x] 10. Record `off`, `no_device`, `failed` and `sent` results and per-phone attempts (Req 3.5, 8.1–8.5)
- [x] 11. Add the switch and event routes (Req 3, 8.6)
- [x] 12. Add switches to the page, with the "alerts off" notice (Req 3.6)
- [x] 13. Add device register and remove, and move a token to a new person (Req 10.1–10.4)
- [x] 14. Add `memorySender()` for tests and the demo (Req 8)
- [ ] 15. Find and retry `pending` and `failed` events (Req 8.3)
- [ ] 16. Remove tokens that the push service reports as dead (Req 8)
- [ ] 17. Decide whether alerts may be switched off, and enforce it (Req 3.3, 3.6) TODO decide

## Crash SOS bridge

- [x] 18. Add `pushAlert` for the family contact and the mosque team, with EN/BM text (Req 5.1–5.4, 9.3)
- [x] 19. Make a second rule on the same incident not push again (Req 4.3)
- [x] 20. Add `pushCorrection` for a late "I'm safe" (Req 5.5, 5.6)
- [x] 21. Add `syncDriver` with the four driver statuses and one push per new status (Req 6.1–6.6)
- [x] 22. Keep location, accuracy and health out of push text (Req 9.1, 9.2)
- [ ] 23. Call `pushAlert`, `pushCorrection` and `syncDriver` from the S1 server and the coordinator routes (Req 5, 6)
- [ ] 24. Store each person's language so callers do not pass it (Req 9.3)

## Warnings and other tickets

- [x] 25. Add `pushWarning`, once per person, respecting the off switch (Req 7.1, 7.2)
- [ ] 26. Call `pushWarning` from T9 (Req 7)
- [ ] 27. Call `track()` with `statusText` from T10, T14 and T24 (Req 2, 6.2)

## Access and delivery

- [ ] 28. Put all routes behind sign-in, and check the requester is the person (Req 11) (needs T1)
- [ ] 29. Choose a push service (TODO decide), write its sender, and keep the key out of the repo (Req 12.1)
- [ ] 30. Keep alerts visible in the app when the push service fails (Req 12.2)
- [ ] 31. Mount the router in the S1 server with the demo clock (Req 1, 3, 10)
- [ ] 32. Ask for notification permission and send the token from the Flutter app (Req 10.1) (T4, T6)

## Tests

- [x] 33. Write the nine tests in `test/activity.test.js` (Req 1.1, 1.3, 2.2, 2.3, 3, 4, 5, 6, 7, 8, 9.1)
- [ ] 34. Run `npm test` and record the result TODO verify
- [ ] 35. Add route tests for status codes and errors (Req 1.7, 3.7, 3.8, 10.4)
- [ ] 36. Add tests for token move, language fallback and a stuck `pending` event (Req 10.2, 9.3, 8)
- [ ] 37. Add a test that one person cannot read another's data (Req 11)

## Docs

- [x] 38. Write `server/activity/README.md` with the hooks, rules and endpoints
- [ ] 39. Fill in the screen numbers and Mobbin links on the issue TODO verify
