# Sanad (سند)

A community crisis-response app for Android. Anyone can report an incident, give or volunteer, and verified NGOs run relief programs, all in one app.

Built at Conf Muslim Hack 2026, track "Community-Led Crisis Response".

## How we build it

Work in this repo started on 19 Dec 2026, at the event. We build with three tools:

- **[Kiro](https://kiro.dev):** every feature starts as a Kiro spec (requirements, design, tasks). Steering docs, specs and hooks live in `.kiro/`.
- **[Nebius](https://nebius.com/services/token-factory):** the AI runs on open models through Nebius Token Factory. It reads reports written in Malay, English or Arabic and translates them for NGOs. The API key stays out of the app and this repo.
- **[Mobbin](https://mobbin.com):** each screen starts from real app flows we study on Mobbin. We borrow patterns, not looks.

Who can do what, how each flow goes, and the backlog for tickets: [docs/roles-and-flows.md](docs/roles-and-flows.md).

## Earlier prototype

Before the event, we built a prototype of the same idea with Claude Code: [NEOHXY/sanad](https://github.com/NEOHXY/sanad). It is not part of this entry.

This repo is a fresh build. The idea and the look carry over; no code from the prototype is copied in.
