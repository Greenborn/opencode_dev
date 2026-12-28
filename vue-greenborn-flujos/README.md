# @greenborn/vue-greenborn-flujos

Componentes Vue para administrar flujos: lista con activar/desactivar y ejecutar, editor de grafo con `@greenborn/vue-greenborn-node-editor`, historial de ejecuciones y progreso en vivo de las ejecuciones en curso.

Es el par front de `@greenborn/express-greenborn-flujos`. **No importa SSO ni Pinia**: los permisos, la API y el socket se inyectan por props.

- Versión: 0.5.0, **sin publicar en npm** (en npm: 0.4.0). Orden de publicación: `vue-table-editor` 2.1.0, `vue-greenborn-flujos` 0.5.0, `vue-greenborn-crud` 0.4.2 y `vue-greenborn-tienda` 0.2.2
- Peers: `vue` ^3.3, `@greenborn/vue-table-editor` ^2.0 (desde la 0.5.0; las celdas se muestran como texto), `@greenborn/vue-greenborn-modal-manager` ^1.8, `@greenborn/vue-greenborn-node-editor` ^0.2

## Instalación

```bash
npm install @greenborn/vue-greenborn-flujos@^0.5.0
```

Con npm y versión (`^`), nunca `file:` ni `link:`. Instalar también los peers si el proyecto no los tiene.

## Uso

```vue
<script setup>
import { FlujosAdmin } from '@greenborn/vue-greenborn-flujos';
import { ModalContainer } from '@greenborn/vue-greenborn-modal-manager';
import '@greenborn/vue-greenborn-modal-manager/style.css';
import '@greenborn/vue-table-editor/style.css';
import '@greenborn/vue-greenborn-node-editor/style.css';
import { sso } from '@/sso';          // el proyecto
import api from '@/api/axios';        // el proyecto
import { socket } from '@/socket';    // el proyecto

const apiFlujos = {
  request: async (metodo, ruta, { params, body } = {}) => {
    const { data } = await api.request({ method: metodo, url: `/api/flujos${ruta}`, params, data: body });
    return data;
  },
};
</script>

<template>
  <FlujosAdmin :api="apiFlujos" :socket="socket" :tiene-permiso="sso.tienePermiso" />
  <ModalContainer />
</template>
```

Los estilos de `vue-table-editor` y `vue-greenborn-node-editor` los importa el proyecto anfitrión (no van embebidos). El modal lo provee `@greenborn/vue-greenborn-modal-manager`, que debe estar montado con `<ModalContainer />`.

## Inyección

### `api`

Objeto con `request(metodo, ruta, { params, body })`. La ruta es relativa al prefijo del motor (`/`, `/:id`, `/ejecuciones/en-curso`, etc.). Debe devolver el **cuerpo JSON** de la respuesta. Si el cuerpo tiene `status: false`, el paquete lanza un error con `message` y, si existen, `errors` unidos.

### `socket`

Objeto con `on(evento, fn)` y `off(evento, fn)` (estilo socket.io). Escucha los cuatro eventos `flujos:ejecucion:*`. Puede ser `null` si no hay socket: en ese caso no hay progreso en vivo.

### `tienePermiso`

Función `(permiso: string) => boolean`. Pasar `sso.tienePermiso` del proyecto. Los permisos que usa el paquete son `flujos.listar`, `ver`, `crear`, `editar`, `eliminar`, `activar`, `ejecutar` y `historial`. El paquete oculta o deshabilita acciones según permiso; la validación definitiva es del servidor.

## Ciclos y nodos propios (0.4.0)

El editor incluye **Para (for)** y **Mientras (while)** (requieren `express-greenborn-flujos` >= 0.3.0): la salida "Cuerpo" se repite y "Salida" sigue al terminar.

`FlujosAdmin` acepta `tiposNodo` con los tipos del proyecto: `{ tipo, titulo, descripcion, entradas, salidas, datosIniciales(), campos }`. Cada campo es `{ clave, etiqueta, tipo: 'texto'|'area'|'numero'|'select'|'fecha', opciones?, visible?(datos), ayuda? }`; `opciones` puede ser una lista o una función async, y `fecha` guarda ISO.

## Componentes

| Componente | Props | Descripción |
|------------|-------|-------------|
| `FlujosAdmin` | `api` (obligatoria), `tienePermiso` (obligatoria), `socket` | Vista completa. Pestañas Flujos e Historial (esta última solo con `flujos.historial`). Muestra el progreso de las ejecuciones en curso arriba de la tabla. |
| `EjecucionProgreso` | `ejecucion`, `mostrarSalida` (default `true`), `puedeCancelar` (default `false`) | Barra de progreso (pasos terminados sobre el total), estado por paso y salida en vivo. Emite `cancelar(ejecucionId)`. |
| `HistorialEjecuciones` | `cliente` | Tabla del historial. Doble clic abre el detalle con pasos y salidas. |
| `FlujoEditor` / `FlujoEditorFooter` | `parametros` | Cuerpo y pie del modal de edición (formato `{ body, footer }` del modal manager). El cuerpo llama a `parametros.guardarFlujo(payload)`. |

Helpers exportados: `crearClienteFlujos(api)`, `crearProgreso({ cliente, socket })`, `aplicarEvento`, `mezclarEnCurso`, `calcularProgreso`, `TIPOS_NODO` y las reglas de permisos (`puedeEjecutar`, `puedeCancelar`, etc.).

## Progreso al abrir la vista

Al montar `FlujosAdmin` con `flujos.ver`, el paquete pide `GET /ejecuciones/en-curso` y luego escucha los eventos. Así el progreso aparece aunque la ejecución haya empezado antes de entrar a la vista. Cuando llega `flujos:ejecucion:fin`, la ejecución sale de la lista.

## Editor de nodos

- El modal muestra solo el lienzo; todos los botones están en una barra en el pie. En pantallas angostas ocupa toda la pantalla y los botones quedan con ícono.
- **Configuración**: nombre, descripción y estado del flujo, en un modal superpuesto.
- **Agregar**: lista de tipos de nodo (comando, espera, disparo, agente Claude, agente opencode).
- **Editar datos del nodo**: con un nodo seleccionado, abre sus datos en un modal.
- Deshacer, rehacer, cancelar selección, eliminar selección y ajustar vista tienen su botón. El zoom táctil es con dos dedos (`vue-greenborn-node-editor` >= 0.2.1).
- El proyecto anfitrión debe importar `@greenborn/vue-greenborn-flujos/style.css`.

## Demo

```bash
npm install
npm run dev
```

Abre el demo en **http://localhost:5175** (puerto obligatorio del monorepo). Usa un backend falso en memoria (`demo/apiFalsa.js`) con ejecuciones simuladas que emiten progreso por un socket falso. Todos los permisos quedan concedidos en la demo.

## Desarrollo

```bash
npm test          # vitest (jsdom): reducer de progreso, cliente, acciones y componentes
npm run build     # genera dist/ (ES y UMD)
```

En el monorepo, `vue-table-editor` es devDependency por `file:`: antes de `npm test` hay que compilarlo
(`npm ci && npm run build` en `../vue-table-editor`; el workflow de publicación ya lo hace).

## Limitaciones (0.1.0)

- Solo ejecución manual (sin cron).
- Sin lista blanca de comandos por defecto (la define el back).
- El editor de nodos cubre lo básico: no hay edición de conexiones con formulario ni vista previa de salidas entre pasos.

## Licencia

MIT
