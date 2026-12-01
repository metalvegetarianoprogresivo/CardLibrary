# Spec Delta

## MODIFIED Requirements

### Requirement: Typed preload API
The system SHALL expose a single typed `window.api` object through `contextBridge`, containing only named, purpose-specific functions grouped by domain, including a `backup` group for export and import. The raw `ipcRenderer` object MUST NOT be exposed to the renderer.

#### Scenario: API surface
- **WHEN** the renderer inspects `window.api`
- **THEN** it finds typed domain groups (such as folders, cards, settings, backup) and no `ipcRenderer`, `send` or `on` generic accessors

#### Scenario: Type checking
- **WHEN** renderer code calls a `window.api` function with arguments of the wrong type
- **THEN** the TypeScript compilation fails

#### Scenario: Backup group
- **WHEN** the renderer inspects `window.api.backup`
- **THEN** it finds only the named export and import operations defined for Respaldo, with no generic filesystem helpers
