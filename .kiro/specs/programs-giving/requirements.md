# Requirements Document — SANAD Programs, giving and QR receipts (T14)

**Ticket:** T14 · P0 · M · Screens SANAD UI v2: 2.8, 2.10, 2.11 · Nebius: no
**Mobbin:** TODO add links
**Depends on:** T1 (accounts, roles and organisations). Until T1 lands, a demo actor stands in.

## Introduction

Organisations run three kinds of program: fundraising, volunteering and charity events. The public gives items (rice, oil, blankets, hygiene kits) up to what is still needed, or cash if they don't have the item. Every gift gets a QR receipt with a pledge ID that moves from Pledged → Received and verified at drop-off → Given to a family. The server adds up what came in; nobody types totals in.

Payments and receipts are simulated and labelled. All demo data is fictional and marked "(demo)".

## Glossary

- **Program**: a fundraising, volunteering or charity entry posted by an organisation.
- **Money program**: a program that takes cash (a fundraising program with a money goal).
- **Pledge**: one gift of an item quantity or a cash amount to a program.
- **Receipt token**: a random secret given only to the giver, carried in the QR.
- **Drop-off desk**: the organisation's screen that scans receipts.

## Requirements

### Requirement 1: Three kinds of program

**User Story:** As an organisation member, I want to post a program, so that people can give or join.

1. THE SYSTEM SHALL support the kinds fundraising, volunteering and charity.
2. A fundraising program SHALL have a money goal, a list of needed items, or both.
3. A volunteering program SHALL have a place, a start time and the number of people needed.
4. A charity program SHALL have a venue, a start time, and MAY have a theme and details.
5. EVERY program SHALL carry the details its share card needs (T16), available from one endpoint with the numbers read at that moment.

### Requirement 2: Who may publish

1. WHEN an organisation is not verified THE SYSTEM SHALL NOT let it publish a money program.
2. WHEN the publisher is not an admin of the organisation THE SYSTEM SHALL NOT let them publish a money program.
3. Goods drives, volunteer calls and events SHALL be open to any member, including community groups.
4. THE SYSTEM SHALL take the organisation and its verified status from the signed-in account, never from the request body, so changing the app cannot get around these rules.

### Requirement 3: Give items or cash

**User Story:** As a member of the public, I want to give the item itself, or cash if I don't have it, so that the program gets what it needs.

1. THE SYSTEM SHALL let anyone give without signing in.
2. WHEN a person pledges an item THE SYSTEM SHALL accept a quantity of at least 1 and at most "still needed" (needed − already pledged).
3. IF the quantity is more than still needed THEN THE SYSTEM SHALL refuse it and return the current still-needed number.
4. THE "still needed" check SHALL be atomic, so two pledges at once cannot exceed the need.
5. Cash SHALL be offered only for money programs. THE cash payment SHALL be simulated and labelled "Simulated payment".

### Requirement 4: The server adds it up

1. THE SYSTEM SHALL compute every total (money raised, items pledged, received and given, still needed, volunteers joined, progress) from the pledge and sign-up records.
2. THE SYSTEM SHALL NOT store or accept a typed-in total.
3. WHEN a pledge, a drop-off scan or a sign-up is saved THE SYSTEM SHALL push the program's new totals to every open client within seconds.

### Requirement 5: QR receipt

**User Story:** As a giver, I want a receipt that proves my gift arrived.

1. WHEN a pledge is saved THE SYSTEM SHALL return a pledge ID, a receipt token and a QR code that holds both.
2. THE receipt SHALL show the steps Pledged → Received and verified at drop-off → Given to a family, each with its time.
3. THE receipt SHALL be readable only with its token.
4. THE receipt SHALL be labelled "Simulated record".

### Requirement 6: Drop-off and given to a family

1. WHEN a member of the program's own organisation scans a valid receipt THE SYSTEM SHALL mark the pledge received and verified, with who and when.
2. IF the scanner is not a member of that organisation THEN THE SYSTEM SHALL refuse the scan.
3. A second scan SHALL change nothing and SHALL say it was already scanned.
4. WHEN a received pledge is marked given THE SYSTEM SHALL record who and when, and only a short note. THE SYSTEM SHALL NOT store the family's name or address on the receipt.
5. A pledge SHALL NOT be marked given before it is received.

### Requirement 7: Language

1. EVERY screen SHALL show one language at a time, with an EN / BM switch.

## Done when

A pledge moves the progress bar on every phone, and the drop-off scan marks it received. (Covered by `server/programs/test/programs.test.js`.)
