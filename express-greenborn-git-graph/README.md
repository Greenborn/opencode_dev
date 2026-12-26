# @greenborn/express-greenborn-git-graph

Lectura del historial Git para dibujar un grafo de commits. Front: `@greenborn/vue-greenborn-git-graph`.

```js
import { createGitGraphRouter, ErrorGitGraph } from '@greenborn/express-greenborn-git-graph'

app.use(express.json())
app.use('/api/git-graph', autenticar, createGitGraphRouter({
  resolverDirectorio: async (req) => {
    const dir = await directorioDelUsuario(req)
    if (!dir) throw new ErrorGitGraph(404, 'Sin directorio de trabajo')
    return dir
  },
}))
```

## API

`POST /` con `{ maxCount }` (entero de 1 a 5000, obligatorio) responde
`{ success, commits, branches, remotes, tags, total, error }`.
Cada commit: `{ hash, shortHash, message, author, date, parents, branches, remotes, tags, isHead }`.

También se exportan `leerHistorial(cwd, { maxCount })` y `raizRepositorio(cwd)`.

## Alcance

- Solo lectura; ejecuta `git` con `execFile` (sin shell). Requiere `git` en el servidor.
- No autentica: montarlo detrás del middleware del proyecto. `resolverDirectorio` decide qué directorios se pueden leer.
