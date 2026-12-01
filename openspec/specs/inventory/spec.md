# inventory Specification

## Purpose
Defines the card inventory: creating, reading, updating and deleting cards, merging identical cards by quantity, and finding cards quickly through accent-insensitive prefix search in the Colección page.

## Requirements

### Requirement: Create cards
The system SHALL create a card from validated input with required `game` (`mtg`, `pokemon`, `otro`) and `name`, defaulting `qty` to 1, `finish` to Normal and `condition` to NM, and SHALL set `created_at` and `updated_at`.

#### Scenario: Minimal card
- **WHEN** a card is created with only `game` and `name`
- **THEN** it is stored with `qty` 1, finish "Normal", condition "NM" and timestamps set

#### Scenario: Invalid enumerated value
- **WHEN** a card is created with a condition or finish outside the allowed values
- **THEN** the request is rejected with a validation error

#### Scenario: Invalid quantity
- **WHEN** a card is created with `qty` below 1 or not an integer
- **THEN** the request is rejected

### Requirement: Merge identical cards
The system SHALL treat two cards as identical when game, name, set, number, language, finish, condition, folder and position are all equal (the image and the catalog data are not part of the comparison), and on creating an identical card SHALL add the new quantity to the existing card instead of creating a duplicate. When the existing card already has an image, the merged card SHALL keep it and the incoming image SHALL be discarded; when the existing card has no image, it SHALL take the incoming image. When the existing card has no catalog identifier it SHALL take the incoming catalog identifier and official image address; the reference price of the merged card SHALL be the one with the later update time, and a price MUST NOT be replaced by a missing one.

#### Scenario: Identical card saved again
- **WHEN** a card is created that is identical to an existing card with `qty` 2 and the new card has `qty` 1
- **THEN** no new row is created and the existing card's `qty` becomes 3

#### Scenario: Different position
- **WHEN** a card is created that matches an existing card except for `position`
- **THEN** a separate card is created

#### Scenario: Missing optional fields
- **WHEN** two cards both have no set, number or position
- **THEN** the absent values are treated as equal for the identity comparison

#### Scenario: Merge keeps the existing image
- **WHEN** an identical card with a new image is created and the existing card already has an image
- **THEN** the existing card keeps its image, the new image file is not kept, and `qty` is summed

#### Scenario: Merge fills a missing image
- **WHEN** an identical card with an image is created and the existing card has no image
- **THEN** the existing card takes the new image and `qty` is summed

#### Scenario: Merge fills missing catalog data
- **WHEN** an identical card with a catalog identifier is created and the existing card has none
- **THEN** the existing card takes the identifier, the official image address and the price, and `qty` is summed

#### Scenario: Merge keeps the newer price
- **WHEN** an identical card is created with a price updated later than the existing card's price
- **THEN** the merged card has the newer price, its currency and its update time

#### Scenario: Merge never erases a price
- **WHEN** an identical card without a price is created and the existing card has one
- **THEN** the existing price is kept

### Requirement: Read and list cards
The system SHALL return a card by id and a list of cards that can be filtered by game and folder (optionally including descendant folders) and sorted by name, set, number, rarity or creation date in either direction.

#### Scenario: Filter by folder with descendants
- **WHEN** cards are listed for a folder with descendants included
- **THEN** cards in that folder and in all its subfolders are returned

#### Scenario: Sort
- **WHEN** cards are listed sorted by name ascending
- **THEN** results are ordered alphabetically without regard to accents or case

#### Scenario: Unknown id
- **WHEN** a card is requested by an id that does not exist
- **THEN** a not-found failure result is returned

### Requirement: Update cards
The system SHALL allow updating any editable card field, MUST refresh `updated_at`, and MUST re-apply validation on the resulting card.

#### Scenario: Edit fields
- **WHEN** a card's name and position are updated
- **THEN** the new values are persisted and `updated_at` changes

#### Scenario: Move to missing folder
- **WHEN** a card is updated with a folder id that does not exist
- **THEN** the update is rejected and the card is unchanged

### Requirement: Delete cards
The system SHALL delete a card by id and report a not-found failure for unknown ids.

#### Scenario: Delete existing card
- **WHEN** an existing card is deleted
- **THEN** it no longer appears in lists or search results

### Requirement: Card access through typed IPC
The system SHALL expose card create, get, list, update, delete, search and bulk-move operations to the renderer only through validated, named IPC channels via `window.api.cards`.

#### Scenario: Invalid payload
- **WHEN** `cards:update` is invoked with a payload that fails schema validation
- **THEN** a validation failure is returned and no card changes

#### Scenario: Invalid bulk-move payload
- **WHEN** `cards:bulk-move` is invoked with a payload that fails schema validation
- **THEN** a validation failure is returned and no card changes

### Requirement: Fast accent-insensitive prefix search
The system SHALL search cards by name, English name, set name, set code, number, rarity and position using word-prefix matching that ignores accents and case, with all terms required to match.

#### Scenario: Prefix match
- **WHEN** the user searches "char"
- **THEN** cards such as "Charizard" are returned

#### Scenario: Accent-insensitive
- **WHEN** the user searches "pokemon" or "Pokémon"
- **THEN** cards named with either spelling are returned

#### Scenario: Multiple terms
- **WHEN** the user searches "lightning bol"
- **THEN** only cards whose indexed text contains a word starting with "lightning" and a word starting with "bol" are returned

#### Scenario: Special characters
- **WHEN** the search text contains characters meaningful to the search engine (quotes, hyphens, `*`, `:`)
- **THEN** the input is treated as plain text and no error occurs

#### Scenario: Empty search
- **WHEN** the search text is empty
- **THEN** the full list is returned according to the current sort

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
