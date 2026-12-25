// Relevamiento de los paquetes del monorepo: workflow de publicación y estado en npm.
//   node scripts/publicaciones.mjs doc           regenera docs/PUBLICACION.md
//   node scripts/publicaciones.mjs prefijo <dir> prefijo de tag del workflow de un paquete
import { execFile } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const ejecutar = promisify(execFile)
export const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..')

function workflows() {
  const carpeta = join(RAIZ, '.github', 'workflows')
  const porDir = new Map()
  for (const archivo of readdirSync(carpeta).filter((f) => /^publish-.*\.ya?ml$/.test(f))) {
    const texto = readFileSync(join(carpeta, archivo), 'utf8')
    const dir = texto.match(/working-directory:\s*(\S+)/)?.[1]
    const prefijo = texto.match(/^\s*-\s*'([^']+-v)\*'/m)?.[1]
    if (!dir || !prefijo) throw new Error(`${archivo}: falta working-directory o el patrón del tag`)
    porDir.set(dir, { archivo, prefijo })
  }
  return porDir
}

export function paquetes() {
  const porDir = workflows()
  return readdirSync(RAIZ, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith('.') && existsSync(join(RAIZ, e.name, 'package.json')))
    .map((e) => {
      const pkg = JSON.parse(readFileSync(join(RAIZ, e.name, 'package.json'), 'utf8'))
      return { dir: e.name, nombre: pkg.name, version: pkg.version, privado: pkg.private === true, workflow: porDir.get(e.name) ?? null }
    })
    .filter((p) => !p.privado)
    .sort((a, b) => a.dir.localeCompare(b.dir))
}

// Versiones publicadas; [] si el paquete no existe en npm. Otros errores (red, registro) se propagan.
export async function versionesNpm(nombre) {
  try {
    const { stdout } = await ejecutar('npm', ['view', nombre, 'versions', '--json'], { timeout: 30000 })
    return [JSON.parse(stdout)].flat()
  } catch (error) {
    if (`${error.stdout}${error.stderr}`.includes('E404')) {
      console.error(`[npm] ${nombre}: no existe en el registro`)
      return []
    }
    throw new Error(`No se pudo consultar ${nombre} en npm: ${error.stderr || error.message}`)
  }
}

export function estado(p) {
  if (p.publicadas.includes(p.version)) return 'publicado'
  if (p.publicadas.length === 0) return 'primera-publicacion'
  return p.workflow ? 'pendiente' : 'pendiente-sin-workflow'
}

export async function relevar() {
  const lista = paquetes()
  const resultado = []
  // De a 8 para no saturar el registro
  for (let i = 0; i < lista.length; i += 8) {
    resultado.push(...await Promise.all(lista.slice(i, i + 8).map(async (p) => {
      const conVersiones = { ...p, publicadas: await versionesNpm(p.nombre) }
      return { ...conVersiones, npm: conVersiones.publicadas.at(-1) ?? null, estado: estado(conVersiones) }
    })))
  }
  return resultado
}

const ETIQUETAS = {
  publicado: 'Al día',
  pendiente: '**Pendiente** (`publicar.sh`)',
  'pendiente-sin-workflow': '**Pendiente, falta workflow**',
  'primera-publicacion': '**Sin publicar** (primera publicación manual)',
}

function documento(lista) {
  const conWorkflow = lista.filter((p) => p.workflow).length
  const cuenta = (e) => lista.filter((p) => p.estado === e).length
  const filas = lista.map((p) => {
    const wf = p.workflow ? `\`${p.workflow.archivo}\`` : '—'
    const tag = p.workflow ? `\`${p.workflow.prefijo}${p.version}\`` : '—'
    return `| \`${p.dir}\` | ${p.version} | ${p.npm ?? '—'} | ${wf} | ${tag} | ${ETIQUETAS[p.estado]} |`
  })
  return `# Publicación automática: cobertura de GitHub Actions

<!-- Archivo generado: no editar a mano. Regenerar con \`node scripts/publicaciones.mjs doc\`. -->

Estado relevado el ${new Date().toLocaleDateString('sv-SE')} contra el registro de npm.

## Resumen

- Paquetes publicables: ${lista.length}
- Con workflow de publicación: ${conWorkflow}
- Sin workflow: ${lista.length - conWorkflow}
- Al día en npm: ${cuenta('publicado')}
- Pendientes con workflow: ${cuenta('pendiente')}
- Pendientes sin workflow: ${cuenta('pendiente-sin-workflow')}
- Nunca publicados: ${cuenta('primera-publicacion')}

## Cómo publicar un paquete con workflow

1. Subir la versión en su \`package.json\`, commitear y tener el commit listo para subir.
2. Desde la carpeta del paquete: \`./publicar.sh --dry-run\` para ver las verificaciones y \`./publicar.sh\` para publicar.

El script crea el tag \`<prefijo><versión>\`, lo sube a \`origin\` (lo que dispara el workflow) y espera a que la versión aparezca en npm. Opciones: \`--si\` (no pedir confirmación) y \`--no-esperar\`.

## Página de publicaciones pendientes

\`node scripts/publicaciones-cli.mjs\` levanta un servidor local (solo \`127.0.0.1\`) y abre en el navegador una página con las publicaciones pendientes, desde la que se pueden verificar y publicar los paquetes con workflow (usa \`scripts/publicar-paquete.sh\`). Opciones: \`--no-abrir\`, \`--port <n>\` y \`--help\`. Se detiene con Ctrl+C. El enlace incluye un token que cambia en cada ejecución.

## Cómo sumar un paquete sin workflow

1. Si nunca se publicó, hacer la primera publicación manual (ver la excepción de tokens en \`AGENTS.md\`).
2. Crear \`.github/workflows/publish-<nombre>.yml\` tomando como base uno existente (el paquete necesita \`repository\`, \`files\` y \`package-lock.json\` versionado).
3. Configurar el trusted publisher en npmjs.com (owner \`Greenborn\`, repo \`opencode_dev\`, nombre del archivo del workflow).
4. Copiar en la carpeta del paquete el \`publicar.sh\` de otro paquete (es el mismo en todos).
5. Regenerar este documento.

## Cobertura

| Paquete | Local | npm | Workflow | Tag de la versión local | Estado |
|---|---|---|---|---|---|
${filas.join('\n')}
`
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [accion, argumento] = process.argv.slice(2)
  if (accion === 'doc') {
    writeFileSync(join(RAIZ, 'docs', 'PUBLICACION.md'), documento(await relevar()))
    console.log('docs/PUBLICACION.md actualizado')
  } else if (accion === 'prefijo' && argumento) {
    const wf = workflows().get(argumento)
    if (!wf) {
      console.error(`${argumento} no tiene workflow de publicación`)
      process.exit(1)
    }
    console.log(wf.prefijo)
  } else {
    console.error('Uso: node scripts/publicaciones.mjs doc | prefijo <dir>')
    process.exit(1)
  }
}
