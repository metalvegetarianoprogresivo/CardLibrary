## MODIFIED Requirements

### Requirement: Full-resolution capture
The system SHALL capture a still frame at the camera's full video resolution and encode it as JPEG when the user presses Capturar, display the captured image on the page, and hand it to card identification. The captured image SHALL be held in memory only: no file SHALL be written and no database row created until the user saves the card, and the renderer itself SHALL make no network request.

#### Scenario: Capture
- **WHEN** the user presses Capturar with a live preview
- **THEN** the captured JPEG is shown with its pixel dimensions equal to the stream's video dimensions and identification starts

#### Scenario: No persistence or upload
- **WHEN** an image is captured and has not been saved
- **THEN** no file is written, no database row is created, and the renderer makes no network request (the only outbound transmission is the identification request made by the main process)

#### Scenario: Retake
- **WHEN** the user discards the captured image
- **THEN** nothing is stored and the live preview is shown again
