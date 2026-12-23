/**
 * RUNNER DOS CENÁRIOS — executa de verdade as funções puras dos cenários de
 * comissões, dos indicadores financeiros e do 13º salário e imprime o
 * resultado de cada um,
 * gravando também `scripts/cenarios-result.json` como evidência.
 *
 * Executado no início do build deste projeto (`npm run build` / `build:dev`),
 * pois a plataforma não roda suíte de testes formal. NÃO acessa o banco, NÃO
 * grava registros e NÃO faz parte do app em runtime.
 *
 * Mecânica: os módulos puros usam o alias '@/'. Cada arquivo-fonte é
 * transpilado com o próprio `typescript` do projeto (sem hacks de regex) e as
 * importações '@/x' são reescritas para caminhos relativos '.mjs' dentro de
 * `.qa-cenarios/`, que o Node importa nativamente como ESM. TODO módulo novo
 * alcançado por alguma suíte DEVE entrar em FILES (ou seu import '@/x' sobrevive
 * transpiled e explode em ERR_MODULE_NOT_FOUND no import do Node).
 */
import { readFileSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
const ts = require('typescript')

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = join(ROOT, '.qa-cenarios')
const RESULT_PATH = join(ROOT, 'scripts', 'cenarios-result.json')

const FILES = [
  'src/lib/utils.ts',
  'src/lib/archivedStatuses.ts',
  'src/lib/formatters.ts',
  'src/services/protocoloValidade.ts',
  'src/lib/comissoes.ts',
  'src/lib/comissaoMeta.ts',
  'src/lib/comissoes.cenarios.ts',
  'src/lib/comissoesColaboradores.ts',
  'src/lib/comissoesColaboradores.cenarios.ts',
  'src/lib/apuracaoCard.ts',
  'src/lib/equipePadrao.ts',
  'src/lib/protocoloIndicadores.ts',
  'src/lib/protocoloIndicadores.cenarios.ts',
  'src/lib/ccSalarios.cenarios.ts',
  'src/lib/ccParticipantes.ts',
  'src/lib/ccParticipantes.cenarios.ts',
  'src/lib/ccContracheque.ts',
  'src/lib/ccContracheque.cenarios.ts',
  'src/lib/ccCopiarMesAnterior.ts',
  'src/lib/ccCopiarMesAnterior.cenarios.ts',
  'src/lib/ccComissaoDsr.ts',
  'src/lib/ccComissaoDsr.cenarios.ts',
  'src/lib/ccContrachequeImpressao.ts',
  'src/lib/ccContrachequeImpressao.cenarios.ts',
  'src/lib/ccSalarioProporcional.ts',
  'src/lib/ccSalarioProporcional.cenarios.ts',
  'src/lib/ccSalarioProporcionalPersistencia.ts',
  'src/lib/ccSalarioProporcionalPersistencia.cenarios.ts',
  'src/lib/ccSalarioReferenciaManual.cenarios.ts',
  'src/lib/ccSalarioReferenciaUI.ts',
  'src/lib/ccSalarioReferenciaUI.cenarios.ts',
  'src/lib/ccOrdemLancamentos.ts',
  'src/lib/ccOrdemLancamentos.cenarios.ts',
  'src/lib/ccFerias.ts',
  'src/lib/ccDecimoTerceiro.ts',
  'src/lib/ccDecimoTerceiro.cenarios.ts',
  'src/lib/ccTributosDecimo.ts',
  'src/lib/ccTributosDecimo.cenarios.ts',
  'src/lib/ccTabelasTributos13o.ts',
  'src/lib/ccTabelasTributos13o.cenarios.ts',
  'src/lib/ccDecimoTerceiroIntegracao.ts',
  'src/lib/ccDecimoTerceiroIntegracao.cenarios.ts',
  'src/lib/ccDecimoTerceiroBase.ts',
  'src/lib/ccDecimoTerceiroBase.cenarios.ts',
  'src/lib/ccDecimoTerceiroComposicao.ts',
  'src/lib/ccDecimoTerceiroComposicao.cenarios.ts',
  'src/lib/protocoloSegurancaPreparatoria.ts',
  'src/lib/protocoloSegurancaPreparatoria.cenarios.ts',
  'src/lib/codigosCliente.ts',
  'src/lib/codigosCliente.integracao.ts',
  'src/lib/codigosCliente.cenarios.ts',
  'src/lib/codigosClienteUI.ts',
  'src/lib/codigosClienteUI.cenarios.ts',
  'src/lib/date-utils.ts',
  'src/lib/contratosAtendimento.ts',
  'src/lib/contratosAtendimento.cenarios.ts',
]

// Stub do cliente PocketBase: comissoes.ts importa 2 helpers puros de
// leadsAuxAcidente.ts, que por sua vez importa o cliente do banco (inaceitável
// fora do navegador). No runner, o import é trocado por um stub com as mesmas
// funções puras (cópias fiéis, sem acesso a banco).
const STUB_LEADS_AUX = `
export function normalizePhoneDigits(value) {
  return (value || '').replace(/\\D/g, '')
}
export function formatDateBR(value) {
  if (!value) return '—'
  const datePart = String(value).split(' ')[0].split('T')[0]
  const [y, m, d] = datePart.split('-')
  if (!y || !m || !d) return value
  return d + '/' + m + '/' + y
}
`
const STUB_FILES = {
  'src/services/leadsAuxAcidente.ts': STUB_LEADS_AUX,
}

const OUT_NAME = (rel) => rel.replace(/[\\/]/g, '__').replace(/\.ts$/, '.mjs')

/** Reescreve especificadores '@/x' e relativos para os módulos materializados. */
function rewriteSpec(spec, fromRel) {
  let targetRel
  if (spec.startsWith('@/')) {
    targetRel = 'src/' + spec.slice(2)
  } else if (spec.startsWith('.')) {
    targetRel = relative(ROOT, resolve(dirname(join(ROOT, fromRel)), spec)).replaceAll('\\', '/')
  } else {
    return null // pacote npm (clsx, tailwind-merge…) — mantém
  }
  targetRel = targetRel.replace(/\.ts$/, '')
  const outName = OUT_NAME(targetRel + '.ts')
  // Rewrites que apontam para um arquivo STUBADO não são descartadas: o stub é
  // materializado no OUT_DIR com o mesmo OUT_NAME (mesma assinatura de export).
  if (!FILES.some((f) => OUT_NAME(f) === outName) && !STUB_FILES[targetRel + '.ts']) return null
  return './' + outName
}

function transpile(rel) {
  const code = STUB_FILES[rel] ?? readFileSync(join(ROOT, rel), 'utf8')
  const out = ts.transpileModule(code, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.ESNext,
      inlineSourceMap: false,
    },
  }).outputText
  return out.replace(/from\s+['"]([^'"]+)['"]/g, (full, spec) => {
    const rewritten = rewriteSpec(spec, rel)
    return rewritten ? `from '${rewritten}'` : full
  })
}

mkdirSync(OUT_DIR, { recursive: true })
for (const rel of FILES) {
  writeFileSync(join(OUT_DIR, OUT_NAME(rel)), transpile(rel))
}
for (const rel of Object.keys(STUB_FILES)) {
  writeFileSync(join(OUT_DIR, OUT_NAME(rel)), transpile(rel))
}

const entry = `
import { writeFileSync } from 'node:fs'
const RESULT_PATH = ${JSON.stringify(RESULT_PATH)}
import { runCenariosComissoes } from './${OUT_NAME('src/lib/comissoes.cenarios.ts')}'
import { runCenariosIndicadores } from './${OUT_NAME('src/lib/protocoloIndicadores.cenarios.ts')}'
import { runCenariosColaboradores } from './${OUT_NAME('src/lib/comissoesColaboradores.cenarios.ts')}'
import { runCenariosContracheques } from './${OUT_NAME('src/lib/ccSalarios.cenarios.ts')}'
import { runCenariosParticipantes } from './${OUT_NAME('src/lib/ccParticipantes.cenarios.ts')}'
import { runCenariosContrachequeMensal } from './${OUT_NAME('src/lib/ccContracheque.cenarios.ts')}'
import { runCenariosCopiarMesAnterior } from './${OUT_NAME('src/lib/ccCopiarMesAnterior.cenarios.ts')}'
import { runCenariosComissaoDsr } from './${OUT_NAME('src/lib/ccComissaoDsr.cenarios.ts')}'
import { runCenariosImpressaoContracheque } from './${OUT_NAME('src/lib/ccContrachequeImpressao.cenarios.ts')}'
import { runCenariosSalarioProporcional } from './${OUT_NAME('src/lib/ccSalarioProporcional.cenarios.ts')}'
import { runCenariosPersistenciaProporcional } from './${OUT_NAME('src/lib/ccSalarioProporcionalPersistencia.cenarios.ts')}'
import { runCenariosSalarioReferenciaManual } from './${OUT_NAME('src/lib/ccSalarioReferenciaManual.cenarios.ts')}'
import { runCenariosSalarioReferenciaUI } from './${OUT_NAME('src/lib/ccSalarioReferenciaUI.cenarios.ts')}'
import { runCenariosOrdemLancamentos } from './${OUT_NAME('src/lib/ccOrdemLancamentos.cenarios.ts')}'
import { runCenariosDecimoTerceiro } from './${OUT_NAME('src/lib/ccDecimoTerceiro.cenarios.ts')}'
import { runCenariosTributosDecimo } from './${OUT_NAME('src/lib/ccTributosDecimo.cenarios.ts')}'
import { runCenariosDecimoTerceiroIntegracao } from './${OUT_NAME('src/lib/ccDecimoTerceiroIntegracao.cenarios.ts')}'
import { runCenariosDecimoTerceiroBase } from './${OUT_NAME('src/lib/ccDecimoTerceiroBase.cenarios.ts')}'
import { runCenariosDecimoTerceiroComposicao } from './${OUT_NAME('src/lib/ccDecimoTerceiroComposicao.cenarios.ts')}'
import { runCenariosDecimoTerceiroComposicaoSegunda } from './${OUT_NAME('src/lib/ccDecimoTerceiroComposicao.cenarios.ts')}'
import { runCenariosDecimoTerceiroComposicaoSegundaTributos } from './${OUT_NAME('src/lib/ccDecimoTerceiroComposicao.cenarios.ts')}'
import { runCenariosDecimoTerceiroComposicaoAjuste } from './${OUT_NAME('src/lib/ccDecimoTerceiroComposicao.cenarios.ts')}'

import { runCenariosTabelasTributos13o } from './${OUT_NAME('src/lib/ccTabelasTributos13o.cenarios.ts')}'
import { runCenariosSegurancaPreparatoria } from './${OUT_NAME('src/lib/protocoloSegurancaPreparatoria.cenarios.ts')}'

import { runCenariosCodigosCliente } from './${OUT_NAME('src/lib/codigosCliente.cenarios.ts')}'
import { runCenariosCodigosClienteUI } from './${OUT_NAME('src/lib/codigosClienteUI.cenarios.ts')}'
import { runCenariosContratosAtendimento } from './${OUT_NAME('src/lib/contratosAtendimento.cenarios.ts')}'
 
const falhas = []
const resultados = []
for (const [suite, run] of [
  ['COMISSOES', runCenariosComissoes],
  ['INDICADORES', runCenariosIndicadores],
  ['COMISSOES_F', runCenariosColaboradores],
  ['CONTRACHEQUES_C1', runCenariosContracheques],
  ['CONTRACHEQUES_P', runCenariosParticipantes],
  ['CONTRACHEQUES_C2', runCenariosContrachequeMensal],
  ['CONTRACHEQUES_C2B', runCenariosCopiarMesAnterior],
  ['COMISSAO_DSR', runCenariosComissaoDsr],
  ['CONTRACHEQUES_C2C', runCenariosImpressaoContracheque],
  ['CONTRACHEQUES_D1', runCenariosSalarioProporcional],
  ['CONTRACHEQUES_D2B2', runCenariosPersistenciaProporcional],
  ['CONTRACHEQUES_E1', runCenariosSalarioReferenciaManual],
  ['CONTRACHEQUES_E2', runCenariosSalarioReferenciaUI],
  ['CONTRACHEQUES_F2', runCenariosOrdemLancamentos],
  ['CONTRACHEQUES_B1', runCenariosDecimoTerceiro],
  ['CONTRACHEQUES_B1C', runCenariosTributosDecimo],
  ['CONTRACHEQUES_B2A1', runCenariosDecimoTerceiroIntegracao],
  ['CONTRACHEQUES_B2A3', runCenariosDecimoTerceiroBase],
  ['CONTRACHEQUES_B2A2A', runCenariosDecimoTerceiroComposicao],
  ['CONTRACHEQUES_B2A2B1', runCenariosDecimoTerceiroComposicaoSegunda],
  ['CONTRACHEQUES_B2A2B2', runCenariosDecimoTerceiroComposicaoSegundaTributos],
  ['CONTRACHEQUES_B2A2C', runCenariosDecimoTerceiroComposicaoAjuste],
  ['CONTRACHEQUES_B2C1', runCenariosTabelasTributos13o],
  ['SEGURANCA_PREPARATORIA', runCenariosSegurancaPreparatoria],
  ['CODIGOS_CLIENTE', runCenariosCodigosCliente],
  ['CODIGOS_CLIENTE_UI', runCenariosCodigosClienteUI],
  ['CONTRATOS_ATENDIMENTO', runCenariosContratosAtendimento],
]) {
  let lista = []
  try {
    lista = await run()
  } catch (erro) {
    // A exceção NÃO mata a execução: vira evidência ([EXCECAO]) e a suíte
    // seguinte roda normalmente; o build continua falhando no final se a
    // exceção marcou falha.
    resultados.push({
      suite,
      cenario: 'EXCEÇÃO NA SUÍTE',
      ok: false,
      detalhe: (erro && erro.stack ? String(erro.stack).split('\\n')[0] : String(erro)),
    })
    falhas.push(suite + ': EXCEÇÃO — ' + (erro && erro.message ? erro.message : String(erro)))
    console.log('[FALHOU] ' + suite + ' :: EXCEÇÃO NA SUÍTE :: ' + (erro && erro.message ? erro.message : String(erro)))
    continue
  }
  for (const r of lista) {
    resultados.push({ suite, ...r })
    const ok = r.ok === null ? 'MANUAL' : r.ok ? 'OK' : 'FALHOU'
    if (r.ok === false) falhas.push(suite + ': ' + r.cenario)
    console.log('[' + ok + '] ' + suite + ' :: ' + r.cenario + ' :: ' + r.detalhe)
  }
}
console.log('RESULTADO_JSON=' + JSON.stringify(resultados))
writeFileSync(RESULT_PATH, JSON.stringify(resultados, null, 2))
if (falhas.length) {
  console.error('CENÁRIOS COM FALHA: ' + falhas.join('; '))
  process.exit(1)
}
console.log('Todos os cenários executáveis passaram.')
`
writeFileSync(join(OUT_DIR, '__entry.mjs'), entry)

let resultados = []
try {
  await import(pathToFileURL(join(OUT_DIR, '__entry.mjs')).href)
} finally {
  try {
    resultados = JSON.parse(readFileSync(RESULT_PATH, 'utf8'))
  } catch {
    /* resultado é regravado abaixo */
  }
  writeFileSync(
    RESULT_PATH,
    JSON.stringify({ executadoEm: new Date().toISOString(), resultados }, null, 2),
  )
  rmSync(OUT_DIR, { recursive: true, force: true })
}
