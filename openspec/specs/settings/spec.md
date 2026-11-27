# settings Specification

## Purpose
Defines the Ajustes page and how the Anthropic API key and related options are stored securely, never exposing the secret to the renderer.
## Requirements
### Requirement: Enter and save API key
The system SHALL let the user enter an Anthropic API key in Ajustes and SHALL store it encrypted using the operating system's secure storage facility.

#### Scenario: Save key
- **WHEN** the user submits a non-empty API key
- **THEN** it is persisted in encrypted form and the page shows a Spanish confirmation

#### Scenario: Empty key
- **WHEN** the user submits an empty or whitespace-only key
- **THEN** the request is rejected with a validation message and nothing is stored

#### Scenario: Plaintext never on disk
- **WHEN** the application data directory is inspected after saving a key
- **THEN** the key does not appear in plaintext in any file

### Requirement: Key never reaches the renderer
The system MUST NOT return the API key, in full or in part beyond a masked hint, to the renderer through any channel, and the key MUST only be decrypted inside the main process when a service call requires it.

#### Scenario: Reading settings
- **WHEN** the renderer requests the current settings
- **THEN** the response contains only whether a key is configured and an optional masked hint (such as last four characters), never the key

#### Scenario: Renderer cannot retrieve key
- **WHEN** any `window.api` function is called
- **THEN** none of them returns the plaintext key

### Requirement: Replace and remove API key
The system SHALL allow replacing the stored key and deleting it.

#### Scenario: Replace
- **WHEN** the user saves a new key while one exists
- **THEN** the new key replaces the old one

#### Scenario: Remove
- **WHEN** the user removes the key
- **THEN** no key remains stored and the page shows that none is configured

### Requirement: Secure storage unavailable
The system SHALL refuse to store the API key when the operating system's encryption is unavailable and SHALL tell the user why in Spanish, rather than falling back to plaintext.

#### Scenario: Encryption unavailable
- **WHEN** the user saves a key and secure storage is not available
- **THEN** the key is not stored and a Spanish error explains the situation

### Requirement: Configurable Claude model
The system SHALL let the model identifier used for card identification be configured in Ajustes with a documented default, persisted locally, and used by the identification service.

#### Scenario: Default model
- **WHEN** no model has been configured
- **THEN** the documented default model identifier is used

#### Scenario: Custom model
- **WHEN** the user saves a different non-empty model identifier
- **THEN** the identification service reads that value on its next call

### Requirement: Main-only external services
The system SHALL perform all calls to Claude, Scryfall and the Pokémon TCG API from the main process. In this change the corresponding services MUST be typed stubs that fail with a "not implemented" error.

#### Scenario: Stub invoked
- **WHEN** a service function (identify, Scryfall lookup, Pokémon TCG lookup) is called
- **THEN** it throws an error whose message states it is not implemented and makes no network request

#### Scenario: Typed signatures
- **WHEN** the stubs are compiled
- **THEN** their parameters and return types are fully typed with shared schemas so later changes can implement them without changing callers

