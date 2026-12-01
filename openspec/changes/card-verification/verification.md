# Verificación de `card-verification`

Registro de lo que se comprobó y de lo que queda manual. Fecha de la corrida: 2026-12-01 (macOS, Node 22.21.1,
Electron 45 en modo desarrollo).

## Cómo se comprobó

| Nivel | Qué cubre | Cómo se ejecutó |
| ----- | --------- | --------------- |
| Pruebas unitarias | Contrato, HTTP (espaciado, 429, reintento, timeout, cancelación), caché, normalización, clasificación, precios, adaptadores con fixtures, imagen, ajustes, IPC, fusión de cartas, reducer y transformaciones del renderer | `npm test` |
| Servicio real contra el servidor falso | Adaptadores y orquestador con `fetch` real y las variables `SCRYFALL_BASE_URL` / `TCGDEX_BASE_URL` | `createCatalogService` contra `scripts/fake-catalog-server.mjs` (9 escenarios, todos como se esperaba) |
| App real con cámara falsa y catálogo falso | Flujo completo en Electron, recorrido con `scripts/cdp-eval.mjs` | `fake-vision-server` + `fake-catalog-server` + `npm run dev -- -- --use-fake-device-for-media-stream --remote-debugging-port=9333` (28 comprobaciones, 28 correctas) |
| Red real | Forma de las respuestas de Scryfall y TCGdex | `npm run catalog:smoke` (sin cambios de API) |

## Recorrido en la app real (servidor falso)

| Escenario del spec | Resultado | Observación |
| ------------------ | --------- | ----------- |
| Verificación automática tras identificar (Verified) | Correcto | Insignia "Carta verificada", fuente Scryfall, tabla de comparación, precio con moneda y antigüedad, aviso "no una valoración" |
| Cabeceras requeridas | Correcto | El servidor falso recibió `User-Agent: CardInventory/0.1.0 (+personal inventory app)` y `Accept: application/json` desde el proceso principal de Electron (decisión de la tarea 2.1: `fetch` global de Node) |
| Vista previa de la imagen oficial | Correcto | Imágenes en `blob:`; la CSP solo permite `img-src 'self' blob: data:` |
| Ambiguous por varias ediciones | Correcto | "Varias ediciones posibles: elige una", dos candidatos |
| Elegir otro candidato y aplicar | Correcto | Muestra las diferencias del candidato; los campos aplicados se marcan "Actualizado desde el catálogo" |
| Editar después de aplicar | Correcto | "Editaste la carta después de verificarla…" (resultado desactualizado) |
| Not found | Correcto | "No encontramos esta carta en Scryfall." (encontró un defecto: antes mostraba el texto genérico; corregido en `buildResult`, con prueba) |
| Servicio caído (503) | Correcto | Un reintento y luego "Scryfall no está disponible en este momento." |
| Respuesta HTML | Correcto | "Scryfall devolvió una respuesta que no se pudo leer." |
| 429 con `Retry-After` | Correcto | "Espera 30 s…" y "Puedes volver a intentarlo en 30 s."; una segunda verificación durante la pausa no llegó al servidor (1 solicitud antes y después) |
| Cancelar mientras verifica | Correcto | Vuelve al estado inicial sin error |
| Guardar durante la verificación | Correcto | Guarda al instante (≈1.5 s incluyendo esperas del guion), cancela la verificación y no guarda datos del catálogo |
| Aplicar y guardar con fusión | Correcto | La carta guardada sin datos del catálogo pasó a cantidad 2 con precio `USD 2.50`, sin duplicarse |
| Espaciado entre solicitudes de búsqueda | Correcto | `named` → `search` separadas por 501–503 ms (clase de 500 ms) |
| Colección: Verificar y precio guardado | Correcto | Diálogo con "Precio guardado: USD 2.50 · hace menos de 1 min" y el precio actual |
| Cambio de moneda | Correcto | Con EUR, la siguiente consulta muestra `EUR 1.80`; "Aplicar a la carta" actualiza el precio y cierra el diálogo con aviso |
| Modo desactivado | Correcto | El panel lo indica, no se hace ninguna solicitud al catálogo y "Verificar" en Colección queda deshabilitado con una pista |
| Pokémon por TCGdex | Correcto | Con código de edición y número se reduce a una impresión (verificada); solo por nombre es ambigua entre ediciones |
| Escaneo continuo | Correcto | Tras "Guardar y escanear otra" no queda el resultado anterior |
| Sin red desde la página (5.3) | Correcto | `fetch` desde el renderer a Scryfall, TCGdex y al servidor falso falla por la CSP; `window.api.catalog` expone `verify`, `verifySaved`, `cancel`, `previewImage` |

## Servicio contra el servidor falso (sin interfaz)

| Escenario | Resultado |
| --------- | --------- |
| verified (Magic, LEA 161) | `verified`, fuente `scryfall`, `User-Agent` correcto |
| ambiguous (solo nombre) | `ambiguous`, 2 candidatos |
| not-found | `unverified` / `not_found` |
| foil-only con acabado Foil | `verified`, precio `usd_foil` |
| no-price | `verified`, precio nulo con motivo `no_price` |
| verified (Pokémon) | fuente `tcgdex`, precio TCGplayer normal |
| 429 | `unverified` / `rate_limited`, `retryAfterSeconds = 30` |
| 503 | `unverified` / `service_unavailable` |
| html | `unverified` / `invalid_response` |

## Red real (`npm run catalog:smoke`)

| Consulta | Resultado | Latencia |
| -------- | --------- | -------- |
| Lightning Bolt, LEA 161 | `verified`, Scryfall | 156–674 ms |
| Lightning Bolt, solo nombre | `ambiguous`, 8 candidatos | 915–2918 ms |
| Pikachu, Base Set 58/102 | `verified`, TCGdex, precio USD | 626–986 ms |
| Carta inexistente | `unverified` / `not_found` | 57–1145 ms |

La primera corrida usó una carta de Pokémon que no existe en TCGdex (`swsh3-136` no es Pikachu); el adaptador
respondió correctamente `not_found` y se cambió el caso del script. La respuesta real de TCGdex conserva el campo
`pricing` de primer nivel que usa el adaptador.

## Pendiente (manual)

- **Cámara y cartas físicas:** no se probó con una cámara real ni con cartas reales; solo con la cámara falsa de
  Chromium y el proveedor de visión falso.
- **Identificación con un proveedor real** (Anthropic u OpenAI) seguida de verificación: solo se probó con el
  servidor de visión falso.
- **Modo empaquetado:** que las variables de sustitución se ignoren al empaquetar está cubierto por pruebas
  unitarias (`config.test.ts`), pero no se ejecutó un instalador.
- **Windows y Linux:** no se ejecutaron.
- **Proxy del sistema:** el proceso principal usa el `fetch` global de Node, que no sigue el proxy del sistema;
  solo se comprobó el `User-Agent` en una corrida real, no detrás de un proxy.
- **Búsqueda por nombre no inglés en Scryfall** y carta de dos caras reales: probado con fixtures, no contra la
  API real.
- **Monedas y precios reales:** los importes del servidor falso son inventados; los de la red real se vieron solo
  en `catalog:smoke` (USD).
- **Activar y desactivar la verificación y cambiar la moneda con datos reales** en una instalación de uso diario.
