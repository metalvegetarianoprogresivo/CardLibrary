# Spec Delta

## ADDED Requirements

### Requirement: Bulk move cards
The system SHALL move up to 500 cards to a destination folder (or to no folder) in one atomic operation, optionally setting the same position on every moved card, MUST keep each card's existing position when that optional shared position is omitted, and MUST reject the whole move if any card id is unknown or the destination folder does not exist.

#### Scenario: Move selection to a folder
- **WHEN** three existing cards are bulk-moved to an existing folder without a position override
- **THEN** all three have that `folder_id`, keep their previous positions, and each has a refreshed `updated_at`

#### Scenario: Shared position override
- **WHEN** selected cards are bulk-moved with a non-empty position string
- **THEN** every moved card has that position and the destination folder

#### Scenario: Clear folder
- **WHEN** selected cards are bulk-moved with no destination folder
- **THEN** each moved card has `folder_id` null

#### Scenario: Unknown card aborts
- **WHEN** the selection includes an id that does not exist
- **THEN** the operation fails, no card in the selection is changed, and a not-found failure is returned

#### Scenario: Missing destination folder
- **WHEN** the destination folder id does not exist
- **THEN** the operation fails and no card is changed

#### Scenario: Empty selection
- **WHEN** a bulk move is requested with an empty card id list
- **THEN** the request is rejected with a validation error

#### Scenario: Over the batch cap
- **WHEN** a bulk move is requested with more than 500 card ids
- **THEN** the request is rejected with a validation error and no card is changed

#### Scenario: Duplicate ids
- **WHEN** the same card id appears more than once in the selection
- **THEN** the card is moved once and the operation still succeeds

### Requirement: Bulk move merges identical cards
The system SHALL, after applying a bulk move's folder and position to each selected card, merge any moved card that becomes identical to another inventory card under the existing identical-card rules, summing quantities and applying the existing image and catalog merge rules, all inside the same atomic operation.

#### Scenario: Move creates an identical pair
- **WHEN** card A is moved into the same folder and position as an identical card B already there
- **THEN** only one card remains, its `qty` is the sum, and the merge rules for image and catalog data apply

#### Scenario: Partial selection among identical candidates
- **WHEN** two selected cards would become identical to each other after the move
- **THEN** they are merged into one card with summed `qty` and the other selected cards still move

### Requirement: Folder filter on Colección
The system SHALL let the user filter Colección by a folder, optionally including that folder's descendants, and SHALL combine the filter with the current search text when both are set.

#### Scenario: Filter direct folder
- **WHEN** the user selects a folder without including descendants
- **THEN** only cards whose `folder_id` is that folder are listed

#### Scenario: Filter with descendants
- **WHEN** the user selects a folder and includes descendants
- **THEN** cards in that folder and in all its subfolders are listed

#### Scenario: Filter plus search
- **WHEN** a folder filter and a non-empty search are both active
- **THEN** only cards that match both the filter and the search are listed

#### Scenario: Clear filter
- **WHEN** the user clears the folder filter
- **THEN** the list returns to the unfiltered search or full list

### Requirement: Assign folder and position from Colección
The system SHALL let the user change one saved card's folder and free-text position from Colección, using the same folder path labels as elsewhere, including a "Sin carpeta" option, and MUST persist the change through the existing card update path.

#### Scenario: Edit folder and position
- **WHEN** the user sets a card to an existing folder and a position and confirms
- **THEN** the card's `folder_id` and `position` are updated and the row shows the new path and position

#### Scenario: Clear folder
- **WHEN** the user chooses "Sin carpeta" and confirms
- **THEN** the card's `folder_id` becomes null

### Requirement: Multi-select and bulk move on Colección
The system SHALL let the user select multiple listed cards and move the selection to a destination folder (or no folder) with an optional shared position, using the bulk-move operation, SHALL show a Spanish confirmation of how many cards will move before applying, and on small viewports SHALL require an explicit Spanish selection mode before showing checkboxes.

#### Scenario: Select and move
- **WHEN** the user selects several cards, chooses a destination folder and confirms the move
- **THEN** those cards appear under the destination and the selection is cleared

#### Scenario: Nothing selected
- **WHEN** no cards are selected
- **THEN** the bulk-move action is unavailable

#### Scenario: Cancel move
- **WHEN** the user opens the bulk-move confirmation and cancels
- **THEN** no card is changed

#### Scenario: Enter selection mode on a small viewport
- **WHEN** Colección is shown on a small viewport and the user has not entered selection mode
- **THEN** row checkboxes are hidden and a Spanish control offers to enter selection mode

#### Scenario: Leave selection mode
- **WHEN** the user leaves selection mode after selecting cards
- **THEN** checkboxes are hidden again and the selection is cleared

#### Scenario: Blank shared position preserves positions
- **WHEN** the user confirms a bulk move and leaves the shared position field blank
- **THEN** each moved card keeps the position it had before the move

## MODIFIED Requirements

### Requirement: Card access through typed IPC
The system SHALL expose card create, get, list, update, delete, search and bulk-move operations to the renderer only through validated, named IPC channels via `window.api.cards`.

#### Scenario: Invalid payload
- **WHEN** `cards:update` is invoked with a payload that fails schema validation
- **THEN** a validation failure is returned and no card changes

#### Scenario: Invalid bulk-move payload
- **WHEN** `cards:bulk-move` is invoked with a payload that fails schema validation
- **THEN** a validation failure is returned and no card changes

### Requirement: Colección page
The system SHALL show the Colección page with a search box, an optional folder filter, multi-select of listed cards (via explicit selection mode on small viewports), and a list of matching cards displaying name, set, number, rarity, quantity, folder, position and, when known, the reference price with its currency and age, updating results as the user types, and SHALL offer a Verificar action on each card that opens the verification of that saved card.

#### Scenario: Search while typing
- **WHEN** the user types in the search box over sample data
- **THEN** the list updates to the matching cards without a page reload

#### Scenario: No results
- **WHEN** a search matches no cards
- **THEN** an empty-state message in Spanish is shown

#### Scenario: Empty collection
- **WHEN** the database has no cards
- **THEN** an empty-state message in Spanish explains how to add cards

#### Scenario: Price shown
- **WHEN** a card has a reference price
- **THEN** the row shows it with its currency and how long ago it was updated, labelled as a reference

#### Scenario: No price
- **WHEN** a card has no reference price
- **THEN** the row shows that it is unverified or without a price instead of a number

#### Scenario: Verify a saved card
- **WHEN** the user presses Verificar on a card
- **THEN** a Spanish dialog shows the verification of that card, with the comparison, the candidates and Aplicar, and nothing changes until Aplicar is pressed

#### Scenario: Apply to a saved card
- **WHEN** the user applies a candidate in that dialog
- **THEN** the saved card's catalog fields and price are updated, its `updated_at` changes, and the list shows the new values

#### Scenario: Verification unavailable
- **WHEN** verification is disabled in Ajustes
- **THEN** Verificar is unavailable with a hint that it is turned off
