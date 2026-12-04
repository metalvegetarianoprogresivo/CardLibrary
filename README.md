# Card Inventory

Aplicación de escritorio multiplataforma (macOS, Windows y Linux) para llevar el inventario de cartas de
Magic: The Gathering y Pokémon TCG. Incluye ventana segura, base de datos SQLite con búsqueda de texto
completo, carpetas, colección, ajustes con las claves de API cifradas, captura con cámara e **identificación de
cartas con visión** (Anthropic u OpenAI, a elección), **verificación contra Scryfall (Magic) y TCGdex
(Pokémon)** con precio de referencia, **Carpetas** (árbol jerárquico) con filtro y movimiento masivo en
**Colección**, y **respaldo** (exportación CSV/JSON, importación JSON nativa e importación CSV de
Moxfield/Archidekt). El empaquetado local sin firmar (dmg / NSIS / AppImage) ya está soportado; las builds
empaquetadas pueden buscar actualizaciones en **GitHub Releases**. La firma, la notarización y el CI con
secretos quedan aplazados.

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

| Comando                                        | Qué hace                                                                     |
| ---------------------------------------------- | ---------------------------------------------------------------------------- |
| `npm run dev`                                  | Arranca la app en modo desarrollo con recarga en caliente.                   |
| `npm run build`                                | Verifica tipos y compila main, preload y renderer a `out/`.                  |
| `npm run preview`                              | Ejecuta la app compilada (`out/`) sin empaquetar.                            |
| `npm run dist:mac` / `dist:win` / `dist:linux` | Compila y genera instaladores en `release/` (dmg, NSIS, AppImage).           |
| `npm run lint`                                 | ESLint (incluye la regla que impide importar Node/Electron en el renderer).  |
| `npm run typecheck`                            | `tsc --noEmit` de los proyectos node y web, ambos en modo `strict`.          |
| `npm test`                                     | Pruebas con Vitest (BD en memoria, sin Electron).                            |
| `npm run seed`                                 | Inserta carpetas y cartas de ejemplo en la base de datos de desarrollo.      |
| `npm run catalog:smoke`                        | Opcional: consultas reales a Scryfall y TCGdex para detectar cambios de API. |
| `npm run format` / `npm run format:check`      | Prettier.                                                                    |

## Empaquetado local (sin firmar)

Cada `dist:*` debe ejecutarse en su propio sistema operativo. Los artefactos salen en `release/`.

| Comando                                                | Host    | Artefacto           |
| ------------------------------------------------------ | ------- | ------------------- |
| `CSC_IDENTITY_AUTO_DISCOVERY=false npm run dist:mac`   | macOS   | DMG arm64 y x64     |
| `CSC_IDENTITY_AUTO_DISCOVERY=false npm run dist:win`   | Windows | instalador NSIS x64 |
| `CSC_IDENTITY_AUTO_DISCOVERY=false npm run dist:linux` | Linux   | AppImage x64        |

`CSC_IDENTITY_AUTO_DISCOVERY=false` evita que electron-builder busque certificados locales; es el camino
soportado hoy. **La firma de código (Apple/Windows), la notarización de macOS y cualquier secret de CI para
builds firmados están aplazados** hasta que existan certificados; no hace falta inventar ni guardar secretos
en el repo.

En macOS, Gatekeeper puede bloquear un DMG/app sin firmar (abrir con clic derecho › Abrir). En Windows,
SmartScreen puede avisar en un NSIS sin firmar. En Linux, el AppImage necesita un entorno que permita
ejecutarlo (a menudo FUSE/`libfuse`).

### Checklist manual (mantenimiento)

Sin certificados. En cada SO de destino, tras `dist:*`:

1. Abrir el artefacto (DMG/app, instalador NSIS o AppImage).
2. Confirmar que la app arranca y crea/abre la base en el directorio `userData` de Card Inventory.
3. Ir a **Escanear** y comprobar que la página carga (la cámara real puede seguir siendo manual).

### Actualizaciones (GitHub Releases)

Las builds empaquetadas usan **electron-updater** con el proveedor público de GitHub Releases de este
repositorio (`metalvegetarianoprogresivo/CardLibrary`). El proceso principal consulta el feed; el
renderer no descarga instaladores (CSP). En **Ajustes › Actualizaciones** puedes ver la versión, buscar
manualmente e instalar cuando la descarga termine. `npm run dev` / `preview` no consultan el feed de
producción.

En macOS, además del DMG se genera un **zip** (necesario para `latest-mac.yml` y la actualización). Tras
`dist:*`, en `release/` deberían aparecer también `latest.yml` / `latest-mac.yml` / `latest-linux.yml`
según la plataforma.

Para publicar una versión (sube artefactos + metadatos a Releases):

```bash
# En el SO correspondiente; token solo en el entorno, nunca en el repo.
export GH_TOKEN=…   # classic o fine-grained con permiso de contents/releases en este repo
CSC_IDENTITY_AUTO_DISCOVERY=false npm run dist:mac -- --publish always
# o dist:win / dist:linux
```

Sin `--publish`, `dist:*` sigue siendo solo local y **no exige** `GH_TOKEN`. Hoy las actualizaciones van
**sin firmar** (`updateManifest: false`; en Windows no se exige Authenticode). Confía solo en Releases
oficiales de este repo hasta que exista firma/notarización.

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

## Carpetas y movimiento masivo

La página **Carpetas** muestra el árbol de ubicaciones físicas (binder › página, caja › divisor, etc.).
Puedes crear carpetas raíz o subcarpetas, editar nombre y lugar, mover (cambiar padre) y eliminar solo
carpetas vacías. Cada nodo muestra cuántas cartas tiene directamente y cuántas subcarpetas.

En **Colección**:

- Filtra por carpeta (opción _Incluir subcarpetas_).
- **Ubicación** en cada fila edita carpeta y posición de una carta.
- En pantallas estrechas usa **Modo selección**; en pantallas anchas los checkboxes están visibles.
- **Mover…** envía hasta 500 cartas a una carpeta destino. Si dejas la posición compartida sin marcar,
  cada carta conserva la suya.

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

## Verificación de cartas

Tras identificar una carta de **Magic** o **Pokémon** (o al rellenarla a mano), el panel de verificación de
**Escanear** la compara con el catálogo oficial: Scryfall para Magic y TCGdex para Pokémon. No hace falta ninguna
clave. El resultado puede ser:

- **Verificada:** exactamente una impresión del catálogo coincide en edición, número y nombre.
- **Ambigua:** hay varias impresiones posibles, o una sola pero con diferencias; eliges una y ves la tabla de
  diferencias y la imagen oficial junto a tu foto.
- **No verificada:** no se encontró, el juego no tiene catálogo, la verificación está desactivada o el servicio
  falló (sin conexión, tiempo agotado, límite de uso, caído o respuesta ilegible). Siempre se explica en español.

Nada cambia hasta que pulsas **Aplicar**: solo se rellenan nombre, nombre en inglés, edición, código, número y
rareza, y se guardan el identificador del catálogo, la imagen oficial y el precio. Tus datos (cantidad,
condición, carpeta, posición, notas, idioma, acabado y foto) no se tocan. **Ignorar** descarta el candidato.
Guardar nunca espera a la verificación: si sigue en curso se cancela. En **Colección**, **Verificar** vuelve a
consultar una carta guardada (por su identificador si lo tiene) y **Aplicar a la carta** actualiza sus datos y su
precio; si el catálogo no devuelve precio, se conserva el anterior.

**Precio de referencia.** Es una referencia, no una valoración, y no se convierte entre monedas: la moneda (USD o
EUR) se elige en **Ajustes › Verificación de cartas**. El precio depende del acabado de la carta:

| Juego   | USD                                                                        | EUR                                                              |
| ------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Magic   | `usd` (Normal), `usd_foil` (Foil), `usd_etched` (Otro)                     | `eur`, `eur_foil`, `eur_etched`                                  |
| Pokémon | TCGplayer `marketPrice`: normal, holofoil o reverse-holofoil según acabado | Cardmarket `trend` (Normal) o `trend-holo` (Holo y Reverse holo) |

En Pokémon, Foil se trata como Holo. Si la impresión no existe en ese acabado se indica ("acabado no ofrecido")
y si el catálogo no trae precio se muestra "sin precio"; nunca se usa el precio de otra moneda. Cada precio
muestra su fuente, moneda y antigüedad.

**Fuentes y condiciones de uso.**

- [Scryfall](https://scryfall.com/docs/api) exige un `User-Agent` descriptivo y `Accept` en cada solicitud, pide
  no superar unas 10 solicitudes por segundo y responde `429` si se abusa. La app envía
  `CardInventory/<versión> (+personal inventory app)`, usa una cola por servicio con 500 ms entre búsquedas y
  100 ms entre el resto, y tras un `429` pausa el servicio el tiempo de `Retry-After` (30 s por defecto).
- [TCGdex](https://tcgdex.dev/) es una API abierta y gratuita sin clave; se usa con la misma cola y cortesía.
- Las respuestas se guardan en SQLite (`catalog_cache`): cartas 24 h, ediciones 7 días y "no encontrado" 1 h;
  las entradas de más de 30 días se eliminan al arrancar. Los errores y los `429` nunca se guardan.

**Por qué TCGdex y no la Pokémon TCG API.** La Pokémon TCG API está obsoleta y dejará de funcionar el
2027-03-01, así que no tiene sentido construir sobre ella. TCGdex no necesita clave, ofrece búsqueda por nombre y
número con ediciones y trae precios de TCGplayer y Cardmarket.

**Privacidad.** Solo se envían a Scryfall o TCGdex el nombre, la edición, el número y el idioma de la carta;
nunca la foto ni datos de tu inventario. Todas las consultas salen del proceso principal; el renderer no tiene
red (CSP `connect-src 'self'`) y solo muestra imágenes oficiales descargadas por el proceso principal (solo
HTTPS, solo `cards.scryfall.io` y `assets.tcgdex.net`, 2 MB como máximo, sin guardarlas en disco). Los registros
no contienen respuestas ni datos de tus cartas.

### Probar sin red: servidor falso del catálogo

`scripts/fake-catalog-server.mjs` imita Scryfall y TCGdex con imágenes de prueba y no usa la red. En desarrollo
la app respeta `SCRYFALL_BASE_URL` (sin barra final) y `TCGDEX_BASE_URL` (con `/v2`); empaquetada las ignora y
usa siempre las direcciones oficiales. Se puede combinar con el servidor falso de visión:

```bash
FAKE_VISION_PORT=8787 node scripts/fake-vision-server.mjs &
FAKE_CATALOG_PORT=8788 node scripts/fake-catalog-server.mjs &
ANTHROPIC_BASE_URL=http://127.0.0.1:8787 OPENAI_BASE_URL=http://127.0.0.1:8787/v1 \
  SCRYFALL_BASE_URL=http://127.0.0.1:8788 TCGDEX_BASE_URL=http://127.0.0.1:8788/v2 \
  CARD_INVENTORY_DATA_DIR=/tmp/ci-fake npm run dev -- -- --use-fake-device-for-media-stream \
  --use-fake-ui-for-media-stream --remote-debugging-port=9333
```

El escenario se elige con `FAKE_CATALOG_SCENARIO` o en caliente con
`curl -XPOST localhost:8788/__scenario -d '{"scenario":"429"}'`: `verified`, `ambiguous`, `not-found`,
`foil-only`, `no-price`, `429` (con `Retry-After: 30`), `503`, `slow` (`FAKE_CATALOG_DELAY_MS`, 15 s por defecto) y
`html`. `GET /__requests` muestra hora, ruta, `User-Agent` y `Accept` de cada solicitud recibida. El servidor
vive en `scripts/` y **no** se incluye en el paquete instalable.

### Comprobar las APIs reales

`npm run catalog:smoke` hace unas pocas consultas reales (Magic exacta y por nombre, Pokémon y una carta
inexistente) con las mismas cabeceras, espaciado y validación de la app, en una base de datos en memoria. Termina
con código 1 y lista las diferencias si alguna API dejó de responder como esperan los adaptadores. No forma parte
de `npm test` y necesita internet.

## Respaldo

En **Respaldo** puedes:

- **Exportar CSV** — una fila por carta (con ruta de carpeta `Padre/Hija`). Pensado para hojas de cálculo; no se
  usa para restaurar.
- **Exportar JSON** — respaldo nativo (`format: card-inventory-backup`, `version: 1`) con carpetas y cartas. El
  diálogo sugiere un nombre como `card-inventory-YYYYMMDD.json`.
- **Importar JSON** — solo el formato nativo de esta app. Modo **Combinar** (por defecto): crea carpetas que
  falten y suma cantidades en cartas idénticas. Modo **Reemplazar**: pide confirmación, borra carpetas y cartas
  actuales e importa el archivo en una sola transacción.
- **Importar CSV (Moxfield / Archidekt)** — exportaciones de colección Magic en CSV. El origen se detecta por la
  cabecera. Las cartas entran como `mtg`, sin fotos locales; las proxies de Moxfield se omiten. No se crean
  carpetas desde Tags (quedan en notas si vienen). Misma lógica Combinar/Reemplazar que el JSON nativo.

### Cómo exportar desde Moxfield / Archidekt

- **Moxfield:** Collection → Export CSV. Cabecera típica: `Count`, `Tradelist Count`, `Name`, `Edition`,
  `Condition`, `Language`, `Foil`, `Tags`, `Collector Number`, `Alter`, `Proxy`, `Purchase Price`.
- **Archidekt:** Collection → Export (elige columnas). Incluye al menos Quantity, Name, Edition Code, Collector
  Number y Finish; Scryfall ID ayuda a guardar `external_id`. Cabecera típica completa: `Quantity`, `Name`,
  `Finish`, `Condition`, `Language`, `Purchase Price`, `Tags`, `Edition Name`, `Edition Code`, `Scryfall ID`,
  `Collector Number`, …
- **Archidex:** no hay un export TCG público con ese nombre (la app Archidex de tiendas es de arquitectura). En
  este proyecto el pedido «Archidex» se interpreta como **Archidekt**.

No se incluyen fotos locales (`userData/images`), claves de API, `settings.json` ni la caché de catálogo. Los
diálogos de archivo y toda la lectura/escritura ocurren en el proceso principal.

## Estructura

```
src/main       proceso principal: ventana, seguridad, SQLite, IPC, ajustes, identificación, verificación y respaldo
src/preload    puente tipado: expone solo window.api mediante contextBridge
src/renderer   interfaz React (CSS Modules); sin acceso a Node ni a Electron
src/shared     contrato IPC (canales, schemas zod, Result<T>) compartido por los tres
scripts        seed, servidores falsos de visión y catálogo, prueba de humo del catálogo y utilidades (fuera del paquete)
openspec       especificaciones y cambios
```

Seguridad: `contextIsolation`, `sandbox`, sin `nodeIntegration`, navegación y `window.open` bloqueados,
CSP estricta (cabecera en el protocolo `app://renderer` en producción, `<meta>` relajada solo en desarrollo) y
validación con zod de todo payload IPC en el proceso principal.
