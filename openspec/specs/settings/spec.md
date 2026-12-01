# settings Specification

## Purpose
Defines the Ajustes page and how the Anthropic API key and related options are stored securely, never exposing the secret to the renderer.
## Requirements
### Requirement: Enter and save API key
The system SHALL let the user enter an API key for each provider (Anthropic and OpenAI) in Ajustes and SHALL store each one encrypted using the operating system's secure storage facility, independently of the other.

#### Scenario: Save key
- **WHEN** the user submits a non-empty API key for a provider
- **THEN** it is persisted in encrypted form for that provider only and the page shows a Spanish confirmation naming the provider

#### Scenario: Empty key
- **WHEN** the user submits an empty or whitespace-only key
- **THEN** the request is rejected with a validation message and nothing is stored

#### Scenario: Plaintext never on disk
- **WHEN** the application data directory is inspected after saving keys for both providers
- **THEN** neither key appears in plaintext in any file

### Requirement: Key never reaches the renderer
The system MUST NOT return any provider's API key, in full or in part beyond a masked hint, to the renderer through any channel, and a key MUST only be decrypted inside the main process when a service call for that provider requires it.

#### Scenario: Reading settings
- **WHEN** the renderer requests the current settings
- **THEN** the response contains, for each provider, only whether a key is configured, an optional masked hint (such as last four characters) and its model, plus the active provider, never a key

#### Scenario: Renderer cannot retrieve key
- **WHEN** any `window.api` function is called
- **THEN** none of them returns a plaintext key of either provider

### Requirement: Replace and remove API key
The system SHALL allow replacing and deleting the stored key of each provider without affecting the other provider's key.

#### Scenario: Replace
- **WHEN** the user saves a new key for a provider while one exists
- **THEN** the new key replaces the old one for that provider only

#### Scenario: Remove
- **WHEN** the user removes a provider's key
- **THEN** no key remains stored for that provider, the other provider's key is untouched, and the page shows that the provider has none configured

### Requirement: Secure storage unavailable
The system SHALL refuse to store any provider's API key when the operating system's encryption is unavailable and SHALL tell the user why in Spanish, rather than falling back to plaintext.

#### Scenario: Encryption unavailable
- **WHEN** the user saves a key for either provider and secure storage is not available
- **THEN** the key is not stored and a Spanish error explains the situation

### Requirement: Active vision provider
The system SHALL let the user choose in Ajustes which vision provider identifies cards, Anthropic or OpenAI, SHALL persist the choice locally, and SHALL default to Anthropic. Selecting a provider without a stored key SHALL be allowed and SHALL show a Spanish warning that identification will not work until its key is added.

#### Scenario: Default provider
- **WHEN** no provider has been chosen
- **THEN** Ajustes shows Anthropic as the active provider

#### Scenario: Choose OpenAI
- **WHEN** the user selects OpenAI
- **THEN** the choice is persisted and the next identification uses OpenAI

#### Scenario: Active provider without key
- **WHEN** the user selects a provider that has no stored key
- **THEN** the selection is saved and Ajustes shows a Spanish warning that this provider still needs a key

#### Scenario: Invalid provider value
- **WHEN** the renderer requests a provider other than Anthropic or OpenAI
- **THEN** the request is rejected with a validation error and the active provider is unchanged

### Requirement: Configurable model per provider
The system SHALL let the model identifier be configured separately for each provider in Ajustes, SHALL show each provider's documented default model when none is configured, SHALL allow restoring the default, and SHALL persist the values locally. The defaults SHALL be current vision-capable models documented in the README: `claude-sonnet-5-5` for Anthropic and `gpt-6.1-terra` for OpenAI.

#### Scenario: Default models
- **WHEN** no model has been configured for a provider
- **THEN** that provider's documented default model identifier is shown and used

#### Scenario: Custom model
- **WHEN** the user saves a different non-empty model identifier for a provider
- **THEN** identification with that provider reads the new value on its next call, and the other provider's model is unchanged

#### Scenario: Restore default
- **WHEN** the user restores the default model for a provider
- **THEN** the stored value for that provider is removed and its documented default is used

#### Scenario: Empty model
- **WHEN** the user submits an empty or whitespace-only model identifier
- **THEN** the request is rejected with a Spanish validation message and the stored model is unchanged

### Requirement: Test provider connection
The system SHALL offer a Probar conexión action for each provider that has a key, which checks from main that the stored key is accepted and the configured model is available to it, without sending any image, and SHALL report the outcome in Spanish using the same stable failure codes as identification.

#### Scenario: Connection works
- **WHEN** the user presses Probar conexión for a provider whose key and model are valid
- **THEN** Ajustes shows a Spanish success message naming the provider and model

#### Scenario: Rejected key
- **WHEN** the provider rejects the key during the test
- **THEN** Ajustes shows the `auth_failed` message for that provider

#### Scenario: Unknown model
- **WHEN** the configured model is not available to the key
- **THEN** Ajustes shows the `model_not_found` message for that provider

#### Scenario: No key
- **WHEN** a provider has no stored key
- **THEN** its Probar conexión action is unavailable

### Requirement: Settings from earlier versions keep working
The system SHALL read settings saved by earlier versions, which hold a single Anthropic key and model, as the Anthropic provider's key and model with Anthropic active, without asking the user to re-enter anything and without writing the key in plaintext. A stored model equal to the earlier version's default, which has since been retired, SHALL be treated as not configured so the current default applies.

#### Scenario: Existing key keeps working
- **WHEN** the app starts with a settings file from the previous version that contains an encrypted Anthropic key
- **THEN** Ajustes shows that Anthropic has a key with the same masked hint, Anthropic is active, and identification works without user action

#### Scenario: Custom model preserved
- **WHEN** the previous settings contain a model other than the previous default
- **THEN** that model becomes the Anthropic model

#### Scenario: Retired default replaced
- **WHEN** the previous settings contain exactly the previous default model
- **THEN** the current Anthropic default model is used

#### Scenario: Unreadable settings
- **WHEN** the settings file cannot be parsed
- **THEN** the app starts with defaults, shows that no key is configured, and does not overwrite the file until the user saves a setting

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

