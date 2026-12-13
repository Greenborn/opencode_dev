// Adaptador para Phaser. Trabaja con la escena que recibe: no importa Phaser ni fija su versión.

/**
 * Actualiza los controles en cada cuadro de la escena, antes de su update().
 * Conectar una sola escena a la vez. Se desconecta sola al cerrarse la escena.
 */
export function conectarEscena({ escena, controles }) {
  if (!escena || !controles) throw new TypeError('conectarEscena: faltan escena o controles');
  const actualizar = (tiempo, delta) => controles.actualizar(delta / 1000);
  const soltar = () => controles.soltarTodo();
  const desconectar = () => {
    escena.events.off('preupdate', actualizar);
    escena.events.off('pause', soltar);
    escena.events.off('sleep', soltar);
    escena.events.off('shutdown', desconectar);
  };
  escena.events.on('preupdate', actualizar);
  escena.events.on('pause', soltar);
  escena.events.on('sleep', soltar);
  escena.events.once('shutdown', desconectar);
  return desconectar;
}

/** Zoom con el que entra un área de `anchoVista` x `altoVista` en la pantalla. Puro. */
export function zoomVista(ancho, alto, anchoVista, altoVista) {
  return Math.min(ancho / anchoVista, alto / altoVista);
}

/**
 * Ajusta el zoom de la cámara para que siempre se vea al menos `anchoVista` x `altoVista` del mundo,
 * en un celular o en un monitor. Requiere el modo de escala Phaser.Scale.RESIZE.
 */
export function ajustarVista({ escena, anchoVista, altoVista, camara = escena.cameras.main }) {
  if (!(anchoVista > 0) || !(altoVista > 0)) throw new TypeError('ajustarVista: faltan anchoVista o altoVista');
  let factor = 1;
  const aplicar = () => camara.setZoom(zoomVista(escena.scale.width, escena.scale.height, anchoVista, altoVista) * factor);
  escena.scale.on('resize', aplicar);
  const soltar = () => escena.scale.off('resize', aplicar);
  escena.events.once('shutdown', soltar);
  aplicar();
  return {
    /** Zoom del jugador, encima del ajuste automático. */
    fijarFactor(f) {
      if (!(f > 0)) throw new TypeError('fijarFactor: el factor tiene que ser mayor que 0');
      factor = f; aplicar();
    },
    get factor() { return factor; },
    soltar,
  };
}
