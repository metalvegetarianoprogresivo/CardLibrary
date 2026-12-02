## ADDED Requirements

### Requirement: Packaged builds preserve security posture
The system SHALL ship production packaged builds with the same renderer isolation and Content-Security-Policy guarantees required of every window: context isolation enabled, Node.js integration disabled, renderer sandbox enabled, and a strict CSP that forbids remote scripts, `eval`, and direct remote connections from the renderer. Packaging MUST NOT relax those settings.

#### Scenario: Packaged window web preferences
- **WHEN** any BrowserWindow is created inside a production packaged build
- **THEN** its web preferences have `contextIsolation: true`, `nodeIntegration: false` and `sandbox: true`

#### Scenario: Packaged CSP still blocks remote scripts
- **WHEN** the renderer of a production packaged build attempts to load a script from a remote origin
- **THEN** the request is blocked by the CSP

#### Scenario: Packaged CSP still blocks renderer network
- **WHEN** renderer code in a production packaged build calls `fetch` against an external URL
- **THEN** the request is blocked by the CSP `connect-src` directive
