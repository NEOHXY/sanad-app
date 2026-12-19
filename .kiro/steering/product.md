# Product — SANAD

**Updated:** 19 December 2026

## What it is

SANAD (سند) is a community crisis-response app for Malaysia. Anyone can report an incident, give goods or money, or volunteer. Verified NGOs and mosque groups run relief programs. The app connects the public with mosques, NGOs and community volunteers before, during and after a crisis.

The hackathon MVP builds **Crash SOS**: a monitored driving journey that alerts a trusted contact and the local mosque volunteer team if the driver's phone goes silent after something abnormal.

## Who uses it

| Role | What they do |
|---|---|
| Driver | Starts a monitored trip; sees the 30-second prompt if something abnormal is detected |
| Trusted contact (family) | Receives the welfare-check alert in the Contact Inbox; acknowledges and updates the mosque team |
| Mosque coordinator | Sees the same alert in the Coordinator View immediately; verifies, assigns a volunteer, closes the case |
| Volunteer | Gets the task; navigates; reports back |
| Public | Reports hazards, gives items or money, checks in during floods |
| NGO / mosque group | Publishes programs, reviews aid requests, allocates resources |

## Safety rules

These rules apply to every part of SANAD. No feature may break them.

1. **Never call 999 by itself.** The app gives a one-tap call button and an operator script. The person places the call.

2. **A human always decides.** The system raises alerts and shows suggestions. It never confirms a crash, dispatches a vehicle, or decides who gets aid.

3. **AI writes wording only from facts.** The AI model receives only the structured fact set for an alert. It may not add facts, judge severity, state injuries, or use the words "confirmed crash". The fixed template goes out first; the AI-improved text is supplementary and may not delay the alert.

4. **Demo data is fictional.** All names, coordinates, amounts and organisations in the demo are made up and labelled "(demo)". No real NGO names, no real amounts, no invented statistics.

5. **Hard limit.** If a driver's phone is destroyed or loses connection before any abnormal evidence reaches the server, today's rules cannot generate an alert. This limit must be stated in the README, the pitch and the video.

## Other product rules

- Precise locations and health needs are visible only to the trip's contact and the assigned coordinator. The public sees area totals.
- Reconnecting a client never closes a high-priority alert. Explicit resolution is required.
- End Trip stops monitoring but does not close an open alert.
- Zakat goes through the state zakat body. SANAD never holds Zakat money.
- Payments and receipts shown in the demo are simulated and labelled.
- Every screen shows one language at a time (EN / BM switch).
- Every simulated time is labelled "Simulated time".
- An unverified organisation may not publish a money program.
