#!/usr/bin/env node
/**
 * SEC-P — Runner de cenários de segurança preparatória.
 * Esperado: 31/31 aprovados. NÃO acessa banco — valida o contrato da lib.
 * Uso: node scripts/run-protocolo-seguranca-preparacao.mjs
 *
 * Mecânica (idêntica ao run-cenarios.mjs): transpila com o `typescript` do
 * projeto para ESM em diretório temporário e importa nativamente no Node.
 */
import { createRequire } from 'node:module'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const ts = require('typescript')

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const ARQUIVOS = [
  'src/lib/protocoloSegurancaPreparatoria.ts',
  'src/lib/protocoloSegurancaPreparatoria.cenarios.ts',
]
const OUT_NAME = (rel) => rel.replace(/[\\/]/g, '__').replace(/\.ts$/, '.mjs')

const outDir = mkdtempSync(join(tmpdir(), 'sec-p-'))
for (const rel of ARQUIVOS) {
  const code = await (await import('node:fs/promises')).readFile(join(ROOT, rel), 'utf8')
  const out = ts.transpileModule(code, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.ESNext,
      inlineSourceMap: false,
    },
  }).outputText
  writeFileSync(join(outDir, OUT_NAME(rel)), out)
}

const mod = await import(
  'file://' + join(outDir, OUT_NAME('src/lib/protocoloSegurancaPreparatoria.cenarios.ts'))
)
const resultados = mod.runCenariosSegurancaPreparatoria()

let aprovados = 0
const falhas = []
for (const r of resultados) {
  if (r.ok) aprovados++
  else falhas.push(`  ✗ ${r.cenario}${r.detalhe ? ' — ' + r.detalhe : ''}`)
}

console.log(`SEC-P: ${aprovados}/${resultados.length} cenários aprovados`)
rmSync(outDir, { recursive: true, force: true })
if (falhas.length > 0 || aprovados !== 31) {
  if (falhas.length > 0) {
    console.error('Falhas:')
    console.error(falhas.join('\n'))
  }
  process.exit(1)
}
