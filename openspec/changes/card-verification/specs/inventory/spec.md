## MODIFIED Requirements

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

### Requirement: Colección page
The system SHALL show the Colección page with a search box and a list of matching cards displaying name, set, number, rarity, quantity, folder, position and, when known, the reference price with its currency and age, updating results as the user types, and SHALL offer a Verificar action on each card that opens the verification of that saved card.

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
