# Requirements: Official centres and safe routes (T21)

Source: GitHub issue T21 (P2, L) and `docs/roles-and-flows.md`. The issue says: official relief-centre lists and risk areas, and a route that avoids confirmed hazards, marked "Advice only. Follow the authorities."

Terms: a **hazard** is a risk area (flood zone, closed road, landslide, other). It is **reported** until a verified organisation confirms it, then **confirmed**. A **verified organisation** is one marked verified. An **authority** is an organisation of type authority.

## Requirement 1: Official relief centres

**User story:** As a person in a flood area, I want to see the official relief centres and whether each is open, so that I know where I can go.

Acceptance criteria
1. WHEN a person opens the map THE SYSTEM SHALL list every relief centre with its name, area, place on the map and status (open, full or closed).
2. THE SYSTEM SHALL show, for each centre, its source, whether that source is official, and when the source was checked.
3. WHEN an authority posts a centre list THE SYSTEM SHALL replace that authority's earlier list with the new one.
4. IF someone who is not an authority posts the official list THEN THE SYSTEM SHALL refuse it with a 403 error.
5. IF a posted list has no centres, more than 200 centres, a centre without a name, an unknown place or an invalid status THEN THE SYSTEM SHALL refuse it with a 400 error and change nothing.
6. WHEN a verified organisation sets a centre to open, full or closed THE SYSTEM SHALL save the new status, who set it and when.
7. IF the person is not a verified organisation THEN THE SYSTEM SHALL NOT change a centre's status.

## Requirement 2: Risk areas

**User story:** As a person in a flood area, I want to see the risk areas and how sure the information is, so that I know what to avoid.

Acceptance criteria
1. WHEN a person opens the map THE SYSTEM SHALL list every hazard that is not cleared and not past its end time, with its kind, status, who reported or confirmed it, and when it was updated.
2. WHEN anyone reports a hazard without an authority THE SYSTEM SHALL save it as "Reported".
3. WHEN an authority reports a hazard THE SYSTEM SHALL save it as "Confirmed" at once, with its official source.
4. WHEN a verified organisation confirms a reported hazard THE SYSTEM SHALL change it to "Confirmed" and record who confirmed it.
5. WHEN a verified organisation clears a hazard THE SYSTEM SHALL remove it from the map and from route planning.
6. IF a person who is not a verified organisation confirms or clears a hazard THEN THE SYSTEM SHALL refuse it with a 403 error.
7. WHEN a hazard passes its end time THE SYSTEM SHALL stop showing it and stop using it for routes.
8. IF a report has an unknown kind, a place outside the map, a radius outside 20 to 500 m, an unknown road, or an end time that is not in the future THEN THE SYSTEM SHALL refuse it with a 400 error.
9. IF a request names an organisation that is not known THEN THE SYSTEM SHALL refuse it with a 403 error.
10. THE SYSTEM SHALL keep a log of who reported, confirmed or cleared each hazard, who changed each centre, and who posted each official list, with the time.

## Requirement 3: A route that avoids confirmed hazards

**User story:** As a person who needs to leave, I want a route to a relief centre that goes around confirmed hazards, so that I do not walk or drive into a known danger.

Acceptance criteria
1. WHEN a person gives a start place inside the map THE SYSTEM SHALL return a street route to the nearest open centre by street distance.
2. WHERE the person names a centre THE SYSTEM SHALL route to that centre.
3. WHILE a hazard is confirmed THE SYSTEM SHALL close every street it touches, and SHALL NOT use those streets in a route.
4. WHILE a hazard is only reported THE SYSTEM SHALL NOT close streets for it.
5. WHEN a route passes a reported hazard THE SYSTEM SHALL list that hazard as "Reported on this route, not confirmed".
6. WHEN a route goes around confirmed hazards THE SYSTEM SHALL list them, and SHALL give both the route length and the shortest street length with nothing closed.
7. IF no street path avoids the confirmed hazards THEN THE SYSTEM SHALL return no route with the reason "no_safe_route", and SHALL NOT draw a route through a confirmed hazard.
8. IF no centre is open and no centre was named THEN THE SYSTEM SHALL return no route with the reason "no_open_centre".
9. IF the start place is inside a hazard THEN THE SYSTEM SHALL say so in the answer.
10. IF the start place is outside the map or not a number THEN THE SYSTEM SHALL refuse it with a 400 error.
11. IF the named centre does not exist THEN THE SYSTEM SHALL answer with a 404 error.
12. WHEN the start place is used THE SYSTEM SHALL use it for that one answer only and SHALL NOT store it.

## Requirement 4: Advice only

**User story:** As a person who relies on a route, I want to be told it is advice, so that I follow the authorities first.

Acceptance criteria
1. THE SYSTEM SHALL include "Advice only. Follow the authorities." (and the Malay text) in every map answer and every route answer.
2. THE SYSTEM SHALL show that text at the top of the web view at all times.
3. WHEN there is no route THE SYSTEM SHALL tell the person to stay where it is safe, follow the authorities and call 999 in an emergency.
4. THE SYSTEM SHALL say in the web view that the route does not know water depth or anything not reported.
5. WHEN the start place is inside a hazard THE SYSTEM SHALL tell the person to call 999 in an emergency.

## Requirement 5: How fresh the data is

**User story:** As a person using the map, I want to know how old the information is, so that I can judge it.

Acceptance criteria
1. THE SYSTEM SHALL return the time of the newest change to any centre or hazard as "data as of" in map and route answers.
2. THE SYSTEM SHALL show "data as of" and its age in the web view.
3. WHILE the demo clock is simulated THE SYSTEM SHALL say so in every answer.
4. THE SYSTEM SHALL label all demo names and data "(demo)".

## Requirement 6: Web view in English and Malay

**User story:** As a member of the public, I want a simple page in English or Malay, so that I can use it on my phone.

Acceptance criteria
1. THE SYSTEM SHALL show every screen text in one language at a time, with an EN / BM switch.
2. WHEN a person taps the map THE SYSTEM SHALL set their place, or report a flood there, depending on the mode chosen.
3. THE SYSTEM SHALL show centres, hazards and the route on one map with a legend that separates confirmed hazards, reported hazards, open centres and full or closed centres.
4. WHILE the page is open THE SYSTEM SHALL refresh the data every 5 seconds.
5. WHEN the person is acting as a verified organisation THE SYSTEM SHALL show the confirm, clear and centre-status controls, and SHALL NOT show them otherwise.

## Requirement 7: Privacy and trust

**User story:** As a member of the public, I want to use the map without giving up my location or an account, so that I stay safe and private.

Acceptance criteria
1. THE SYSTEM SHALL let a member of the public see the map, ask for a route and report a hazard without signing in.
2. THE SYSTEM SHALL NOT store a person's start place or their route.
3. THE SYSTEM SHALL NOT show the name of a member of the public who reported a hazard; it shows "Public".
4. WHERE a real sign-in exists THE SYSTEM SHALL take the organisation from the signed-in member on the server, and SHALL NOT trust a name sent by the app.
5. WHERE real official sources are used THE SYSTEM SHALL name each source and the date it was checked, and SHALL NOT show invented data as official.
