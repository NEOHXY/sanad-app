# Requirements Document — T7 Volunteer tasks

Ticket T7 in `docs/roles-and-flows.md`. UI 1.10, 1.11, 1.12. Builds on S6 (Coordinator View). Uses a stub for T1 (`server/incidents/roles.js`). No Nebius. Mobbin links: TODO add.

## Glossary

- **Volunteer**: a member of the mosque team, approved by its coordinator (T1). Fictional in the demo.
- **Rescue trained**: a volunteer the mosque has marked as trained for a dangerous scene.
- **Task**: the job the coordinator gives one volunteer for one incident. Steps: Assigned → On my way → Arrived → Reported.

## Requirement 1: Assign with skills and distance

**User Story:** As a coordinator, I want to see who can go, so that I send the right person.

1. WHEN the coordinator opens a verified incident THE SYSTEM SHALL list the team's volunteers with their skills, whether they are rescue trained, and the straight-line distance to the last known fix, nearest first.
2. THE SYSTEM SHALL label the distance as a straight line, not a road distance.
3. WHEN the coordinator assigns a volunteer THE SYSTEM SHALL write the volunteer and a new task on the same incident row and add one timeline line.
4. WHEN the coordinator assigns a different volunteer THE SYSTEM SHALL start a fresh task, and the previous volunteer SHALL lose access to it.

## Requirement 2: Never send untrained volunteers into danger

1. THE coordinator SHALL be able to mark the scene as dangerous when assigning.
2. IF the scene is marked dangerous AND the volunteer is not rescue trained THEN THE SYSTEM SHALL refuse the assignment on the server, even if the app is changed.

## Requirement 3: The task on the volunteer's phone

**User Story:** As a volunteer, I want my task with the place and clear steps, so that I can help safely.

1. WHEN a task is assigned THE SYSTEM SHALL show it to that volunteer, and only to that volunteer, within one poll (2 s).
2. THE task SHALL show the reasons, the last known spot with its accuracy and age, and a Navigate button. It SHALL never show a crash site.
3. THE task SHALL always show: "Call 999 first if anyone is injured. Don't move injured people." The person places any call; the app never calls 999.
4. THE task SHALL show no driver or contact names, alert text or medical data (same whitelist as the Coordinator View).

## Requirement 4: Steps in the shared timeline

1. THE volunteer SHALL move the task in order: On my way → Arrived → Report. THE SYSTEM SHALL refuse a step out of order.
2. THE report SHALL say what the volunteer found (person is safe, needs help, not found) and include a note.
3. EVERY step SHALL add one line to the incident timeline with the volunteer's name and the time, read by the family inbox and the Coordinator View.
4. IF the case is closed THEN THE SYSTEM SHALL refuse further steps.

## Requirement 5: Close the case

1. THE coordinator SHALL close the case with an outcome (safe, help given, false alarm) and a note.
2. WHEN the outcome is safe THE coordinator MAY name who confirmed safety.
3. THE family inbox SHALL show the volunteer, the outcome, who confirmed safety and the note.
