## ADDED Requirements

### Requirement: Verification panel in the review form
The system SHALL start a verification automatically when identification delivers a recognized card of a game that has a catalog and verification is enabled, and SHALL show in the review form a verification panel with its state (verifying with Cancelar, verified, ambiguous, unverified with a Spanish reason), a Verificar de nuevo action that runs the lookup again with the form's current values, and a note naming the services queried. The panel SHALL be available for manually entered cards.

#### Scenario: Automatic verification
- **WHEN** the review form opens with an identified Magic or Pokémon card and verification is enabled
- **THEN** the panel shows a verifying state with Cancelar and a verification request is started

#### Scenario: Verified state
- **WHEN** the result is verified
- **THEN** the panel shows a Spanish "verificada" state, the matched print with its set, number and official image, and its reference price

#### Scenario: Re-run after editing
- **WHEN** the user edits the set code or number and presses Verificar de nuevo
- **THEN** a new verification is made with the edited values and replaces the previous result

#### Scenario: Manual entry
- **WHEN** the user fills the form by hand and presses Verificar
- **THEN** the same verification runs on the entered values

#### Scenario: Verification disabled
- **WHEN** verification is disabled in Ajustes
- **THEN** no automatic verification starts and the panel says verification is off with a link to Ajustes

### Requirement: Comparison and candidates
The system SHALL show, for the selected candidate, a field-by-field comparison of the identified value and the official value for name, English name, set name, set code, number and rarity, marking each field as equal, different or missing on one side; SHALL list all candidates (up to 8) with set, number, rarity, finishes and price so the user can pick another one; and SHALL show the candidate's official image beside the captured photo when available.

#### Scenario: Differences marked
- **WHEN** the official number differs from the identified one
- **THEN** the comparison marks the number as different and shows both values

#### Scenario: Choose another candidate
- **WHEN** the user selects a different candidate in the list
- **THEN** the comparison, image and price update to that candidate

#### Scenario: Several prints
- **WHEN** the result is ambiguous with several prints of the same card
- **THEN** each print is listed with its set, number and price and none is applied automatically

#### Scenario: Image preview unavailable
- **WHEN** the official image cannot be loaded
- **THEN** the candidate is shown without an image and verification is not affected

### Requirement: Apply or ignore a candidate
The system SHALL NOT change the form's values until the user presses Aplicar for a candidate, SHALL then fill the fields defined for applying a candidate and show them as updated, SHALL let the user keep editing afterwards, and SHALL let the user ignore the verification and save the values as entered. A verified result SHALL still require the user to press Aplicar.

#### Scenario: Nothing applied implicitly
- **WHEN** a verification completes
- **THEN** the form's values are unchanged until Aplicar is pressed

#### Scenario: Apply
- **WHEN** the user presses Aplicar on a candidate
- **THEN** the form shows the candidate's set, number, rarity, English name and price, and the user's finish, condition, quantity, folder, position and notes are unchanged

#### Scenario: Edit after applying
- **WHEN** the user edits the number after applying a candidate
- **THEN** the edited value is kept and the panel marks the verification as outdated until it is run again

#### Scenario: Ignore
- **WHEN** the user ignores the verification and presses Guardar
- **THEN** the card is saved with the form's values and without catalog identifier, official image address or price

### Requirement: Verification never blocks the review flow
The system SHALL keep Guardar and Guardar y escanear otra available in every verification state, SHALL cancel a pending verification when the card is saved, discarded or the form is closed, and SHALL show catalog failures as a non-blocking Spanish message in the panel with a Reintentar action.

#### Scenario: Save while verifying
- **WHEN** the user presses Guardar while the panel is verifying
- **THEN** the verification is cancelled and the card is saved

#### Scenario: Service error
- **WHEN** the catalog fails with a network or rate limit error
- **THEN** the panel shows a Spanish message (with the wait time for a rate limit) and Reintentar, and the form remains fully usable

#### Scenario: Continuous scanning
- **WHEN** the user saves and scans another card
- **THEN** no verification state or result from the previous card carries over to the next review form

### Requirement: Catalog data saved with the card
The system SHALL save the catalog identifier, official image address, reference price, currency and price update time that were applied in the form together with the card, and SHALL save none of them when no candidate was applied.

#### Scenario: Applied data saved
- **WHEN** a candidate was applied and the user presses Guardar
- **THEN** the saved card has its `external_id`, `official_image_url`, `price_ref`, `price_currency` and `price_updated_at`

#### Scenario: Unapplied candidate
- **WHEN** a candidate was shown but not applied and the user presses Guardar
- **THEN** the saved card has none of those fields
