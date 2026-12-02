# Design

## Context

See `proposal.md` for motivation. Current state on `main` (and Irving’s 2026-12-02 decision):

- `electron-builder.yml` already targets mac `dmg` `[arm64, x64]` with `hardenedRuntime: true`, entitlements → `build/entitlements.mac.plist`, win `nsis` x64, linux `AppImage` x64; `asarUnpack` for `better-sqlite3`; `npmRebuild: false`; output `release/`.
- `package.json` exposes `dist:mac` / `dist:win` / `dist:linux`. README mentions unsigned mac builds via `CSC_IDENTITY_AUTO_DISCOVERY=false` but still points signing at this change.
- `scripts/packaging.test.ts` already asserts core electron-builder targets and exclusions.
- **Decision:** this change ships **unsigned local builds only**. Signing, notarization, CI secrets and signed release pipelines are deferred until Apple/Windows certificates exist.

Constraints: do not invent or commit secrets; keep app-shell sandbox/CSP; each `dist:*` runs on its matching OS.

## Goals / Non-Goals

**Goals:**
- Keep the existing target matrix as the unsigned release contract.
- Document unsigned packaging clearly (hosts, Gatekeeper/SmartScreen friction, deferred signing).
- Close what can be closed without certs: config tests, security-posture checks, Linux AppImage verification, mac/win manual checklists.
- Preserve security posture in packaged builds (`app-shell` delta).

**Non-Goals:**
- Wiring notarize hooks, Authenticode, or GitHub secret-backed release CI.
- Choosing or purchasing certificates.
- Auto-update or a download CDN.
- Changing runtime app features or weakening CSP.

## Decisions

### D1. Keep electron-builder targets unchanged for this slice
Retain the current `electron-builder.yml` surface (dmg arm64/x64, nsis x64, AppImage x64, entitlements, asarUnpack). Implementation asserts and documents it; it does not invent new installer formats or add signing blocks.

Alternatives: **Electron Forge makers** (would replace the mandated stack); **add notarize/sign config now “for later”** (rejected — Irving deferred credentials, avoid dead hooks that imply secrets).

### D2. Unsigned is the supported path; signing is a future change
`dist:*` MUST complete with `CSC_IDENTITY_AUTO_DISCOVERY=false` (or absent certs). Docs state that signed/notarized distribution is deferred, not “missing wiring in this PR”.

Alternatives: **partial sign config with empty env placeholders** (noise, false readiness); **block dist without certs** (blocks every contributor). Rejected.

### D3. Defer CI secret inventory and release workflows
No `.github` release workflow that references Apple/Windows secrets in this change. A later signed-packaging change can add CI once Irving has material.

Alternatives: **stub workflow with secret names only** (still implies a secrets program Irving paused); **document-only secret table** (also deferred to avoid pretending CI is ready).

### D4. Verify without certs: automate config/security; AppImage on Linux; mac/win checklist
- Expand `scripts/packaging.test.ts` for output dir, npmRebuild, arches, no publish/updater.
- Keep / extend unit tests that `secureWebPreferences` and production CSP stay strict (packaged builds use the same code paths).
- On Linux: run `dist:linux` and attempt AppImage launch smoke when the environment allows (FUSE/AppImage).
- Document maintainer steps for unsigned macOS/Windows smoke (start → DB under userData → Escanear).

Alternatives: **require real mac/win agents in this PR** (not available); **skip AppImage again** (repeats scaffold gap). Rejected.

### D5. Auto-update remains deferred
No `publish` provider and no `electron-updater`. Spec records that shipping without an updater does not violate this packaging contract.

### D6. Security posture asserted for packaged builds
`app-shell` gains an explicit packaged-build requirement so packaging work cannot “simplify” sandbox or CSP. Verification uses the same `secureWebPreferences` / production CSP builders the packaged app loads.

Alternatives: **rely only on existing per-window requirements** (easy to overlook); **weaken CSP for future updater** (rejected).

## Risks / Trade-offs

- [Unsigned Gatekeeper / SmartScreen friction] → Documented; users may need right-click Open / SmartScreen bypass for local testing.
- [AppImage may need FUSE on some Linux hosts] → Task records environment limits; config still produces the artifact.
- [mac/win packaged launch not runnable on Linux CI agents] → Checklist in README; do not claim pass without a matching host.
- [better-sqlite3 / hardened-runtime entitlements] → Keep existing entitlements; config tests cover camera + hardened runtime.
- [Signing deferred] → Distribution outside trusted machines stays limited until a later change.

## Migration Plan

1. Land docs + tests asserting unsigned packaging contract.
2. Run Linux AppImage verification where possible; leave mac/win as maintainer checklist.
3. Later (separate change): add signing/notarization/CI when Irving provides Apple/Windows credentials.
4. Rollback: revert docs/tests; existing `dist:*` config remains usable.

## Open Questions

None blocking this unsigned slice. Deferred for a future signed-packaging change: Apple Developer ID / notarization auth shape, Windows cert type (standard vs EV), secret naming, and CI host.
