# Tasks: Request aid and NGO review (T24)

Written after the first version of the code, to document it and plan the remaining work.

`[x]` means the work is visible in `server/aid`. `[ ]` means it is not done, or not confirmed.

- [x] 1. Create the tables `aid_requests`, `aid_documents`, `aid_timeline` (Req 1, 8).
- [x] 2. Create a request with category, description, source (typed or voice), household size, area and documents (Req 1.1–1.4, 1.7, 1.8).
- [x] 3. Require sign-in to create a request (Req 1.9).
- [x] 4. Voice input on the request page: words go into the text box to check (Req 1.5, 1.6).
- [x] 5. Reviewer rule: verified NGO or mosque, admin or member (Req 2.3, 2.4).
- [x] 6. Own-requests-only access for the person (Req 2.1, 2.2).
- [x] 7. Hide a request from other NGOs once one starts the review (Req 2.5).
- [x] 8. Keep internal check ticks out of the person's view (Req 2.6).
- [x] 9. Secrets filter and the "Never share passwords or PINs." notice on both pages (Req 3.1–3.3).
- [x] 10. Review list and Start review (Submitted → In review) (Req 4).
- [x] 11. Save four checks, medical referral and Takaful guidance (Req 5.1, 5.2, 5.4).
- [x] 12. Show document names to the reviewer (Req 5.3).
- [x] 13. Ask for more info, approve (all checks needed), not approve (reason needed), mark delivered (Req 6.1–6.6).
- [x] 14. No AI is called in the module (Req 6.7).
- [x] 15. Person answers More info, which returns the request to In review (Req 7).
- [x] 16. Person's status page: steps, timeline, NGO note, referral, guidance, reviewing NGO (Req 8.1, 8.3–8.5).
- [x] 17. Poll every 3 seconds so changes show without a reload (Req 8.2).
- [x] 18. EN / BM switch on both pages (Req 9.1).
- [x] 19. Pluggable `auth.identify(req)` and a demo stub (Req 10).
- [x] 20. Store tests for the full flow, rules and privacy (Req 2, 3, 6, 7, 8.6).
- [x] 21. HTTP test of the flow and access rules (Req 2, 6, 8.6).
- [ ] 22. Run `npm test` and record the result (all). TODO verify.
- [ ] 23. Connect the real T1 `auth` and remove the demo picker in the live server (Req 10.1).
- [ ] 24. Mount the router in the main server and use its database instead of in-memory (needs T0).
- [ ] 25. Check the pages on a phone-sized screen (Req 9.2). TODO verify.
- [ ] 26. Decide whether mosque reviewers are allowed, and update the code or Req 2 (Req 2.4).
- [ ] 27. Review the secrets filter for false positives such as "pin" and "tac" (Req 3.2).
- [ ] 28. Add tests for the pages and the voice flow (Req 1.5, 1.6, 8.2).
- [ ] 29. Replace document names with file upload once T0 file storage exists (Req 5.3).
- [ ] 30. Add the person's "Received" step and receipt code with T13 (Req 8.6).
- [ ] 31. Optional with T3: translate Malay requests for the NGO, labelled "Translated by AI". It must not score or rank (Req 6.7).
- [ ] 32. Fill in the "Kiro spec", "Mobbin" links in the ticket (TODO).
