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
| `guardado.ajuste` | `'contener'` | `contener`: entra en la medida, sin deformar ni ampliar. `recortar`: medida exacta, recorta desde el centro y amplía si hace falta. `rellenar`: medida exacta, con la imagen entera y bordes de color `guardado.fondo` (`#ffffff`) |
| `guardado.formato` | `'webp'` | `webp`, `jpeg`, `png` o `avif` |
| `guardado.calidad` | `90` | 1 a 100 (solo cuando se codifica con pérdida) |
| `guardado.sinPerdida` | `'auto'` | `auto`: sin pérdida si la entrada es PNG, GIF o WebP sin pérdida. `true` / `false` lo fuerzan |
| `guardado.ampliar` | `true` con `recortar`, `false` con `contener` | `false`: nunca amplía; con `recortar` mantiene la proporción pedida en menor tamaño |
| `conservarOriginal` | `false` | Guarda además el archivo tal como llegó (ver `original(id)`) |
| `anchos` | `ANCHOS_PANTALLA` | 360, 480, 768, 1024, 1366, 1600, 1920 y 2560 |
| `miniaturas.formato` / `.calidad` | `'webp'` / `85` | Formato de las miniaturas |
| `miniaturas.pregenerar` | `false` | `true`: las crea todas al guardar. `false`: cada una al pedirla por primera vez |
| `sso` | `null` | Objeto con `authMiddleware` y `requirePermission` |
| `acceso` | `null` | Acceso de las imágenes que no lo indican al guardarse |
| `maxPixeles` | 100 millones | Límite de la imagen de entrada |
| `logger` | `console` | Objeto con `warn` y `error` |

Por defecto el original no se conserva: solo queda la versión en la medida definida.

## Métodos

| Método | Descripción |
|---|---|
| `guardar(entrada, { nombre, acceso, medidas, recorte, conservarOriginal })` | Guarda y devuelve la imagen. `medidas` reemplaza opciones de `guardado` solo para ella; `recorte` (opcional) es `{ x, y, ancho, alto }` en píxeles del original |
| `original(id)` | `{ archivo, ancho, alto, formato, extension, bytes }` del original conservado |
| `obtener(id)` | Datos: `id`, `nombre`, `ancho`, `alto`, `ppp`, `formato`, `mime`, `bytes`, `creada`, `publica`, `permisos`, `anchos` |
| `guardada(id)` | `{ archivo, mime }` de la imagen guardada |
| `miniatura(id, ancho)` | `{ ancho, archivo, mime }` de la miniatura que cubre ese ancho |
| `cambiarAcceso(id, acceso)` | Cambia quién puede verla |
| `eliminar(id)` | Borra la imagen y sus miniaturas |

Los errores son `ErrorImagen`, con `codigo` estable (`IMAGEN_NO_ENCONTRADA`, `IMAGEN_ILEGIBLE`, `FORMATO_NO_PERMITIDO`, `IMAGEN_DEMASIADO_GRANDE`, `ANCHO_INVALIDO`, `CONFIGURACION_INVALIDA`...) y `http`.

Los métodos no controlan permisos: el acceso se verifica en el router.

## Optimizar sin el gestor (`/optimizar`)

El mismo proceso que usa `guardar`, como módulo independiente: solo depende de `sharp` (no carga Express, no escribe en disco ni usa base de datos).

```js
import { optimizarImagen } from '@greenborn/express-greenborn-imagenes/optimizar';

const { data, info } = await optimizarImagen('/tmp/foto.jpg', {
  ancho: 1600, alto: 1600,
  recorte: { x: 120, y: 0, ancho: 2000, alto: 2000 },
});
```

| Opción | Default | Descripción |
|---|---|---|
| `ancho`, `alto` | `null` | Sin ninguno, no se redimensiona |
| `ajuste` | `'contener'` | `recortar` exige `ancho` y `alto`, y recorta desde el centro. `rellenar` también las exige: la salida mide exactamente eso, con la imagen entera y centrada |
| `fondo` | `'#ffffff'` | Color `#rrggbb` de los bordes (y de la transparencia) con `rellenar` |
| `ampliar` | `false` | Permite agrandar |
| `recorte` | `null` | `{ x, y, ancho, alto }`, enteros, en píxeles de la imagen ya orientada (lo que se ve en el navegador). Se aplica antes de redimensionar. Fuera de la imagen: `RECORTE_INVALIDO` |
| `formato` | `'webp'` | `webp`, `jpeg`, `png` o `avif` |
| `calidad` | `90` | 1 a 100, solo con pérdida |
| `sinPerdida` | `'auto'` | Como `guardado.sinPerdida`. PNG siempre es sin pérdida; JPEG nunca |
| `ppp` | `null` | Resolución a grabar |
| `maxPixeles` | 100 millones | Límite de la entrada |

Devuelve `{ data, info }`, con `info` = `{ ancho, alto, formato, extension, mime, bytes, sinPerdida, recorte, original: { ancho, alto, formato, extension, bytes } }`.

Si Express no está instalado, este subpath funciona igual (es una dependencia opcional).

### Qué significa "sin pérdida de calidad"

Significa **sin degradación visible**, no que el archivo conserve los mismos bytes o píxeles:

- Gráficos (PNG, GIF, WebP sin pérdida) se codifican sin pérdida: con las mismas medidas, los píxeles son idénticos (tras pasar a sRGB de 8 bits).
- Fotos (JPEG, etc.) se **recomprimen con pérdida** a calidad alta (90). Cada vez que se vuelve a guardar un resultado se acumula algo de pérdida: para volver a recortar, partir del original.
- Redimensionar descarta píxeles por definición. Por defecto nunca se agranda.
- Se pasa a sRGB de 8 bits por canal: se pierde la gama amplia (P3, Adobe RGB) y la profundidad de 16 bits. JPEG rellena la transparencia de blanco. De un GIF animado queda el primer cuadro.
- El archivo de salida no siempre pesa menos (una foto en PNG, codificada sin pérdida, sigue siendo grande; en ese caso usar `sinPerdida: false`).
- Para no perder nada, usar `conservarOriginal`. El original mantiene sus metadatos (incluido el GPS) y el router nunca lo sirve.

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
