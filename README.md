# PACKLESS Move

Less packaging. Less traffic. Less waste.
*Already going there? Take something with you.*

PACKLESS Move is the native Android driver app for PACKLESS. Phase 1 is a founder journey app: it logs real journeys in your own vehicle (mileage, battery or fuel, energy cost, spare capacity and collections) and stores everything on the phone, offline. It is built with React Native, Expo and TypeScript, and is ready for iOS later.

## What works in Phase 1

- **Founder testing mode.** All data stays on the phone; driver sign-in arrives with the PACKLESS backend.
- **Vehicle setup.** Starts as a 2022 Vauxhall e-Vivaro L2 with a 75 kWh battery, and every detail can be edited.
- **Journeys.**
  - Four journey types, with origin and destination.
  - Planned miles, spare capacity, and limits for extra miles, time and earnings.
  - Saved routes.
  - Opens Google Maps or Waze, so the driver keeps their own sat nav.
- **Journey evidence.**
  - Start and end odometer, battery or fuel %, energy used and cost.
  - Stops, products collected and delivered, loading time and notes.
  - Each figure is marked "read off the vehicle" or "my estimate".
- **Calculations.** Miles driven, extra miles, kWh used (measured, or estimated from the battery drop), cost, efficiency and cost per mile. Each is labelled measured or estimated.
- **Corrections with an audit trail.** Changing a completed journey needs a reason and is kept in a correction history.
- **Journey history** and a running total of costs.
- **Our own sat nav.** Turn-by-turn directions with spoken turns, using Ferrostar on MapLibre (the same engine as WhichDoor) and the same routing server. It needs the `PACKLESS_ROUTING_URL` secret; without it, the app falls back to Google Maps and Waze.
- **Collections.** Clearly labelled demonstration examples only, with a spoken alert preview. Nothing can be accepted.
- **Light and dark mode**, large touch targets and brand colours.

## Develop

```bash
npm install
npx expo install --fix   # align package versions with the Expo SDK
npm start                # then press "a" for an Android device or emulator
npm run typecheck
npm run lint
npm test
```

Copy `.env.example` to `.env` only when the backend handover gives you the public URL and anon key. Never put a service-role key in the app.

## Build

Every push to `main` runs `.github/workflows/android.yml`:

1. Checks types, lint and unit tests.
2. Builds a **test APK** and attaches it to a pre-release called `test-N`. Install it directly on a phone.
3. If the signing secrets are set, builds a **signed AAB** on a draft release called `Play release N`, ready to upload to Google Play internal testing.

Signing secrets, which you add under GitHub, then Settings, then Secrets and variables, then Actions:

| Secret | What it holds |
| --- | --- |
| `PACKLESS_KEYSTORE_BASE64` | The upload keystore file, base64-encoded |
| `PACKLESS_KEYSTORE_PASSWORD` | Keystore password |
| `PACKLESS_KEY_ALIAS` | Key alias |
| `PACKLESS_KEY_PASSWORD` | Key password |
| `PACKLESS_ROUTING_URL` | The routing server for the in-app sat nav (same as WhichDoor's) |

Nothing is ever published to Google Play automatically.

More detail is in `docs/`:
- `ARCHITECTURE.md`
- `BACKEND_INTEGRATION.md`
- `RELEASE_CHECKLIST.md`
- `PLAY_STORE.md`
