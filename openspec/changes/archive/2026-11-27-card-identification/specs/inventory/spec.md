## MODIFIED Requirements

### Requirement: Merge identical cards
The system SHALL treat two cards as identical when game, name, set, number, language, finish, condition, folder and position are all equal (the image is not part of the comparison), and on creating an identical card SHALL add the new quantity to the existing card instead of creating a duplicate. When the existing card already has an image, the merged card SHALL keep it and the incoming image SHALL be discarded; when the existing card has no image, it SHALL take the incoming image.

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
