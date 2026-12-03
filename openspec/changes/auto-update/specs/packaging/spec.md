# Spec Delta

## ADDED Requirements

### Requirement: GitHub Releases publish configuration
The system SHALL declare a public GitHub Releases publish provider for this repository so packaged builds embed an update feed and release builds emit update metadata files next to the installers. Publishing MUST remain opt-in at build time; local unsigned `dist:*` builds MUST still succeed without uploading. No release token MUST be required for a local package-only build.

#### Scenario: Publish provider declared
- **WHEN** the packaging configuration is inspected
- **THEN** it names the public GitHub Releases provider for this repository as the update publish target

#### Scenario: Local dist without upload
- **WHEN** a maintainer runs a local `dist:*` build without requesting publish
- **THEN** the build completes with local artifacts and does not fail solely because no upload token was set

### Requirement: macOS zip for update metadata
The system SHALL produce a macOS zip artifact for each packaged macOS architecture in addition to the disk image, so update metadata for macOS can be generated and clients can apply updates.

#### Scenario: macOS zip beside dmg
- **WHEN** a macOS production package is built
- **THEN** arm64 and x64 zip artifacts are produced under the release output directory alongside the disk images

### Requirement: Unsigned update manifests while signing is deferred
Until update-manifest signing credentials exist, the system SHALL publish update metadata without requiring signed manifests. Signing keys for update manifests MUST NOT be invented or committed.

#### Scenario: Manifest signing opted out
- **WHEN** a release build generates update metadata
- **THEN** the packaging configuration does not require signed update manifests in this phase

## REMOVED Requirements

### Requirement: Auto-update out of scope for this change
**Reason**: Auto-update is implemented in the `auto-update` change now that a GitHub Releases publish target exists.
**Migration**: Follow the `auto-update` capability and the new packaging publish/zip requirements above; unsigned local `dist:*` remains supported.
