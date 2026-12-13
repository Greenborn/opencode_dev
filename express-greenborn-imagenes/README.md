# @greenborn/express-greenborn-imagenes

Guarda imágenes en un **tamaño y una resolución definidos** y entrega **miniaturas ajustadas a los anchos de pantalla más comunes**.

- **Guardar es un método interno**: lo llama el código del servidor. La API HTTP es de **solo consulta**.
- Cada imagen es **pública** o exige **sesión y permisos** de [`@greenborn/express-greenborn-sso-back`](../express-greenborn-sso-back).
- Disco local, sin base de datos: el proyecto guarda el `id` donde lo necesite.

Front: [`@greenborn/vue-greenborn-imagenes`](../vue-greenborn-imagenes) (componente `GbImagen`).

## Instalación

```bash
npm install @greenborn/express-greenborn-imagenes
```

Requiere Node >= 20.9 y `express` 4 o 5.

## Uso

```js
import { createImagenes } from '@greenborn/express-greenborn-imagenes';

const imagenes = createImagenes({
  directorio: '/var/datos/imagenes',
  guardado: { ancho: 2400, alto: 2400, ppp: 150 },
  sso, // objeto de createSsoAuth; solo hace falta para restringir el acceso
});

app.use('/api/imagenes', imagenes.router); // solo consulta

// Pública
const foto = await imagenes.guardar(buffer, { nombre: 'frente.jpg', acceso: 'publico' });

// Restringida: exige sesión y TODOS los permisos listados
const legajo = await imagenes.guardar('/tmp/dni.png', { acceso: { permisos: ['legajos.ver'] } });
```

`guardar` recibe un `Buffer` o la ruta de un archivo. No pasar rutas armadas con datos del usuario. Para recibir la imagen desde un formulario, el proyecto define su propia ruta (con sus permisos) y llama a `guardar`.

## Opciones de `createImagenes`

| Opción | Default | Descripción |
|---|---|---|
| `directorio` | **obligatoria** | Carpeta donde se guardan las imágenes |
| `guardado.ancho`, `guardado.alto` | **obligatorias** | Medidas en píxeles |
| `guardado.ppp` | `72` | Resolución en píxeles por pulgada que se graba en el archivo. Solo afecta a la impresión |
| `guardado.ajuste` | `'contener'` | `contener`: entra en la medida, sin deformar ni ampliar. `recortar`: medida exacta, recorta desde el centro y amplía si hace falta |
| `guardado.formato` | `'webp'` | `webp`, `jpeg`, `png` o `avif` |
| `guardado.calidad` | `85` | 1 a 100 (no aplica a PNG) |
| `anchos` | `ANCHOS_PANTALLA` | 360, 480, 768, 1024, 1366, 1600, 1920 y 2560 |
| `miniaturas.formato` / `.calidad` | `'webp'` / `78` | Formato de las miniaturas |
| `miniaturas.pregenerar` | `false` | `true`: las crea todas al guardar. `false`: cada una al pedirla por primera vez |
| `sso` | `null` | Objeto con `authMiddleware` y `requirePermission` |
| `acceso` | `null` | Acceso de las imágenes que no lo indican al guardarse |
| `maxPixeles` | 100 millones | Límite de la imagen de entrada |
| `logger` | `console` | Objeto con `warn` y `error` |

El original no se conserva: solo queda la versión en la medida definida.

## Métodos

| Método | Descripción |
|---|---|
| `guardar(entrada, { nombre, acceso, medidas })` | Guarda y devuelve la imagen. `medidas` reemplaza opciones de `guardado` solo para ella |
| `obtener(id)` | Datos: `id`, `nombre`, `ancho`, `alto`, `ppp`, `formato`, `mime`, `bytes`, `creada`, `publica`, `permisos`, `anchos` |
| `guardada(id)` | `{ archivo, mime }` de la imagen guardada |
| `miniatura(id, ancho)` | `{ ancho, archivo, mime }` de la miniatura que cubre ese ancho |
| `cambiarAcceso(id, acceso)` | Cambia quién puede verla |
| `eliminar(id)` | Borra la imagen y sus miniaturas |

Los errores son `ErrorImagen`, con `codigo` estable (`IMAGEN_NO_ENCONTRADA`, `IMAGEN_ILEGIBLE`, `FORMATO_NO_PERMITIDO`, `IMAGEN_DEMASIADO_GRANDE`, `ANCHO_INVALIDO`, `CONFIGURACION_INVALIDA`...) y `http`.

Los métodos no controlan permisos: el acceso se verifica en el router.

## API de consulta

| Método | Ruta | Respuesta |
|---|---|---|
| GET | `/:id` | `{ status: true, data }` con los datos, sin la lista de permisos |
| GET | `/:id/miniatura?ancho=700` | La menor miniatura que cubre esos píxeles (acá, la de 768) |
| GET | `/:id/guardada` | La imagen en la medida guardada |

Solo existen los anchos configurados, así que pedir valores arbitrarios no genera archivos nuevos. Nunca se amplía: si la imagen es más angosta que lo pedido, se entrega la guardada.

## Acceso

| `acceso` | Quién la ve |
|---|---|
| `'publico'` | Cualquiera. No pasa por el SSO |
| `{ permisos: ['a.ver', 'b.ver'] }` | Usuarios con sesión y **todos** esos permisos (requiere `rbac` en el SSO) |
| `{ permisos: [] }` | Cualquier usuario con sesión |

No hay valor implícito: si no se indica en `guardar` ni en la configuración, `guardar` falla. Así ninguna imagen queda pública por olvido.

- Las públicas se guardan en caché un día. Si una pasa a restringida, quien ya la descargó puede seguir viéndola en ese plazo.
- Las restringidas se revalidan con el SSO en cada uso (`private, no-cache`).
- El SSO se autentica con la cabecera `Authorization`, que una etiqueta `<img>` no envía. `GbImagen` lo resuelve.

## Seguridad y límites

- Acepta JPEG, PNG, WebP, GIF, TIFF y AVIF según el contenido, no la extensión. Rechaza SVG.
- Descarta los metadatos EXIF (incluida la ubicación GPS) después de aplicar la orientación.
- De un GIF animado se guarda solo el primer cuadro.
- Si se cambia `miniaturas.calidad`, las miniaturas ya generadas no se rehacen.

## Desarrollo

```bash
npm test        # incluye la integración con express-greenborn-sso-back
npm run build
```

La demo está en [`vue-greenborn-imagenes`](../vue-greenborn-imagenes).

## Licencia

MIT
