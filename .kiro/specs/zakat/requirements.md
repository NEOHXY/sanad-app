# Requirements: Zakat and Sadaqah (T15)

Source: ticket T15 · P0 · S, UI row 3 (Zakat and Sadaqah), from docs/roles-and-flows.md. Depends on T14 (programs).

Goal: help people give the right way. Zakat goes to the state zakat body's own site. Sadaqah for flood families goes through programs. Sanad never holds Zakat money.

Terms: **zakat body** is the state zakat body (for example Pusat Zakat Melaka, TODO verify). **Nisab** is the minimum savings that make Zakat due; the body sets it. **Asnaf** is a person eligible to receive Zakat. **Haul** is holding savings for one full lunar year.

## Requirement 1: Zakat buttons open the body's own page

**User story:** As a person who wants to pay Zakat, I want the button to open the state zakat body's own site, so that my money goes to the body and not to Sanad.

1. THE SYSTEM SHALL NOT take, hold, record or forward Zakat money.
2. WHEN a person taps "Pay Zakat" THE SYSTEM SHALL open the pay page of the chosen zakat body.
3. WHEN a person taps "Apply as asnaf" THE SYSTEM SHALL open the asnaf page of the chosen zakat body.
4. THE SYSTEM SHALL NOT accept a payment or an asnaf application through any Zakat route.
5. THE SYSTEM SHALL open each body link in a new tab that gives the body's site no access to the Sanad page.
6. THE SYSTEM SHALL say on the Zakat screen that Sanad never holds Zakat money, in English and in Malay.

## Requirement 2: Only checked zakat bodies are shown

**User story:** As a person paying Zakat, I want to see only bodies whose links were checked, so that I am not sent to a wrong or unsafe page.

1. WHEN a real zakat body has no `home`, `pay` or `asnaf` link THE SYSTEM SHALL NOT show it.
2. WHEN a real zakat body has a link that is not https THE SYSTEM SHALL NOT show it.
3. WHEN a real zakat body has no `source` or no `checked_on` date THE SYSTEM SHALL NOT show it.
4. WHEN a body is a demo body THE SYSTEM SHALL name it with "(demo)" and open only a stand-in page that says nothing is paid there.
5. WHEN a real body is named "(demo)" THE SYSTEM SHALL NOT show it.
6. WHEN a body is chosen THE SYSTEM SHALL show whether it is a demo body, or the date its links were checked.
7. WHEN no zakat body can be shown THE SYSTEM SHALL say there is no zakat body yet and leave the Zakat buttons without a link.
8. Before the demo, someone SHALL check which state body and links to use, on the body's own site (TODO verify).

## Requirement 3: Quick estimate

**User story:** As a person with savings, I want a quick estimate of the Zakat I may owe, so that I know roughly what to expect before I go to the body's site.

1. WHEN savings are at or above the nisab and held for a full year THE SYSTEM SHALL estimate 2.5% of the savings.
2. WHEN savings are below the nisab THE SYSTEM SHALL say no Zakat is due and give an amount of 0.
3. WHEN savings are not held for a full year THE SYSTEM SHALL say no Zakat is due now and give an amount of 0.
4. WHEN the chosen body gives a nisab THE SYSTEM SHALL use it.
5. WHEN the person types a nisab THE SYSTEM SHALL use the typed nisab instead of the body's.
6. WHEN there is no nisab THE SYSTEM SHALL NOT guess one. It SHALL ask the person to type the nisab shown on the body's site and link to that site.
7. WHEN a real body has a nisab THE SYSTEM SHALL require that nisab to have its own source and check date (nisab values are TODO verify).
8. WHEN the nisab comes from a demo body THE SYSTEM SHALL label it "Demo value, not a real nisab".
9. WHEN an amount is not a number or is negative THE SYSTEM SHALL reject it and ask the person to check the amounts.
10. WHEN an estimate is shown THE SYSTEM SHALL say it is a guide and that the body's own calculator is final.
11. WHEN an estimate is due THE SYSTEM SHALL show a button to pay on the chosen body's own site.
12. THE SYSTEM SHALL work out money in sen so rounding is exact.
13. THE SYSTEM SHALL NOT store the savings or the estimate.

## Requirement 4: Apply as asnaf if affected

**User story:** As a person affected by a crash or a flood, I want to apply as asnaf, so that the zakat body can decide whether I am eligible.

1. WHEN a person is affected THE SYSTEM SHALL offer "Apply as asnaf" that opens the body's own asnaf page.
2. THE SYSTEM SHALL say the body decides, not Sanad.
3. THE SYSTEM SHALL NOT collect, judge or pass on asnaf application details.

## Requirement 5: Sadaqah for flood families through programs

**User story:** As a person who wants to give to flood families, I want to see Sadaqah programs, so that I can give through a program (T14).

1. THE SYSTEM SHALL list Sadaqah programs from T14 and label them Sadaqah, never Zakat.
2. WHEN a program shows money THE SYSTEM SHALL show the goal and the amount raised as the server adds them up.
3. WHEN a program's organiser is not a verified NGO, a mosque group or a community group THE SYSTEM SHALL NOT list it.
4. WHEN a program's link is not a Sanad program page or an https page THE SYSTEM SHALL NOT list it.
5. WHEN a payment is a demo payment THE SYSTEM SHALL label it "Simulated".
6. WHEN a program is from a mosque group THE SYSTEM SHALL show a grey group tag, and a community group SHALL NOT get the verified badge.
7. WHEN the programs service fails THE SYSTEM SHALL keep the Zakat page working and say programs are unavailable.
8. WHILE T14 is not available THE SYSTEM SHALL show demo programs marked "(demo)" and say they are demo programs.
9. WHEN a person taps "Give" THE SYSTEM SHALL open the T14 program page.

## Requirement 6: Mosque groups share with members

**User story:** As a mosque group, I want to share a Sadaqah program with my members, so that members can give.

1. WHEN a mosque group opens the page THE SYSTEM SHALL show "Share with members" on each program.
2. WHEN a member shares a program THE SYSTEM SHALL share the title and a link to the program page, and name the group.
3. IF the device cannot share THEN THE SYSTEM SHALL copy the text and link.
4. WHEN a program card shows money THE SYSTEM SHALL use numbers from the server at that moment (full share cards are T16).

## Requirement 7: Language and plain wording

**User story:** As a Malay or English speaker, I want the page in my language, so that I understand what I am doing.

1. THE SYSTEM SHALL show one language at a time with an EN / BM switch.
2. THE SYSTEM SHALL remember the chosen language on the device.
3. THE SYSTEM SHALL show Zakat and Sadaqah as different things in both languages.

## Requirement 8: Privacy

**User story:** As a person using the page, I want it to keep nothing about me, so that my money and savings stay private.

1. THE SYSTEM SHALL NOT need sign-in for the Zakat page.
2. THE SYSTEM SHALL NOT store savings, nisab, estimates or which body a person chose.
3. THE SYSTEM SHALL escape program and body text before it shows it.
