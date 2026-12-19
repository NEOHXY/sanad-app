# Requirements: Allocate (T12, UI 2.4)

Source: GitHub issue "T12 · Allocate · P0 · M" and docs/roles-and-flows.md. Depends on T10 (flood check-in) and T11 (responder map).

Terms: a **need** is one "I need help" check-in turned into a request for items. A **centre** is a relief centre. A **coordinator** is the person from an organisation who uses the Allocate screen. An **item** is one of food_pack, water, blanket, hygiene_kit.

## 1. Stock per relief centre

**User story:** As a coordinator, I want to see how much of each item every relief centre holds, so that I know what I can give.

Acceptance criteria:
1. THE SYSTEM SHALL show, for each relief centre, the stock of each item.
2. WHEN a centre has no record for an item THE SYSTEM SHALL show 0 for it.
3. WHEN a coordinator sets a centre's stock THE SYSTEM SHALL accept only a whole number of 0 or more.
4. IF a stock update names an unknown item or an unknown centre THEN THE SYSTEM SHALL refuse it.
5. THE SYSTEM SHALL NOT let any stock count go below zero, by any route.

## 2. Needs from check-ins

**User story:** As a coordinator, I want flood check-ins that ask for help to show up as needs, so that I can plan aid.

Acceptance criteria:
1. WHEN a flood check-in asks for help THE SYSTEM SHALL record one need with its area, urgency (high, medium or low), health-need flag, number of people and items asked.
2. WHEN the same check-in is sent twice THE SYSTEM SHALL keep one need.
3. IF a check-in has an unknown urgency, fewer than 1 person, an unknown item or no items THEN THE SYSTEM SHALL refuse it.
4. THE SYSTEM SHALL keep only the area of a need, never the exact place or which health need.
5. THE SYSTEM SHALL show, for each need, what was asked, what was given and what is still needed.
6. THE SYSTEM SHALL show how long each need has been waiting.

## 3. Suggested plan with reasons

**User story:** As a coordinator, I want a suggested plan from clear rules, so that I can decide quickly and fairly.

Acceptance criteria:
1. THE SYSTEM SHALL rank open needs by urgency, then health need, then number of people, then time waiting (longest first).
2. THE SYSTEM SHALL show the reasons for each ranked line (urgency, health need if any, people, time waiting).
3. WHEN suggesting where items come from THE SYSTEM SHALL use centres in the same area first, then the centre with the most stock, and split across centres when needed.
4. WHEN stock cannot meet a need THE SYSTEM SHALL show the missing amount per line and the total shortage per item.
5. THE SYSTEM SHALL NOT change any stock when it builds the plan.
6. THE SYSTEM SHALL say on screen that the plan is a suggestion.

## 4. The coordinator decides

**User story:** As a coordinator, I want to accept or change each line, so that the plan never decides for me.

Acceptance criteria:
1. WHEN a coordinator taps Allocate with no lines THE SYSTEM SHALL use the suggested lines for that need.
2. WHEN a coordinator sends their own lines THE SYSTEM SHALL use those lines instead of the suggestion.
3. IF a line asks for more than the need still asks for, or has a bad item or quantity THEN THE SYSTEM SHALL refuse the request with a 400.
4. IF there is no stock for a need and no lines are sent THEN THE SYSTEM SHALL refuse the request.
5. THE SYSTEM SHALL NOT allocate anything until a coordinator asks.

## 5. Allocate and "Taken by"

**User story:** As a coordinator, I want allocating to lower the stock and tell other NGOs, so that two organisations do not send aid to the same need.

Acceptance criteria:
1. WHEN a coordinator allocates THE SYSTEM SHALL lower each centre's stock by the quantity allocated.
2. IF a centre does not hold enough of an item THEN THE SYSTEM SHALL refuse the whole request and change nothing (all lines or none).
3. THE SYSTEM SHALL record each allocation with the organisation, the person who did it, and the time.
4. WHEN the first organisation allocates to a need THE SYSTEM SHALL mark the need as taken by that organisation.
5. WHILE a need is taken by another organisation THE SYSTEM SHALL show it as "Taken by {NGO}" and refuse allocation by anyone else.
6. WHILE a need is taken by another organisation THE SYSTEM SHALL leave it out of that organisation's suggested plan.
7. IF a need is already met THEN THE SYSTEM SHALL refuse a further allocation.
8. IF a request does not name a known organisation THEN THE SYSTEM SHALL refuse it with a 403.

## 6. Post a shortage to donors

**User story:** As a coordinator, I want to post a shortage as a program, so that donors see it in Give.

Acceptance criteria:
1. WHEN a coordinator posts a shortage THE SYSTEM SHALL create a goods program for that item, quantity and optional area, owned by the organisation.
2. WHEN a program is posted THE SYSTEM SHALL list it in Give.
3. WHEN the same organisation posts the same item and area again THE SYSTEM SHALL update the open program instead of creating a second one.
4. IF the item is unknown or the quantity is below 1 THEN THE SYSTEM SHALL refuse it.
5. THE SYSTEM SHALL NOT show names, health needs or exact places of people in need in Give.
6. THE SYSTEM SHALL give each program a share link, and a share card that reads its numbers from the server when it opens.
7. WHEN a donor pledges to a program (T14) THE SYSTEM SHALL show the updated "still needed" in Give and on the share card.

## 7. Who may see and act

**User story:** As a person who asked for help, I want my details kept private, so that only the right people see them.

Acceptance criteria:
1. WHEN someone is not a verified responder or the assigned coordinator THE SYSTEM SHALL NOT show them health needs or an exact place.
2. THE SYSTEM SHALL let a public visitor read only program totals, not needs, centres or plans.
3. THE SYSTEM SHALL take the acting organisation from the signed-in member (T1), checked on the server.
4. WHEN an organisation is not verified THE SYSTEM SHALL NOT let it allocate stock from relief centres. TODO verify: the issue does not say which organisations may allocate.

## 8. Screen, language and demo labels

**User story:** As a coordinator, I want a clear screen in my language, so that I can use it under pressure.

Acceptance criteria:
1. THE SYSTEM SHALL show the Allocate screen with stock, the suggested plan and shortages.
2. THE SYSTEM SHALL show one language at a time, with an EN / BM switch.
3. THE SYSTEM SHALL show an "Acting as {NGO}" bar.
4. THE SYSTEM SHALL mark demo data as demo.
5. WHEN the clock is simulated THE SYSTEM SHALL label the time "Simulated time".
6. WHEN another organisation allocates THE SYSTEM SHALL show the change within a few seconds.

## 9. Done when (from the issue)

1. Stock never goes below zero (see 1.5 and 5.2).
2. A shortage posted in Allocate shows in Give (see 6.2).
