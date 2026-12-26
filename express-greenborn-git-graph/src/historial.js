import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const ejecutar = promisify(execFile)
export const MAX_COMMITS = 5000

// Separadores de control (US / RS) para que cualquier texto del mensaje sea seguro.
const FS = '\x1f'
const RS = '\x1e'

export class ErrorGitGraph extends Error {
  constructor(status, message) {
    super(message)
    this.name = 'ErrorGitGraph'
    this.status = status
  }
}

async function git(cwd, args) {
  const { stdout } = await ejecutar('git', args, { cwd, encoding: 'utf-8', maxBuffer: 50 * 1024 * 1024 })
  return stdout
}

const lineas = (texto) => texto.split('\n').filter(Boolean)

// Clasifica la decoración completa (--decorate=full) de un commit.
function leerRefs(decoracion) {
  const res = { branches: [], remotes: [], tags: [], isHead: false }
  for (let ref of decoracion.split(', ').map((r) => r.trim()).filter(Boolean)) {
    if (ref === 'HEAD') { res.isHead = true; continue }
    if (ref.startsWith('HEAD -> ')) { res.isHead = true; ref = ref.slice(8) }
    if (ref.startsWith('tag: refs/tags/')) res.tags.push(ref.slice(15))
    else if (ref.startsWith('refs/heads/')) res.branches.push(ref.slice(11))
    // refs/remotes/<remoto>/HEAD es un alias de otra rama remota.
    else if (ref.startsWith('refs/remotes/') && !ref.endsWith('/HEAD')) res.remotes.push(ref.slice(13))
  }
  return res
}

// Raíz del repositorio que contiene `cwd`, o null si no es un repositorio.
export async function raizRepositorio(cwd) {
  try {
    return (await git(cwd, ['rev-parse', '--show-toplevel'])).trim()
  } catch (err) {
    console.log(`[git-graph] ${JSON.stringify(cwd)} no es un repositorio Git:`, err.message)
    return null
  }
}

export async function leerHistorial(cwd, { maxCount } = {}) {
  const limit = Number(maxCount)
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_COMMITS) {
    throw new ErrorGitGraph(400, `maxCount debe ser un entero entre 1 y ${MAX_COMMITS}`)
  }
  if (!cwd) throw new ErrorGitGraph(400, 'El directorio del repositorio es requerido')

  const [log, refsRemotas, refsLocales, refsTags, cuenta] = await Promise.all([
    git(cwd, [
      'log', '--all', '--date-order', `--max-count=${limit}`, '--decorate=full',
      '--date=format:%Y-%m-%d %H:%M',
      `--format=%H${FS}%h${FS}%s${FS}%an${FS}%ad${FS}%P${FS}%D${RS}`,
    ]),
    git(cwd, ['for-each-ref', 'refs/remotes', '--format=%(refname)']),
    git(cwd, ['for-each-ref', 'refs/heads', '--format=%(HEAD)\t%(refname:short)']),
    git(cwd, ['for-each-ref', 'refs/tags', '--format=%(refname:short)\t%(objectname)']),
    git(cwd, ['rev-list', '--all', '--count']),
  ])

  const commits = []
  for (const registro of log.split(RS)) {
    const linea = registro.replace(/^\n+/, '')
    if (!linea) continue
    const [hash, shortHash, message, author, date, padres, decoracion] = linea.split(FS)
    const parents = padres.split(' ').filter(Boolean)
    commits.push({ hash, shortHash, message, author, date, parents, ...leerRefs(decoracion) })
  }

  return {
    commits,
    branches: lineas(refsLocales).map((l) => {
      const [marca, name] = l.split('\t')
      return { name, isCurrent: marca === '*' }
    }),
    remotes: lineas(refsRemotas).filter((r) => !r.endsWith('/HEAD')).map((r) => r.slice(13)),
    tags: lineas(refsTags).map((l) => {
      const [name, commitHash] = l.split('\t')
      return { name, commitHash }
    }),
    // Total de commits para saber si hay más por cargar.
    total: Number(cuenta.trim()),
  }
}
