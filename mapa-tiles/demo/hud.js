// HUD de métricas y gráfico de tiempos de cuadro. Se refresca dos veces por segundo: escribir el DOM en cada
// cuadro alteraría lo que mide.
const $ = id => document.getElementById(id);
const ms = v => `${v.toFixed(2)} ms`;
const BARRAS = 120;
const TOPE_MS = 50;           // alto del gráfico
const OBJETIVO_MS = 16.7;

export function crearHud({ medidorCuadro, medidorCpu, lienzo, controles }) {
  const grafico = $('grafico'), ctx = grafico.getContext('2d');
  const tiempos = new Float32Array(BARRAS);
  let siguiente = 0;

  function dibujarGrafico() {
    const { width: ancho, height: alto } = grafico;
    ctx.clearRect(0, 0, ancho, alto);
    const paso = ancho / BARRAS;
    // Del más viejo al más nuevo, de izquierda a derecha.
    for (let i = 0; i < BARRAS; i++) {
      const v = tiempos[(siguiente + i) % BARRAS];
      const h = Math.min(alto, v / TOPE_MS * alto);
      ctx.fillStyle = v <= OBJETIVO_MS * 1.15 ? '#6fcf7a' : v <= OBJETIVO_MS * 2.1 ? '#ffcf70' : '#ff7a6b';
      ctx.fillRect(i * paso, alto - h, paso, h);
    }
    ctx.fillStyle = '#ffffff66';
    ctx.fillRect(0, alto - OBJETIVO_MS / TOPE_MS * alto, ancho, 1);
  }

  return {
    registrar(msCuadro) {
      tiempos[siguiente] = msCuadro;
      siguiente = (siguiente + 1) % BARRAS;
    },
    verGrafico(visible) { grafico.hidden = !visible; },
    actualizar(metricas) {
      const media = medidorCuadro.media();
      $('hFps').textContent = media > 0 ? Math.round(1000 / media) : 0;
      $('hCuadro').textContent = ms(medidorCuadro.percentil(0.95));
      $('hLienzo').textContent = `${lienzo.width} x ${lienzo.height}`;
      $('hEntrada').textContent = controles.dispositivo;
      // Sin escenario implementado no hay nada que medir: se dice, no se muestra un cero.
      $('hCpu').textContent = metricas ? ms(medidorCpu.percentil(0.95)) : 'sin datos';
      $('hRuta').textContent = metricas ? metricas.ruta : 'sin datos';
      $('hDibujos').textContent = metricas ? metricas.dibujos : 'sin datos';
      $('hTiles').textContent = metricas ? metricas.instancias : 'sin datos';
      $('hChunks').textContent = metricas ? `${metricas.ranurasUsadas} / ${metricas.ranuras}` : 'sin datos';
      $('hMemoria').textContent = metricas ? `${(metricas.bytesGpu / 1048576).toFixed(1)} MiB` : 'sin datos';
      if (!$('hud').hidden && !grafico.hidden) dibujarGrafico();
    },
  };
}
