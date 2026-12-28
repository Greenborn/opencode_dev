#!/usr/bin/env node
import { ejecutar } from '../src/cli/ejecutar.js'

try {
  process.exitCode = await ejecutar(process.argv.slice(2))
} catch (error) {
  console.error(error?.message ?? error)
  process.exitCode = 1
}
