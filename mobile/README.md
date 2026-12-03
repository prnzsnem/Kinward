# Kinward for Android and iOS

The Expo app opens the Kinward family dashboard inside a native WebView. Use it to create an account, join or manage a family, and manage invitations and consent records. It uses the same responsive interface, API, and HttpOnly cookie sessions as the browser dashboard. Device records are inventory entries. The app does not enroll, monitor, or control the phone.

## Connect a workspace

Serve the Kinward dashboard and its `/api` proxy on the same HTTPS origin with a certificate trusted by the devices. Configure the backend with `SECURE_COOKIES=true` and set `CORS_ALLOWED_ORIGIN` to that origin. The host must be reachable from your phone or simulator.

Use Node.js 22.12 or newer. From this directory, run `npm ci`, then copy `.env.example` to `.env.local` and set `EXPO_PUBLIC_KINWARD_URL` to your actual HTTPS workspace origin. The URL is bundled in the app and must contain no credentials or path. Rebuild after changing it.

## Run and build

- For development, run `npm start` and select Android or iOS in Expo CLI with a compatible Expo Go installation or development build.
- For an Android development APK, install Android Studio and the Expo SDK's required Android SDK and JDK, then run `npx expo run:android` with an emulator or USB-connected phone. The generated project can also be opened in Android Studio.
- For an iOS development build, use macOS with Xcode and run `npx expo run:ios`. Physical iPhones require Apple signing. For distribution, use your team's signing accounts and the generated native projects or an Expo build service.
- Run `npm run build:bundles` to check that Metro can package the JavaScript for both platforms. This command produces JavaScript bundles in `dist/`.

Native projects are generated from `app.json`. If you publish under your own signing accounts, confirm the app identifiers there before distributing a build.
