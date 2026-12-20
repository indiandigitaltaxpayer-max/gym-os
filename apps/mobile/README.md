# Gym Growth OS for Android and iOS

The app has two entry points. **Member** activates an existing member record or signs in with the gym workspace, member number, and password. **Work** opens the existing Gym Growth OS workspace in the phone’s system browser view. Staff and gym owners use their current workspace credentials, with page access set by their role and branch.

## Run the app

1. Install the workspace dependencies with `pnpm install` from the repository root.
2. Apply the Prisma migrations with `pnpm db:deploy` in the intended development environment. Run the web app and API so the web origin serves `/v1`.
3. Copy `.env.example` in this directory to `.env.local`. Set `EXPO_PUBLIC_WORKSPACE_URL` to the web origin reachable by the phone, such as your HTTPS test workspace. Both member API calls and Work use that same origin.
4. Run `pnpm --filter @gym/mobile start` and open the project in an SDK 58 compatible Expo Go or development build. Use the Android emulator or a physical Android device. Use a physical iPhone with Expo Go or an iOS simulator on a Mac.

Use `pnpm --filter @gym/mobile typecheck` for TypeScript verification. To bundle both platforms from this directory, run `pnpm exec expo export --platform all`.

## Test with the Render staging workspace

Staging web origin: [Gym Growth OS staging](https://gym-growth-os-web-staging-eoyh.onrender.com). Use only synthetic gym records here. The Render staging services may take a moment to wake on the first request.

- **On the same Wi-Fi.** In `apps/mobile/.env.local`, set `EXPO_PUBLIC_WORKSPACE_URL=https://gym-growth-os-web-staging-eoyh.onrender.com`. Start the preview with `pnpm --filter @gym/mobile start --go --lan`. Scan the QR in Expo Go on Android or with the iPhone camera. Sign in to the same Expo account in Expo CLI and Expo Go for a physical iPhone.
- **Standalone test builds.** The `staging` profile in `eas.json` targets the same web origin and produces an internal Android APK or an iOS ad hoc build. Once connected to the organization’s Expo project, run `eas build --profile staging --platform android` or `eas build --profile staging --platform ios` from this directory. iOS ad hoc builds require the organization's Apple Developer signing credentials and the tester’s registered iPhone. [Expo internal distribution](https://docs.expo.dev/build/internal-distribution/)

On each phone, open **Member**, activate a synthetic member, sign out, and sign back in. Close and reopen the app to check that the session is restored. In **Work**, sign in as front desk and open **Attendance** and **Reports** from the page list. Sign out in the browser view, sign in as gym owner, and check **Staff** or **Gym branding**. Reopen Work to confirm the correct workspace and role. Use one synthetic member per tester so a reset on one phone leaves the other tester’s session available.

### Phase 3 member visit test

1. Use a different synthetic member with an active membership for each phone, or test on separate days. Attendance has a two-hour duplicate window per member. In **Member → Home**, compare the plan, status, end date, home branch, and outstanding dues with the staff workspace.
2. Tap **Show gym pass**. On a second device signed in as Front desk, open **Work → Open workspace → Attendance**, select **Demo Central**, then choose **Scan member QR → Start camera**. Hold the member phone's QR in front of the scanner until the desk view confirms the check-in.
3. On the member phone, open **Activity** and confirm the latest visit shows **Demo Central**, the correct time, and **QR check-in**. Use **Refresh visits** if Activity was already open.
4. Try scanning again during the duplicate window. Verify that Attendance reports the existing visit and Activity still shows one new visit. Wait for the displayed pass to refresh and try the old code. Use a separate synthetic member with a frozen or expired membership to check that Home blocks pass issuance. Front desk can use **Find a member → Check in** to assist when the member phone has poor connectivity.

## Activate a member

1. In the existing web workspace, open **Members** and select the person’s profile.
2. In **Member app access**, verify the member’s identity and select **Create app code**. Share the code, workspace, and member number privately with the member. A code is valid for one hour. Each replacement invalidates the previous code.
3. The member opens **Activate or reset with a code**, enters the code, and chooses a password. The same one-time flow resets passwords and revokes earlier member sessions.

Member access is separate from staff access. The app keeps the refresh credential in platform secure storage. Work signs in through the usual web workspace and keeps that session in the browser view.
