// Isométrico escalonado (rombos en filas o columnas desplazadas), con selectores de eje e índice.
// Contrato de un escenario: PLAN_MAPA_TILES.md, sección 5.12. Tarea T24.
// Parámetros de la URL: ?eje=x|y y ?indice=par|impar.
import { isometricaEscalonada } from '@greenborn/mapa-tiles/proyecciones';
import { crearEscenaEdificios } from './isometrico.js';

/**
 * Selectores de eje e índice guardados en la URL. Cambiar uno recarga la página: la proyección, el atlas y el mapa
 * se crean de nuevo sin restos del anterior.
 * @returns {{eje:string, indice:string}} sin validar: lo hace la proyección
 */
export function selectoresEjeIndice(opciones) {
  const parametros = new URLSearchParams(location.search);
  const pedidoEje = parametros.get('eje'), pedidoIndice = parametros.get('indice');
  const elegido = { eje: pedidoEje === null ? 'y' : pedidoEje, indice: pedidoIndice === null ? 'impar' : pedidoIndice };
  const cambiar = (nombre, valor) => {
    parametros.set(nombre, valor);
    location.assign(`?${parametros}`);
  };
  opciones.agregar({ tipo: 'selector', etiqueta: 'Eje', valor: elegido.eje, lista: [{ valor: 'y', texto: 'y (filas)' }, { valor: 'x', texto: 'x (columnas)' }], alCambiar: v => cambiar('eje', v) });
  opciones.agregar({ tipo: 'selector', etiqueta: 'Índice desplazado', valor: elegido.indice, lista: ['impar', 'par'], alCambiar: v => cambiar('indice', v) });
  return elegido;
}

export function iniciar(contexto) {
  const { eje, indice } = selectoresEjeIndice(contexto.opciones);
  const proyeccion = isometricaEscalonada({ anchoTile: 64, altoTile: 32, eje, indice });
  // En el eje y las filas miden media celda de alto; en el eje x, las columnas media celda de ancho.
  const medidas = eje === 'y' ? { ancho: 16, alto: 44 } : { ancho: 32, alto: 22 };
  return crearEscenaEdificios(contexto, { proyeccion, ...medidas });
}
