# Design

## Context

See `proposal.md` for motivation. Current `main` after packaging:

- `electron-builder.yml` targets mac dmg arm64/x64, win nsis x64, linux AppImage x64; no `publish`; no electron-updater.
- Packaging tests assert the absence of publish/updater for the unsigned slice.
- App shell uses typed `window.api` invoke-only IPC; renderer CSP forbids remote `connect-src` (updater must stay in main).
- Code signing remains deferred; Irving accepted unsigned local builds.

## Goals / Non-Goals

**Goals:**
- Wire electron-updater for packaged builds against public GitHub Releases.
- Keep local unsigned `dist:*` working without tokens.
- Spanish UX in Ajustes plus a light native prompt on background discovery.
- Preserve sandbox/CSP; no secrets in the repo.

**Non-Goals:**
- Signed manifests, Authenticode/Apple signing, or CI that mints releases.
- Renderer-side downloads or weakening CSP for the feed.
- Generic CDN / private feed hosting.

## Decisions

### D1. GitHub Releases as the publish provider
Use electron-builder `publish: { provider: github, owner, repo }` for this public repository. Packaged apps read the public Releases API/assets over HTTPS; no client token. Maintainers upload with optional env `GH_TOKEN` when they pass `--publish`.

Alternatives: **generic URL** (needs a hosted base URL we do not own yet); **S3/R2** (secrets). Rejected for now.

### D2. Opt out of signed update manifests; relax Windows code-signature check
Set `updateManifest: false`. For Windows, disable Authenticode verification on the updater while builds are unsigned (`verifyUpdateCodeSignature = false` where the Windows updater exposes it). Checksums in `latest*.yml` remain.

Alternatives: **require signed manifests now** (needs keys we must not invent); **block Windows updates until Authenticode** (blocks the shipping target). Rejected.

### D3. Add macOS zip beside dmg
Keep dmg for humans; add zip so electron-builder emits `latest-mac.yml` and Squirrel.Mac can update.

Alternatives: **dmg-only** (updater broken on mac); **zip-only** (worse install UX). Rejected.

### D4. Main-process updater module + invoke IPC
`src/main/updater/` wraps electron-updater: start delayed check when packaged, expose `getStatus` / `check` / `install`. Register `updates:*` channels. No `ipcRenderer.on` in the renderer—Ajustes polls/refreshes after check/install calls; optional `dialog.showMessageBox` when a background check finds an update.

Alternatives: **native dialogs only** (weaker discoverability); **event subscriptions via preload** (new pattern, easy to over-expose). Rejected for v1.

### D5. Skip feed in unpackaged runs
Gate on `app.isPackaged`. Do not set `forceDevUpdateConfig` in production code paths. Dev remains free of release-feed traffic.

Alternatives: **always check** (noisy/fails in CI); **dev-app-update.yml committed with real URL** (accidental prod hits). Rejected.

### D6. Update packaging tests instead of forbidding updater
Replace “no publish / no electron-updater” assertions with checks for GitHub publish, `updateManifest: false`, mac zip, and dependency presence.

## Risks / Trade-offs

- [Unsigned update trust] → HTTPS + sha512 in manifests; document risk until signing lands.
- [GitHub API rate limits on anonymous checks] → Public repo; infrequent startup + manual check; revisit if throttled.
- [mac/win update smoke not runnable on Linux CI] → Unit-test the wrapper; document maintainer checklist.
- [Local `dist:*` still must not require GH_TOKEN] → Do not pass `--publish` from default scripts.
- [Windows SmartScreen / Gatekeeper still warn] → Same as unsigned packaging docs.

## Migration Plan

1. Land config + dependency + updater + Ajustes UI + docs/tests.
2. Maintainers cut a GitHub Release with artifacts + `latest*.yml` (and mac zip) when ready to exercise the feed.
3. Later: enable signed manifests and Authenticode once credentials exist.
4. Rollback: revert change; prior packages without updater keep working.

## Open Questions

None blocking. Feed URL is this repo’s public Releases; token stays env-only for publish.
