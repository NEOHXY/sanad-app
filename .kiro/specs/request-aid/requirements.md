# Requirements: Request aid and NGO review (T24)

Source: ticket T24 in `docs/roles-and-flows.md` (SANAD UI v2 screens 2.5 to 2.7). Depends on T1 (accounts, roles, organisations). Priority P0, size M.

## Glossary

- **Person**: someone signed in who asks for aid.
- **Reviewer**: a member or admin of a verified NGO or mosque.
- **Request**: one aid request.
- **Statuses**: Submitted, In review, More info, Approved, Not approved, Delivered.

## Requirement 1: Ask for aid (UI 2.5)

**User story:** As a person affected by a flood, I want to ask for aid with a category, a description and my household size, so that an NGO can help me.

Acceptance criteria:

1. WHEN a signed-in person sends a category, a description and a household size THE SYSTEM SHALL save a request with status Submitted and return its ID.
2. THE SYSTEM SHALL accept only these categories: food, shelter, medical, cash, cleanup, other.
3. IF the description is empty THEN THE SYSTEM SHALL reject the request and say what is missing.
4. IF the household size is not a whole number from 1 to 30 THEN THE SYSTEM SHALL reject the request.
5. THE SYSTEM SHALL let the person type the description or speak it.
6. WHEN the person speaks the description THE SYSTEM SHALL put the words in the text box for the person to check before sending, and record the source as "voice".
7. WHEN the person types the description THE SYSTEM SHALL record the source as "typed".
8. WHERE the person adds an area or document names THE SYSTEM SHALL save them with the request.
9. IF no one is signed in THEN THE SYSTEM SHALL refuse to create a request.

## Requirement 2: Privacy of requests

**User story:** As a person asking for aid, I want my request to stay private, so that only people who may help me can read it.

Acceptance criteria:

1. THE SYSTEM SHALL show a request only to the person who made it and to reviewers.
2. IF someone else asks for another person's request THEN THE SYSTEM SHALL answer "not found".
3. IF a signed-in user who is not a reviewer asks for the review list THEN THE SYSTEM SHALL refuse with "forbidden".
4. IF the user belongs to an unverified organisation, or to an organisation that is not an NGO or mosque, THEN THE SYSTEM SHALL treat the user as not a reviewer.
5. WHEN one verified organisation starts a review THE SYSTEM SHALL hide that request from every other organisation.
6. THE SYSTEM SHALL NOT show the person the NGO's internal check ticks.
7. THE SYSTEM SHALL show the request page and the review page to the public, but no request data without sign-in.

## Requirement 3: Never share passwords or PINs

**User story:** As a person asking for aid, I want a clear warning, so that I do not put my accounts at risk.

Acceptance criteria:

1. THE SYSTEM SHALL show "Never share passwords or PINs." on the request page and the review page, in English and Malay.
2. IF text from the person or the reviewer mentions a password, passcode, PIN, OTP, TAC or "kata laluan" THEN THE SYSTEM SHALL reject it with the message "Never share passwords or PINs."
3. THE SYSTEM SHALL apply criterion 2 to descriptions, areas, document names, replies, and every reviewer message or note.

## Requirement 4: Reviewer takes the request (UI 2.6)

**User story:** As a reviewer, I want to see open requests and pick one up, so that my NGO handles it.

Acceptance criteria:

1. WHEN a reviewer opens the review list THE SYSTEM SHALL show requests nobody has picked up and requests that reviewer's organisation handles.
2. WHEN a reviewer starts a Submitted request THE SYSTEM SHALL set it to In review and record the reviewer's organisation.
3. IF the request is not Submitted THEN THE SYSTEM SHALL refuse to start it.

## Requirement 5: Checks, medical referral and Takaful guidance

**User story:** As a reviewer, I want to record documents, checks, a medical referral and Takaful guidance, so that the person gets the right help.

Acceptance criteria:

1. WHILE a request is In review THE SYSTEM SHALL let the reviewer save four checks: ID checked, lives in the affected area, need matches the documents, not a duplicate.
2. WHILE a request is In review THE SYSTEM SHALL let the reviewer save a medical referral and Takaful guidance.
3. THE SYSTEM SHALL show the reviewer the document names the person added.
4. IF a request is not In review THEN THE SYSTEM SHALL refuse to save checks or guidance.

## Requirement 6: Decide

**User story:** As a reviewer, I want to approve, ask for more information, or not approve, so that every request gets a clear answer from a person.

Acceptance criteria:

1. WHILE a request is In review THE SYSTEM SHALL let the reviewer ask for more info, approve, or not approve it.
2. WHEN a reviewer asks for more info THE SYSTEM SHALL require a message and set the status to More info.
3. WHEN a reviewer approves THE SYSTEM SHALL require all four checks to be ticked, and set the status to Approved.
4. WHEN a reviewer does not approve THE SYSTEM SHALL require a reason, and set the status to Not approved, which is final.
5. WHEN a reviewer marks an Approved request as delivered THE SYSTEM SHALL set the status to Delivered.
6. IF an action is not allowed in the current status THEN THE SYSTEM SHALL refuse it with a "conflict" answer and leave the request unchanged.
7. THE SYSTEM SHALL NOT use AI to decide, rank or score who gets aid.

## Requirement 7: Person answers a request for more info

**User story:** As a person, I want to answer the NGO's question and add documents, so that my request can go on.

Acceptance criteria:

1. WHEN the status is More info THE SYSTEM SHALL show the person the NGO's question.
2. WHEN the person sends a note or document names while the status is More info THE SYSTEM SHALL set the status back to In review.
3. WHILE a request is Submitted or In review THE SYSTEM SHALL let the person add a note or documents without changing the status.
4. IF the note and documents are both empty THEN THE SYSTEM SHALL reject the reply.
5. IF the request is Approved, Not approved or Delivered THEN THE SYSTEM SHALL refuse the reply.

## Requirement 8: Status the person can follow (UI 2.7)

**User story:** As a person, I want to see where my request is, so that I know what happens next.

Acceptance criteria:

1. THE SYSTEM SHALL show the person the current status and a timeline of every status change, with who did it and when (Malaysia time).
2. WHEN the status changes THE SYSTEM SHALL show the change on the person's page within 3 seconds, without a reload.
3. WHEN the status is Approved, Not approved or Delivered THE SYSTEM SHALL show the NGO's note.
4. THE SYSTEM SHALL show the person the medical referral and Takaful guidance once the reviewer saves them.
5. THE SYSTEM SHALL show the name of the NGO that reviews the request.
6. WHEN a request goes through Submitted, In review, More info, In review, Approved and Delivered THE SYSTEM SHALL show each of these to the person.

## Requirement 9: Language and phones

**User story:** As a person in Malaysia, I want to use the pages in English or Malay.

Acceptance criteria:

1. THE SYSTEM SHALL show one language at a time, with an EN / BM switch.
2. THE SYSTEM SHALL make the pages usable on a phone screen.

## Requirement 10: Accounts from T1

**User story:** As the team, I want the module to use T1 accounts, so that roles come from one place.

Acceptance criteria:

1. THE SYSTEM SHALL get the signed-in user, organisation and role from an `auth.identify(req)` function that the host server passes in.
2. WHILE T1 is not available THE SYSTEM SHALL use a stub with fictional demo people, clearly marked "(demo)".
