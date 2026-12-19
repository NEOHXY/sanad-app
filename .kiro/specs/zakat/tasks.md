# Tasks: Zakat and Sadaqah (T15)

Written after the first version of the code, to document it and plan the remaining work.

[x] means the work is visible in the code. Test results are not recorded here.

- [x] 1. Router with GET routes only; no payment route (Req 1.1, 1.4)
  - [x] 1.1 Test that every route is GET and POST returns 404
- [x] 2. Zakat body data and checks (Req 2)
  - [x] 2.1 `problems()` rules: https links, source, checked date, "(demo)" naming (Req 2.1 to 2.5)
  - [x] 2.2 Demo body and local stand-in page marked "(demo)" (Req 2.4)
  - [x] 2.3 `GET /api/zakat/bodies` (Req 2.6)
  - [x] 2.4 Tests for hidden and shown bodies
  - [ ] 2.5 Check the state body on its own site (for example Pusat Zakat Melaka), fill `links`, `source`, `checked_on`, and move it to `VERIFIED` (Req 2.8; TODO verify)
- [x] 3. Pay Zakat and Apply as asnaf buttons (Req 1.2, 1.3, 1.5, 4.1, 4.2)
  - [x] 3.1 Links open in a new tab with `noopener noreferrer`
  - [x] 3.2 "Sanad never holds Zakat money" banner in EN and BM (Req 1.6)
  - [ ] 3.3 Hide or disable the buttons clearly when there is no body (Req 2.7)
- [x] 4. Quick estimate (Req 3)
  - [x] 4.1 `estimateSavings` in sen at 2.5%, with the nisab and haul rules (Req 3.1 to 3.6, 3.9, 3.12)
  - [x] 4.2 `GET /api/zakat/estimate` with 400 and 404 (Req 3.4, 3.5, 3.9)
  - [x] 4.3 Page: nisab note, demo label, guide-only note, pay button on "due" (Req 3.8, 3.10, 3.11)
  - [x] 4.4 Tests for the estimate and the endpoint
  - [ ] 4.5 Find out how the state body sets the nisab and add it with its own source and date (Req 3.7; TODO verify)
- [x] 5. Sadaqah list (Req 5)
  - [x] 5.1 Demo program stub (Req 5.8)
  - [x] 5.2 `GET /api/zakat/sadaqah` with filtering, `kind: 'sadaqah'`, and 502 on failure (Req 5.1, 5.3, 5.4, 5.7)
  - [x] 5.3 Page: organiser tag, "Simulated" tag, progress bar, Give link (Req 5.2, 5.5, 5.6, 5.9)
  - [x] 5.4 Tests for filtering, the stub and the broken service
  - [ ] 5.5 Connect to the real T14 `programs.list` and check `raised_rm`, links and `/programs/:id` (Req 5.2, 5.9)
  - [ ] 5.6 Show an "unavailable" message when the programs call fails (Req 5.7)
- [x] 6. Share a program (Req 6.2, 6.3)
  - [x] 6.1 Share sheet with copy fallback
  - [x] 6.2 "Share with members" when `?group=` is given (Req 6.1)
  - [ ] 6.3 Decide whether a mosque group needs a real check or member list (Req 6; TODO decide)
  - [ ] 6.4 Use T16 share cards when they exist (Req 6.4)
- [x] 7. EN / BM page, language kept on the device (Req 7)
- [x] 8. Stand-alone runner `dev-server.js` and README
- [ ] 9. Mount the router in the main server with T14's programs (TODO verify the current state)
- [ ] 10. Add tests for the page script: language switch, escaping, new-tab links (Req 1.5, 7, 8.3)
- [ ] 11. Add a test that no savings or nisab is stored or logged in the main server (Req 8.2; TODO verify logging)
- [ ] 12. Run `npm test` and record the result before the demo
