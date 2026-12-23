# FieldWeb (React Native)

Knowledge transfer (KT) and developer setup guide for the FieldWeb React Native app.

FieldWeb is a field service management app. Business owners and admins manage tasks, customers, employees, inventory and accounts. Field workers (technicians) accept tasks, travel to the site, complete the work, collect payment and record attendance. This app is the React Native port of the native FieldWeb apps and talks to the same backend. Many source comments name the Java class a feature was ported from, so check the Java app when behaviour is unclear.

## Contents

1. [Tech stack](#1-tech-stack)
2. [Setup on Windows (Android)](#2-setup-on-windows-android)
3. [Setup on a Mac (iOS and Android)](#3-setup-on-a-mac-ios-and-android)
4. [Configuration files](#4-configuration-files)
5. [Daily development](#5-daily-development)
6. [Project structure](#6-project-structure)
7. [How the app works](#7-how-the-app-works)
8. [Native code](#8-native-code)
9. [Building and releasing](#9-building-and-releasing)
10. [Git workflow](#10-git-workflow)
11. [Troubleshooting](#11-troubleshooting)
12. [Known gaps before production](#12-known-gaps-before-production)

## 1. Tech stack

| Area | Choice |
|---|---|
| Framework | React Native 0.85.1, React 19, TypeScript. New Architecture and Hermes are on |
| Navigation | React Navigation (native stack, drawer, bottom tabs) |
| Network | Axios ([src/api/apiClient.ts](src/api/apiClient.ts)) |
| Local storage | AsyncStorage (session, settings), SQLite via `op-sqlite` (offline task data) |
| Languages | i18next, 10 languages including Arabic (right-to-left) |
| Maps | `react-native-maps` (Google) |
| Payments | Razorpay |
| Firebase | Crashlytics, and Realtime Database over REST for live location |

Android: package `com.fieldwebapp`, min SDK 24, target SDK 36.
iOS: bundle id `com.corefield.fieldweb`, minimum iOS 15.1.

## 2. Setup on Windows (Android)

iOS cannot be built on Windows.

### Install

| Tool | Version |
|---|---|
| Node.js | 22.11 or newer |
| JDK | 17 (for example the Microsoft Build of OpenJDK) |
| Android Studio | Current version, with the Android SDK |
| Git | Current version |

In Android Studio, open the SDK Manager and install:

- Android SDK Platform 36
- Android SDK Build-Tools 36.0.0
- NDK (Side by side) 27.1.12297006
- CMake
- Android SDK Platform-Tools and Android Emulator

### Environment variables

Set these as user environment variables, then open a new terminal.

| Variable | Value |
|---|---|
| `JAVA_HOME` | Your JDK 17 folder |
| `ANDROID_HOME` | `%LOCALAPPDATA%\Android\Sdk` |
| `Path` (add) | `%ANDROID_HOME%\platform-tools` and `%ANDROID_HOME%\emulator` |

### First run

```powershell
git clone https://github.com/DeekshaCFS/ReactNativeFW.git
```

```powershell
cd ReactNativeFW; npm install
```

Create the files listed in [Configuration files](#4-configuration-files). Start an emulator from Android Studio's Device Manager, or connect a phone with USB debugging on, then run:

```powershell
npm run android
```

The first build compiles native code and can take a long time. Later builds are much faster.

Use a real phone to test step counting, background location, the camera and biometrics. An emulator has no real step sensor.

## 3. Setup on a Mac (iOS and Android)

You need a Mac to build the iPhone app. An Apple silicon Mac (M1 or later) works.

1. Install **Xcode** from the App Store. Open it once and accept the licence. Let it install the iOS platform and Simulator.
2. Open **Terminal** and install the command line tools:

   ```sh
   xcode-select --install
   ```

3. Install [Homebrew](https://brew.sh), the Mac package manager, using the command on its home page.
4. Install Node and Watchman (the file watcher Metro uses):

   ```sh
   brew install node watchman
   ```

5. Clone the project and install the JavaScript packages:

   ```sh
   git clone https://github.com/DeekshaCFS/ReactNativeFW.git
   cd ReactNativeFW
   npm install
   ```

6. Create the files listed in [Configuration files](#4-configuration-files).
7. Install CocoaPods (the iOS library manager) through the project's `Gemfile`, then install the iOS libraries:

   ```sh
   bundle install
   cd ios && bundle exec pod install && cd ..
   ```

   If `bundle install` fails on the Ruby that ships with macOS, install a newer one with `brew install ruby` and follow the path instructions Homebrew prints.
8. Run in the Simulator:

   ```sh
   npm run ios
   ```

To run on a real iPhone, open `ios/FieldWebApp.xcworkspace` (not the `.xcodeproj`) in Xcode. Under **Signing & Capabilities**, select your Apple developer team, choose the phone at the top of the window and press Run.

Run `pod install` again whenever a package with native code is added or updated.

For Android on a Mac, install Android Studio and follow section 2, using `~/Library/Android/sdk` as `ANDROID_HOME`.

## 4. Configuration files

These hold keys or per-environment values and are **not in Git**. Get them from the team over a secure channel. Never commit them.

| File | Needed for | Contents |
|---|---|---|
| `.env` | Both | Server URLs and keys. Copy from [.env.example](.env.example) |
| `android/local.properties` | Android | `sdk.dir=...` and `GOOGLE_MAPS_API_KEY=...` (map tiles) |
| `android/app/google-services.json` | Android | Firebase config for `com.fieldwebapp`. The build fails without it |
| `ios/FieldWebApp/GoogleService-Info.plist` | iOS | Firebase config for `com.corefield.fieldweb` |
| `src/payments/devPgKeys.ts` | Both | The app imports it, so it must exist (see below) |

Minimal `src/payments/devPgKeys.ts` for a fresh clone:

```ts
export const DEV_PG_KEYS: {APIKey: string; SecretKey: string} | null = null;
```

Only ever put Razorpay **test** keys in this file.

### `.env` values

| Key | Meaning |
|---|---|
| `APP_ENV` | `uat` for testing. Anything else is treated as `prod`, which requires `https` URLs |
| `API_BASE_URL` | Backend API, ending in `/API/api` |
| `WEB_BASE_URL` | Web host, used for the public enquiry form link |
| `GOOGLE_API_KEY` | Places and Directions calls |
| `GOOGLE_MAPS_IOS_KEY` | Maps SDK for iOS (optional, falls back to `GOOGLE_API_KEY`) |
| `FIREBASE_DB_URL` | Realtime Database of the Firebase project. **If unset, the app writes to the old release database** |

`.env` values are baked in at native build time. After editing `.env`, rebuild the app. Reloading Metro is not enough.

### Google API key restrictions

A Google key restricted to Android apps must list this app's package name **and** the SHA-1 of the certificate that signed the build. The values the app sends are in [src/config/maps.ts](src/config/maps.ts). Update them when a release keystore is introduced.

## 5. Daily development

| Task | Command |
|---|---|
| Start Metro (JavaScript server) | `npm start` |
| Build and install on Android | `npm run android` |
| Build and run on iOS (Mac) | `npm run ios` |
| Type check | `npx tsc --noEmit` |
| Lint | `npm run lint` |
| Tests | `npm test` |

- **JavaScript or TypeScript change:** Metro reloads it. No rebuild needed.
- **Change to native code, `.env`, Gradle, `Info.plist` or a native package:** rebuild.
- `npm run android` builds only for the connected device's CPU, which is much faster.
- `npm install` also applies the fixes in `patches/` (through `patch-package`). Do not delete that folder.

Test coverage is minimal: there is a single render test in `__tests__/`. Verify changes on a device.

## 6. Project structure

```
App.tsx                 App root: language, splash, first-launch steps, global hosts
index.js                Entry point; registers the background tracking task and Crashlytics
src/
  api/                  One folder per backend area (service + types); apiClient.ts
  navigation/           Stacks, drawer, tabs
  screens/
    auth/               Login, signup, OTP, company details
    admin/              Owner / admin / sub-admin screens
    technician/main/    Field worker task flow, attendance, passbook, leave
    technician/drawer/  Profile, settings, FOC, expenditure, leads and more
  components/           Shared UI
  hooks/                Shared logic (for example useOpenTask)
  offline/              SQLite store and sync for poor connections
  tracking/             Background location and device status
  payments/             Razorpay checkout
  i18n/                 Translations
  config/               Environment, maps and feature switches
  utils/, state/, context/, constants/, theme/
android/                Android project and Kotlin modules
ios/                    Xcode project, Swift and Objective-C modules
assets/                 Images and video
patches/                Fixes applied to third-party packages
```

## 7. How the app works

### Start-up and login

`App.tsx` loads the saved language, shows the splash screen, runs the one-time location disclosure, then hands over to [RootNavigator](src/navigation/RootNavigator.tsx). With no saved token it shows the auth screens. With a token it opens the main app.

### Roles

Role decides which app the user sees ([src/utils/userRole.ts](src/utils/userRole.ts)).

| Group id | Role | Screens |
|---|---|---|
| 1 | Owner / Admin | Admin tabs: Home, Task, CRM, Employee |
| 7 | Sub-admin | Admin tabs, plus attendance check-in |
| Others | Field worker and other staff | Technician tabs: Home, Task, Attendance, Passbook |

### API calls

All calls go through [apiClient.ts](src/api/apiClient.ts), which adds the bearer token and `UserID` header, retries once after a silent re-login on an unauthorised response, and rejects error codes `999` and `888`. A success response can still carry a failure in its body, so check [src/utils/apiResponse.ts](src/utils/apiResponse.ts) (`ensureSuccess`) when saving data.

### Technician task flow

Accept task → route map and countdown → execution (before photos) → task inputs and checklists → closure (work mode, devices, used items, technical notes, signature, rating) → payment → summary and document upload.

- [useOpenTask](src/hooks/useOpenTask.ts) decides which step a tapped task opens, from its status and state.
- [taskFlowNavigation.ts](src/navigation/taskFlowNavigation.ts) stops the user from going back into a finished step.
- Task status ids are in [src/constants/taskStatus.ts](src/constants/taskStatus.ts).
- Customer signature and service rating are optional in closure.
- Technical notes allow up to 1000 characters and a restricted set of characters, because the server rejects others.

### Offline work

On a poor connection, task work is saved in SQLite ([src/offline/offlineStore.ts](src/offline/offlineStore.ts)). The Sync screen posts it in order ([src/offline/offlineSync.ts](src/offline/offlineSync.ts)).

### Location tracking

Tracking starts when a technician accepts a task and stops at check-out ([src/tracking/trackingController.ts](src/tracking/trackingController.ts)).

| When | What is sent |
|---|---|
| Every 2 minutes | Path point to the API; `lat`, `lng` and `step` to Firebase at `/<userId>` |
| Every 15 minutes | GPS on/off and battery to the API |

Failed path points are kept and retried. The admin live map reads the same Firebase node. The database is accessed without authentication, so its rules must allow it. This is a security risk to resolve with whoever owns the Firebase project.

`step` counts differently per platform: iOS counts since midnight, Android from the first sensor reading of the day while tracking.

### Translations

Use `t('key')` with `react-i18next`, or `tr('English text')` from [src/i18n/tr.ts](src/i18n/tr.ts) for labels mapped in `enKeys.json`. Add new keys to the files in `src/i18n/locales/`. Arabic layout direction applies after an app restart.

### Conventions

- For lists with text inputs, key rows with `withPositionKeys`, not `withKeys` ([src/utils/listKeys.ts](src/utils/listKeys.ts)). Otherwise the keyboard closes after each character.
- Use `DecimalInput` for amounts and quantities.
- Show messages with the helpers in [src/utils/toast.ts](src/utils/toast.ts).
- Report handled errors with `logError` from [src/utils/crashReporting.ts](src/utils/crashReporting.ts).

## 8. Native code

| Module | Android | iOS | Purpose |
|---|---|---|---|
| `FWTracking` | `TrackingForegroundService.kt`, `TrackingModule.kt`, `TrackingHeadlessService.kt` | `ios/FieldWebApp/Tracking/` | Background location, device status, steps |
| `FWBiometric` | `BiometricAuthModule.kt` | `ios/FWBiometric/` | Fingerprint / Face ID login |
| `FWNative` | `PhotoStampModule.kt` | `ios/FWNative/` | Date and address stamp on photos; iOS Maps key |
| `FWNetworkSpeed` | `NetworkSpeedModule.kt` | none | Connection quality |

Android sources are in `android/app/src/main/java/com/fieldwebapp/`. Register new Android packages in `MainApplication.kt`.

## 9. Building and releasing

### Version

Set the Android version in one place, `version` in [package.json](package.json). `versionName` is that value and `versionCode` is `MAJOR*10000 + MINOR*100 + PATCH` (5.0.1 gives 50001). It must rise with every store upload.

The iOS version is **not** linked to `package.json`. Set **Version** and **Build** in Xcode under the target's General tab.

### Android

From the `android` folder:

```powershell
.\gradlew bundleRelease
```

```powershell
.\gradlew assembleRelease
```

The first makes an `.aab` for Play (`android/app/build/outputs/bundle/release/`). The second makes an APK for direct install (`android/app/build/outputs/apk/release/`). Delete any old `android/app/src/main/assets/index.android.bundle` first.

### iOS

In Xcode, select **Any iOS Device**, then **Product > Archive**, then distribute through App Store Connect (TestFlight). This needs a paid Apple Developer account.

## 10. Git workflow

- Day-to-day development happens on the `React_FWAdmin_Tech` branch, which is merged into `main`.
- Pull before starting work, especially when switching between Windows and Mac.
- Commit `package-lock.json` and `ios/Podfile.lock` whenever they change.
- Never commit the files listed in [Configuration files](#4-configuration-files).

## 11. Troubleshooting

| Problem | Fix |
|---|---|
| `Could not read workspace metadata ... transforms` | Gradle cache is damaged. Run `.\gradlew --stop` in `android`, delete `%USERPROFILE%\.gradle\caches\8.14.3\transforms`, build again |
| `file is being used by another process` | Run `.\gradlew --stop`, close Android Studio, delete the folder named in the error if it is under a `build` directory, build again |
| Port 8081 already in use | Metro is already running. Use it, or close that terminal |
| Very slow builds | Run only one build at a time and close Android Studio if unused. Excluding the project and `.gradle` folders from antivirus scanning can help |
| `.env` change has no effect | Rebuild the app |
| App stops at start with `[env] ... is not set` | Fill in `.env` and rebuild |
| Cannot resolve `./devPgKeys` | Create the file (section 4) |
| Build fails on `google-services.json` | Add the file (section 4) |
| Maps are blank | Check the Maps key in `local.properties` or `.env`, and the key's package and SHA-1 restrictions |
| No live location in Firebase | Check `FIREBASE_DB_URL`, that the database exists, and its rules |
| No Crashlytics data | Trigger a crash, reopen the app and wait a few minutes |
| iOS build fails after a pull | Run `npm install`, then `pod install` |

## 12. Known gaps before production

Review these before any public release.

- [ ] Android release builds are signed with the **debug keystore**. Create a release keystore and update the Google key's SHA-1.
- [ ] [src/config/qa.ts](src/config/qa.ts) has `SHOW_QA_OTP = true`, which **shows the login OTP on screen**. Turn it off.
- [ ] R8 code shrinking is off (`enableProguardInReleaseBuilds = false`).
- [ ] TeleCMI click-to-call credentials in [src/config/telecmi.ts](src/config/telecmi.ts) are empty.
- [ ] `FIREBASE_DB_URL` must point to the intended production database, with rules reviewed.
- [ ] Automated test coverage is minimal.
