# Implementation Plan — T7 Volunteer tasks

Written after the first version of the code, to document it and plan the remaining work.

`[x]` means the work is visible in the code in `server/incidents/`. It does not mean a test run passed. No tests were run for this document. `[ ]` is not done or not visible.

- [x] 1. Add the T7 columns to `incidents` and upgrade old tables on start (`store.js` `migrate`). (Req 1.3, 4, 5)
- [x] 2. Add the volunteer stub `roles.js` with skills, rescue trained and a usual spot. (Req 1.1)
- [x] 3. Assign with skills and distance
  - [x] 3.1 List volunteers with skills, training and straight-line distance, nearest first. (Req 1.1)
  - [x] 3.2 Label the distance "straight line" in the coordinator page. (Req 1.2)
  - [x] 3.3 Assign writes volunteer and task on the incident row and adds one timeline line. (Req 1.3)
  - [x] 3.4 A new assign starts a fresh task. The old volunteer loses it. (Req 1.4)
  - [ ] 3.5 Only list the team for a verified incident. (Req 1.1)
- [x] 4. Danger rule
  - [x] 4.1 "Dangerous scene" box on the coordinator page. (Req 2.1)
  - [x] 4.2 Server refuses a dangerous assign for an untrained volunteer or a typed name. (Req 2.2)
- [x] 5. Volunteer page
  - [x] 5.1 Task list for one volunteer, polled every 2 s. (Req 3.1)
  - [x] 5.2 Show reasons, last known spot with accuracy and age, and Navigate. No crash site. (Req 3.2)
  - [x] 5.3 Show "Call 999 first if anyone is injured. Don't move injured people." with a `tel:` link. (Req 3.3)
  - [x] 5.4 Use the coordinator whitelist without `verify`. No driver or contact names, alert text or medical data. (Req 3.4)
  - [ ] 5.5 Show only to the signed-in volunteer. Today `?as=ID` is not authenticated. Needs T1. (Req 3.1)
  - [ ] 5.6 Check that the timeline does not show a contact's name to the volunteer. Fix if it does. (Req 3.4)
  - [ ] 5.7 Show a visible message when the volunteer id is unknown. (Req 3.1)
- [x] 6. Steps
  - [x] 6.1 Step endpoint: On my way → Arrived → Reported. Out of order gives 409. (Req 4.1)
  - [x] 6.2 Report needs what was found and a note. (Req 4.2)
  - [x] 6.3 Each step adds one timeline line with the volunteer's name and time. (Req 4.3)
  - [x] 6.4 Family inbox and coordinator read the same timeline. (Req 4.3)
  - [x] 6.5 Closed case refuses steps. (Req 4.4)
- [x] 7. Close the case
  - [x] 7.1 Coordinator closes with outcome and note. (Req 5.1)
  - [x] 7.2 Optional "confirmed by", only with outcome safe. (Req 5.2)
  - [x] 7.3 Family inbox shows volunteer, outcome, confirmer and note. (Req 5.3)
- [x] 8. Tests in `test/volunteer.test.js` for roster order, danger rule, full flow, reassign and migration. (Req 1, 2, 3, 4, 5)
  - [ ] 8.1 Run `npm test` and record the result. TODO verify. (all)
  - [ ] 8.2 Add a test that the volunteer view has no contact name in the timeline. (Req 3.4)
  - [ ] 8.3 Add a test that the roster is refused or empty before verify, if 3.5 is done. (Req 1.1)
  - [ ] 8.4 Check the 2 s poll on a phone. (Req 3.1)
- [ ] 9. Replace `roles.js` with T1 data: approved volunteers, real training flag, sign-in. (Req 1.1, 2.2, 3.1)
- [ ] 10. Add the Mobbin links to `requirements.md` header. TODO add. This file is not changed here.
