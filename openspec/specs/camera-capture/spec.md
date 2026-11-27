# camera-capture Specification

## Purpose
Defines the Escanear page camera experience: live preview, selecting among all available cameras, handling operating-system camera permissions, and capturing a full-resolution still image.
## Requirements
### Requirement: Live camera preview
The system SHALL display a live video preview from the selected camera on the Escanear page once camera access has been granted, and SHALL stop all camera tracks when leaving the page or closing the window.

#### Scenario: Preview starts
- **WHEN** the user opens Escanear and camera access is granted
- **THEN** a live preview from the selected camera is displayed

#### Scenario: Leaving the page
- **WHEN** the user navigates to another page
- **THEN** the camera stream is stopped and the camera indicator turns off

### Requirement: Camera selector
The system SHALL list every available video input (built-in, USB and document cameras) with human-readable labels in a selector, and SHALL switch the preview to the camera the user picks.

#### Scenario: Several cameras
- **WHEN** more than one video input is available
- **THEN** all of them appear in the selector and choosing one restarts the preview on it

#### Scenario: Unlabeled devices
- **WHEN** a device has no label
- **THEN** a numbered Spanish fallback name such as "Cámara 2" is shown

### Requirement: Remember last camera
The system SHALL remember the last camera chosen and select it on the next visit when it is still available, otherwise fall back to the default camera.

#### Scenario: Restore selection
- **WHEN** the user reopens Escanear and the previously chosen camera is connected
- **THEN** that camera is preselected

#### Scenario: Camera missing
- **WHEN** the remembered camera is not connected
- **THEN** the default camera is used and the selector reflects it

### Requirement: Device change handling
The system SHALL refresh the camera list when cameras are connected or disconnected, and SHALL recover gracefully if the active camera disappears.

#### Scenario: Camera plugged in
- **WHEN** a USB camera is connected while Escanear is open
- **THEN** it appears in the selector without restarting the app

#### Scenario: Active camera unplugged
- **WHEN** the camera in use is disconnected
- **THEN** the preview stops, a Spanish message is shown, and the user can pick another camera

### Requirement: Camera permission handling
The system SHALL allow only video media capture from the app's own origin. On macOS, the system SHALL request camera access from the operating system before opening the camera, and if access is denied SHALL show Spanish instructions for enabling it in Configuración del Sistema.

#### Scenario: macOS first use
- **WHEN** the user opens Escanear on macOS and access has not been decided
- **THEN** the operating-system camera prompt is requested before any camera stream is opened

#### Scenario: macOS denied
- **WHEN** camera access is denied at the operating-system level
- **THEN** no preview is shown and the page explains how to enable the camera in Configuración del Sistema > Privacidad y seguridad > Cámara

#### Scenario: Windows or Linux blocked
- **WHEN** the operating system or privacy settings block camera access on Windows or Linux
- **THEN** the page shows a Spanish error naming the cause and the setting to review (Windows: Configuración > Privacidad > Cámara)

#### Scenario: No camera available
- **WHEN** no video input exists
- **THEN** the page shows a Spanish "no se encontró ninguna cámara" message and the Capturar button is disabled

### Requirement: macOS packaging declarations for camera
The system SHALL declare the macOS camera usage description and, for hardened-runtime builds, the camera entitlement, so the OS permission prompt works in packaged builds.

#### Scenario: Packaged macOS app
- **WHEN** the macOS build is produced
- **THEN** its Info.plist contains a Spanish camera usage description and its entitlements include camera access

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

