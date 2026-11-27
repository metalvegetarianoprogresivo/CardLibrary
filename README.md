# Card Inventory

Aplicación de escritorio multiplataforma (macOS, Windows y Linux) para llevar el inventario de cartas de
Magic: The Gathering y Pokémon TCG. Incluye ventana segura, base de datos SQLite con búsqueda de texto
completo, carpetas, colección, ajustes con las claves de API cifradas, captura con cámara e **identificación de
cartas con visión** (Anthropic u OpenAI, a elección). La verificación contra Scryfall / Pokémon TCG, la interfaz
de carpetas, el respaldo y la firma llegan en cambios posteriores.

Stack: Electron 45, electron-vite, React 19, TypeScript estricto, better-sqlite3 (FTS5), zod, Vitest.

## Requisitos

- Node.js **22.12 o superior** (hay un `.nvmrc`; con nvm: `nvm use`).
- npm 10 o superior.
- Un entorno de escritorio. La cámara necesita permisos del sistema (ver abajo).

```bash
nvm install && nvm use   # lee .nvmrc (Node 22)
nvm alias default 22     # opcional: Node 22 en las terminales nuevas
npm install
```

Con un Node más antiguo, `npm install` falla por `engine-strict` (`.npmrc`) y `dev`, `preview`, `test` y `seed`
se detienen con un mensaje que indica cómo cambiar de versión. Antes, ese caso terminaba en
`Segmentation fault`: los binarios de `better-sqlite3` usan N-API 10, que solo existe a partir de Node 22.

Electron 45 descarga su binario la primera vez que se necesita; `npm run dev` y `npm run preview` lo hacen
automáticamente (`scripts/ensure-electron.mjs`), así que el primer arranque tarda un poco más.

`better-sqlite3` publica binarios precompilados N-API, así que el mismo binario funciona en Electron y en Node
(pruebas) sin recompilar. Un script de verificación (`scripts/ensure-native.mjs`) se ejecuta antes de `dev` y
`test`; solo intenta recompilar desde código fuente si el binario falta o no incluye FTS5.

## Comandos

| Comando                                        | Qué hace                                                                    |
| ---------------------------------------------- | --------------------------------------------------------------------------- |
| `npm run dev`                                  | Arranca la app en modo desarrollo con recarga en caliente.                  |
| `npm run build`                                | Verifica tipos y compila main, preload y renderer a `out/`.                 |
| `npm run preview`                              | Ejecuta la app compilada (`out/`) sin empaquetar.                           |
| `npm run dist:mac` / `dist:win` / `dist:linux` | Compila y genera instaladores en `release/` (dmg, NSIS, AppImage).          |
| `npm run lint`                                 | ESLint (incluye la regla que impide importar Node/Electron en el renderer). |
| `npm run typecheck`                            | `tsc --noEmit` de los proyectos node y web, ambos en modo `strict`.         |
| `npm test`                                     | Pruebas con Vitest (BD en memoria, sin Electron).                           |
| `npm run seed`                                 | Inserta carpetas y cartas de ejemplo en la base de datos de desarrollo.     |
| `npm run format` / `npm run format:check`      | Prettier.                                                                   |

Los instaladores sin firmar se generan con `CSC_IDENTITY_AUTO_DISCOVERY=false npm run dist:mac`. La firma y la
notarización quedan para el cambio `packaging-and-signing`. Cada `dist:*` debe ejecutarse en su propio sistema
operativo (el AppImage, en Linux).

## Datos de ejemplo (seed)

```bash
npm run seed            # 7 carpetas y 11 cartas (MTG, Pokémon y otros, con nombres acentuados)
npm run seed -- --force # borra carpetas y cartas existentes y vuelve a insertar
npm run dev
```

El seed escribe en la misma base de datos que usa la app en desarrollo, así que al abrir **Colección** verás
las cartas; prueba buscar `char` o `pokemon`. Se niega a ejecutarse si ya hay cartas (salvo `--force`) para no
pisar datos reales. El script vive en `scripts/` y **no** se incluye en el paquete instalable.

Para trabajar con una base de datos aparte, define `CARD_INVENTORY_DATA_DIR`; tanto la app como el seed la
respetan:

```bash
CARD_INVENTORY_DATA_DIR=/tmp/ci-dev npm run seed
CARD_INVENTORY_DATA_DIR=/tmp/ci-dev npm run dev
```

## Dónde se guardan los datos

La app usa el directorio `userData` de Electron (carpeta `Card Inventory`). Ahí viven:

- `card-inventory.db` — base de datos SQLite (más `-wal` y `-shm` mientras está abierta).
- `images/` — imágenes de cartas, referenciadas desde la base de datos por ruta relativa.
- `settings.json` — ajustes; la clave de API de cada proveedor se guarda **cifrada** con `safeStorage`.

| Sistema | Ruta                                            |
| ------- | ----------------------------------------------- |
| macOS   | `~/Library/Application Support/Card Inventory/` |
| Windows | `%APPDATA%\Card Inventory\`                     |
| Linux   | `~/.config/Card Inventory/`                     |

`CARD_INVENTORY_DATA_DIR` reemplaza esta ruta. En Linux, si no hay un llavero disponible (`basic_text`), la app
se niega a guardar la clave de API en lugar de dejarla en texto plano.

## Cámara

La página **Escanear** usa `getUserMedia` con la mayor resolución que ofrezca la cámara y captura a JPEG. Solo
se concede el permiso `media` de vídeo desde el origen de la propia app.

- **macOS:** la primera vez el sistema pregunta por el acceso. Si lo negaste, ve a _Ajustes del Sistema ›
  Privacidad y seguridad › Cámara_ y activa Card Inventory (en desarrollo aparece como **Electron**; tras
  cambiarlo, reinicia la app). El empaquetado declara `NSCameraUsageDescription` y el entitlement
  `com.apple.security.device.camera`.
- **Windows:** _Configuración › Privacidad y seguridad › Cámara_: activa el acceso para aplicaciones de
  escritorio.
- **Linux:** comprueba que tu usuario puede leer `/dev/video*` (normalmente el grupo `video`) y que ninguna otra
  aplicación está usando la cámara.

## Identificación de cartas

En **Escanear**, al pulsar **Capturar** la foto se envía al proveedor activo, que propone los datos de la carta.
Tú los revisas y corriges en un formulario, eliges carpeta y posición y guardas (**Guardar** o **Guardar y
escanear otra**, que conserva carpeta y posición y no reinicia la cámara). Si la carta ya existe con los mismos
datos, carpeta y posición, se suma la cantidad en lugar de duplicarla. Si algo falla (sin clave, clave rechazada,
modelo inexistente, límite de uso, sin crédito, red, tiempo agotado, respuesta no válida, no es una carta) la
pantalla lo explica en español y siempre puedes **Reintentar** con la misma captura o **Rellenar a mano**.

| Proveedor | API usada                   | Modelo predeterminado | Dónde se cambia |
| --------- | --------------------------- | --------------------- | --------------- |
| Anthropic | Messages (`/v1/messages`)   | `claude-sonnet-5-5`   | Ajustes         |
| OpenAI    | Responses (`/v1/responses`) | `gpt-6.1-terra`       | Ajustes         |

Para usarlo hace falta **tu propia clave de API**: ve a **Ajustes**, elige el proveedor, pega la clave y pulsa
**Probar conexión**. La clave se cifra con `safeStorage`, solo la lee el proceso principal y nunca se muestra de
nuevo. Todas las llamadas salen del proceso principal; el renderer no tiene acceso a la red (CSP `connect-src
'self'`).

**Privacidad y costo.** Cada captura envía la foto de la carta (reducida a 1568 px como máximo) al proveedor
activo y consume créditos de tu cuenta de API. Con OpenAI se solicita `store: false`, de modo que la solicitud no
se conserva. Nada más sale de tu equipo. Cada identificación tiene un límite de 60 s y puedes cancelarla.

**Confianza.** La confianza que reporta el modelo no es una probabilidad calibrada: por debajo de 0.7 (o si el
modelo marca campos dudosos) el formulario avisa y resalta esos campos. Revisa siempre contra la carta física.

### Probar sin una clave real

El servidor falso `scripts/fake-vision-server.mjs` imita ambas APIs y no usa la red. En desarrollo, la app
respeta `ANTHROPIC_BASE_URL` (sin `/v1`) y `OPENAI_BASE_URL` (con `/v1`); empaquetada, siempre usa las URL
oficiales.

```bash
FAKE_VISION_PORT=8787 node scripts/fake-vision-server.mjs
ANTHROPIC_BASE_URL=http://127.0.0.1:8787 OPENAI_BASE_URL=http://127.0.0.1:8787/v1 \
  CARD_INVENTORY_DATA_DIR=/tmp/ci-fake npm run dev -- -- --use-fake-device-for-media-stream \
  --use-fake-ui-for-media-stream --remote-debugging-port=9333
```

En Ajustes guarda cualquier texto como clave. El escenario cambia en caliente con
`curl -XPOST localhost:8787/__scenario -d '{"scenario":"429"}'` (`identified`, `pokemon`, `low-confidence`,
`not-a-card`, `unreadable`, `markup`, `401`, `404`, `429`, `quota`, `5xx`, `malformed`, `refusal`,
`invalid-field`, `slow`) y `GET /__requests` muestra qué recibió (modelo, tamaño de la imagen; nunca las claves).
`scripts/cdp-eval.mjs` ejecuta JavaScript en la ventana abierta con `--remote-debugging-port` (por ejemplo
`node scripts/cdp-eval.mjs "await q.click('Escanear')"`) para recorrer el flujo sin una herramienta externa.

## Estructura

```
src/main       proceso principal: ventana, seguridad, SQLite, IPC, ajustes, identificación (proveedores)
src/preload    puente tipado: expone solo window.api mediante contextBridge
src/renderer   interfaz React (CSS Modules); sin acceso a Node ni a Electron
src/shared     contrato IPC (canales, schemas zod, Result<T>) compartido por los tres
scripts        seed, servidor falso de visión y utilidades de desarrollo (fuera del paquete)
openspec       especificaciones y cambios
```

Seguridad: `contextIsolation`, `sandbox`, sin `nodeIntegration`, navegación y `window.open` bloqueados,
CSP estricta (cabecera en el protocolo `app://renderer` en producción, `<meta>` relajada solo en desarrollo) y
validación con zod de todo payload IPC en el proceso principal.
