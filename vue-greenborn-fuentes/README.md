# @greenborn/vue-greenborn-fuentes

Biblioteca de fuentes tipográficas para Vue 3: selector de fuente para editores, gestor del catálogo con permisos CRUD del SSO e importación de exportables de DaFont. Requiere [`@greenborn/express-greenborn-fuentes`](../express-greenborn-fuentes) en el servidor.

```bash
npm install @greenborn/vue-greenborn-fuentes @greenborn/vue-greenborn-modal-manager
```

```js
import '@greenborn/vue-greenborn-fuentes/style.css'
import '@greenborn/vue-greenborn-modal-manager/style.css' // solo para el gestor
```

## Biblioteca

Todos los componentes reciben el mismo objeto. Se crea uno por aplicación:

```js
// fuentes.js
import { crearBibliotecaFuentes } from '@greenborn/vue-greenborn-fuentes'

export const biblioteca = crearBibliotecaFuentes({
  apiBase: '/api/fuentes',
  obtenerHeaders: () => ({ Authorization: `Bearer ${token}` }), // opcional; puede ser async
})
```

## Selector para editores: `GbSelectorFuente`

```vue
<GbSelectorFuente v-model="texto.fuente" :biblioteca="biblioteca" @fuente="alCargar" />
```

- **`v-model`**: `{ familia, peso, estilo }`. Es lo que se guarda en el documento.
- **`@fuente`**: `{ id, fuenteId, familia, peso, estilo, variante, formato, url }`. Se emite cuando la fuente **ya está cargada**, así que se puede dibujar de inmediato en DOM, SVG o canvas. También se emite al montar, con la fuente inicial.
- **`@faltante`**: la fuente del documento no está en la biblioteca.
- **`@error`**: no se pudo cargar.

| Prop | Por defecto | Descripción |
|---|---|---|
| `biblioteca` | — | Requerida |
| `modelValue` | `null` | Fuente actual |
| `texto` | `''` | Texto de ejemplo. Sin él, cada fuente muestra su nombre |
| `etiqueta` | `'Fuente'` | Nombre accesible |
| `deshabilitado` | `false` | |

El panel usa `popover` nativo: queda por encima de modales y de contenedores con `overflow`. Se maneja con teclado (flechas, Enter, Escape). Solo lista fuentes activas.

### Canvas

```js
import { cssFamilia } from '@greenborn/vue-greenborn-fuentes'

const alCargar = (f) => {
  ctx.font = `${f.estilo} ${f.peso} 48px ${cssFamilia(f.familia)}`
  ctx.fillText('Hola', 10, 60)
}
```

### Abrir un documento guardado

`resolver` carga las fuentes que usa el documento. Devuelve la forma `{ familia, peso, estilo, url }`, la misma que define la prop `fuentes` de `vue-greenborn-svg-editor`:

```js
const { fuentes, faltantes } = await biblioteca.resolver([
  { familia: 'Alfa', peso: 700, estilo: 'normal' },
])
// <GbSvgEditor :fuentes="fuentes" … />
```

Si no existe la variante exacta, usa la más parecida de la misma familia.

> La `url` es un `blob:` y solo sirve en la página actual. No hay que guardarla: se vuelve a obtener con `resolver`. El motivo es que los archivos exigen sesión y una regla `@font-face` no puede enviar cabeceras.

## Gestor: `GbGestorFuentes`

```vue
<script setup>
import { useSsoAuth } from '@greenborn/vue-greenborn-sso-front'
const { permisos } = useSsoAuth()
</script>

<template>
  <GbGestorFuentes :biblioteca="biblioteca" :permisos="permisos" @cambio="…" />
</template>
```

Catálogo con búsqueda, filtros, orden y texto de prueba; alta, edición, baja, manejo de variantes e importación. Requiere `<ModalContainer />` montado una vez en la aplicación.

`permisos` son los nombres que entrega el SSO. `recurso` (por defecto `'fuentes'`) debe coincidir con el del backend.

| Permiso | Qué habilita |
|---|---|
| `fuentes.listar` | Ver el catálogo |
| `fuentes.ver` | Ver las fuentes dibujadas y descargarlas. Lo necesita también el selector |
| `fuentes.crear` | Subir e importar |
| `fuentes.editar` | Editar datos y variantes; reemplazar existentes al importar |
| `fuentes.eliminar` | Eliminar |

Los botones solo se ocultan por comodidad: cada permiso lo valida el backend.

## Importación: `GbImportarFuentes`

El gestor ya la incluye. También se puede usar suelta:

```vue
<GbImportarFuentes :biblioteca="biblioteca" :puede-reemplazar="true" @terminada="…" />
```

1. Sube el exportable y muestra el análisis: cantidad de fuentes, las que no tienen ZIP, las que tuvieron error de descarga y las diferencias con el manifiesto.
2. Pide confirmación. Si hay diferencias, hay que aceptarlas explícitamente.
3. Muestra el avance y el informe final, con los archivos de cada fuente.

Si se cierra la ventana durante la importación, el servidor la termina igual.

## Otros

- `GbMuestraFuente` (`biblioteca`, `variante`, `texto`): texto dibujado con una variante, que se baja recién al entrar en pantalla.
- `biblioteca` expone además `listar`, `categorias`, `obtener`, `crear`, `editar`, `eliminar`, `agregarVariantes`, `quitarVariante`, `archivo`, `cargar(variante)` y `liberar()`.
- Los errores son `ErrorBibliotecaFuentes`, con `codigo`, `http` y `errores` por campo.

## Estilos

Variables: `--gb-fuentes-borde`, `-fondo`, `-texto`, `-suave`, `-hover`, `-acento`, `-acento-texto`, `-error` y `-ancho` (ancho del selector).

## Limitaciones

- Necesita la API `popover` (Chrome 114, Safari 17, Firefox 125 o posteriores).
- No soporta el rango de pesos de las fuentes variables: se usan con su peso por defecto.

## Desarrollo

```bash
npm install && npm install --prefix ../express-greenborn-fuentes
npm run dev   # http://localhost:5175, con el backend incluido (SQLite)
npm test
npm run build
```
