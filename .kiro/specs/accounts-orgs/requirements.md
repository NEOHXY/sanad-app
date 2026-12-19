# Requirements: Accounts, roles and organisations (T1)

Source: issue #10 and docs/roles-and-flows.md. Written as input for Kiro; Kiro generates `design.md` and `tasks.md` from this file.
A first server build is in `server/accounts/` (see its README). Where Kiro's design differs, update the code to match.

## Glossary

- **Public user:** anyone with the app. Everyone starts here.
- **Organisation:** an NGO, or a mosque or surau group.
- **Admin / Member:** the two roles inside an organisation.
- **Coordinator:** a member named by a verified mosque group to verify alerts, assign volunteers and close cases.
- **Reviewer:** the person who checks an organisation's registration (demo).
- **Money program:** a fundraising program.

## Requirement 1: Sign-in never blocks help

**User Story:** As someone in trouble, I want to send an SOS or check in without signing in, so that nothing slows me down.

1. WHEN a user starts SOS or check-in THE SYSTEM SHALL accept it without sign-in.
2. WHEN a user signs in with a name and phone number THE SYSTEM SHALL return a session token and SHALL store only a hash of it.
3. WHEN the same phone number signs in again THE SYSTEM SHALL return the same account.
4. THE SYSTEM SHALL NOT ask for a role at sign-up. Every new account starts as a public user.

## Requirement 2: Organisations and roles

**User Story:** As an NGO or mosque committee, I want an organisation in Sanad with admins and members, so that we can act together.

1. WHEN a signed-in user creates an organisation of kind NGO or mosque THE SYSTEM SHALL make that user its admin.
2. WHEN an admin creates an invite THE SYSTEM SHALL return a one-use code for the role admin or member.
3. IF an invite was used or has expired THEN THE SYSTEM SHALL refuse it.
4. IF a change would leave an organisation with no admin THEN THE SYSTEM SHALL refuse it.
5. WHEN someone who is not a member asks for an organisation THE SYSTEM SHALL show only its name, kind, status and badge.

## Requirement 3: Verification (demo)

**User Story:** As an NGO admin, I want my organisation verified, so that people can trust our money programs.

1. WHEN an admin applies with a registration number THE SYSTEM SHALL set the status to Under review.
2. WHEN a reviewer approves THE SYSTEM SHALL set the status to Verified and record who checked it and when.
3. WHEN a reviewer asks for more information THE SYSTEM SHALL require a note and set the status to Needs more info. The admin may apply again.
4. IF the user is not a reviewer THEN THE SYSTEM SHALL refuse any review.
5. WHILE an organisation is not verified THE SYSTEM SHALL show a grey "Community group" tag and never the verified badge.
6. THE reviewer screen SHALL be marked "(demo)".

## Requirement 4: NGO mode

**User Story:** As an NGO member, I want to switch into NGO mode, so that I post as my organisation, not as myself.

1. THE SYSTEM SHALL list the organisations a user may act for.
2. WHEN a user posts as an organisation THE SYSTEM SHALL check on the server that the user is a member.
3. THE app SHALL show "Acting as {NGO}" and label each publish button "Post as {NGO}".

## Requirement 5: Money programs (server check)

**User Story:** As a donor, I want money programs only from checked organisations, so that my money is not taken by a fake group.

1. IF an organisation is not verified THEN THE SYSTEM SHALL refuse a money program from it, even when the request does not come from the app.
2. IF the user is not an admin of the organisation THEN THE SYSTEM SHALL refuse a money program.
3. WHEN any member posts a goods, volunteer or event program THE SYSTEM SHALL accept it.
4. WHEN the server refuses a program THE SYSTEM SHALL write nothing and return a reason code.

## Requirement 6: Mosque team coordinators

**User Story:** As a verified mosque group, I want to name coordinators, so that only trained people handle alerts.

1. WHEN an admin of a verified mosque group names a member as coordinator THE SYSTEM SHALL record it.
2. IF the group is not a verified mosque group THEN THE SYSTEM SHALL refuse.
3. THE SYSTEM SHALL let other parts of the server ask whether a user is a coordinator.

## Done when

The server refuses a money program from an organisation that isn't verified, even if someone changes the app (server/accounts test "DONE WHEN").
