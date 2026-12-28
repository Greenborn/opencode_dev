// Demo de @greenborn/greenborn-voces: usa la API del paquete para generar un WAV.
//   npm run cli -- instalar vits-piper-es_ES-davefx-medium-int8
//   npm run demo -- "Hola, esto es una prueba."
// Los modelos y audios quedan en demo/datos y demo/audios, ignorados por git.
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { crearBarraProgreso, crearMotor, guardarWav, listarInstalados, listarModelos } from '../src/index.js'

const directorioDatos = join(import.meta.dirname, 'datos')
const texto = process.argv.slice(2).join(' ') || 'Hola, soy una voz generada localmente con Greenborn Voces.'
const instalados = await listarInstalados({ directorioDatos })
if (!instalados.length) {
  console.error('No hay modelos instalados en demo/datos.')
  console.error('Instalá uno primero: npm run cli -- instalar vits-piper-es_ES-davefx-medium-int8 --directorio demo/datos')
  process.exit(1)
}
const modelo = instalados[0]
const motor = await crearMotor({ modelo: modelo.id, directorioDatos })
const barra = crearBarraProgreso()
const audio = await motor.generar({
  texto,
  alProgresar: (info) => {
    if (info.etapa === 'generando') barra.actualizar(info.fraccion, info.voz)
  },
})
barra.terminar()
await mkdir(join(import.meta.dirname, 'audios'), { recursive: true })
const ruta = join(import.meta.dirname, 'audios', 'ejemplo.wav')
await guardarWav(ruta, audio)
console.log(`Modelo: ${modelo.nombre}`)
console.log(`Voz: ${audio.voz}`)
console.log(`Duración: ${audio.duracion.toFixed(2)} s`)
console.log(`Archivo: ${ruta}`)
console.log(`Modelos disponibles:`)
for (const m of await listarModelos({ directorioDatos })) {
  console.log(`  ${m.instalado ? '*' : ' '} ${m.id} — ${m.nombre} (~${m.tamanoMB} MB)`)
}
