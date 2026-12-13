# @greenborn/vue-greenborn-imagenes

Componente Vue 3 que presenta una imagen guardada con [`@greenborn/express-greenborn-imagenes`](../express-greenborn-imagenes). Controla el ancho y la densidad de la pantalla y pide la miniatura que corresponde. Sirve para imágenes públicas y para las que exigen permisos del SSO.

## Instalación

```bash
npm install @greenborn/vue-greenborn-imagenes
```

```js
import GbImagenes from '@greenborn/vue-greenborn-imagenes'
import '@greenborn/vue-greenborn-imagenes/style.css'

app.use(GbImagenes, {
  base: '/api/imagenes', // donde el backend montó el router
  sso,                   // instancia de vue-greenborn-sso-front; solo para imágenes restringidas
})
```

| Opción | Default | Descripción |
|---|---|---|
| `base` | **obligatoria** | URL del router del backend |
| `sso` | `null` | Objeto con `getToken()` y, opcionales, `accessToken` (ref) y `getUniqueId()`. Con `accessToken` las imágenes reaccionan al inicio y cierre de sesión |
| `anchos` | los del backend por defecto | Indicarlos si el backend usa otros |

## Uso

```vue
<!-- Con el id alcanza -->
<GbImagen :imagen="producto.imagen_id" alt="Frente del local" />

<!-- Grilla de 4 columnas: cada imagen ocupa un cuarto de la pantalla -->
<GbImagen v-for="foto in fotos" :key="foto.id" :imagen="foto" :alt="foto.nombre" :fraccion="1 / 4" />

<!-- Avatar -->
<GbImagen :imagen="usuario.foto" alt="" :ancho-maximo="120" proporcion="1 / 1" />
```

| Prop | Default | Descripción |
|---|---|---|
| `imagen` | **obligatoria** | Id, o el objeto que devuelve el backend. Con el objeto se reserva el espacio antes de cargar y no se piden imágenes restringidas sin sesión |
| `alt` | **obligatoria** | Texto alternativo. Vacío si es decorativa |
| `fraccion` | `1` | Porción del ancho de pantalla que ocupa (0 a 1) |
| `anchoMaximo` | `null` | Ancho máximo en píxeles con el que se muestra |
| `proporcion` | la de la imagen | Relación de aspecto, por ejemplo `"16 / 9"` |
| `ajuste` | `'cover'` | `cover` o `contain`, cuando `proporcion` difiere de la imagen |
| `prioritaria` | `false` | Carga inmediata. Por defecto se carga al acercarse a la vista |

Eventos: `carga` (`{ id, ancho }`, con el ancho pedido) y `error` (con `status` en las imágenes pedidas con sesión). Slots: `cargando` y `error`. El fondo de espera se cambia con la variable CSS `--gb-imagen-fondo`.

## Control del ancho de pantalla

Un único control para toda la aplicación mide el ancho y la densidad, y se actualiza al redimensionar o girar el dispositivo. Los píxeles necesarios son:

```
mínimo(pantalla × fraccion, anchoMaximo) × densidad (hasta 2)
```

Se pide el menor ancho que los cubre. Si la pantalla crece se pide una miniatura mayor; si se achica se conserva la que ya está descargada.

`usePantalla()` expone el mismo control (`{ ancho, densidad }`, reactivo). También se exportan `urlMiniatura({ base, id, ancho })` y `ANCHOS_PANTALLA`.

## Imágenes restringidas

Una etiqueta `<img>` no puede enviar el token, así que con sesión iniciada el componente pide la imagen con `fetch`. Las que el backend informa como `publica: true` usan `<img>` directo.

El SSO bloquea la IP tras unos pocos tokens rechazados. Para que una grilla no lo provoque con una sesión vencida, un solo pedido prueba el token: si es rechazado, los demás no se envían.

## Desarrollo

```bash
npm install --prefix ../express-greenborn-imagenes   # la demo usa el backend del monorepo
npm run dev     # demo en el puerto 5175
npm test
npm run build
```

## Licencia

MIT
