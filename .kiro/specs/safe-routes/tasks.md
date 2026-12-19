# Tasks: Official centres and safe routes (T21)

Written after the first version of the code, to document it and plan the remaining work.

`[x]` means the work is visible in the code. `[ ]` means it is not done. A `[x]` does not mean tests were run; test results: TODO verify.

## Data and storage

- [x] 1. Create the tables for sources, centres, hazards and the event log. (Req 1.2, 2.10)
- [x] 2. Build the fictional town grid. (Req 3.1)
- [x] 3. Seed fictional demo data marked "(demo)". (Req 5.4)

## Centres

- [x] 4. List centres with status, source and check time. (Req 1.1, 1.2)
- [x] 5. Let an authority post the official list, replacing its earlier one. (Req 1.3, 1.4, 1.5)
- [x] 6. Let a verified organisation set a centre open, full or closed. (Req 1.6, 1.7)

## Hazards

- [x] 7. Report a hazard as "Reported", or "Confirmed" at once for an authority. (Req 2.2, 2.3)
- [x] 8. Confirm and clear a hazard, verified organisations only. (Req 2.4, 2.5, 2.6)
- [x] 9. Hide hazards past their end time. (Req 2.7)
- [x] 10. Check report input and unknown organisations. (Req 2.8, 2.9)
- [x] 11. Log every change with who and when. (Req 2.10)

## Route

- [x] 12. Close streets for confirmed circles and roads only. (Req 3.3, 3.4)
- [x] 13. Find the nearest open centre, or the named one. (Req 3.1, 3.2)
- [x] 14. List avoided hazards, reported hazards on the route, and the shortest length. (Req 3.5, 3.6)
- [x] 15. Return no route with a reason, never one through a confirmed hazard. (Req 3.7, 3.8)
- [x] 16. Flag a start inside a hazard. (Req 3.9)
- [x] 17. Refuse a start outside the map; 404 for an unknown centre. (Req 3.10, 3.11)
- [x] 18. Do not store the start place. (Req 3.12, 7.2)
- [ ] 19. Decide what to do when the named centre is full or closed, then build and test it. (Req 3.2) TODO decide
- [ ] 20. Check the line from the start to the joining corner against hazards. (Req 3.3)

## Advice, freshness and privacy

- [x] 21. Add the English and Malay advice text to every map and route answer. (Req 4.1)
- [x] 22. Show the advice at the top of the web view, plus the no-route, in-hazard and "does not know water depth" texts. (Req 4.2, 4.3, 4.4, 4.5)
- [x] 23. Return "data as of" and show it with its age. (Req 5.1, 5.2)
- [x] 24. Return `simulated` in every answer. (Req 5.3)
- [ ] 25. Show "Simulated time" in the web view. (Req 5.3)
- [ ] 26. Mark old data as old in the web view. (Req 5.2) TODO decide the age limit
- [x] 27. Show reports from the public as "Public". (Req 7.3)

## Web view

- [x] 28. One map with centres, hazards, route and legend. (Req 6.3)
- [x] 29. EN / BM switch, one language at a time. (Req 6.1)
- [x] 30. Tap the map to set a place or report a flood. (Req 6.2)
- [x] 31. Refresh every 5 seconds. (Req 6.4)
- [x] 32. Show confirm, clear and status controls only to verified organisations. (Req 6.5)
- [ ] 33. Let the web view set a hazard kind, end time and road closure. (Req 2.2, 2.7)

## Tests

- [x] 34. Route rule tests (6 tests in `test/route.test.js`). (Req 3.x) Results: TODO verify.
- [x] 35. API tests (6 tests in `test/router.test.js`). (Req 1.x, 2.x, 4.1, 7.2) Results: TODO verify.
- [ ] 36. Test the web view texts and the EN / BM switch. (Req 4.2 to 4.5, 6.1)
- [ ] 37. Test the status codes 404 and 409 for hazards and centres. (Req 2.5, 2.6)

## Remaining work for real use

- [ ] 38. Mount the router in the T0 server with its clock. (Req 5.3)
- [ ] 39. Replace `orgs.js` with T1 sign-in; take the organisation from the session on the server. (Req 7.4)
- [ ] 40. Find a real official source for centres and risk areas we may use, and record each source and its check date. (Req 7.5) TODO verify
- [ ] 41. Replace the fictional grid with the real map once decided. (Req 3.1)
- [ ] 42. Protect or remove the demo reset endpoint outside demos. (Req 7.1)
- [ ] 43. Limit public hazard reports (rate, size, duplicates). (Req 2.2)
