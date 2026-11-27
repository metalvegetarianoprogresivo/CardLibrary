# Verificación de `card-identification`

Resultado de contrastar la implementación con cada requisito y escenario de `specs/`. Leyenda:

- **E2E**: observado en la app real (`npm run dev`, Electron con cámara falsa de Chromium) contra
  `scripts/fake-vision-server.mjs`, para **ambos** proveedores salvo que se indique otra cosa.
- **UT**: cubierto por pruebas automáticas (Vitest, SDKs simulados, SQLite en memoria).
- **MANUAL**: requiere algo que no se puede usar aquí (clave real, cámara real, cartas reales); lo hace el usuario.
- **NO VERIFICADO**: no se ejecutó ni se probó automáticamente (se indica por qué).

Entorno de la verificación E2E: datos aislados con `CARD_INVENTORY_DATA_DIR`, clave falsa por proveedor, cámara
falsa de 3840 × 2160, `ANTHROPIC_BASE_URL` / `OPENAI_BASE_URL` apuntando al servidor falso. No se usó ninguna clave real.

## Resultados medidos en la app real

| Medida                                                | Resultado                                                                                 |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Imagen enviada al proveedor (captura de 3840 × 2160)  | **1568 × 882** en ambos proveedores (el servidor falso decodifica el JPEG recibido)       |
| Imagen guardada en disco tras Guardar                 | 3840 × 2160 (original intacto)                                                            |
| Identificación contra el servidor falso               | respuesta casi inmediata; el tiempo real depende del proveedor y se medirá con claves reales |
| Plazo total ante un servidor que no responde          | 62 s hasta mostrar «Tiempo de espera agotado» (límite de 60 s)                            |
| Cancelar durante la carga                             | el servidor falso registra la solicitud como abortada (`aborted: true`), ambos proveedores |
| `fetch` del renderer a los hosts del proveedor / local | bloqueado por la CSP (`Failed to fetch`); la CSP no cambió respecto al commit `4ca1a7a`   |
| Solicitudes salientes sin clave (`no_api_key`)        | 0                                                                                         |

## camera-capture

| Escenario                    | Estado                                                                      |
| ---------------------------- | --------------------------------------------------------------------------- |
| Capture                      | E2E: captura JPEG 3840 × 2160 y arranca la identificación                    |
| No persistence before saving | E2E: tras Descartar y tras «Descartar y salir» no quedó archivo en `images/` |
| Retake                       | E2E: tras Descartar / Repetir vuelve la vista previa en vivo                |

## card-identification

| Requisito / escenario                                                          | Estado                                                                                                    |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Capture triggers identification                                                | E2E (ambos)                                                                                               |
| Capture blocked while identifying                                              | E2E: durante la carga solo se ofrece Cancelar; UT `scanFlow`                                              |
| Successful identification                                                      | E2E (ambos): formulario prellenado                                                                        |
| Renderer cannot choose provider, prompt or model                               | UT: contrato y esquemas (`schemas`, `register`); el canal solo recibe `requestId` e imagen                |
| Keys stay in main / Keys only from Ajustes                                     | UT: `register` («never returns an API key»), `identify` («ignores keys in the process environment»)       |
| No renderer network access                                                     | E2E: `fetch` a Anthropic, OpenAI y al servidor local bloqueado desde el renderer                          |
| Default provider and model / Switching provider / Changed model                | E2E (cambio de proveedor y avisos); UT `identify` («reads provider, key and model on every call»)         |
| Unknown model                                                                  | E2E (ambos, escenario `404`): «Anthropic/OpenAI no encontró el modelo …»                                  |
| Same result shape / Same failure code / Result names its source                | UT `contract`; E2E: «Sugerido por Anthropic · …» y «Sugerido por OpenAI · …»                              |
| Large capture is downsized / Small not enlarged / Original untouched           | E2E: 1568 × 882 enviado, original 3840 × 2160 guardado; UT `image-prep`                                   |
| Not a JPEG or too large                                                        | UT `image-prep`, `identify`, `register`                                                                   |
| Valid reply / Schema violation / Absent optional values / Oversized text       | E2E (ambos): `malformed`, `refusal`, `invalid-field` → «Respuesta no válida»; UT `normalize`              |
| Instructions printed on a card / Markup in a field                             | E2E (ambos, escenario `markup`): el HTML aparece como texto literal en el campo, sin inyectar elementos    |
| Image without a card / Unreadable card                                         | E2E (ambos): motivo mostrado, con Reintentar / Rellenar a mano                                            |
| High / Low confidence / Uncertain fields                                       | E2E (ambos): aviso «Confianza baja» y campos resaltados; UT `normalize`                                   |
| No key for the active provider / Key only for the other                        | E2E: «Falta la clave de OpenAI» + sugerencia de cambiar de proveedor; sin solicitudes salientes            |
| Invalid key                                                                    | E2E (ambos, `401`): «… rechazó la clave» con enlace a Ajustes                                             |
| No network                                                                     | E2E (Anthropic, servidor detenido): «Sin conexión»; UT para ambos                                         |
| Timeout                                                                        | E2E (Anthropic): 62 s; UT `identify` («aborts with timeout …») para ambos                                 |
| Rate limited / Credit or quota exhausted / Service failure                     | E2E (ambos): «Espera 20 s…», «Sin crédito o cuota», «no está disponible por ahora»                        |
| Retry reuses the capture                                                       | E2E: Reintentar tras un fallo reutiliza la captura (sin nueva foto) y abre el formulario                  |
| Cancel while loading / Late result                                             | E2E (ambos): solicitud abortada; UT `scanFlow` ignora el resultado tardío                                 |
| Leaving the page                                                               | NO VERIFICADO en ejecución: la cancelación al desmontar está implementada (`stateRef`), sin prueba propia |
| Notice on Escanear / follows the provider / in Ajustes                         | E2E: el aviso nombra al proveedor activo y cambia al elegir OpenAI; texto de privacidad en Ajustes        |
| Failure logging                                                                | UT `identify` («logs only provider, category and status…»)                                                |

Reintentos del SDK (`maxRetries: 1`): el servidor falso desactiva el reintento (`x-should-retry: false`) para que
los errores sean deterministas, así que el reintento solo está cubierto por UT.

## inventory

| Escenario                                                          | Estado                                                                                |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Identical card saved again                                         | E2E (ambos): «Se sumó a …: ahora tienes 2 en total»; UT `cards`                       |
| Different position / Missing optional fields                       | UT `cards`                                                                            |
| Merge keeps the existing image / Merge fills a missing image       | E2E: el segundo archivo no queda en disco; UT `cards`, `save-scan`                    |

## scan-review-save

| Requisito / escenario                                            | Estado                                                                                       |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Form prefilled / Source of the suggestion / Estimated condition  | E2E (ambos): origen y modelo visibles, «Condición (estimada)»                                |
| Corrections / Nothing saved implicitly                           | E2E: nada se guarda hasta pulsar Guardar; editar quita el estado «estimada» (UT `scanFlow`)  |
| Missing name / Invalid quantity                                  | E2E: «Elige el juego de la carta.» al guardar sin juego; UT `formModel`                      |
| Warning shown / Highlight cleared on edit                        | E2E (ambos): al editar «Número» desaparece su aviso                                          |
| New card saved / Identical card already exists                   | E2E (ambos)                                                                                  |
| Database failure / Invalid image on save                         | UT `save-scan`, `register` (sin archivos huérfanos); la UI conserva el formulario (UT `scanFlow`) |
| Image file name chosen by main                                   | E2E: archivo `<uuid>.jpg` elegido por main; UT `save-scan`                                   |
| Folder picker / Saved location / No folders yet                  | E2E: «Sin carpeta», «Carpeta azul», «Carpeta azul › Página 3»; la ubicación queda guardada   |
| Folder removed meanwhile                                         | UT `save-scan` («leaves no file behind when the folder does not exist»)                      |
| Save and scan another / Single save / Camera kept open           | E2E (ambos): la cámara sigue activa (sin reinicio) y carpeta y posición se conservan         |
| Session counter                                                  | E2E (ambos): «Guardadas en esta sesión: N»                                                   |
| Discard                                                          | E2E: no se guarda nada y vuelve la vista previa                                              |
| Manual entry after failure / without API key                     | E2E: formulario vacío con la imagen y guardado correcto sin llamadas salientes               |
| Navigating away / Nothing to lose                                | E2E: «¿Descartar la captura?»; «Seguir aquí» conserva el formulario; sin diálogo en vivo     |

Nota: en el formulario de revisión no hay un botón para capturar de nuevo; la nueva captura solo es posible tras
Descartar, que no pide confirmación. El caso «captures again» del requisito queda así cubierto por el flujo de
Descartar.

## settings

| Requisito / escenario                                                         | Estado                                                                                    |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Default provider / Choose OpenAI / Active provider without key                | E2E: Anthropic activo por omisión, cambio a OpenAI y aviso «Falta la clave»; UT `store`   |
| Invalid provider value                                                        | UT `store`, `schemas`                                                                     |
| Default models / Custom model / Restore default / Empty model                 | E2E: valores predeterminados mostrados; UT `store`                                        |
| Connection works / Rejected key / Unknown model / No key                      | E2E: correcta con OpenAI y Anthropic; 401 y 404 con Anthropic; UT `identify`, `contract`  |
| Existing key keeps working / Custom model preserved                           | E2E: archivo del MVP (`apiKey` al nivel superior) → Anthropic activo, «••••1234», identifica |
| Retired default replaced                                                      | E2E: `claude-sonnet-4-5` pasa a mostrar `claude-sonnet-5-5`; no se escribió el archivo     |
| Unreadable settings                                                           | UT `store` («recovers when the file is removed», valores inválidos)                       |
| Save key / Empty key / Plaintext never on disk                                | E2E: `settings.json` solo contiene texto cifrado; UT `store`                              |
| Reading settings / Renderer cannot retrieve key                               | UT `register` («never returns an API key from any settings channel»)                      |
| Replace / Remove                                                              | UT `store` (cada proveedor es independiente)                                              |
| Encryption unavailable                                                        | UT `store` («refuses to store any key when encryption is unavailable»)                    |
| Stub invoked / Typed signatures / Identification is implemented               | UT `services`, `api.test`, `api.typecheck.ts`                                             |

## Pendiente de hacer a mano (MANUAL)

- Probar con una **clave real** de cada proveedor (Ajustes › Probar conexión) y con cartas físicas de MTG y
  Pokémon: calidad del reconocimiento, latencia real y costo por captura.
- Ajustar el **umbral de confianza** (`LOW_CONFIDENCE_THRESHOLD`, 0.7) y el **modelo** si los resultados lo piden.
- Probar con una **cámara real** (permisos del sistema, enfoque, reflejos en cartas con holo).
- Probar el modo «Escaneo continuo» durante una sesión larga.
