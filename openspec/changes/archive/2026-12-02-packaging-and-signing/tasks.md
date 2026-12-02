# Tasks

## 1. Packaging contract

- [x] 1.1 Confirm `electron-builder.yml` still declares mac dmg arm64/x64 (hardened runtime + entitlements), win nsis x64, linux AppImage x64, `asarUnpack` for the native SQLite binding, release output directory, and excludes `scripts/` / OpenSpec paths; verify by extending `scripts/packaging.test.ts` (or equivalent) so the packaging spec assertions pass
- [x] 1.2 Ensure `dist:*` scripts remain the unsigned local packaging entry points and do not add signing/notarization hooks or updater/publish config; verify `package.json` scripts and packaging tests show no `publish` / electron-updater requirement

## 2. Documentation (unsigned only)

- [x] 2.1 Update README packaging section (Spanish) for per-OS `dist:*` hosts, `CSC_IDENTITY_AUTO_DISCOVERY=false`, AppImage-on-Linux, Gatekeeper/SmartScreen expectations for unsigned builds, and an explicit note that signing, notarization and CI secrets are deferred; verify the documented commands match `package.json` and no secret names/values are invented
- [x] 2.2 Add a short maintainer checklist in the README for unsigned macOS and Windows smoke verification (launch → database under userData → Escanear loads); verify the checklist does not require certificates

## 3. Security posture for packaged builds

- [x] 3.1 Assert packaged builds keep renderer isolation via the shared webPreferences helper (contextIsolation, no nodeIntegration, sandbox); verify unit tests cover those flags
- [x] 3.2 Assert production CSP still forbids remote scripts, `eval`, and renderer `connect-src` to external URLs; verify unit tests on the production CSP builder

## 4. Linux AppImage and scope checks

- [x] 4.1 On a Linux host, run `npm run dist:linux` (unsigned) and verify an AppImage appears under `release/`; if the environment can execute AppImages, launch it and confirm start + database under userData + Escanear loads, otherwise record the environment limitation next to the artifact check
- [x] 4.2 Confirm the repo has no tracked certificates/private keys/notarization passwords, no electron-updater dependency, and no secrets-backed signed release workflow added by this change; verify with search/`npm ls`/file inspection
