# Requirements: Aid delivered (T13)

Source: issue "T13 · Aid delivered · P1 · S" in docs/roles-and-flows.md. Depends on T12 (Allocate).

## Introduction

Close the loop when help arrives. The helper marks aid "Delivered" and the person gets a receipt code. The person taps "Received" or says nothing came. NGO members can see areas with open cases and no help for a set time.

Terms:
- **Case**: one person's need for aid, tracked from open to closed.
- **Closed**: status `received` or `closed`.
- **No-help time**: the set time an open case waits before its area shows in the waiting view.

## Requirements

### 1. Helper marks aid delivered

**User story:** As a helper, I want to mark aid "Delivered", so that the person can confirm it.

1. WHEN a helper marks a case "Delivered" and help was allocated THE SYSTEM SHALL create a six-character receipt code and save the time and the helper's name.
2. THE SYSTEM SHALL make the receipt code from letters and digits without 0, O, 1 and I.
3. WHEN a case is marked "Delivered" THE SYSTEM SHALL NOT close it.
4. IF help has not been allocated THEN THE SYSTEM SHALL refuse "Delivered" and say to allocate help first.
5. IF the case is already marked delivered THEN THE SYSTEM SHALL refuse a second "Delivered".

### 2. Person confirms receipt

**User story:** As a person who asked for aid, I want to tap "Received" after I get it, so that my case closes.

1. WHEN a case is delivered THE SYSTEM SHALL show the person the receipt code and the buttons "Received" and "Nothing came".
2. WHEN the person taps "Received" THE SYSTEM SHALL close the case with status `received` and save who and when.
3. IF a receipt code is sent and it does not match THEN THE SYSTEM SHALL refuse "Received" and keep the case open.
4. THE SYSTEM SHALL ignore upper or lower case when it checks the receipt code.
5. IF nothing has been marked delivered THEN THE SYSTEM SHALL refuse "Received".

### 3. Person reports that nothing came

**User story:** As a person, I want to say that nothing came, so that the NGO knows and sends help again.

1. WHEN the person taps "Nothing came" on an allocated or delivered case THE SYSTEM SHALL keep the case open and set the status to `not_received`.
2. WHEN the person reports that nothing came THE SYSTEM SHALL clear the receipt code and restart the wait from that time.
3. WHEN the person reports that nothing came THE SYSTEM SHALL save an optional note.
4. IF no help was sent yet THEN THE SYSTEM SHALL refuse "Nothing came".
5. WHEN help is allocated again after "Nothing came" THE SYSTEM SHALL let the helper mark "Delivered" again with a new receipt code.

### 4. NGO closes a case with a reason

**User story:** As an NGO member, I want to close a case with a reason, so that cases that cannot finish do not stay open.

1. WHEN an NGO member closes a case with a name and a reason THE SYSTEM SHALL set the status to `closed` and save who, when and the reason.
2. IF the reason is empty THEN THE SYSTEM SHALL refuse the close.
3. IF the name of the person closing is empty THEN THE SYSTEM SHALL refuse the close.
4. THE SYSTEM SHALL let a case close only by the person tapping "Received" or by an NGO member closing it with a reason.
5. WHILE a case is closed THE SYSTEM SHALL refuse every further change to it.
6. WHERE a case is closed by an NGO THE SYSTEM SHALL show the person the reason.
7. WHEN someone tries to close a case THE SYSTEM SHALL check that they are an NGO member. (Not built yet. See design.md, Gaps.)

### 5. Areas waiting for help

**User story:** As an NGO member, I want to see areas with open cases and no help for a set time, so that I can send help there first.

1. THE SYSTEM SHALL list each area that has open cases with no help for at least the no-help time.
2. THE SYSTEM SHALL count a case as "no help" when its status is `open`, `allocated` (not handed over) or `not_received`.
3. THE SYSTEM SHALL NOT count a delivered or closed case as "no help".
4. THE SYSTEM SHALL show for each area only its name, the number of cases and the longest wait.
5. THE SYSTEM SHALL NOT show names or case details in the waiting view.
6. THE SYSTEM SHALL sort areas with the longest wait first.
7. WHERE the NGO picks 1, 3, 6 or 12 hours THE SYSTEM SHALL use that time. The default is 6 hours (a demo value, TODO verify with an NGO).

### 6. Case record and timeline

**User story:** As an NGO member or a person, I want a timeline of each case, so that I can see what happened and who did it.

1. WHEN a case is opened, allocated, delivered, received, reported "Nothing came" or closed by an NGO THE SYSTEM SHALL add a timeline entry with the time, who, their role and the action.
2. WHEN a need reference is given and a case with that reference exists THE SYSTEM SHALL return the existing case and not make a new one.
3. WHEN a case is opened THE SYSTEM SHALL require an area and a person's name.
4. IF an id does not match a case THEN THE SYSTEM SHALL answer "Not found".

### 7. Screens

**User story:** As an NGO member, a helper or a person, I want a simple page that works on a phone, so that I can act in a few taps.

1. THE SYSTEM SHALL give the NGO and helper one page with the waiting view, the case list, "Delivered", "Send help again" and "Close case".
2. THE SYSTEM SHALL give the person one page for their own case, reached by the case id.
3. THE SYSTEM SHALL show one language at a time, with an EN / BM switch.
4. WHILE the demo clock is on THE SYSTEM SHALL show "Simulated time".
5. THE SYSTEM SHALL label demo cases as demo and use fictional names.
6. WHEN a case changes THE SYSTEM SHALL update both pages within a few seconds without a reload.

### 8. Privacy and access

**User story:** As a person in need, I want only the right people to see my details, so that I stay safe.

1. THE SYSTEM SHALL show the public only area totals, with no names.
2. WHEN a person opens the case page THE SYSTEM SHALL show only that person's case.
3. IF the user is not the person on the case or a signed-in NGO member or helper THEN THE SYSTEM SHALL refuse access to the case. (Not built yet. Real roles come with T1.)
4. WHEN a helper marks "Delivered" THE SYSTEM SHALL tell the person by push. (Not built yet. Waits for T18.)

### 9. Link to T12 (Allocate)

**User story:** As the T12 developer, I want a clear hook, so that Allocate feeds this feature.

1. THE SYSTEM SHALL offer `openCase` for a need with no help yet, for T10 and T24.
2. THE SYSTEM SHALL offer `allocateCase`, and the same call over HTTP, for T12.
3. THE SYSTEM SHALL work inside the main server by mounting one router with the shared database and clock.
