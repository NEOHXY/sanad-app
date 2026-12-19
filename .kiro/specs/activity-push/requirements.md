# Requirements: Activity and push (T18)

Source: issue T18 · Activity and push · P1 · M. "Activity lists what each person sent, gave or joined, with its status. Push for alerts, warnings and status changes; each kind has an off switch, and one event never notifies twice."

Screens in SANAD UI v2: none listed in the issue (TODO verify). Mobbin links: none yet. Nebius: no.

## Requirement 1: See my activity

**User story:** As a person using Sanad, I want one list of what I sent, gave or joined, so that I can see where each thing stands.

1. WHEN a person opens Activity THE SYSTEM SHALL list that person's items, newest change first.
2. THE SYSTEM SHALL give each item one kind: sent, gave or joined.
3. WHEN a person picks sent, gave or joined THE SYSTEM SHALL show only items of that kind.
4. WHEN a person has no items THE SYSTEM SHALL show an empty message.
5. THE SYSTEM SHALL show each item's title, kind, current status and time of last change.
6. WHERE the person picks BM THE SYSTEM SHALL show the Activity screen in Malay, one language at a time.
7. IF the kind in a request is not sent, gave or joined THEN THE SYSTEM SHALL refuse it with an error.

## Requirement 2: Follow a status

**User story:** As a person, I want each item's status to move on as things happen, so that I can trust what I see.

1. WHEN another feature reports an item for the first time THE SYSTEM SHALL create it with the given status.
2. WHEN another feature reports a new status for an existing item THE SYSTEM SHALL update the item and add the change to its history.
3. WHEN another feature reports the same status again THE SYSTEM SHALL NOT add a history entry.
4. THE SYSTEM SHALL keep one item per person, item type and item ID.
5. THE SYSTEM SHALL keep the history of each item in time order.

## Requirement 3: Turn each kind of push off

**User story:** As a person, I want to switch off alerts, warnings or status changes on their own, so that I get only what I want.

1. THE SYSTEM SHALL support three push kinds: alert, warning and status.
2. THE SYSTEM SHALL treat every kind as on until the person turns it off.
3. WHEN a person turns a kind off THE SYSTEM SHALL NOT send that kind of push to that person.
4. WHEN a person turns a kind off or on THE SYSTEM SHALL NOT change the other kinds.
5. WHEN an event arrives for a kind that is off THE SYSTEM SHALL record it as off and never send it later.
6. WHERE the person turns alerts off THE SYSTEM SHALL tell them they will only see alerts when they open the app.
7. IF a request names a push kind other than alert, warning or status THEN THE SYSTEM SHALL refuse it with an error.
8. IF a request to set a switch is not true or false THEN THE SYSTEM SHALL refuse it with an error.

## Requirement 4: Never notify twice

**User story:** As a person, I want one notification per event, so that I am not spammed or confused.

1. THE SYSTEM SHALL send at most one push per person per event.
2. WHEN the same event reaches the system again for the same person THE SYSTEM SHALL NOT send it again, including when two requests arrive at the same time.
3. WHEN a second alert rule adds a reason to an incident that was already pushed THE SYSTEM SHALL NOT push that incident again to the same person.
4. WHEN a person has several phones THE SYSTEM SHALL treat them as one notification for that person.

## Requirement 5: Crash alerts reach the family and the mosque team

**User story:** As a family contact or mosque team member, I want a push when an alert is raised, so that I can act with the app closed.

1. WHEN an alert is created THE SYSTEM SHALL push the family contact and the mosque team.
2. THE SYSTEM SHALL say in the alert push that the crash is not confirmed.
3. WHEN the alert is automatic THE SYSTEM SHALL tell the mosque team it is an auto alert and unconfirmed.
4. WHEN the driver sent the alert by asking for help THE SYSTEM SHALL tell the mosque team that help was requested by the driver.
5. WHEN the driver taps "I'm safe" after the alert went out THE SYSTEM SHALL push each recipient one correction.
6. IF no late "I'm safe" was recorded THEN THE SYSTEM SHALL NOT send a correction.

## Requirement 6: Driver status changes

**User story:** As a driver who sent an SOS, I want to see and be told how it is going, so that I know who has seen it.

1. WHEN an incident changes THE SYSTEM SHALL update the driver's Activity item to one of: sent, seen, responding, closed.
2. WHEN the driver's status moves to a new value after the item was created THE SYSTEM SHALL push the driver once for that status.
3. WHEN the driver's item is first created THE SYSTEM SHALL NOT push the driver about their own action.
4. THE SYSTEM SHALL say "someone is responding" only after a volunteer is assigned.
5. WHEN the status is seen THE SYSTEM SHALL say that this does not mean help is on the way yet.
6. WHEN the incident is resolved THE SYSTEM SHALL set the status to closed.

## Requirement 7: Warnings

**User story:** As a person in a warning area, I want a push when a warning is posted, so that I can act early.

1. WHEN a warning is posted for an area THE SYSTEM SHALL push each person in the area once.
2. WHEN a person has warnings switched off THE SYSTEM SHALL NOT push that person.

## Requirement 8: Honest delivery

**User story:** As a team member, I want to know what really happened to each push, so that nobody believes a family was told when they were not.

1. THE SYSTEM SHALL record each push event with its result: sent, failed, no phone, or off.
2. WHEN at least one phone accepts a push THE SYSTEM SHALL record it as sent.
3. WHEN every phone fails THE SYSTEM SHALL record it as failed and NOT as sent.
4. WHEN the person has no registered phone THE SYSTEM SHALL record it as no phone.
5. THE SYSTEM SHALL record each attempt per phone, with its time and result.
6. WHEN a person asks for their push history THE SYSTEM SHALL list recent events with their results.

## Requirement 9: Safe push text

**User story:** As a person, I want lock-screen notifications to reveal little, so that my location and health stay private.

1. THE SYSTEM SHALL NOT put a location, accuracy or health detail in any push text.
2. THE SYSTEM SHALL keep full facts inside the app.
3. THE SYSTEM SHALL write push text in English or Malay as set for each recipient.

## Requirement 10: Register a phone

**User story:** As a person, I want my phone to receive pushes, so that alerts reach me.

1. WHEN the app sends a push token for a person THE SYSTEM SHALL store it for that person.
2. WHEN the same token is registered for another person THE SYSTEM SHALL move it to the new person.
3. WHEN the app removes a token THE SYSTEM SHALL delete it.
4. IF the person or token is missing THEN THE SYSTEM SHALL refuse the request with an error.

## Requirement 11: Only my own data

**User story:** As a person, I want only me to read my activity, switches and push history.

1. WHEN a request asks for a person's activity, switches, devices or push history THE SYSTEM SHALL check that the signed-in person is that person.
2. IF the requester is not that person THEN THE SYSTEM SHALL refuse the request.

## Requirement 12: A real push service

**User story:** As a person with the app closed, I want a real push on my phone.

1. WHEN a push is sent THE SYSTEM SHALL deliver it through a real push service to the person's registered phones.
2. IF the push service fails THEN THE SYSTEM SHALL keep the alert visible in the app.
