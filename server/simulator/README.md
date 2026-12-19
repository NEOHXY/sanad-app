# S4 · Web driver simulator

A labelled **Simulator** for Crash SOS (Req 12). Static files only: `public/index.html`, `public/simulator.js`,
`public/simulator.css` and `public/logic.js` (payload and trigger logic, shared with the tests). No build step.

It calls only the trips API a Flutter client would call. It never calls the demo clock.

- API base: same origin. Override with `?api=http://localhost:3006`.
- The S2 server serves `public/` at `/simulator`.

## Run against the stub

The stub (`test/stub-server.js`) is an in-memory copy of the contract for tests and local runs only. It has no worker and no R1/R2.

```
cd server/simulator
npm run stub        # http://localhost:3007/simulator/
npm test
```

"Start trip, no server": open `http://localhost:3007/simulator/?api=http://127.0.0.1:9`.

Against the real S2 server: `SIM_API=http://localhost:3006 node --test test/stub.test.js` runs the same contract checks, and `/simulator/?api=http://localhost:3006` drives it from the page.
