# Architecture

```
app/                    Screens (Expo Router)
  _layout.tsx           Root stack, theme, sign-in gate, first-run vehicle
  sign-in.tsx           Founder testing mode (backend sign-in later)
  (tabs)/               Today · Journey · Collections · Earnings · Profile
  journey/[id].tsx      Journey detail: finish, evidence, corrections, history
  vehicle.tsx           Vehicle details
src/
  domain/types.ts       Records: Vehicle, Journey, JourneyEvidence, EvidenceEdit, SavedRoute, Opportunity
  domain/calc.ts        Pure calculations; every result carries measured/estimated
  data/repository.ts    The interface screens use (Repository, OpportunitySource)
  data/localRepository.ts  SQLite implementation (Phase 1)
  data/demoOpportunities.ts  Fictional, labelled demonstration collections (never stored)
  data/store.ts         Wiring, first-run vehicle, loaders
  lib/                  ids (UUIDs), navigation hand-off, session (secure store)
  ui/                   Theme tokens and shared components
__tests__/              Unit tests for calculations
```

## Principles

- **The repository interface is the seam.** Screens never touch SQLite directly. A `backendRepository` implementing the same interface replaces `localRepository` once the PACKLESS backend handover is ready. Local storage then becomes the offline queue.
- **Measured vs estimated.** Every reading and every derived figure says which it is. Estimates are never shown as measurements.
- **Demonstration data is isolated.** Demo collections live in memory in `demoOpportunities.ts`, carry `isDemo: true`, and are never written to the database alongside real evidence.
- **Ids are UUIDs** made on the phone. They will double as idempotency keys when events sync to the server.
- **No background location** in Phase 1. Background location is blocked in `app.json` until there is an explicit, consented use.
- **Safety.** Nothing needs a tap while driving. The spoken alert is a preview only, and accepting work will require the driver to be parked.
