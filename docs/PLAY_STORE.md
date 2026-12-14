# Google Play preparation (draft, to be checked by the founder)

## Listing

- **App name:** PACKLESS Move
- **Package:** com.packless.move (confirm it is free when creating the app in Play Console)
- **Short description:** Log the journeys you already make, and the space you have free.
- **Full description (draft):**

  PACKLESS Move is for professional drivers working with PACKLESS. Log the journeys you're already making: mileage, battery or fuel, energy cost and the space you have free. Everything is clearly marked as measured or estimated. Your own sat nav still does the navigating: open any journey in Google Maps or Waze. In this early version your data stays on your phone. Reuse Crew collections are shown as clearly labelled examples until the pilot begins.

- **Screenshots needed:** at least 2 phone screenshots, for example Today, Journey, journey evidence and Collections (examples). Capture them from the test APK on a real phone.

## Data safety worksheet: Phase 1 as built

| Question | Phase 1 answer | Why |
| --- | --- | --- |
| Does the app collect or share user data? | Journey records stay on the device | Stored on the phone in SQLite; nothing is sent to PACKLESS. |
| Location | Used while navigating, not stored | The in-app sat nav uses precise location in the foreground (a location foreground service keeps it going if the screen locks). The start point and destination are sent to our routing server to plan the route. |
| Location for Near me | Sent to find places | When you open "Near me" (recycling points or food banks), your position rounded to about 100 m is sent to the public OpenStreetMap Overpass service to find places within 10 miles. Nothing is stored. |
| Collect log | Stays on the device | Collections you log (business name, what, how much, where it went) are stored on the phone only. They leave the phone only if you tap Share. |
| Route line while navigating | Sent to check traffic, roadworks and weather | While our sat nav is driving, the route line and the stop's position (rounded to about 1 km) are sent to the WhichDoor server (same owner) every 5 minutes to fetch National Highways incidents, Street Manager roadworks, flood warnings and the forecast. Nothing is stored. |
| Search words | Sent to look up a place | The words typed into "Address or postcode" are sent to look the place up: postcodes.io (UK postcodes), Photon by komoot (OpenStreetMap addresses) and the WhichDoor place search (same owner). Nothing else is sent with them. |
| Photos | Not collected | No camera use in Phase 1 |
| Data deletion | In-app: Profile, then "Delete everything on this phone" | Local data only |

Opening Google Maps or Waze hands the destination to that app. Check how Play treats this before submitting. **Re-do this worksheet before any version that connects to the backend, uses location, or uploads photos.** Do not declare anything here that has not been checked.

## Permissions

Location (precise and approximate) is requested the first time the in-app sat nav starts, and used only while it runs. Background location, microphone and overlay permissions are blocked in `app.json`. Foreground service (location) and notifications are needed for navigation to keep running with the screen off; write the Play declaration for them before submitting.

Later phases will need these, each with a justification written at the time:
- camera, for QR codes and evidence photos
- foreground location, during an active journey only
- notifications
