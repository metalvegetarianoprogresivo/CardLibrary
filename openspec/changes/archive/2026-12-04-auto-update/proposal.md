# Proposal

## Why

Unsigned local packaging is shipped, but installed builds still have no in-app update path. Maintainers must redistribute full installers by hand, and users on macOS, Windows and Linux cannot discover or apply a newer release from inside the app. A publish target now exists (this public GitHub repository’s Releases), so auto-update can land without inventing secrets or waiting on code signing.

## What Changes

- **In-app auto-update.** Packaged builds check a release feed with electron-updater, download a newer version when available, and offer to install/restart. Unpackaged `dev` / `preview` runs skip network update checks.
- **Hosted release feed.** Configure electron-builder `publish` for GitHub Releases on `metalvegetarianoprogresivo/CardLibrary`, generate update metadata (`latest*.yml`) next to artifacts, and document how maintainers upload a release. No secrets are committed; a local `GH_TOKEN` is only needed when publishing, and is documented as optional/env-only.
- **Unsigned updates allowed for now.** With signing still deferred, builds opt out of signed update manifests (`updateManifest: false`) and packaged Windows updates do not require Authenticode verification. Artifact integrity still relies on the feed checksums over HTTPS.
- **macOS update artifact.** Add a macOS `zip` target alongside `dmg` so the updater can produce `latest-mac.yml` and apply updates.
- **Spanish UX.** Users see update status and actions in **Ajustes**, plus a short native prompt when a background check finds an update. All user-visible strings stay in Spanish.
- **Docs and tests.** README packaging/update section; packaging and updater unit tests. Packaging’s former “auto-update out of scope” requirement is superseded by this capability.

### Out of scope (deferred)

- Apple Developer ID signing, Windows Authenticode, macOS notarization, and signed-update-manifest keys.
- Inventing, committing or pasting tokens, certificates or release passwords.
- Private/update-only repositories, staged rollouts, delta-only policies, or a separate generic CDN URL.
- Changing identification, verification, folders, backup or CSP/sandbox rules.
- Automatic CI that publishes releases (docs only; maintainers publish manually or with their own token).

### Future changes (proposed, not created)

- Signed packaging / notarization / release CI once credentials exist.
- Optional later: signed update manifests and restoring Windows Authenticode verification.

## Capabilities

### New Capabilities

- `auto-update`: packaged builds discover, download and install updates from the configured GitHub Releases feed, with Spanish user messaging and unsigned-update behavior until signing lands.

### Modified Capabilities

- `packaging`: replace the “auto-update out of scope” requirement with publish/feed expectations for release metadata, macOS zip for updates, and unsigned-manifest opt-out; keep unsigned local `dist:*` as the supported packaging path.
- `app-shell`: expose a typed `window.api.updates` group for status/check/install without weakening isolation, CSP or preload rules.

## Impact

- Dependencies: add `electron-updater` as a runtime dependency.
- Config: `electron-builder.yml` gains GitHub `publish`, `updateManifest: false`, and macOS `zip` beside `dmg`.
- Main: new updater module wired after `app.whenReady`; IPC channels under `updates:*`.
- Preload / shared contract / Ajustes UI for update status.
- Tests: packaging assertions updated; updater unit tests with a fake updater.
- Secrets: none committed; README documents optional `GH_TOKEN` for publish only.
