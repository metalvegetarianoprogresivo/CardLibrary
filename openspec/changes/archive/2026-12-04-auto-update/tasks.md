# Tasks

## 1. Packaging and dependency

- [x] 1.1 Add `electron-updater` as a runtime dependency and configure `electron-builder.yml` with public GitHub Releases publish for this repo, `updateManifest: false`, and macOS `zip` targets beside `dmg`; verify `npm install` and packaging tests assert publish, unsigned manifests, and zip arches
- [x] 1.2 Keep default `dist:*` scripts package-only (no `--publish`) and document Spanish README steps for building artifacts, uploading GitHub Releases with `latest*.yml`, env-only `GH_TOKEN`, and unsigned-update expectations; verify README matches scripts/config and invents no secret values

## 2. Main-process updater and IPC

- [x] 2.1 Implement a main-process updater module that skips the production feed when unpackaged, checks after packaged startup, downloads newer versions, disables Windows Authenticode verification while unsigned, and supports install/restart; verify unit tests with a fake updater cover packaged vs unpackaged and status transitions
- [x] 2.2 Add `updates:*` channels, shared schemas/contract, preload `window.api.updates`, and register handlers; verify IPC/preload tests cover the new group and allChannels registration

## 3. Ajustes UI

- [x] 3.1 Add a Spanish Actualizaciones section on Ajustes showing current version/status with check and install actions; verify the UI wires to `window.api.updates` and strings stay in Spanish

## 4. Integration checks

- [x] 4.1 Run `npm test`, `npm run typecheck` and `npm run lint`; verify they pass
- [x] 4.2 Confirm no release tokens or update-signing private keys were added to tracked files; verify with search of the diff

## Workflow follow-up

- Archive the change after review/merge when ready (not part of this implementation PR unless asked).
