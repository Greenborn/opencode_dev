# @greenborn/express-greenborn-fuentes

Biblioteca interna de fuentes tipográficas para Express: catálogo en Knex, archivos TTF, OTF y WOFF en disco, importación de exportables de DaFont y permisos CRUD de [`@greenborn/express-greenborn-sso-back`](../express-greenborn-sso-back). Front: [`@greenborn/vue-greenborn-fuentes`](../vue-greenborn-fuentes).

```bash
npm install @greenborn/express-greenborn-fuentes
```

Node 20 o posterior. Express 4 o 5. SQLite o MySQL/MariaDB. Es un paquete ES modules.

## Uso

```js
import { createFuentes } from '@greenborn/express-greenborn-fuentes'

const sso = createSsoAuth({ knex, rbac: true })
const fuentes = createFuentes({ knex, sso, directorio: './data/fuentes' })

app.use('/api/fuentes', sso.authMiddleware, fuentes.router)
```

`sso.authMiddleware` va antes del router, igual que con `express-greenborn-crud`. `directorio` no debe quedar dentro de una carpeta servida como estática: se saltearían los permisos.

Migración (el nombre y el timestamp del archivo los define el proyecto):

```js
import { createFuentesMigration } from '@greenborn/express-greenborn-fuentes'
export const { up, down } = createFuentesMigration({ recurso: 'fuentes' })
```

Crea `fuentes` y `fuentes_variantes`. Con `recurso` también agrega los cinco permisos a la tabla `permisos` (otra tabla: `permisosTabla`). Si esa tabla tiene más columnas obligatorias que `nombre`, omitir `recurso` y cargarlos aparte; `permisosDe('fuentes')` devuelve los nombres. **Asignarlos a los roles queda a cargo del proyecto.**

### Opciones

| Opción | Por defecto | Descripción |
|---|---|---|
| `knex`, `sso`, `directorio` | — | Requeridas |
| `recurso` | `'fuentes'` | Base de los permisos |
| `tablas` | `{ fuentes, variantes }` | Nombres de tablas. Pasar lo mismo a la migración |
| `limites` | ver abajo | Se pueden cambiar de a uno |
| `retencionMs` | 1 hora | Cuánto se conserva una importación sin confirmar |
| `activityLog` | — | `(req, { accion, recurso, id })` |
| `logger` | `console` | `{ warn, error }` |

Límites: `archivo` 30 MB (por archivo subido o extraído), `archivosPorSubida` 20, `variantes` 200 (por ZIP), `zipFuente` 200 MB, `exportable` 4 GB. Si hay un proxy delante, debe permitir subidas de ese tamaño (`client_max_body_size` en nginx).

## Rutas y permisos

| Ruta | Permiso |
|---|---|
| `GET /list` (contrato de `express-greenborn-crud`) | `listar` |
| `GET /categorias` | `listar` |
| `GET /variantes?fuentes=1,2` o `?familia=A&familia=B` | `listar` |
| `GET /:id/vista` (imagen importada) | `listar` |
| `GET /:id` | `ver` |
| `GET /variantes/:id/archivo` | `ver` |
| `POST /` (multipart `archivos`, y `nombre`, `autor`, `licencia`, `categoria`, `etiquetas` opcionales) | `crear` |
| `PUT /:id` | `editar` |
| `POST /:id/variantes`, `DELETE /:id/variantes/:varianteId` | `editar` |
| `DELETE /:id` | `eliminar` |
| `POST /importaciones` (multipart `archivo`) | `crear` |
| `POST /importaciones/:id/confirmar` | `crear`, más `editar` si reemplaza |
| `GET` y `DELETE /importaciones/:id` | `crear`, y solo quien la inició |

Respuestas: `{ status: true, data }` o `{ status: false, message, codigo }`. Los 401 y 403 los responde el SSO.

## Familias y variantes

Una **fuente** es una entrada del catálogo y cada archivo es una **variante**. El nombre, peso y estilo se leen del propio archivo.

`familia` es el nombre CSS y es único junto con `peso` y `estilo`. Si dos fuentes declaran lo mismo, la segunda pasa a llamarse por su nombre completo: el navegador no podría distinguirlas. El nombre declarado queda en `familia_original`.

## Importación de DaFont

Recibe el ZIP con `formato: "dafont-export"`. No se descarga nada de dafont.com.

1. **Analizar** (`POST /importaciones`). Exige `indice_export.json`, `indice.json`, `categorias.json`, `descargas.json` y al menos un `fuentes/<id>.zip`. Compara el manifiesto con el contenido real (faltantes, sobrantes y tamaños) e informa las fuentes sin ZIP o con error. No modifica la biblioteca.
2. **Confirmar** (`{ existentes: 'omitir' | 'reemplazar', aceptarDiferencias }`). Importa en segundo plano. Si hay diferencias con el manifiesto, exige `aceptarDiferencias: true`.
3. **Consultar** (`GET /importaciones/:id`). Devuelve el avance y, al final, `importadas` y `reemplazadas` (id y archivos), `omitidas` y `fallidas` (con el motivo).

- Una fuente dañada se informa y no detiene al resto.
- `reemplazar` guarda antes un respaldo en `<directorio>/respaldos/<importación>/<id>/`, con los archivos y `registro.json`. Conserva el id, las etiquetas y el estado. Los respaldos no se borran solos y se restauran a mano.
- El registro original de cada fuente queda en la columna `metadatos`.
- El nombre, autor, licencia y categoría se buscan en los JSON con varios nombres de campo posibles (por ejemplo `autor` o `author`). Si faltan, se usan los que declara la fuente.

## Uso desde el servidor

```js
const { ruta, variante } = await fuentes.rutaVariante(id) // para PDF, imágenes, video…
const fuente = await fuentes.obtener(id)
```

## Limitaciones

- No admite WOFF2, TTC ni fuentes de mapa de bits.
- Las importaciones en curso viven en memoria, por proceso: un reinicio las interrumpe. Lo ya importado queda; al repetir con `omitir`, continúa con lo que falta.
- Con varios procesos, el seguimiento de una importación debe llegar siempre al mismo.
- El paquete guarda la licencia declarada, pero no la verifica. Muchas fuentes de DaFont son solo para uso personal.

## Tests

```bash
npm test
```
