# @greenborn/controles-juego

Controles y marco de pantalla para juegos web que tienen que andar igual en celular y en escritorio.
El juego define **acciones** (`mover`, `saltar`, `mirar`) y las lee por nombre; el paquete las alimenta
desde teclado, mouse, pantalla táctil o gamepad.

- Núcleo sin dependencias. Adaptadores para three.js (`/three`) y Phaser (`/phaser`), que tampoco los importan: trabajan con los objetos que reciben.
- Joysticks (flotantes o fijos) y botones en pantalla, con multitoque, pellizco, toque y vibración.
- Detecta el dispositivo en uso y muestra u oculta los controles táctiles en el momento.
- Orientación, pantalla completa, áreas seguras, densidad de píxeles y pausa coordinada.

No incluye bucle de juego, escenas, física ni assets.

## Uso

```js
import { crearMarco, WASD_Y_FLECHAS, BOTONES_GAMEPAD as G } from '@greenborn/controles-juego';

const marco = crearMarco({
  contenedor: document.getElementById('juego'),   // el elemento que contiene el canvas, con tamaño propio
  pantalla: { orientacion: 'apaisado' },
  acciones: {
    mover:  { tipo: 'vector', teclas: WASD_Y_FLECHAS, gamepad: 'izquierdo' },
    mirar:  { tipo: 'delta', mouse: true, tactil: true, gamepad: 'derecho' },
    zoom:   { tipo: 'escala', mouse: true, tactil: true },
    correr: { tipo: 'boton', teclas: ['ShiftLeft'], gamepad: [G.LB] },
    saltar: { tipo: 'boton', teclas: ['Space'], gamepad: [G.A] },
    pausa:  { tipo: 'boton', teclas: ['KeyP'], gamepad: [G.INICIO], enPausa: true },
  },
  mouse: { modo: 'arrastre' },
  tactil: {
    joysticks: [{ accion: 'mover', accionTope: 'correr' }],
    botones: [{ accion: 'saltar', texto: 'Saltar', tamano: 84, posicion: { derecha: 24, abajo: 28 } }],
  },
});
const { controles } = marco;

function cuadro(dt) {              // dt en segundos
  controles.actualizar(dt);        // una vez por cuadro, también en pausa
  if (controles.presionado('pausa')) marco.alternarPausa();
  if (marco.pausado) return;
  const { x, y } = controles.vector('mover');
  if (controles.presionado('saltar')) saltar();
}
```

`crearControles` y `crearPantalla` también se pueden usar por separado.

## Acciones

| Tipo | Lectura | Orígenes |
|---|---|---|
| `vector` | `vector(a)` → `{ x, y }`, módulo hasta 1; x derecha, y abajo | `teclas: { arriba, abajo, izquierda, derecha }`, `gamepad: 'izquierdo' \| 'derecho'` (el izquierdo suma la cruceta), joysticks |
| `boton` | `activo(a)`, `presionado(a)`, `soltado(a)` | `teclas: [code]`, `mouse: [0]`, `gamepad: [índice]`, botones en pantalla |
| `delta` | `delta(a)` → radianes desde el cuadro anterior | `mouse: true`, `tactil: true` (arrastrar), `gamepad: 'derecho'` |
| `escala` | `escala(a)` → factor desde el cuadro anterior, 1 sin cambio | `mouse: true` (rueda), `tactil: true` (pellizco) |

- Las teclas son `KeyboardEvent.code`: WASD queda en el mismo lugar con cualquier distribución.
- `enPausa: true` mantiene viva una acción `boton` mientras los controles están deshabilitados.
- Un toque más corto que un cuadro no se pierde: `presionado` da `true` en el siguiente.

## Opciones

**`mouse`**: `modo` (`'ninguno'` por defecto, `'arrastre'`, `'bloqueo'`), `sensibilidad` (rad/px), `botonArrastre`, `pasoRueda`.
Con `'bloqueo'`, el primer clic captura el mouse y no dispara acciones.

**`gamepad`**: `zonaMuerta` (0.18), `sensibilidad` (2.6 rad/s). Solo mandos con mapeo estándar.

**`tactil`**:
- `mostrar`: `'auto'` (según el último dispositivo usado), `'siempre'` o `'nunca'`.
- `joysticks[]`: `accion`, `lado` (`'izquierda'`), `modo` (`'flotante'` o `'fijo'`), `zonaMuerta`, `altoZona` (fracción de la pantalla que captura el flotante, 0.65), `accionTope` (botón que se activa al tope) y `umbralTope`.
- `botones[]`: `accion`, `texto`, `etiqueta`, `tamano` (px) y `posicion` (`izquierda`, `derecha`, `arriba`, `abajo` en px).
- `sensibilidad` (rad/px), `vibrar`.

**`pantalla`**: `orientacion` (`'libre'`, `'apaisado'`, `'vertical'`), `dprMaximo` (2), `textoGirar`, `elementoCompleto` (el contenedor, por defecto).

**`reanudarAlVolver`** (`false`): si es `true`, al volver a la pestaña el juego sigue solo.

## Eventos

`on(evento, fn)` devuelve la función para desuscribirse.

| Objeto | Evento | Datos |
|---|---|---|
| `marco` | `pausa` | `{ pausado, motivos }`; motivos: `manual`, `girar`, `oculta` |
| `controles` | `dispositivo` | `{ dispositivo }`: `escritorio`, `tactil` o `gamepad` |
| `controles` | `toque` | `{ x, y }` en px del contenedor (toque o clic sin arrastre) |
| `controles` | `bloqueo` | `{ bloqueado }` (captura del mouse) |
| `pantalla` | `cambio` | `{ ancho, alto, dpr, tactil }` |
| `pantalla` | `girar`, `completa` | `{ girar }`, `{ completa }` |

`pantalla.alternarCompleta()` tiene que llamarse dentro de un clic o toque.

## three.js

```js
import { ajustarRenderer, crearCamaraOrbital, direccionMundo } from '@greenborn/controles-juego/three';

ajustarRenderer({ renderer, camara, pantalla: marco.pantalla });
const orbita = crearCamaraOrbital({ camara, controles, mirar: 'mirar', zoom: 'zoom' });

// En cada cuadro, después de controles.actualizar(dt):
const dir = direccionMundo(controles.vector('mover'), orbita.giro);   // { x, z } en el suelo
orbita.actualizar(jugador.position);
```

Para primera persona, `crearCamaraPrimeraPersona` con `mouse: { modo: 'bloqueo' }`.

## Phaser

```js
import { conectarEscena, ajustarVista } from '@greenborn/controles-juego/phaser';

create() {
  conectarEscena({ escena: this, controles });   // llama a controles.actualizar() antes de cada update()
  this.vista = ajustarVista({ escena: this, anchoVista: 640, altoVista: 420 });
}
```

`ajustarVista` necesita `scale: { mode: Phaser.Scale.RESIZE }`. Conectar una sola escena a la vez.
En ese modo Phaser dibuja a 1 píxel por píxel CSS: en pantallas de alta densidad se ve menos nítido que three.js.

## Interfaz propia

Los botones, enlaces y campos dentro del contenedor no mueven el juego. Para otros elementos, agregar `data-cj-ignorar`.

Variables CSS: `--cj-acento`, `--cj-fondo`, `--cj-borde`, `--cj-texto`, `--cj-texto-activo`, `--cj-opacidad`,
`--cj-opacidad-boton`, `--cj-fuente`, `--cj-fondo-girar`, `--cj-z`, `--cj-z-girar`.

## Protección de la partida

`protegerPartida({ enPartida: () => !marco.pausado })` pide confirmación antes de cerrar o recargar y, en pantalla
completa con Chrome o Edge, evita que Ctrl+W cierre la pestaña.

## Limitaciones

- iPhone no permite pantalla completa ni bloquear la orientación desde una página: queda el aviso de giro.
- El gamepad puede requerir HTTPS (o `localhost`), según el navegador.
- No incluye pantalla para reasignar teclas.

## Demo

```bash
npm install
npm run demo         # http://localhost:5175
npm run demo:movil   # igual, visible desde la red local para probar con un celular
```

El mismo mini juego en three.js y en Phaser (`?motor=phaser`).

## Tests

`npm test`

## Licencia

MIT.
