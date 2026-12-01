# card-verification Specification

## Purpose
TBD - created by archiving change card-verification. Update Purpose after archive.
## Requirements
### Requirement: Verification runs only in the main process
The system SHALL perform every call to a catalog service (Scryfall for Magic, TCGdex for Pokémon) and every download of an official image from the main process. A verification request from the renderer MUST carry only a request identifier and card text fields (game, name, English name, set name, set code, number, language, finish), or a saved card's identifier; the service, address, headers and price rules MUST be determined in main, and the renderer's content security policy MUST NOT change.

#### Scenario: Renderer cannot choose the service or address
- **WHEN** the renderer sends a verification request with extra fields such as a URL, host, provider or header
- **THEN** the request is rejected as invalid and no outbound call is made

#### Scenario: No renderer network access
- **WHEN** a card is verified and its official image is previewed
- **THEN** the renderer itself makes no network request and its content security policy is unchanged

#### Scenario: No credentials involved
- **WHEN** a verification is performed
- **THEN** no API key, token or account is required, and none is read from the settings or the process environment

### Requirement: Game selects the catalog
The system SHALL verify Magic cards against Scryfall and Pokémon cards against TCGdex, and SHALL report a game without a catalog as unverified with an explanatory reason, without any outbound call.

#### Scenario: Magic card
- **WHEN** a card whose game is Magic is verified
- **THEN** only Scryfall is queried

#### Scenario: Pokémon card
- **WHEN** a card whose game is Pokémon is verified
- **THEN** only TCGdex is queried

#### Scenario: Game without a catalog
- **WHEN** a card whose game has no catalog is verified
- **THEN** the result is unverified with the reason "unsupported game" and no request is made

#### Scenario: Verification disabled
- **WHEN** verification is disabled in Ajustes and a verification is requested
- **THEN** the result is unverified with the reason "disabled" and no request is made

### Requirement: Input normalization
The system SHALL normalize the identified data before matching: set codes are compared ignoring case; numbers are compared ignoring leading zeros, surrounding whitespace and a trailing "/total" (so `058`, `58` and `58/198` are the same number, while letters and symbols in a number are kept); names are compared ignoring case, accents, punctuation and repeated whitespace. A language the catalog does not offer SHALL fall back to English.

#### Scenario: Zero-padded number
- **WHEN** the identified number is `58` and the catalog stores `058`
- **THEN** the numbers are treated as equal

#### Scenario: Number with total
- **WHEN** the identified number is `136/189`
- **THEN** it is matched as `136`

#### Scenario: Accents and case
- **WHEN** the identified name is `pokemon center lady` and the catalog name is `Pokémon Center Lady`
- **THEN** the names are treated as equal

#### Scenario: Unsupported language
- **WHEN** the card language is one the catalog does not offer
- **THEN** the lookup uses English and the result states that English data was used

### Requirement: Magic matching strategy
The system SHALL match a Magic card in this order and stop at the first step that yields candidates: (1) the print identified by set code and number, in the card's language and then in English; (2) the card named by the English name, or the name when no English name is known, using the catalog's fuzzy name match restricted to the set when a set code is known; (3) all prints of the matched name, sorted newest first. When the card has no set code or number, step 1 is skipped.

#### Scenario: Exact print
- **WHEN** the identified set code and number match one print and its name is consistent with the identified name
- **THEN** that print is the only candidate

#### Scenario: Localized print missing
- **WHEN** the card language is not English and the catalog has no print of that set and number in that language
- **THEN** the English print of the same set and number is used and the result states that the language was not found

#### Scenario: Name only
- **WHEN** only a name is identified
- **THEN** the card is matched by name and all its prints are offered as candidates

#### Scenario: Misspelled name
- **WHEN** the identified name is a near miss of exactly one card name
- **THEN** that card's print is offered as a candidate whose name differs from the identified one

#### Scenario: Not found
- **WHEN** no step yields a candidate
- **THEN** the result is unverified with the reason "not found"

### Requirement: Pokémon matching strategy
The system SHALL match a Pokémon card by searching the catalog for cards whose name contains the identified name (in the card's language, then the English name in the English catalog) and whose number equals the identified number when one is known, and SHALL narrow the results by set code or set name when known, comparing against the set's identifier, its printed abbreviation, its online code and its name. A saved card with a catalog identifier SHALL be fetched directly by that identifier.

#### Scenario: Set code and number
- **WHEN** the identified set code is a set's printed abbreviation and the number matches one card of that set
- **THEN** that card is the only candidate

#### Scenario: Name and number across sets
- **WHEN** the set is unknown and the name and number match cards in several sets
- **THEN** each of those cards is a candidate and the result is ambiguous

#### Scenario: Set name only
- **WHEN** only the set name is known
- **THEN** cards are narrowed to the set whose name equals it after normalization

#### Scenario: Too many matches
- **WHEN** more than 8 cards match
- **THEN** at most 8 are returned as candidates, those matching the known set or number first, and the result is ambiguous

#### Scenario: Not found
- **WHEN** no card matches
- **THEN** the result is unverified with the reason "not found"

### Requirement: Verification states
The system SHALL classify every verification as `verified`, `ambiguous` or `unverified`. A result SHALL be `verified` only when exactly one candidate has a set and number consistent with the identified ones (each compared only when it was identified) and a name consistent with the identified name or English name. It SHALL be `ambiguous` when there are several candidates, or one candidate that differs from the identified set, number or name. It SHALL be `unverified` when there is no candidate, the game has no catalog, verification is disabled, or a service failure occurred, and an unverified result SHALL carry a stable reason code.

#### Scenario: Verified
- **WHEN** one print matches the identified set code, number and name
- **THEN** the result is verified and lists that print as the candidate

#### Scenario: Ambiguous by several prints
- **WHEN** the card exists in several sets and no set or number was identified
- **THEN** the result is ambiguous and lists the prints

#### Scenario: Ambiguous by difference
- **WHEN** a single candidate has the same name but a different number than the identified one
- **THEN** the result is ambiguous and the differing field is marked

#### Scenario: Unverified with a reason
- **WHEN** the catalog service is unreachable
- **THEN** the result is unverified with a stable reason code and a Spanish message

#### Scenario: Result carries its source
- **WHEN** any verification completes
- **THEN** the result names the catalog service that answered

### Requirement: Candidate data
The system SHALL return for each candidate: the namespaced catalog identifier, name, English name, set name, set code, number, rarity, language, the finishes the print exists in, the official image address, and the price information described below. At most 8 candidates SHALL be returned, ordered with the best match first.

#### Scenario: Candidate fields
- **WHEN** a verification returns candidates
- **THEN** each has an identifier prefixed with its source and language where the catalog's identifiers depend on it, a set, a number and an official image address

#### Scenario: Candidate limit
- **WHEN** the catalog has more than 8 matching prints
- **THEN** only the 8 best are returned

#### Scenario: Best first
- **WHEN** one candidate matches the identified set and number and others do not
- **THEN** it is listed first

### Requirement: Reference price by finish and currency
The system SHALL give each candidate one reference price chosen by the card's finish and the currency selected in Ajustes (USD or EUR). For Magic it SHALL use the catalog's price for the finish: normal, foil, or etched for finish Otro when the print has an etched finish. For Pokémon in USD it SHALL use the market price of the matching TCGplayer variant (normal, holofoil, reverse holofoil; Foil is treated as Holo); in EUR it SHALL use the Cardmarket trend, its holo variant for Holo and Reverse holo. A price SHALL be stored as a decimal number with the currency code and the time the source last updated it (the time of the lookup when the source gives none). A missing price SHALL be null with a reason. The system SHALL NOT convert between currencies or fall back to the other currency.

#### Scenario: Normal finish
- **WHEN** a Magic card with finish Normal is matched to a print that has a USD price
- **THEN** the reference price is that normal USD price with currency USD

#### Scenario: Foil finish
- **WHEN** a Magic card with finish Foil is matched
- **THEN** the foil price is used, not the normal one

#### Scenario: Finish not offered
- **WHEN** the card's finish does not exist for the matched print (for example Normal for a foil-only print)
- **THEN** the price is null, the candidate states which finishes exist, and the result flags the finish as a difference

#### Scenario: Price missing
- **WHEN** the source has no price for the finish and currency
- **THEN** the price is null with the reason "no price", and any previously saved price on the card is not erased

#### Scenario: Currency from settings
- **WHEN** the currency in Ajustes is EUR
- **THEN** prices are the EUR prices and `price_currency` is EUR, and no conversion is applied

#### Scenario: Update time
- **WHEN** a Pokémon price comes with the source's own update time
- **THEN** that time is stored as the price update time

#### Scenario: Prices are a reference
- **WHEN** a price is shown
- **THEN** the interface labels it as a reference price with its source, currency and age, and not as a valuation

### Requirement: Applying a candidate
The system SHALL let a chosen candidate set the card's set name, set code, number, rarity, English name, catalog identifier, official image address, and price fields, and SHALL set the name to the candidate's name in the card's language when it is available. It MUST NOT change the card's language, finish, condition, quantity, folder, position, notes or type. Applying SHALL replace stored price fields only with a non-null price.

#### Scenario: Fields applied
- **WHEN** the user applies a candidate
- **THEN** the review form (or the saved card) shows the candidate's set, number, rarity, English name and price

#### Scenario: User data untouched
- **WHEN** a candidate is applied
- **THEN** finish, condition, quantity, folder, position, notes and language keep their values

#### Scenario: Null price keeps the old one
- **WHEN** a candidate without a price is applied to a card that has a saved price
- **THEN** the saved price, currency and update time are unchanged

### Requirement: Official image preview
The system SHALL show the candidate's official image during review by having main download it and hand the bytes to the renderer as an in-memory image. Main SHALL only fetch HTTPS addresses on the official image hosts of the two catalogs, SHALL reject responses that are not images or exceed 2 MB, SHALL NOT write the image to disk, and SHALL apply a timeout. A failed preview SHALL NOT affect the verification result.

#### Scenario: Preview shown
- **WHEN** a candidate is selected in the review panel
- **THEN** its official image is displayed next to the captured photo

#### Scenario: Foreign host refused
- **WHEN** a preview is requested for an address outside the allowed image hosts or over plain HTTP
- **THEN** it is rejected and no request is made

#### Scenario: Not an image or too large
- **WHEN** the response is not an image or is larger than 2 MB
- **THEN** it is discarded and the panel shows the candidate without an image

#### Scenario: Nothing persisted
- **WHEN** a preview is shown and the app is inspected afterwards
- **THEN** no official image file exists in the application data directory

### Requirement: Polite use of catalog services
The system SHALL send a `User-Agent` identifying the application and its version and an `Accept` header on every catalog request; SHALL issue requests to each service one at a time through a single queue shared by all verifications; SHALL leave at least 100 ms between requests to a service and at least 500 ms between Scryfall requests to its search and name-lookup endpoints; SHALL NOT send requests in parallel to the same service; and SHALL request only the data it needs (single lookups rather than bulk downloads).

#### Scenario: Required headers
- **WHEN** any catalog request is sent
- **THEN** it carries a descriptive `User-Agent` and an `Accept` header

#### Scenario: Spacing between search requests
- **WHEN** two Scryfall name lookups are issued back to back
- **THEN** at least 500 ms pass between their starts

#### Scenario: Spacing between other requests
- **WHEN** two other catalog requests are issued back to back
- **THEN** at least 100 ms pass between their starts

#### Scenario: Shared queue
- **WHEN** two verifications run at the same time
- **THEN** their requests are interleaved in one queue and never overlap

### Requirement: Rate limiting and service errors
The system SHALL treat an HTTP 429 as a stop signal: it SHALL pause all requests to that service for the time given by `Retry-After` (30 seconds when absent), SHALL NOT retry the request automatically, and SHALL report a `rate_limited` result that states the wait. It SHALL retry a request once, after a short delay, only on connection failure or a 502, 503 or 504 response, and never on other 4xx responses. A 404 from a lookup by identifier or by set and number is a normal "not found" outcome. The system SHALL map no network, timeout, rate limit, service unavailable and unexpected-response failures to stable codes with Spanish messages naming the service, and MUST NOT include response bodies in them.

#### Scenario: 429 received
- **WHEN** a service answers 429
- **THEN** its queue pauses for the stated time, no automatic retry happens, and the result is unverified with `rate_limited` and the wait

#### Scenario: Requests during a pause
- **WHEN** a verification is requested while a service is paused
- **THEN** it fails immediately with `rate_limited` without sending a request

#### Scenario: Transient server error
- **WHEN** a service answers 503 once and then succeeds
- **THEN** the second attempt's data is used and no error is reported

#### Scenario: Persistent server error
- **WHEN** a service answers 503 twice
- **THEN** the result is unverified with `service_unavailable`

#### Scenario: No network
- **WHEN** the connection cannot be established
- **THEN** the result is unverified with `network` and a Spanish message, and saving is unaffected

#### Scenario: Unexpected response
- **WHEN** a service answers with a body that is not valid for its documented shape (including an HTML error page)
- **THEN** the result is unverified with `invalid_response` and no exception reaches the renderer

#### Scenario: Not found is not an error
- **WHEN** a lookup by set and number answers 404
- **THEN** the next matching step runs instead of reporting a failure

### Requirement: Timeouts
The system SHALL give each catalog request a timeout of 10 seconds and each verification an overall deadline of 30 seconds counted from when the queue starts working on it, SHALL end an overdue verification as unverified with `timeout`, and SHALL NOT keep waiting in the queue behind other requests beyond that deadline.

#### Scenario: Slow service
- **WHEN** a request takes longer than 10 seconds
- **THEN** it is aborted and the result is unverified with `timeout`

#### Scenario: Overall deadline
- **WHEN** the steps of one verification together exceed 30 seconds
- **THEN** the verification ends as unverified with `timeout`

### Requirement: Verification never blocks saving
The system SHALL treat verification as optional and non-blocking: a verification that is pending, failed, ambiguous, unverified or cancelled MUST NOT prevent saving the card or change what the user entered, and a verification outcome MUST NOT discard the user's edits.

#### Scenario: Service down at scan time
- **WHEN** the catalog is unreachable after identification
- **THEN** the review form works as before and the card can be saved, with no catalog data

#### Scenario: Pending verification
- **WHEN** the user presses Guardar while a verification is in progress
- **THEN** the verification is cancelled and the card is saved with the form's current values

#### Scenario: Late result after save
- **WHEN** a verification result arrives after the card was saved or the form was closed
- **THEN** it is ignored

### Requirement: Cancellation
The system SHALL cancel a verification by its request identifier, aborting its in-flight request and removing its queued requests, and SHALL ignore any result that arrives for a cancelled request. Cancelling an unknown or finished request SHALL be a no-op. A verification SHALL also be cancelled when the form that started it closes.

#### Scenario: User cancels
- **WHEN** the user presses Cancelar while verification is in progress
- **THEN** the network call is aborted, queued requests of that verification are dropped, and the panel returns to idle

#### Scenario: Other verifications unaffected
- **WHEN** one verification is cancelled while another is queued
- **THEN** the other verification still runs

#### Scenario: Unknown request
- **WHEN** a cancel arrives for an identifier that is unknown or finished
- **THEN** nothing happens

### Requirement: Response cache
The system SHALL cache successful catalog responses and 404 outcomes locally in main, keyed by service and request, and SHALL serve a cached response without a network request while it is fresh: 24 hours for card data, 7 days for Pokémon set details, and 1 hour for a 404. An explicit user-requested refresh of a saved card MAY bypass the cache only when the cached entry is older than 1 hour. The system MUST NOT cache errors, 429 responses or image bytes.

#### Scenario: Cache hit
- **WHEN** the same card is verified twice within 24 hours
- **THEN** the second verification makes no network request for data it already holds

#### Scenario: Expired entry
- **WHEN** a cached card entry is older than 24 hours
- **THEN** it is fetched again and replaced

#### Scenario: Refresh bypass
- **WHEN** the user refreshes a saved card whose cached entry is older than 1 hour
- **THEN** fresh data is fetched

#### Scenario: Refresh within the hour
- **WHEN** the user refreshes a saved card whose cached entry is less than 1 hour old
- **THEN** the cached data is used and the interface says the data is recent

#### Scenario: Errors not cached
- **WHEN** a request fails with a network error or a 429
- **THEN** nothing is stored for it

### Requirement: Re-verification of saved cards
The system SHALL let the user verify a saved card on demand and SHALL perform it in main from the stored card, so the renderer sends only the card identifier. A card that has a catalog identifier SHALL be fetched directly by it; otherwise the full matching strategy SHALL run. The outcome SHALL be shown for the user to apply or ignore, and nothing SHALL change on the card until the user applies it. The system SHALL NOT refresh all cards in one action.

#### Scenario: Refresh by identifier
- **WHEN** the user verifies a saved card that has a catalog identifier
- **THEN** the card is fetched directly by it and the new price is offered for applying

#### Scenario: Saved card without identifier
- **WHEN** the user verifies a saved card that has none
- **THEN** the matching strategy runs on its stored fields and the candidates are shown

#### Scenario: Nothing changes until applied
- **WHEN** a re-verification completes and the user dismisses it
- **THEN** the saved card is unchanged

#### Scenario: Card no longer in the catalog
- **WHEN** a saved identifier is no longer found
- **THEN** the result is unverified with "not found", and the saved data is kept

#### Scenario: Unknown card
- **WHEN** the card identifier does not exist
- **THEN** the request fails with a not-found result and no outbound call is made

### Requirement: Privacy of catalog lookups
The system SHALL send to the catalogs only the card text needed for the lookup (name, set, number, language) and SHALL NOT send photos, API keys, folder names, positions, notes, quantities or any inventory data. The interface SHALL tell the user in Spanish, on the review panel and in Ajustes, which services are queried and that card names and numbers are sent to them.

#### Scenario: Request contents
- **WHEN** a verification is sent
- **THEN** the requests contain no image, key, folder, position, note or quantity

#### Scenario: Disclosure
- **WHEN** the user opens Ajustes or sees the verification panel
- **THEN** a Spanish note names Scryfall and TCGdex and says that the card name and number are sent to them

### Requirement: No sensitive data in logs
The system MUST NOT write response bodies, card notes or image data to logs or to errors returned to the renderer. A failed verification MAY log at most the service, the failure category and the HTTP status.

#### Scenario: Failure logging
- **WHEN** a verification fails
- **THEN** main logs at most the service, the category and the status, and the renderer receives a Spanish message and a stable code

### Requirement: Development overrides are not honored when packaged
The system SHALL use the official catalog addresses in a packaged build, and SHALL honor address overrides from the environment only in development, so tests and local runs can target a fake server. When an override is active, the image host allowance SHALL extend only to that override's origin.

#### Scenario: Packaged build
- **WHEN** the application is packaged and an override variable is set
- **THEN** the official addresses are used

#### Scenario: Development override
- **WHEN** the application runs unpackaged with an override set
- **THEN** catalog requests and image previews go to the override's origin

#### Scenario: Tests make no real calls
- **WHEN** the automated test suite runs
- **THEN** no request is sent to any real catalog host

