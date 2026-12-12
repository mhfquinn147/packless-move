# Release checklist

Before uploading an AAB to Google Play internal testing:

- [ ] CI is green: types, lint, tests and build.
- [ ] The test APK has been installed on a real Android phone, and these have been tried:
  - [ ] Founder mode
  - [ ] Starting and finishing a journey
  - [ ] Correcting a figure
  - [ ] Closing and reopening the app (data kept)
  - [ ] Airplane mode (everything still works)
  - [ ] Dark mode
  - [ ] Deleting all data
- [ ] `versionCode` increases. CI sets it to the run number.
- [ ] Confirm the current Google Play target SDK requirement in Play Console, and that the Expo SDK in use meets it.
- [ ] Data safety form matches `docs/PLAY_STORE.md`. Re-check it whenever a feature that sends data is added.
- [ ] A privacy policy URL is live and matches what the app does.
- [ ] Account deletion: not needed while there are no accounts. Needed as soon as driver sign-in ships.
- [ ] Permissions: only those listed in `docs/PLAY_STORE.md`.
- [ ] The founder uploads the AAB in Play Console. Nothing is published automatically.
