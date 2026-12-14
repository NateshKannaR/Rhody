# RHODY 2.0

Motorcycle ride recording, replay, ownership records and consent-based location sharing. This is a development milestone. It has no safety certification.

[Web application](https://rhodyy.vercel.app) · [Published Android release](https://github.com/NateshKannaR/Rhody/releases/latest) · [Implementation notes](docs/upgrade.md)

![Desktop guest experience](screenshots/home-1440.jpg)

[Mobile web screenshot](screenshots/home-390.jpg) · [Android dashboard](screenshots/dashboard.jpg) · [Android trip screen](screenshots/live_trip.jpg) · [Android analytics](screenshots/analytics.jpg)

The Android screenshots and published APK are from the earlier release. Build the current source to test these changes. Legacy trip-ID links no longer grant location access. Both the sender and server should use the updated sharing protocol.

## Getting started

Use Node 22 or 24 and MongoDB 7 or a compatible Atlas cluster. From the repository root, run the following with a local test database.

```sh
npm ci
export MONGODB_URI=mongodb://127.0.0.1:27017
export MONGODB_DB=rhody_local
export RHODY_DATA_KEY="$(openssl rand -hex 32)"
npm start
```

The generated key is for a disposable environment. Preserve the same key between restarts if retaining records. Open http://localhost:3000 for the public demo. Go to /index.html for sign-in and registration. The demo uses generated samples and never writes them to a rider account. GPS and device sensors require a secure context and permission.

| Server variable | Purpose |
| --- | --- |
| MONGODB_URI | Required for cloud APIs. Keep connection credentials on the server. |
| MONGODB_DB | Defaults to roadpulse. |
| RHODY_DATA_KEY | Persistent 32-byte secret encoded as 64 hex characters. Set before storing sensitive production data. |
| ALLOWED_ORIGINS | Optional comma-separated exact browser origins for cross-origin clients. Same-origin use needs no entry. |
| PORT | Local listener, default 3000. |
| TEST_MONGO | Dedicated local MongoDB URI for integration tests only. |

### Android

Use JDK 17, Android SDK 34, Build Tools 34.0.0 and Gradle 8.7. Set JAVA_HOME and ANDROID_HOME, then run the following from the root.

```sh
bash gradlew testDebugUnitTest assembleDebug
```

The debug APK is at app/build/outputs/apk/debug/app-debug.apk. Android 8 or newer is required. The default API host is https://rhodyy.vercel.app. Select a trusted HTTPS backend for testing. Grant precise location for recording and notification permission for service controls. Test with the motorcycle parked first. Keystore protects the session token and migrates the old preference on startup. If credentials cannot be opened, sign in again.

## Architecture

```mermaid
flowchart LR
  GPS[GPS and phone motion] --> Service[Android foreground service]
  Service --> Room[(Room)]
  Room --> Sync[CloudSyncManager]
  Sync --> API[Express on Vercel]
  Browser[Web cockpit and garage] --> API
  Guardian[Guardian and group views] -->|HTTPS polling| API
  API --> Atlas[(MongoDB Atlas)]
  Demo[Guest samples] --> Replay[Local replay renderer]
  Browser --> Replay
```

Express serves the public site, protected client and JSON routes. Sessions, sharing grants, incidents, notifications and ride batches persist in MongoDB. Clients poll for updates. No long-lived WebSocket server is required.

### Rider workflows

- **Record and recover.** Start recording explicitly. Web GPS filtering accepts recent samples with reported horizontal accuracy up to 25 m. Optional IndexedDB storage retains completed unsynced rides on this device. Sign in again to retry or discard them. Browser recovery does not preserve an interrupted recording. Android uses Room.
- **Time Machine.** Choose a ride in Analysis. Scrub or play the GPS trace at variable speed, jump to speed changes and download a report. The route is a local 2D projection. Missing readings appear as dashes in replay. Acceleration uses speed differences over at most five seconds. The event threshold of 2.5 m/s² is a review aid.
- **Copilot.** Ask about weekly distance, the selected ride, braking, service, fuel or odometer records. Answers use keyword rules. Compare two rides by distance, duration and speed-change variation. No external model receives ride data.
- **Garage.** Add motorcycles on the web. Android and guardian summaries use the primary motorcycle. Enter the manual reference, last service reading and distance interval. The system does not verify the source or diagnose wear. Track every fill between two full tanks to estimate km/L. Monthly totals include recorded service and fuel costs in INR.
- **Guardian.** Approve requests on Dashboard and revoke approved access there. Guardians can see recent summaries, renewal dates, available telemetry and alerts. They cannot download identity scans through the status API. One-hour links are separate bearer grants. Anyone with the link can see current updates. Replacing a link invalidates its predecessor.
- **Groups.** Under Guardian, create a meeting point or request access with an invite code. The host approves each request. Members choose whether to share their current recording. End the group to stop access for everyone. It also expires after six hours.
- **Incident review.** The experimental web countdown requires opt-in, active recording, fresh phone tilt and impact signals. Cancel within 30 seconds. Drills stay local. The API stores available speed and tilt samples around the trigger. Recent incidents appear under Guardian. Android has a practice dialog.

## API guide

Send JSON and an Authorization header containing Bearer followed by the session token. Register and login issue a token. All protected data is scoped by the server session. Existing unversioned routes remain for Android compatibility.

| Method and path | Behavior |
| --- | --- |
| POST /api/auth/register, /api/auth/login | Email and password. Registration also accepts name, role and wardCodeOrEmail. |
| GET /api/auth/me, POST /api/auth/logout | Session lookup and revocation. Online logout also removes the rider’s public links. |
| GET /api/status | Database readiness check. |
| POST /api/trips/sync | Send a trip with startTime and a points array. Retry with stable identifiers, title and start time. |
| GET /api/trips, GET or DELETE /api/trips/:id | Owner history, ride details or removal. |
| GET /api/trips/:id/export/:format | CSV or GPX export. |
| POST /api/trips/:id/live | Rider beacon. Use epoch milliseconds for fixTimestamp and metres for accuracyMeters. |
| POST or DELETE /api/trips/:id/share | Issue or revoke a one-hour link. |
| GET /api/v1/shared-ride | Supply the fragment secret in X-Ride-Link. Updates older than 30 seconds are unavailable. |
| POST /api/parent/connect-rider, GET /api/parent/rider-status | Request access and poll the guardian dashboard. |
| GET /api/rider/guardian-requests, POST /api/rider/respond-guardian-request | Review links and send requestId with approved, rejected or revoked action. |
| POST /api/v1/groups, GET or POST /api/v1/groups/:id | POST meeting to create. GET by ID for status. POST by ID with join, approve, share, leave or end action. |
| GET or POST /api/v1/bikes | List additional bikes or create one with name. |
| GET or POST /api/user/bike-management | Primary profile by default. Append ?bike=UUID for a secondary bike. |
| POST /api/v1/fuel | Same bike selector. Send date (YYYY-MM-DD), odo, litres, cost and full (boolean). |
| POST /api/emergency/crash-event | impactG and rollAngle with optional speedKmh, samples and qualified GPS. Unavailable location produces no map URL. |
| GET /api/telemetry/advanced-metrics | Rider’s five most recent incidents. Unavailable advanced measurements remain null. |

## Deployment and privacy

Use the repository root on Vercel with the existing vercel.json. Set server secrets separately for preview and production. Grant the Atlas application account permission to create indexes and read/write its database. Verify /api/status, register disposable test accounts and validate approval, revocation and recording on a preview deployment before real use.

With RHODY_DATA_KEY configured, new document fields, incident details and notification payloads use AES-256-GCM. Legacy plaintext remains readable. Existing data is not bulk-migrated. Without the key, legacy plaintext writes remain enabled for compatibility. Back up the key securely. Losing it makes sealed data unreadable. Rotation needs a migration. Database metadata, tracks, browser session storage, local caches and Room are outside this field encryption. Restrict database access and use trusted devices. The browser can contact third parties for maps, weather, videos and models. Weather requests can include GPS coordinates.

Do not interact while riding. Review acceleration splits only for closed-course recordings. Phone orientation depends on the mount. GPS can drift. A missing alert or finished recording cannot establish safety. Incident alerts depend on connectivity and dashboard polling. They do not contact emergency services. No phone, SMS or push delivery is guaranteed. Call local emergency services directly when needed.

## Validation

```sh
TEST_MONGO=mongodb://127.0.0.1:27017 npm test
python -m pip install playwright
# With a separate local server running against a disposable database
CHROME=/usr/bin/chromium python tests/browser.py
```

The integration test uses a random rhody_test database and drops that database on completion. Without TEST_MONGO, database tests are skipped. Browser tests create test accounts and rides on localhost. Use a disposable server.

| Local check | Result |
| --- | --- |
| Node test runner with MongoDB 7 | 13 passing results including the integration suite, no skips |
| Chromium at 390 and 1440 px | Guest playback, report, registration, bike isolation, fuel, manual schedule, group creation and end, drill isolation, recovery, comparison and weekly query passed |
| Android debug build and Gradle unit tests | APK built, 25 passed |
| npm audit at repository root | No known vulnerabilities reported for the installed production dependency tree |

### Remaining validation and development

Physical device permissions, Keystore migration, background behavior, real-world crash accuracy, live Vercel/Atlas deployment and exhaustive interaction coverage remain unverified. No Lighthouse results were measured. Third-party 3D embeds can be blocked by browser storage policies. The reference viewer does not provide component hotspots or exploded assemblies. Terrain playback, scheduled check-ins, verified arrival, group completion reports, automatic trip start, comprehensive account export/deletion and distributed authentication throttling remain open. See [upgrade notes](docs/upgrade.md).

Hero photograph from [Unsplash](https://images.unsplash.com/photo-1568772585407-9361f9bf3a87). The guest viewer embeds [Bajaj Pulsar 150 by Bhavik Suthar](https://sketchfab.com/3d-models/99551e910fac4566bb2555700d6d8404). Third-party media retains its respective terms.
