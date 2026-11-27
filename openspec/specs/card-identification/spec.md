# card-identification Specification

## Purpose
Identifies a captured card image with the vision provider the user selected (Anthropic or OpenAI) and returns validated card data, with API keys and every outbound call confined to the main process, identical behavior across providers, explicit error handling, and user control over cost and privacy.
## Requirements
### Requirement: Identification starts on capture
The system SHALL start identifying the captured card automatically when the user presses Capturar, SHALL show a Spanish loading indicator with a Cancelar action while the request is in progress, and SHALL NOT allow another capture until the request finishes or is cancelled.

#### Scenario: Capture triggers identification
- **WHEN** the user presses Capturar with a live preview and the active provider has an API key
- **THEN** the captured image is shown, a loading indicator with Cancelar appears, and an identification request is started

#### Scenario: Capture blocked while identifying
- **WHEN** an identification request is in progress
- **THEN** Capturar is not available

#### Scenario: Successful identification
- **WHEN** the request completes with a recognized card
- **THEN** the loading indicator disappears and the review form is shown with the returned data

### Requirement: Identification runs only in the main process
The system SHALL perform every call to a vision provider from the main process. The request from the renderer MUST carry only the image and a request identifier; the provider, prompt, model, credentials and service address MUST be determined in main from the saved settings, and no response channel MAY return an API key.

#### Scenario: Renderer cannot choose provider, prompt or model
- **WHEN** the renderer sends an identification request with extra fields such as a provider, model, prompt or key
- **THEN** the request is rejected as invalid and no outbound call is made

#### Scenario: Keys stay in main
- **WHEN** an identification completes or fails with either provider
- **THEN** no value returned to the renderer, no log line and no error message contains an API key

#### Scenario: No renderer network access
- **WHEN** identification is performed with either provider
- **THEN** the renderer itself makes no network request and its content security policy is unchanged

#### Scenario: Keys only from Ajustes
- **WHEN** an API key for a provider exists in the process environment but none is saved in Ajustes
- **THEN** that provider is treated as having no key and the environment value is not used

### Requirement: Active provider and model from settings
The system SHALL identify each capture with the provider currently selected in Ajustes and that provider's configured model, falling back to the provider's documented default model when none is configured, and SHALL apply a change of provider or model to the next capture without restarting the app.

#### Scenario: Default provider and model
- **WHEN** the user has never chosen a provider or model
- **THEN** Anthropic is used with its documented default model

#### Scenario: Switching provider
- **WHEN** the user selects OpenAI in Ajustes and then captures a card
- **THEN** that capture is identified by OpenAI with OpenAI's configured or default model

#### Scenario: Changed model
- **WHEN** the user saves a different model for the active provider and then captures a card
- **THEN** that capture is identified with the new model

#### Scenario: Unknown model
- **WHEN** the active provider reports that the configured model does not exist or is not available to the key
- **THEN** the page shows a Spanish message naming the provider and pointing to its model setting in Ajustes, with the stable code `model_not_found`

### Requirement: Provider-independent behavior
The system SHALL give both providers the same instructions and output schema and SHALL produce, for either provider, the same normalized result shape, the same stable failure codes, the same request timeout, the same retry policy and the same cancellation behavior, so the rest of the app does not depend on which provider answered.

#### Scenario: Same result shape
- **WHEN** the same card is identified once with each provider
- **THEN** both results have the same fields, types and allowed values, and differ only in the values read

#### Scenario: Same failure code
- **WHEN** either provider reports rate limiting
- **THEN** the failure code is `rate_limited` in both cases and the Spanish message names the provider

#### Scenario: Result names its source
- **WHEN** an identification succeeds
- **THEN** the result states which provider and model produced it

### Requirement: Image preparation before sending
The system SHALL send the vision provider a downsized, recompressed JPEG copy of the captured image whose longest side does not exceed a documented maximum, SHALL leave the original capture unchanged, and SHALL reject input that is not a JPEG or exceeds a documented size limit before any outbound call. The same preparation SHALL apply to both providers.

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
The system SHALL require the provider to answer in a fixed structured schema with the fields `game` (`mtg`, `pokemon`, `otro`), `name`, `name_en`, `set_name`, `set_code`, `number`, `rarity`, `type`, `lang`, `finish`, an optional estimated `condition`, an overall `confidence` between 0 and 1, a list of uncertain field names, and a `status` of identified, not a card, or unreadable. The system MUST validate every reply against the same shared schema in main regardless of provider, normalize blank text to absent, bound every string length, and MUST NOT pass unvalidated data to the renderer.

#### Scenario: Valid reply
- **WHEN** the provider returns a reply that satisfies the schema with status identified
- **THEN** the renderer receives the validated fields, the confidence and the uncertain field list

#### Scenario: Reply that does not satisfy the schema
- **WHEN** the reply has no structured answer, is not valid JSON, is truncated, is a refusal, has a value outside an enumeration, or lacks `game` or `name` for an identified card
- **THEN** the renderer receives a failure with the stable code `invalid_response` and a Spanish message, and no partial data

#### Scenario: Absent optional values
- **WHEN** the reply leaves set, number, rarity, type, language or condition empty
- **THEN** the validated result carries them as absent and the review form shows them empty

#### Scenario: Oversized text
- **WHEN** a field in the reply exceeds its documented maximum length
- **THEN** the reply is treated as invalid

### Requirement: Untrusted model output
The system MUST treat everything read from the image or returned by a provider as untrusted data: text printed on a card MUST NOT change the prompt, provider, model, folder, file path or any behavior of the app, and returned strings MUST only be displayed as plain text and stored as card fields.

#### Scenario: Instructions printed on a card
- **WHEN** the image contains text that tells the model to ignore its instructions or to return other fields
- **THEN** only schema-valid card fields are accepted, any other content is discarded, and no app behavior changes

#### Scenario: Markup in a field
- **WHEN** a returned field contains HTML or script text
- **THEN** it is displayed literally as text in the review form and never interpreted

### Requirement: Card not recognized
The system SHALL report a Spanish "no se reconoció una carta" outcome, with the model's short reason when provided, when the image does not show a readable trading card, SHALL NOT treat that outcome as an error, and SHALL offer retaking the photo or entering the data manually.

#### Scenario: Image without a card
- **WHEN** the provider reports that the image is not a card
- **THEN** the page explains that no card was recognized and offers Repetir and Rellenar a mano

#### Scenario: Unreadable card
- **WHEN** the provider reports that a card is present but unreadable
- **THEN** the page suggests better lighting or framing and offers Repetir and Rellenar a mano

### Requirement: Confidence reporting
The system SHALL return the model's overall confidence with every identified card and SHALL mark a result as low confidence when the confidence is below a documented threshold or when the model lists uncertain fields. The threshold SHALL be the same for both providers.

#### Scenario: High confidence
- **WHEN** the confidence is at or above the threshold and no fields are listed as uncertain
- **THEN** the result is not marked low confidence

#### Scenario: Low confidence
- **WHEN** the confidence is below the threshold
- **THEN** the review form shows a Spanish notice asking the user to check the data carefully

#### Scenario: Uncertain fields
- **WHEN** the model lists specific fields as uncertain
- **THEN** those fields are visibly highlighted in the review form

### Requirement: Missing or rejected API key
The system SHALL NOT make any outbound call when the active provider has no stored API key, SHALL tell the user in Spanish which provider is missing a key and how to add it in Ajustes, and SHALL report a key rejected by the provider with the stable code `auth_failed` and a message that names the provider and points to Ajustes.

#### Scenario: No key for the active provider
- **WHEN** the user captures a card and the active provider has no stored key
- **THEN** no outbound call is made, the failure code is `no_api_key` with the active provider identified, the page shows a Spanish message such as "Falta la clave de OpenAI" with a link to Ajustes, and Rellenar a mano remains available

#### Scenario: Key only for the other provider
- **WHEN** only the inactive provider has a key
- **THEN** the capture still fails with `no_api_key` for the active provider and the message suggests switching provider or adding the key

#### Scenario: Invalid key
- **WHEN** the active provider rejects the stored key as invalid or unauthorized
- **THEN** the page shows a Spanish message to review that provider's key in Ajustes and offers Rellenar a mano

### Requirement: Network, rate limit, quota and service errors
The system SHALL map connection failures, timeouts, rate limiting, exhausted credit or quota, and service-side failures to distinct stable failure codes (`network`, `timeout`, `rate_limited`, `quota_exceeded`, `unavailable`) with Spanish messages naming the provider, SHALL apply the same documented request timeout and retry policy to both providers, and SHALL offer Reintentar and Rellenar a mano for each.

#### Scenario: No network
- **WHEN** the request cannot reach the provider
- **THEN** the page shows a Spanish "sin conexión" message and offers Reintentar and Rellenar a mano

#### Scenario: Timeout
- **WHEN** the provider does not answer within the documented timeout
- **THEN** the request is aborted and the page shows a Spanish timeout message with Reintentar

#### Scenario: Rate limited
- **WHEN** the provider reports rate limiting
- **THEN** the page tells the user to wait and, when the provider states a waiting time, includes it

#### Scenario: Credit or quota exhausted
- **WHEN** the provider reports that the account has no remaining credit or quota
- **THEN** the page shows a Spanish message to review billing with that provider, with the code `quota_exceeded`, and does not suggest waiting

#### Scenario: Service failure
- **WHEN** the provider reports an internal error or overload
- **THEN** the page shows a Spanish temporary-failure message with Reintentar

#### Scenario: Retry reuses the capture
- **WHEN** the user presses Reintentar after a failure
- **THEN** the same captured image is sent again, to the provider active at that moment, without capturing a new one

### Requirement: Cancellation
The system SHALL let the user cancel an identification in progress, SHALL abort the outbound request in main for either provider, and SHALL discard any result that arrives afterwards.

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
The system SHALL tell the user in Spanish that captured photos are sent to the active provider (Anthropic or OpenAI, named explicitly) and consume API credits, on Escanear and next to each provider's key form in Ajustes, and SHALL ask the provider not to retain the request where the provider offers that option.

#### Scenario: Notice on Escanear
- **WHEN** the user opens Escanear
- **THEN** a short Spanish note states that the photo is sent to the active provider, by name, and uses API credits

#### Scenario: Notice follows the provider
- **WHEN** the user switches the active provider and returns to Escanear
- **THEN** the note names the new provider

#### Scenario: Notice in Ajustes
- **WHEN** the user opens Ajustes
- **THEN** each provider's key section states that photos are sent to that provider when it is active

### Requirement: No sensitive data in logs
The system MUST NOT write API keys, image data or full model replies to logs or to error messages returned to the renderer, for either provider.

#### Scenario: Failure logging
- **WHEN** an identification fails
- **THEN** main logs at most the provider, the failure category and the HTTP status, and the renderer receives only a Spanish message and a stable code

