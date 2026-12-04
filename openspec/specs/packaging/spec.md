# packaging Specification

## Purpose
Defines unsigned production packaging for Card Inventory: which installers each platform produces for local builds, packaging documentation, and the cross-OS verification that does not require signing credentials (including Linux AppImage). Code signing, notarization and CI secrets are deferred.

## Requirements

### Requirement: Platform release artifacts
The system SHALL produce production installers for macOS as disk images for both arm64 and x64, for Windows as an NSIS installer for x64, and for Linux as an AppImage for x64, writing them to the configured release output directory. Packaged contents MUST include only the compiled application output and MUST NOT ship development scripts or OpenSpec planning artifacts.

#### Scenario: macOS disk images for both architectures
- **WHEN** a macOS production package is built
- **THEN** arm64 and x64 disk-image artifacts are produced under the release output directory

#### Scenario: Windows NSIS installer
- **WHEN** a Windows production package is built
- **THEN** an NSIS x64 installer is produced under the release output directory

#### Scenario: Linux AppImage
- **WHEN** a Linux production package is built
- **THEN** an x64 AppImage is produced under the release output directory

#### Scenario: Development scripts excluded
- **WHEN** any production package is inspected
- **THEN** it does not contain the seed script, other `scripts/` tooling, or OpenSpec planning files

### Requirement: Native module packaging
The system SHALL ship the native SQLite binding outside the asar archive so the packaged application can open the database on every supported platform without a post-install compile step.

#### Scenario: Packaged app opens the database
- **WHEN** a user launches a packaged build on macOS, Windows or Linux
- **THEN** the application starts and opens its SQLite database in the user data directory without requiring a native rebuild on that machine

### Requirement: macOS hardened runtime and camera packaging
The system SHALL build macOS production packages with the hardened runtime enabled and with the camera usage description and camera entitlement required for the operating-system permission prompt, matching the camera-capture packaging declarations.

#### Scenario: Hardened runtime and camera declarations present
- **WHEN** a macOS production package is built
- **THEN** the package uses the hardened runtime, its Info.plist includes a Spanish camera usage description, and its entitlements include camera access

### Requirement: Unsigned local production builds
The system SHALL support producing unsigned production packages for local use without Apple or Windows signing credentials. Builds MUST complete when identity auto-discovery is disabled or credentials are absent, and MUST NOT require notarization. Signing credentials MUST NOT be committed to the repository.

#### Scenario: Unsigned build without credentials
- **WHEN** a developer builds a production package with identity auto-discovery disabled or without signing credentials
- **THEN** the build completes with unsigned artifacts and does not fail solely because signing or notarization was skipped

#### Scenario: No secrets in source control
- **WHEN** the repository is inspected for certificates, private keys, notarization passwords or CI secret values
- **THEN** none of those secret values are present in tracked files

### Requirement: Signing and notarization deferred
The system MUST NOT require code signing, macOS notarization, or a CI secret inventory for the supported unsigned packaging path. Those capabilities belong to a later change once signing credentials exist.

#### Scenario: Packaging docs state the deferral
- **WHEN** a maintainer reads the packaging documentation
- **THEN** they are told that Apple/Windows signing, notarization and signed CI secrets are deferred, and that the supported path today is unsigned local `dist:*` builds

#### Scenario: No signed-release CI required
- **WHEN** unsigned production packages are produced with the documented local `dist:*` path
- **THEN** the absence of a secrets-backed signed release workflow does not violate this packaging specification

### Requirement: Packaging documentation for unsigned builds
The system SHALL document which host OS runs each `dist:*` command, how to produce unsigned artifacts, Linux AppImage expectations, and how Gatekeeper or SmartScreen may warn on unsigned packages.

#### Scenario: README covers per-OS dist commands
- **WHEN** a maintainer reads the packaging documentation
- **THEN** they see matching-host guidance for macOS, Windows and Linux, the unsigned-build command pattern, and AppImage-on-Linux guidance

### Requirement: Cross-OS and AppImage verification without certs
The system SHALL verify packaged artifacts without requiring signing credentials: launch the AppImage on a Linux host when that host can run AppImages, and document maintainer smoke checks for unsigned macOS and Windows packages. Verification MUST confirm the app starts, creates or opens the database under the user data directory, and that the Escanear page loads.

#### Scenario: AppImage launches on Linux
- **WHEN** the Linux AppImage is built and executed on a Linux host that can run AppImages
- **THEN** the application starts, the database is available under the user data directory, and the Escanear page loads

#### Scenario: Unsigned macOS checklist
- **WHEN** a maintainer follows the documented unsigned macOS packaging check on macOS
- **THEN** the steps cover launching the packaged app, confirming the database under the user data directory, and loading Escanear

#### Scenario: Unsigned Windows checklist
- **WHEN** a maintainer follows the documented unsigned Windows packaging check on Windows
- **THEN** the steps cover installing or running the package, confirming the database under the user data directory, and loading Escanear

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
