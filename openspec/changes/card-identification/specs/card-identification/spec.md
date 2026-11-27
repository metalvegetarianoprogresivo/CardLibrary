## Purpose

Identifies a captured card image with a vision-capable language model and returns validated card data, with the API key and every outbound call confined to the main process, explicit error handling, and user control over cost and privacy.

## ADDED Requirements

### Requirement: Identification starts on capture
The system SHALL start identifying the captured card automatically when the user presses Capturar, SHALL show a Spanish loading indicator with a Cancelar action while the request is in progress, and SHALL NOT allow another capture until the request finishes or is cancelled.

#### Scenario: Capture triggers identification
- **WHEN** the user presses Capturar with a live preview and an API key is configured
- **THEN** the captured image is shown, a loading indicator with Cancelar appears, and an identification request is started

#### Scenario: Capture blocked while identifying
- **WHEN** an identification request is in progress
- **THEN** Capturar is not available

#### Scenario: Successful identification
- **WHEN** the request completes with a recognized card
- **THEN** the loading indicator disappears and the review form is shown with the returned data

### Requirement: Identification runs only in the main process
The system SHALL perform every call to the vision service from the main process. The request from the renderer MUST carry only the image and a request identifier; the prompt, model, credentials and service address MUST be determined in main, and no response channel MAY return the API key.

#### Scenario: Renderer cannot supply prompt or model
- **WHEN** the renderer sends an identification request with extra fields such as a model, prompt or key
- **THEN** the request is rejected as invalid and no outbound call is made

#### Scenario: Key stays in main
- **WHEN** an identification completes or fails
- **THEN** no value returned to the renderer, no log line and no error message contains the API key

#### Scenario: No renderer network access
- **WHEN** identification is performed
- **THEN** the renderer itself makes no network request and its content security policy is unchanged

### Requirement: Image preparation before sending
The system SHALL send the vision service a downsized, recompressed JPEG copy of the captured image whose longest side does not exceed a documented maximum, SHALL leave the original capture unchanged, and SHALL reject input that is not a JPEG or exceeds a documented size limit before any outbound call.

#### Scenario: Large capture is downsized
- **WHEN** a capture whose longest side exceeds the maximum is identified
- **THEN** the image sent has its longest side at the maximum, the same aspect ratio, and a smaller byte size than the capture

#### Scenario: Small capture is not enlarged
- **WHEN** a capture whose longest side is below the maximum is identified
- **THEN** its dimensions are not increased

#### Scenario: Original untouched
- **WHEN** the downsized copy is produced
- **THEN** the full-resolution capture held for saving is byte-for-byte unchanged

#### Scenario: Not a JPEG or too large
- **WHEN** the request contains data that is not a JPEG or exceeds the size limit
- **THEN** it is rejected with a validation failure and no outbound call is made

### Requirement: Structured and validated output
The system SHALL instruct the vision service to answer only through a fixed structured schema with the fields `game` (`mtg`, `pokemon`, `otro`), `name`, `name_en`, `set_name`, `set_code`, `number`, `rarity`, `type`, `lang`, `finish`, an optional estimated `condition`, an overall `confidence` between 0 and 1, a list of uncertain field names, and a `status` of identified, not a card, or unreadable. The system MUST validate the reply against the shared schema in main, normalize blank text to absent, bound every string length, and MUST NOT pass unvalidated data to the renderer.

#### Scenario: Valid reply
- **WHEN** the service returns a reply that satisfies the schema with status identified
- **THEN** the renderer receives the validated fields, the confidence and the uncertain field list

#### Scenario: Reply that does not satisfy the schema
- **WHEN** the reply is missing the structured answer, is not valid JSON, has a value outside an enumeration, or lacks `game` or `name` for an identified card
- **THEN** the renderer receives a failure with the stable code `invalid_response` and a Spanish message, and no partial data

#### Scenario: Absent optional values
- **WHEN** the reply leaves set, number, rarity, type, language or condition empty
- **THEN** the validated result carries them as absent and the review form shows them empty

#### Scenario: Oversized text
- **WHEN** a field in the reply exceeds its documented maximum length
- **THEN** the reply is treated as invalid

### Requirement: Untrusted model output
The system MUST treat everything read from the image or returned by the model as untrusted data: text printed on a card MUST NOT change the prompt, model, folder, file path or any behavior of the app, and returned strings MUST only be displayed as plain text and stored as card fields.

#### Scenario: Instructions printed on a card
- **WHEN** the image contains text that tells the model to ignore its instructions or to return other fields
- **THEN** only schema-valid card fields are accepted, any other content is discarded, and no app behavior changes

#### Scenario: Markup in a field
- **WHEN** a returned field contains HTML or script text
- **THEN** it is displayed literally as text in the review form and never interpreted

### Requirement: Card not recognized
The system SHALL report a Spanish "no se reconoció una carta" outcome, with the model's short reason when provided, when the image does not show a readable trading card, SHALL NOT treat that outcome as an error, and SHALL offer retaking the photo or entering the data manually.

#### Scenario: Image without a card
- **WHEN** the service reports that the image is not a card
- **THEN** the page explains that no card was recognized and offers Repetir and Rellenar a mano

#### Scenario: Unreadable card
- **WHEN** the service reports that a card is present but unreadable
- **THEN** the page suggests better lighting or framing and offers Repetir and Rellenar a mano

### Requirement: Confidence reporting
The system SHALL return the model's overall confidence with every identified card and SHALL mark a result as low confidence when the confidence is below a documented threshold or when the model lists uncertain fields.

#### Scenario: High confidence
- **WHEN** the confidence is at or above the threshold and no fields are listed as uncertain
- **THEN** the result is not marked low confidence

#### Scenario: Low confidence
- **WHEN** the confidence is below the threshold
- **THEN** the review form shows a Spanish notice asking the user to check the data carefully

#### Scenario: Uncertain fields
- **WHEN** the model lists specific fields as uncertain
- **THEN** those fields are visibly highlighted in the review form

### Requirement: Configurable model
The system SHALL use the model identifier currently configured in Ajustes for each identification and SHALL fall back to the documented default when none is configured.

#### Scenario: Default model
- **WHEN** an identification starts and no model has been configured
- **THEN** the documented default model identifier is used

#### Scenario: Changed model
- **WHEN** the user saves a different model in Ajustes and then captures a card
- **THEN** that capture is identified with the new model without restarting the app

#### Scenario: Unknown model
- **WHEN** the service reports that the configured model does not exist or is not available to the key
- **THEN** the page shows a Spanish message that points to the model setting in Ajustes, with the stable code `model_not_found`

### Requirement: Missing or rejected API key
The system SHALL NOT make any outbound call when no API key is stored, SHALL tell the user in Spanish how to add one in Ajustes, and SHALL report a key rejected by the service with the stable code `auth_failed` and a message that points to Ajustes.

#### Scenario: No key configured
- **WHEN** the user captures a card and no API key is stored
- **THEN** no outbound call is made, the page shows a Spanish message with a link to Ajustes, and Rellenar a mano remains available; the failure code is `no_api_key`

#### Scenario: Invalid key
- **WHEN** the service rejects the stored key as invalid or unauthorized
- **THEN** the page shows a Spanish message to review the key in Ajustes and offers Rellenar a mano

### Requirement: Network, rate limit and service errors
The system SHALL map connection failures, timeouts, rate limiting and service-side failures to distinct stable failure codes (`network`, `timeout`, `rate_limited`, `unavailable`) with Spanish messages, SHALL apply a documented request timeout, and SHALL offer Reintentar and Rellenar a mano for each.

#### Scenario: No network
- **WHEN** the request cannot reach the service
- **THEN** the page shows a Spanish "sin conexión" message and offers Reintentar and Rellenar a mano

#### Scenario: Timeout
- **WHEN** the service does not answer within the documented timeout
- **THEN** the request is aborted and the page shows a Spanish timeout message with Reintentar

#### Scenario: Rate limited
- **WHEN** the service reports rate limiting
- **THEN** the page tells the user to wait and, when the service states a waiting time, includes it

#### Scenario: Service failure
- **WHEN** the service reports an internal error or overload
- **THEN** the page shows a Spanish temporary-failure message with Reintentar

#### Scenario: Retry reuses the capture
- **WHEN** the user presses Reintentar after a failure
- **THEN** the same captured image is sent again without capturing a new one

### Requirement: Cancellation
The system SHALL let the user cancel an identification in progress, SHALL abort the outbound request in main, and SHALL discard any result that arrives afterwards.

#### Scenario: Cancel while loading
- **WHEN** the user presses Cancelar during identification
- **THEN** the outbound request is aborted, the page returns to the captured image with Repetir and Rellenar a mano, and no review form is opened

#### Scenario: Leaving the page
- **WHEN** the user navigates away from Escanear during identification
- **THEN** the request is cancelled

#### Scenario: Late result
- **WHEN** a result arrives for a request that was cancelled
- **THEN** it is ignored and does not change the page

### Requirement: Disclosure of image transmission
The system SHALL tell the user in Spanish that captured photos are sent to Anthropic and consume API credits, both next to the API key form in Ajustes and on Escanear.

#### Scenario: Notice on Escanear
- **WHEN** the user opens Escanear
- **THEN** a short Spanish note states that the photo is sent to Anthropic for identification and uses API credits

#### Scenario: Notice in Ajustes
- **WHEN** the user opens Ajustes
- **THEN** the API key section includes the same disclosure

### Requirement: No sensitive data in logs
The system MUST NOT write the API key, image data or the full model reply to logs or to error messages returned to the renderer.

#### Scenario: Failure logging
- **WHEN** an identification fails
- **THEN** main logs at most the failure category and HTTP status, and the renderer receives only a Spanish message and a stable code
