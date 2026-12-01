# Verification

Automated (2026-12-01):

- `npm test` — 698 passed
- `npm run typecheck` — pass
- `npm run lint` — pass

Manual leftovers (desktop / Electron dialogs):

- Confirm native save/open dialogs on macOS, Windows and Linux from Respaldo
- Confirm replace confirmation copy and cancelled-dialog messaging in the running app
- Spot-check a round-trip export → import on a seeded inventory
