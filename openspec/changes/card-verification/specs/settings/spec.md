## ADDED Requirements

### Requirement: Main-only external calls
The system SHALL perform all outbound calls to the vision providers (Anthropic, OpenAI) and to the card catalogs (Scryfall, TCGdex), including official image downloads, from the main process, SHALL keep the renderer free of network access, and SHALL keep the content security policy unchanged.

#### Scenario: Catalog lookup implemented
- **WHEN** a catalog lookup is requested for a Magic or Pokémon card
- **THEN** main performs the outbound call and returns validated data instead of a "not implemented" error

#### Scenario: Identification implemented
- **WHEN** the identification service is called with a valid image and the active provider has a stored key
- **THEN** it performs the outbound call from main to that provider using its configured model and returns validated card data

#### Scenario: Renderer isolation
- **WHEN** the renderer attempts to fetch any of those hosts directly
- **THEN** the request is blocked by the content security policy

### Requirement: Verification settings
The system SHALL let the user enable or disable catalog verification and choose the reference price currency (USD or EUR) in an Ajustes section named Verificación, SHALL persist both locally, SHALL default to enabled and USD, and SHALL state in Spanish which services are queried and what is sent to them. Settings files saved before this change SHALL read as the defaults without any user action.

#### Scenario: Defaults
- **WHEN** no verification setting has been saved
- **THEN** Ajustes shows verification enabled and the currency USD

#### Scenario: Disable verification
- **WHEN** the user turns verification off
- **THEN** the choice is persisted and no verification starts on Escanear or in Colección

#### Scenario: Choose currency
- **WHEN** the user selects EUR
- **THEN** the next verification returns EUR prices and saved cards keep their stored currency until refreshed

#### Scenario: Invalid currency
- **WHEN** the renderer requests a currency other than USD or EUR
- **THEN** the request is rejected with a validation error and the setting is unchanged

#### Scenario: Earlier settings file
- **WHEN** the app starts with a settings file written by the previous version
- **THEN** verification is enabled with USD, existing provider keys and models are unchanged, and the file is not rewritten until the user saves a setting

### Requirement: Catalog services need no credentials
The system SHALL NOT ask for, store or read any credential for Scryfall or TCGdex, and SHALL NOT show a key field for them in Ajustes.

#### Scenario: No key fields
- **WHEN** the user opens Ajustes
- **THEN** the Verificación section has no key or account field

#### Scenario: Settings view unchanged for secrets
- **WHEN** the renderer requests the settings
- **THEN** the response still contains no key and gains only the verification enabled flag and currency

## REMOVED Requirements

### Requirement: Main-only external services
**Reason**: The Scryfall and Pokémon lookups are no longer stubs. The Pokémon TCG API named here is deprecated and is replaced by TCGdex, so the requirement is restated as "Main-only external calls" with the same guarantees.
**Migration**: Use "Main-only external calls" (this change). The "Stub invoked" and "Typed signatures" scenarios no longer apply; the identification scenario is carried over.
