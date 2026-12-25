// HUD de métricas. Refresca el texto dos veces por segundo: escribir el DOM en cada cuadro alteraría lo que mide.
const $ = id => document.getElementById(id);
const ms = v => `${v.toFixed(2)} ms`;

export function crearHud({ medidorCuadro, medidorCpu, pantalla, controles }) {
  let ultimo = 0;
  return {
    actualizar(ahora, metricas) {
      if (ahora - ultimo < 500) return;
      ultimo = ahora;
      const media = medidorCuadro.media();
      $('hFps').textContent = media > 0 ? Math.round(1000 / media) : 0;
      $('hCuadro').textContent = ms(medidorCuadro.percentil(0.95));
      const { ancho, alto, dpr } = pantalla.medidas;
      $('hLienzo').textContent = `${Math.round(ancho * dpr)} x ${Math.round(alto * dpr)} (x${dpr.toFixed(1)})`;
      $('hEntrada').textContent = controles.dispositivo;
      // Sin escenario implementado no hay nada que medir: se dice, no se muestra un cero.
      $('hCpu').textContent = metricas ? ms(medidorCpu.percentil(0.95)) : 'sin datos';
      $('hDibujos').textContent = metricas ? metricas.dibujos : 'sin datos';
      $('hTiles').textContent = metricas ? metricas.instancias : 'sin datos';
      $('hChunks').textContent = metricas ? `${metricas.ranurasUsadas} / ${metricas.ranuras}` : 'sin datos';
      $('hMemoria').textContent = metricas ? `${(metricas.bytesGpu / 1048576).toFixed(1)} MiB` : 'sin datos';
    },
  };
}
