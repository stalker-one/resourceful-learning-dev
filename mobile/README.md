# Resourceful Learning – mobile app (Expo / React Native)

Student app for Android (iOS later). Same accounts, progress and rewards as the website: it talks to the
existing server over the token auth in `../docs/mobile/AUTH_CONTRACT.md`.

## Run
    cd mobile
    npm install
    npx expo install --check     # aligns native package versions with the Expo SDK
    npx expo start --android     # needs a device with Expo Go, or an emulator

Set the API in `app.json` -> `expo.extra.apiBaseUrl` (must end in `/api`).

## Build
    npm i -g eas-cli && eas login
    npm run build:apk     # installable test APK
    npm run build:aab     # Play Store bundle

## Status
Done: project setup, theme, secure token storage, API client (single-flight refresh, never retries a spent
refresh token), login, welcome, tab navigation, GCSE-style Home screen (placeholder data).
Next: onboarding, Learn hub + Skills Quest, Ask Riley + scanner, Explore, Profile/planner/streaks.
Blocked on backend: year group / key stage / subjects (see docs/mobile/AUTH_CONTRACT.md).
Needs from designer: icon.png, splash.png, adaptive-icon.png and mascot art in `assets/`.
