# Formato compartido de remarcado de elementos en imágenes

Paquete `.zip` para intercambiar capturas de pantalla junto con las cajas de sus componentes, caracteres y sílabas. Cada paquete lleva un índice (`indice.json`), las capturas PNG y el HTML de cada vista.

- Versión del formato: `version_formato: 2` (ver [Versionado](#versionado)).
- Exportador de referencia: `Lab/petapp_top/mascotas_perdidas`, helpers `e2e/helpers/recolectarVista.js`, `e2e/helpers/paqueteOcr.js` y `e2e/helpers/capturas.js`.
- Consumidor previsto: el proyecto de OCR (`/media/debian/uso_general/ocr_para_bots`), sección de importación de imágenes.

## Estructura del zip

El archivo del exportador de referencia se llama `petapp_ocr_export_<fecha_hora>.zip`.

```
indice.json
capturas/
capturas/<proyecto>/
capturas/<proyecto>/<nombre>.png
html/
html/<proyecto>/
html/<proyecto>/<nombre>.html
```

- El zip incluye entradas de directorio (terminan en `/`): quien lo lea debe ignorarlas.
- `<proyecto>` es el proyecto de Playwright (`chromium`, `movil`) y `<nombre>` el nombre de la vista.
- El HTML es el DOM de la vista al capturarla. No es autocontenido: hojas de estilo, fuentes e imágenes siguen siendo referencias. Sirve como referencia de la estructura; para las posiciones mandan el PNG y `indice.json`.

## `indice.json`

Codificado en UTF-8 y sin sangrado.

### Raíz

| Campo | Tipo | Descripción |
|---|---|---|
| `version_formato` | número | `2`. |
| `generado` | texto | Fecha y hora ISO 8601 en UTC. |
| `proyecto_origen` | texto | Por ejemplo `petapp_top/mascotas_perdidas`. |
| `capturas` | lista | Una entrada por imagen. |
| `componentes` | lista | Componentes de todas las capturas, en una sola lista. |
| `caracteres` | lista | Caracteres de todas las capturas, en una sola lista. |
| `silabas` | lista | Sílabas de todas las capturas, en una sola lista. Obligatoria desde la versión 2 (puede estar vacía). |

```json
{
  "version_formato": 2,
  "generado": "2026-12-25T01:41:07.010Z",
  "proyecto_origen": "petapp_top/mascotas_perdidas",
  "capturas": [],
  "componentes": [],
  "caracteres": [],
  "silabas": []
}
```

### Captura

| Campo | Descripción |
|---|---|
| `id` | `<proyecto>-<nombre>`. |
| `proyecto`, `nombre` | Proyecto de Playwright y nombre de la vista. |
| `png`, `html` | Rutas dentro del zip. |
| `ancho`, `alto` | Página completa en píxeles CSS. |
| `viewport` | `{ "ancho", "alto" }` de la ventana, en píxeles CSS. |
| `escala` | `devicePixelRatio`. |
| `url` | Ruta, query y hash (sin host). |
| `titulo` | `document.title`. |
| `png_ancho`, `png_alto` | Píxeles reales del archivo PNG (leídos de su cabecera). |

```json
{
  "id": "movil-listado",
  "proyecto": "movil",
  "nombre": "listado",
  "png": "capturas/movil/listado.png",
  "html": "html/movil/listado.html",
  "ancho": 393,
  "alto": 1561,
  "viewport": { "ancho": 393, "alto": 727 },
  "escala": 2.75,
  "url": "/#/",
  "titulo": "Mis Mascotas - Búsqueda",
  "png_ancho": 1081,
  "png_alto": 4293
}
```

`png_ancho` no es exactamente `ancho * escala` (393 × 2.75 = 1080.75 y el PNG mide 1081). Para normalizar usar siempre `png_ancho` y `png_alto`.

### Componente

| Campo | Obligatorio | Descripción |
|---|---|---|
| `id` | sí | `<captura_id>-c<n>`. |
| `captura_id` | sí | Captura a la que pertenece. |
| `clase` | sí | Nombre del componente Vue; si no lo hay, `tag[data-testid]`, `tag.claseCss` (primera clase) o `tag`. |
| `tag` | sí | Etiqueta HTML en minúsculas. |
| `caja` | sí | `{ "x", "y", "ancho", "alto" }`. |
| `texto` | no | Texto visible del elemento con sus descendientes, o su `aria-label` o `alt`, con los espacios colapsados. |
| `rol` | no | Atributo `role`. |
| `tipo` | no | Tipo del campo; solo en `input`. |

Componente Vue (`RouterLink`):

```json
{
  "id": "chromium-listado-c4",
  "clase": "RouterLink",
  "tag": "a",
  "caja": { "x": 12, "y": 22, "ancho": 218.34, "alto": 20 },
  "texto": "Mis Mascotas - Búsqueda",
  "captura_id": "chromium-listado"
}
```

Campo de formulario, con `tipo` y sin `texto`:

```json
{
  "id": "chromium-listado-c18",
  "clase": "input.form-control",
  "tag": "input",
  "caja": { "x": 96, "y": 234.5, "ancho": 167.75, "alto": 15 },
  "tipo": "search",
  "captura_id": "chromium-listado"
}
```

Con `rol`, y clasificado por `data-testid`:

```json
{
  "id": "chromium-listado-c19",
  "clase": "div.d-flex",
  "tag": "div",
  "caja": { "x": 82, "y": 271, "ancho": 1116, "alto": 44 },
  "rol": "group",
  "texto": "Todos Perros Gatos",
  "captura_id": "chromium-listado"
}
```

```json
{
  "id": "chromium-mi-perfil-c13",
  "clase": "span[contador-no-leidas]",
  "tag": "span",
  "caja": { "x": 1141.23, "y": 25, "ancho": 7, "alto": 9 },
  "texto": "1 sin leer",
  "captura_id": "chromium-mi-perfil"
}
```

### Carácter

| Campo | Descripción |
|---|---|
| `id` | `<captura_id>-t<n>`. |
| `captura_id` | Captura a la que pertenece. |
| `caracter` | Un grafema tal como se ve (con `text-transform` en mayúsculas o minúsculas ya aplicado). Puede tener más de un punto de código. No se registran espacios. |
| `caja` | `{ "x", "y", "ancho", "alto" }`. |
| `componente_id` | Componente más cercano que contiene el texto. |

```json
{
  "id": "chromium-listado-t1",
  "captura_id": "chromium-listado",
  "caracter": "M",
  "caja": { "x": 12, "y": 23, "ancho": 19, "alto": 14 },
  "componente_id": "chromium-listado-c4"
}
```

Carácter del `placeholder` de un campo:

```json
{
  "id": "chromium-listado-t362",
  "captura_id": "chromium-listado",
  "caracter": "B",
  "caja": { "x": 96, "y": 234.5, "ancho": 9, "alto": 12 },
  "componente_id": "chromium-listado-c18"
}
```

### Sílaba

En este formato una "sílaba" es un par de caracteres alfanuméricos consecutivos, no una sílaba gramatical.

| Campo | Descripción |
|---|---|
| `id` | `<captura_id>-s<n>`. |
| `captura_id` | Captura a la que pertenece. |
| `texto` | Los dos caracteres, en orden. Coincide con los `caracter` referenciados. |
| `caja` | `{ "x", "y", "ancho", "alto" }`: unión de las cajas de sus dos caracteres. |
| `caracteres` | Lista con los `id` de los dos caracteres, en orden y de la misma captura. |
| `componente_id` | Componente de sus caracteres. |

```json
{
  "id": "chromium-listado-s1",
  "captura_id": "chromium-listado",
  "texto": "Mi",
  "caja": { "x": 12, "y": 22, "ancho": 24.88, "alto": 15 },
  "caracteres": ["chromium-listado-t1", "chromium-listado-t2"],
  "componente_id": "chromium-listado-c4"
}
```

## Reglas

### Solapamiento de sílabas

- Dentro de una palabra se registran **todos** los pares consecutivos, solapados: `abcd` produce `ab`, `bc` y `cd`. Una palabra de *n* caracteres produce *n* − 1 sílabas y cada carácter interior pertenece a dos.
- Solo cuentan letras (con tildes, `ü` y `ñ`), dígitos y `Ω`. Espacios, puntuación y símbolos cortan la palabra: `S/A1` produce solo `A1`.
- Una palabra de un solo carácter no produce sílabas.
- No se registra el par si alguno de sus caracteres no está registrado (oculto o recortado), si están en nodos de texto distintos o si quedan en renglones distintos.
- Las cajas de sílabas vecinas se superponen a propósito: no descartarlas como duplicadas.

### Coordenadas

- Las cajas están en **píxeles CSS**, en **coordenadas de página** (scroll incluido), con origen arriba a la izquierda y hasta dos decimales.
- Para pasar a píxeles del PNG, multiplicar `x`, `y`, `ancho` y `alto` por `escala` de la captura (en el exportador de referencia, `1` en `chromium` y `2.75` en `movil`).
- Para YOLO: pasar a píxeles del PNG, recortar a los bordes de la imagen y normalizar con `png_ancho` y `png_alto`.

```js
function aYolo(caja, captura) {
  const { escala, png_ancho: W, png_alto: H } = captura
  const x1 = Math.max(0, caja.x * escala)
  const y1 = Math.max(0, caja.y * escala)
  const x2 = Math.min(W, (caja.x + caja.ancho) * escala)
  const y2 = Math.min(H, (caja.y + caja.alto) * escala)
  if (x2 <= x1 || y2 <= y1) return null
  return [(x1 + x2) / 2 / W, (y1 + y2) / 2 / H, (x2 - x1) / W, (y2 - y1) / H]
}
```

### Criterio de la caja de carácter

Desde la versión 2, la caja de carácter está **ajustada al trazo** del glifo, el mismo criterio que `back_train/web_capture.py` del proyecto de OCR. Se calcula con las métricas de la fuente, redondeadas a píxeles, por lo que puede quedar una holgura de alrededor de un píxel CSS.

En la versión 1 la caja podía ocupar el **alto de línea completo**, y el índice no permite saberlo. **No mezclar cajas de versión 1 con cajas ajustadas en un mismo conjunto de datos sin revisarlas antes.**

### Criterio de la caja de componente

- Componente con caracteres propios (los que lo referencian en `componente_id`): unión de las cajas de esos caracteres. En un botón con texto, la caja abarca **el texto y no el fondo ni el borde** del botón.
- Componente sin caracteres propios (contenedores, imágenes, botones solo con icono): caja completa del elemento.

### Textos de campos

El valor o `placeholder` de `input`, `textarea` y `select` no se puede medir con un `Range`. Se mide sobre una réplica temporal superpuesta, con el mismo estilo, por lo que puede tener pequeñas diferencias respecto del dibujo real. Las contraseñas se registran como `•`. No se mide el texto de los `input` de tipo `checkbox`, `radio`, `range`, `color`, `file`, `hidden`, `image`, `date`, `time`, `month`, `week` ni `datetime-local`.

### Exclusiones

- Textos y elementos ocultos.
- Caracteres recortados por un contenedor, si se ve menos de la mitad.
- Elementos tapados por otro opaco (modal, menú, banner). Solo se puede comprobar **dentro del viewport**: más abajo puede quedar registrado algo tapado.
- Textos solo para lectores de pantalla (`.visually-hidden`).
- Pseudo-elementos `::before` y `::after`: su contenido no genera componentes ni caracteres.
- Texto dibujado dentro de SVG o de imágenes. El `svg` puede figurar como componente, pero no su interior.

Lo excluido puede verse igualmente en el PNG (por ejemplo, el texto de una imagen o de `::before`). Tenerlo en cuenta al entrenar: son elementos sin etiqueta.

### Vistas incluidas

Solo las vistas en las que los tests llaman a `capturar()`:

| Vista | Proyectos |
|---|---|
| `listado` | `chromium`, `movil` |
| `notificaciones` | `chromium`, `movil` |
| `mi-perfil` | `chromium`, `movil` |
| `reportar-perdida` | `chromium`, `movil` |
| `reportar-hallazgo` | `chromium`, `movil` |
| `menu-abierto` | solo `movil` |

### Anidación

- Los componentes se anidan y no hay campo de padre: la contención se deduce de las cajas y de la estructura del HTML.
- Los contenedores (por ejemplo `App`, que cubre toda la página, `main.container` o `div.row`) deben filtrarse o excluirse al importar si no interesan como clase.

## Mapeo de clases hacia el OCR

`clase` identifica al componente de la aplicación de origen, **no es una clase del OCR**. El importador debe sugerir una a partir de `tag`, `tipo` y `rol`, y permitir reasignarla. Sugerencia (mismo criterio que `web_capture.py`), evaluada en este orden:

| Condición | Clase sugerida |
|---|---|
| `tag` `dialog`, o `rol` `dialog` / `alertdialog` | `_ui_modal` |
| `tag` `button`, `a`, `summary`; `rol` `button`, `link`, `tab`, `menuitem`, `checkbox`, `radio`, `switch`, `option` | `_ui_btn` |
| `tag` `input` con `tipo` `button`, `submit`, `reset`, `checkbox`, `radio` | `_ui_btn` |
| `tag` `input` con `tipo` `image` | `_ui_image` |
| Resto de `input`, `textarea`, `select`; `rol` `textbox`, `searchbox`, `combobox`, `spinbutton`, `slider` | `_ui_input` |
| `tag` `img`, `svg`, `canvas`, `video`, `picture`, `iframe`, `object`, `embed`; `rol` `img` | `_ui_image` |
| `rol` `scrollbar` | `_ui_scroll_bar` |
| Resto con `texto` | `_ui_text` |

- El formato no informa si un control está deshabilitado, así que `_ui_btn_d` solo puede asignarse a mano.
- Cada carácter se etiqueta con **dos clases sobre la misma caja**, igual que en el proceso de detección: la propia (el `caracter`, salvo la coma, que es la clase `coma`) y la genérica `char`.
- Cada sílaba se sugiere con la clase `_silabas`. Si se le asigna otra (por ejemplo `is`), conserva también `_silabas`.
- `char` y `_silabas` no figuran en `indice.json`: las agrega el importador.
- Verificar que caracteres como `|`, `©` o `•` existan en las clases del modelo; si no, llevan solo `char`, salvo que se cree la clase.

## Cómo generarlo

En `mascotas_perdidas` (requiere el comando `zip`):

```bash
npm run test:e2e:capturas
```

El zip queda en `capturas/<fecha_hora>/`. Para cada vista, el PNG, el HTML y el índice se toman del mismo estado de la página; si la vista no se estabiliza, el test falla.

## Cómo consumirlo

1. Descomprimir en un directorio nuevo y vacío. Tratar el contenido como no confiable: rechazar rutas absolutas o con `..` y no ejecutar ni renderizar el HTML con scripts.
2. Leer `indice.json` y comprobar que `version_formato` sea `1` o `2`; si no, rechazar el paquete. En la versión 2, rechazarlo también si falta `silabas`.
3. Indexar `capturas` por `id` y agrupar `componentes`, `caracteres` y `silabas` por `captura_id`.
4. Cargar el PNG indicado en `png`.
5. Convertir cada caja a píxeles del PNG con `escala` (y a YOLO si corresponde).
6. Filtrar contenedores, asignar clases con el mapeo sugerido y permitir corregirlas.

## Versionado

El formato se identifica con el entero `version_formato` de la raíz de `indice.json`. La versión actual es `2`.

| Versión | Cambios |
|---|---|
| `1` | Versión inicial, sin `silabas`. |
| `2` | Agrega `silabas`. Cajas de caracteres ajustadas al trazo y cajas de componentes con texto ajustadas a sus caracteres. |

- Agregar un campo opcional no cambia la versión: los consumidores deben ignorar los campos que no conozcan.
- Quitar o renombrar campos, cambiar su significado, las unidades, el origen de coordenadas, el criterio de las cajas o la estructura del zip exige incrementar la versión y actualizar este documento.
