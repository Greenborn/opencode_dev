# @greenborn/vue-greenborn-git-graph

Grafo de commits estilo gitk para Vue 3. Back: `@greenborn/express-greenborn-git-graph`.

```vue
<GitRepoView v-model:zoom="zoom" :cargar="cargar" :directorio="ruta" />
```

```js
import { GitRepoView } from '@greenborn/vue-greenborn-git-graph'
import '@greenborn/vue-greenborn-git-graph/style.css'

// Devuelve { isRepo, rootPath, commits, branches, remotes, tags, total }; lanza si falla.
async function cargar({ maxCount }) { /* ... */ }
```

## Exportaciones

| Nombre | Qué es |
|---|---|
| `GitRepoView` | Panel completo: barra con zoom, actualización automática, referencias, detalle y paginación. |
| `GitGraph` | Solo el grafo (props `commits`, `branches`, `zoom`, `selectedHash`; evento `select`). |
| `useGitHistorial(cargar, opciones)` | Estado y paginación, para armar otra interfaz. |
| `computeLayout(commits)` | Asignación de carriles, sin Vue. |

Props de `GitRepoView`: `cargar` (obligatoria), `directorio`, `zoom`, `mensajeSinRepo`, `pageSize` (200), `autoRefreshMs` (10000).
Eventos: `update:zoom` y `datos` (cada carga correcta).

## Alcance

- `GitRepoView` requiere Bootstrap 5 cargado; `GitGraph` no.
- `cargar` se lee al montar: para cambiar de repositorio usar `:key`.
- El contenedor debe tener altura definida.
- Demo: `npm run dev` (puerto 5175), con `npm install` hecho también en el paquete back.
