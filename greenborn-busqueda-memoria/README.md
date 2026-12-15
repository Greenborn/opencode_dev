# @greenborn/greenborn-busqueda-memoria

Índice de búsqueda en memoria para Node.js. Normaliza el texto (minúsculas, sin tildes, la ñ se conserva), busca por palabras con ranking AND/OR, ordena por precio con paginación estable, sugiere autocompletados y permite alta, baja y purga de entradas. Sin dependencias de runtime. Toda la lógica propia de un proyecto entra por opciones.

## Instalación

```bash
npm install @greenborn/greenborn-busqueda-memoria
```

## Uso

```js
const { crearBuscador } = require('@greenborn/greenborn-busqueda-memoria')

const buscador = crearBuscador({
  clave: (it) => `${it.product_id}|${it.branch_id}`, // obligatoria
  nombre: (it) => it.name,                          // texto buscable
  precio: (it) => it.price,                         // para ordenar
  palabrasVacias: ['de', 'la', 'el'],
})

buscador.reconstruir(filas)            // reemplaza todo el índice
buscador.agregar(item)                 // alta o reemplazo por clave
buscador.eliminar('prod-1|10')         // baja por clave
buscador.purgar((it) => it.date_time < limite) // quita por predicado

const resultados = buscador.ranking('leche 1l', 'precio_asc')
// [{ item, grupo: 1|2, coincidencias: n }, ...]
buscador.sugerencias('leche', 8)       // ['Leche', 'Leche Entera', ...]
```

## Opciones de `crearBuscador(opciones)`

| Opción | Default | Descripción |
|---|---|---|
| `clave(item)` | obligatoria | Identifica la entrada. `agregar` reemplaza la entrada con la misma clave. |
| `nombre(item)` | `item.nombre` | Texto buscable. Si no hay texto, la entrada se ignora. |
| `precio(item)` | `item.precio` | Precio para ordenar. |
| `precioNoDisponible` | `-1` | Valor de precio que significa "no disponible": va al final del orden. |
| `palabrasVacias` | `[]` | Palabras que se descartan del término si queda alguna otra. |
| `maxPalabras` | `5` | Tope de palabras por búsqueda. |
| `normalizar(texto)` | `normalizar` del paquete | Reemplaza la normalización (por ejemplo, otro idioma). |
| `desempatar(a, b)` | ninguno | Comparador extra tras el nombre normalizado y antes de la clave. |

## Métodos

| Método | Descripción |
|---|---|
| `reconstruir(items)` | Reemplaza el índice. Conserva varias entradas con la misma clave. |
| `agregar(item)` | Agrega o reemplaza por clave. `false` si faltan nombre o clave. |
| `eliminar(clave)` | Quita la clave. `true` si existía. |
| `purgar(predicado)` | Quita los items para los que `predicado(item)` es `true`. Devuelve los quitados. |
| `vaciar()` | Deja el índice en cero. |
| `tamanio` | Cantidad de entradas (getter). |
| `ranking(termino, orden)` | Búsqueda rankeada sin truncar (para paginar). |
| `sugerencias(termino, limite = 8)` | Nombres distintos que contienen todas las palabras. |

### Ranking

1. **Grupo 1**: la entrada contiene todas las palabras del término. **Grupo 2**: contiene alguna.
2. Dentro de cada grupo, más coincidencias primero.
3. Luego por precio: `orden = 'precio_desc'` descendente, cualquier otro valor ascendente. Sin precio disponible, al final.
4. Desempate fijo (nombre normalizado, `desempatar`, clave) para que la paginación no repita ni salte resultados.

Cada entrada aparece una sola vez. El item devuelto es el original, sin modificar.

## Funciones auxiliares

- `normalizar(texto)`: minúsculas, sin diacríticos, `-` y `_` como espacio, caracteres de sintaxis (`;{}()*/\`'"`) quitados, espacios colapsados.
- `tokenizar(termino, { palabrasVacias, maxPalabras, quitarVacias, normalizar })`: palabras normalizadas, sin repetir.

## Alcance y limitaciones

- El índice vive en memoria de un proceso. No es compartido entre instancias.
- Búsqueda por subcadena de palabras, sin tolerancia a errores de tipeo.
- `ranking` no pagina: el consumidor corta el resultado.
- No incluye persistencia ni carga desde base de datos: el proyecto llama a `reconstruir`.

## Tests

```bash
npm test
```
