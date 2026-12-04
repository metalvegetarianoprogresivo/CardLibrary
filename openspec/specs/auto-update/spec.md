# auto-update Specification

## Purpose
Defines how packaged Card Inventory builds discover, download and install application updates from the project's public GitHub Releases feed, including Spanish user messaging and unsigned-update behavior while code signing remains deferred.

## Requirements

### Requirement: Packaged builds check the release feed
When the application is running as a packaged production build, the system SHALL check the configured public GitHub Releases update feed for a newer version after startup and when the user requests a check. Unpackaged development or preview runs MUST NOT perform a network update check against the production feed.

#### Scenario: Packaged startup check
- **WHEN** a packaged build finishes starting
- **THEN** the main process initiates an update check against the configured GitHub Releases feed without blocking window creation

#### Scenario: Unpackaged run skips feed
- **WHEN** the app runs unpackaged (development or preview)
- **THEN** no network request is made to the production update feed

### Requirement: Download and install when newer
When the feed reports a newer version than the running app, the system SHALL download the update and make it available to install. After a successful download, the user MUST be able to restart into the new version. Update traffic MUST stay in the main process; the renderer MUST NOT download installers directly.

#### Scenario: Newer version available
- **WHEN** the feed lists a version greater than the running app version
- **THEN** the update is downloaded in the main process and the user can choose to install and restart

#### Scenario: Already up to date
- **WHEN** the feed's latest version matches or is not newer than the running app
- **THEN** the app reports that no update is available and does not download an installer

### Requirement: Spanish update messaging in Ajustes
The system SHALL expose update status and actions on the Ajustes page in Spanish, including the current version, whether an update is available or ready to install, a control to check for updates, and a control to install when a download is ready. Errors from the update feed MUST be shown in Spanish without exposing secrets.

#### Scenario: User checks from Ajustes
- **WHEN** the user opens Ajustes and requests a check for updates in a packaged build
- **THEN** the page shows Spanish status for idle, checking, available, downloaded, up-to-date or error states

#### Scenario: Install from Ajustes
- **WHEN** an update has finished downloading and the user chooses to install from Ajustes
- **THEN** the application quits and installs the downloaded update

### Requirement: Unsigned updates while signing is deferred
Until code signing and notarization land, the system SHALL support applying updates from unsigned release artifacts. Update metadata MAY be published without signed manifests. Windows MUST NOT require Authenticode verification of the downloaded installer in this phase. Integrity MUST still rely on HTTPS transport and the checksums published with the release metadata. No signing secrets or tokens MUST be committed to the repository.

#### Scenario: Unsigned Windows update applies
- **WHEN** a packaged Windows build downloads an unsigned NSIS update from the feed
- **THEN** Authenticode verification is not required for the update to proceed in this phase

#### Scenario: No secrets in source control
- **WHEN** the repository is inspected for release tokens, update-signing private keys or notarization passwords introduced by this change
- **THEN** none of those secret values are present in tracked files

### Requirement: Maintainer release documentation
The system SHALL document how maintainers produce release artifacts (including macOS zip metadata), publish them to GitHub Releases with update metadata, and that a GitHub token is supplied only via the environment when publishing—never committed. Docs MUST state that updates are unsigned until signing is available.

#### Scenario: README covers publish path
- **WHEN** a maintainer reads the packaging or update documentation
- **THEN** they see how to build artifacts, which files belong on the GitHub Release, that `GH_TOKEN` is env-only for publish, and that unsigned updates are the supported path today
