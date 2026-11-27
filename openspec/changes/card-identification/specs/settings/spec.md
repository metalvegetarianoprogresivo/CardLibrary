## MODIFIED Requirements

### Requirement: Main-only external services
The system SHALL perform all calls to Claude, Scryfall and the Pokémon TCG API from the main process. Card identification through Claude SHALL be fully implemented in this change; the Scryfall and Pokémon TCG services MUST remain typed stubs that fail with a "not implemented" error.

#### Scenario: Stub invoked
- **WHEN** a Scryfall or Pokémon TCG lookup function is called
- **THEN** it throws an error whose message states it is not implemented and makes no network request

#### Scenario: Typed signatures
- **WHEN** the stubs are compiled
- **THEN** their parameters and return types are fully typed with shared schemas so later changes can implement them without changing callers

#### Scenario: Identification is implemented
- **WHEN** the identification service is called with a valid image and an API key is stored
- **THEN** it performs the outbound call from main using the configured model and returns validated card data instead of a "not implemented" error
