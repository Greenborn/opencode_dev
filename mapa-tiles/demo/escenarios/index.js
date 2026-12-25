// Catálogo de escenarios. `tareas`: de qué depende cada uno. `tactil`: joysticks y botones de controles-juego.
const JOYSTICK = { joysticks: [{ accion: 'mover', lado: 'izquierda' }] };
const SALTO = { ...JOYSTICK, botones: [{ accion: 'saltar', texto: 'Saltar', tamano: 84, posicion: { derecha: 24, abajo: 28 } }] };

export const ESCENARIOS = [
  { id: 'ortogonal', titulo: 'Ortogonal cenital', descripcion: 'Mapa de 512 x 512 con cuatro capas, tiles animados, volteos y edición con el puntero.', tareas: ['T13', 'T22', 'T23'],
    ayuda: 'Arrastrar: mover · Rueda o pellizco: zoom · Tocar: cambiar un tile', cargar: () => import('./ortogonal.js') },
  { id: 'plataformas', titulo: 'Plataformas', descripcion: 'Vista lateral con parallax, pendientes, plataformas de un sentido y personaje.', tareas: ['T09', 'T16', 'T18', 'T23'],
    ayuda: 'Flechas o joystick: mover · Espacio o botón: saltar', tactil: SALTO, cargar: () => import('./plataformas.js') },
  { id: 'isometrico', titulo: 'Isométrico', descripcion: 'Rombo con edificios altos y personajes que pasan por delante y por detrás.', tareas: ['T13', 'T16', 'T24'],
    ayuda: 'Arrastrar: mover · Tocar: señalar un tile', cargar: () => import('./isometrico.js') },
  { id: 'escalonado', titulo: 'Isométrico escalonado', descripcion: 'Mapa escalonado en ambos ejes e índices.', tareas: ['T13', 'T24'],
    ayuda: 'Arrastrar: mover · Tocar: señalar un tile', cargar: () => import('./escalonado.js') },
  { id: 'hexagonal', titulo: 'Hexagonal', descripcion: 'Punta arriba y lado plano arriba, con vecinos y distancia bajo el puntero.', tareas: ['T13', 'T24'],
    ayuda: 'Arrastrar: mover · Tocar: señalar un tile', cargar: () => import('./hexagonal.js') },
  { id: 'infinito', titulo: 'Mundo infinito', descripcion: 'Terreno generado en un worker, con carga y descarte de chunks alrededor de la cámara.', tareas: ['T20', 'T25'],
    ayuda: 'Arrastrar para explorar en cualquier dirección', cargar: () => import('./infinito.js') },
  { id: 'autotile', titulo: 'Autotiling', descripcion: 'Pintar terreno y ver las reglas blob de 47, aristas, esquinas y hexagonal.', tareas: ['T08', 'T25'],
    ayuda: 'Tocar y arrastrar: pintar · Dos dedos: mover', cargar: () => import('./autotile.js') },
  { id: 'luz', titulo: 'Luz y niebla de guerra', descripcion: 'Visión del personaje, zonas exploradas y luces por tile.', tareas: ['T15', 'T17', 'T25'],
    ayuda: 'Flechas o joystick: mover', tactil: JOYSTICK, cargar: () => import('./luz.js') },
  { id: 'caminos', titulo: 'Caminos', descripcion: 'A* en un worker y campo de flujo para cientos de unidades.', tareas: ['T10', 'T16', 'T26'],
    ayuda: 'Tocar: elegir destino', cargar: () => import('./caminos.js') },
  { id: 'tiled', titulo: 'Mapa de Tiled', descripcion: 'Importación de .tmj y .tmx y conversión al formato binario, con tamaños comparados.', tareas: ['T07', 'T11', 'T26'],
    ayuda: 'Arrastrar: mover', cargar: () => import('./tiled.js') },
  { id: 'estres', titulo: 'Prueba de carga', descripcion: 'Capas, sprites, zoom, ruta de dibujo y densidad ajustables para medir el equipo.', tareas: ['T16', 'T18', 'T19', 'T26'],
    ayuda: 'Usar los controles del panel', cargar: () => import('./estres.js') },
];
