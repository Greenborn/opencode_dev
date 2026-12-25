/** Ilustraciones de ejemplo, dibujadas acá (formas propias, sin fotos ni marcas de terceros). */
import sharp from 'sharp';

const DIBUJOS = {
  remera: '<path d="M330 250h140q130 90 260 0h140l180 160-110 140-90-60v460H350V490l-90 60-110-140z"/>',
  pantalon: '<path d="M380 180h440l60 840H690l-90-560-90 560H320z"/>',
  buzo: '<path d="M420 210q180 150 360 0l150 70 110 600H880l-60-330v470H380V550l-60 330H160l110-600z"/>',
  gorra: '<path d="M230 700q0-400 370-400t370 400zM230 730h900q-30 120-330 110H230z"/>',
  martillo: '<path d="M250 250h520q170 0 190 230-90-90-190-80v90H650v560H530V490H250z"/>',
  taladro: '<path d="M200 330h620v260H600l-60 90 60 330H390l-20-430H200zM840 420h200v80H840z"/>',
  destornillador: '<path d="M500 160h200v380H500zM565 540h70v440l-35 60-35-60z"/>',
  cinta: '<path d="M250 340h480a270 270 0 0 1 0 540H250zm480 150a120 120 0 1 0 0 240 120 120 0 0 0 0-240zM120 800h130v80H120z"/>',
  frasco: '<path d="M420 180h360v110H420zM370 330h460q60 40 60 140v530H310V470q0-100 60-140z"/>',
  queso: '<path d="M180 700 820 330q200 90 200 370v230H180z"/>',
  pan: '<path d="M180 620q0-270 420-270t420 270q0 80-90 90v220H270V710q-90-10-90-90z"/>',
  bolsa: '<path d="M370 270 440 180h320l70 90-50 80q190 190 180 450-10 220-360 220T240 800q-10-260 180-450z"/>',
  logo: '<circle cx="600" cy="600" r="420"/><path fill="#fff" d="M360 640 600 330l240 310-90 60-150-190-150 190zM390 780h420v80H390z"/>',
};

export async function dibujar(forma, { color, fondo, lado = 1200 }) {
  if (!Object.hasOwn(DIBUJOS, forma)) throw new Error(`No hay dibujo "${forma}"`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}" viewBox="0 0 1200 1200">`
    + `<rect width="1200" height="1200" fill="${fondo}"/><g fill="${color}">${DIBUJOS[forma]}</g></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

export async function banner({ color, fondo }) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="600" viewBox="0 0 1800 600">'
    + `<rect width="1800" height="600" fill="${fondo}"/><g fill="${color}">`
    + '<circle cx="1450" cy="300" r="240"/><circle cx="1150" cy="460" r="90" opacity=".6"/>'
    + '<path d="M0 600 420 180l300 300 170-150 260 270z" opacity=".35"/></g></svg>';
  return sharp(Buffer.from(svg)).png().toBuffer();
}
