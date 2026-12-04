# app-shell Specification

## Purpose
Defines the desktop application shell: how windows are created and locked down, how the renderer communicates with the privileged main process, and how the app navigates and themes itself.
## Requirements
### Requirement: Main window creation
The system SHALL open a single main window on startup, show the Spanish-language navigation (Colección, Escanear, Carpetas, Respaldo, Ajustes), and quit on all platforms when the last window closes, except on macOS where the app stays active until explicitly quit.

#### Scenario: App starts
- **WHEN** the user launches the app
- **THEN** one main window is shown with the Colección page selected and the five navigation entries visible

#### Scenario: Window closed on Windows or Linux
- **WHEN** the last window is closed on Windows or Linux
- **THEN** the application process exits

#### Scenario: Window closed on macOS
- **WHEN** the last window is closed on macOS
- **THEN** the application stays running and a new window opens when the dock icon is activated

### Requirement: Renderer isolation
The system SHALL create every window with context isolation enabled, Node.js integration disabled and the renderer sandbox enabled. The renderer MUST NOT have access to Node.js or Electron APIs other than those exposed by the preload script.

#### Scenario: Window web preferences
- **WHEN** any BrowserWindow is created
- **THEN** its web preferences have `contextIsolation: true`, `nodeIntegration: false` and `sandbox: true`

#### Scenario: Renderer probes for Node
- **WHEN** renderer code evaluates `typeof require` or `typeof process`
- **THEN** both are `undefined`

### Requirement: Content Security Policy
The system SHALL apply a strict Content-Security-Policy to the renderer that forbids inline and remote scripts, `eval`, and remote connections, and allows only app-local resources and the `blob:`/`data:` image sources needed to display captured and stored images.

#### Scenario: Remote script blocked
- **WHEN** the renderer attempts to load a script from a remote origin
- **THEN** the request is blocked by the CSP

#### Scenario: Renderer cannot reach the network directly
- **WHEN** renderer code calls `fetch` against an external URL
- **THEN** the request is blocked by the CSP `connect-src` directive

### Requirement: Navigation lockdown
The system SHALL deny in-window navigation away from the app origin and deny creation of new windows from renderer content.

#### Scenario: Navigation to external URL
- **WHEN** content in the renderer triggers navigation to an external URL
- **THEN** the navigation is prevented and the app page remains displayed

#### Scenario: window.open
- **WHEN** content in the renderer calls `window.open`
- **THEN** no new window is created

### Requirement: Typed preload API
The system SHALL expose a single typed `window.api` object through `contextBridge`, containing only named, purpose-specific functions grouped by domain, including a `backup` group for export and import and an `updates` group for checking update status, requesting a check, and installing a downloaded update. The raw `ipcRenderer` object MUST NOT be exposed to the renderer.

#### Scenario: API surface
- **WHEN** the renderer inspects `window.api`
- **THEN** it finds typed domain groups (such as folders, cards, settings, backup, updates) and no `ipcRenderer`, `send` or `on` generic accessors

#### Scenario: Type checking
- **WHEN** renderer code calls a `window.api` function with arguments of the wrong type
- **THEN** the TypeScript compilation fails

#### Scenario: Backup group
- **WHEN** the renderer inspects `window.api.backup`
- **THEN** it finds only the named export and import operations defined for Respaldo, with no generic filesystem helpers

#### Scenario: Updates group
- **WHEN** the renderer inspects `window.api.updates`
- **THEN** it finds only the named status, check and install operations for auto-update, with no generic network or filesystem helpers

### Requirement: Named IPC channels with validated payloads
The system SHALL use named IPC channels defined once in shared code, and the main process MUST validate every incoming payload against a shared schema before acting on it. Invalid payloads MUST be rejected without side effects.

#### Scenario: Valid payload
- **WHEN** the renderer invokes `cards:create` with a payload that satisfies the shared schema
- **THEN** the handler runs and returns a success result

#### Scenario: Invalid payload
- **WHEN** the renderer invokes any channel with a payload that fails schema validation
- **THEN** main returns a validation error result, performs no database or file change, and does not crash

#### Scenario: Unknown channel
- **WHEN** a message arrives on a channel name that has no registered handler
- **THEN** it is ignored and no handler executes

### Requirement: Typed IPC results
The system SHALL return IPC outcomes as a typed result object (success with data, or failure with a stable error code and message) and MUST NOT leak stack traces or file-system paths outside `userData` to the renderer.

#### Scenario: Handler failure
- **WHEN** an IPC handler throws an unexpected error
- **THEN** the renderer receives a failure result with a generic error code and message, and the full error is logged only in main

### Requirement: Permission deny by default
The system SHALL deny every renderer permission request and permission check except video media capture requested by the app's own origin.

#### Scenario: Unrelated permission requested
- **WHEN** the renderer requests a permission such as notifications, geolocation or microphone
- **THEN** the request is denied

#### Scenario: Camera from app origin
- **WHEN** the app origin requests video media access
- **THEN** the request is granted

#### Scenario: Camera from other origin
- **WHEN** content from any other origin requests media access
- **THEN** the request is denied

### Requirement: Theme follows the system
The system SHALL render the UI in the light or dark theme that matches the operating system preference and update live when that preference changes.

#### Scenario: System switches to dark mode
- **WHEN** the operating system color scheme changes from light to dark while the app is open
- **THEN** the UI switches to the dark theme without restart

### Requirement: Spanish user interface
The system SHALL present all user-visible text in Spanish.

#### Scenario: Navigation labels
- **WHEN** the app is displayed
- **THEN** page names, buttons, errors and hints appear in Spanish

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

