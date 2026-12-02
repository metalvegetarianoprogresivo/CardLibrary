# Proposal

## Why

The scaffold already defines `dist:mac` / `dist:win` / `dist:linux` and an electron-builder config for dmg (arm64/x64), NSIS and AppImage, but packaging was still treated as unfinished: unsigned builds were only briefly mentioned, AppImage launch stayed a manual gap, and signing was blocking the packaging change. Irving approved shipping **unsigned local builds only** for now, so this change locks the unsigned production packaging contract, docs, and verification that do not need certificates.

## What Changes

- **Unsigned production packaging contract.** Treat the existing electron-builder targets as the release surface for local unsigned builds: macOS DMG for arm64 and x64, Windows NSIS (x64), Linux AppImage (x64); output under `release/`; keep `asarUnpack` for `better-sqlite3`, hardened runtime and camera entitlements on macOS, and seed/scripts out of the package.
- **Docs / README.** Spanish packaging instructions: which host runs which `dist:*`, how to force unsigned builds (`CSC_IDENTITY_AUTO_DISCOVERY=false`), AppImage-on-Linux, Gatekeeper/SmartScreen expectations for unsigned artifacts, and that signing/notarization/CI secrets are deferred.
- **Verification without certs.** Automated config/security checks; Linux AppImage build/launch where the host allows it; documented manual smoke checks for macOS/Windows unsigned packages. Assert packaged builds still honor app-shell isolation and CSP.
- **Explicit deferral.** Code signing, macOS notarization, CI secret inventory, and signed release CI are out of this change (future follow-up when Irving has Apple/Windows credentials).

### Out of scope (deferred)

- Apple Developer ID signing, Windows Authenticode, macOS notarization, and any CI secrets or signed release workflows.
- Inventing, committing or pasting certificates, API keys, passwords or provisioning profiles.
- Auto-update / electron-updater / a public update feed.
- Changing app runtime features (identification, verification, folders UI, backup).
- Snap / Flatpak / Microsoft Store / Mac App Store distribution.
- Linux AppImage code signing.

### Future changes (proposed, not created)

- `bulk-move-and-folders-ui`, `backup-import-export`.
- Optional later: signed packaging / notarization / release CI once credentials exist; `auto-update` once a publish target exists.

## Capabilities

### New Capabilities

- `packaging`: unsigned production installers (dmg arm64/x64, win nsis, linux AppImage), packaging docs, and cross-OS / AppImage verification that does not require signing credentials, without weakening the security posture.

### Modified Capabilities

- `app-shell`: add an explicit requirement that production packaged builds preserve renderer isolation, sandbox and the strict Content-Security-Policy already required for every window.

## Impact

- Config / tooling: keep and assert `electron-builder.yml`, `build/entitlements.mac.plist`, and `package.json` `dist:*` scripts; expand packaging tests and README; no signing hooks and no `.github` release secrets workflow in this change.
- Dependencies: no new signing/notarization/updater packages required.
- Secrets: none introduced.
- No change to renderer CSP, IPC surface, database schema or feature pages.
- Manual verification on real macOS and Windows hosts remains a maintainer checklist for unsigned packages; Linux AppImage is verified on a Linux host when available.
