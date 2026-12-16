
import { writeFileSync } from 'node:fs'
const RESULT_PATH = "/app/pods/contratos-fechados-gasparotto-b07d7/scripts/cenarios-result.json"
import { runCenariosComissoes } from './src__lib__comissoes.cenarios.mjs'
import { runCenariosIndicadores } from './src__lib__protocoloIndicadores.cenarios.mjs'
import { runCenariosColaboradores } from './src__lib__comissoesColaboradores.cenarios.mjs'
import { runCenariosContracheques } from './src__lib__ccSalarios.cenarios.mjs'
import { runCenariosParticipantes } from './src__lib__ccParticipantes.cenarios.mjs'
import { runCenariosContrachequeMensal } from './src__lib__ccContracheque.cenarios.mjs'
import { runCenariosCopiarMesAnterior } from './src__lib__ccCopiarMesAnterior.cenarios.mjs'
import { runCenariosComissaoDsr } from './src__lib__ccComissaoDsr.cenarios.mjs'
import { runCenariosImpressaoContracheque } from './src__lib__ccContrachequeImpressao.cenarios.mjs'
import { runCenariosSalarioProporcional } from './src__lib__ccSalarioProporcional.cenarios.mjs'
import { runCenariosPersistenciaProporcional } from './src__lib__ccSalarioProporcionalPersistencia.cenarios.mjs'
import { runCenariosSalarioReferenciaManual } from './src__lib__ccSalarioReferenciaManual.cenarios.mjs'
import { runCenariosSalarioReferenciaUI } from './src__lib__ccSalarioReferenciaUI.cenarios.mjs'
import { runCenariosOrdemLancamentos } from './src__lib__ccOrdemLancamentos.cenarios.mjs'
import { runCenariosDecimoTerceiro } from './src__lib__ccDecimoTerceiro.cenarios.mjs'
import { runCenariosTributosDecimo } from './src__lib__ccTributosDecimo.cenarios.mjs'
import { runCenariosDecimoTerceiroIntegracao } from './src__lib__ccDecimoTerceiroIntegracao.cenarios.mjs'
import { runCenariosDecimoTerceiroBase } from './src__lib__ccDecimoTerceiroBase.cenarios.mjs'
import { runCenariosDecimoTerceiroComposicao } from './src__lib__ccDecimoTerceiroComposicao.cenarios.mjs'
import { runCenariosDecimoTerceiroComposicaoSegunda } from './src__lib__ccDecimoTerceiroComposicao.cenarios.mjs'
import { runCenariosDecimoTerceiroComposicaoSegundaTributos } from './src__lib__ccDecimoTerceiroComposicao.cenarios.mjs'
import { runCenariosDecimoTerceiroComposicaoAjuste } from './src__lib__ccDecimoTerceiroComposicao.cenarios.mjs'

import { runCenariosTabelasTributos13o } from './src__lib__ccTabelasTributos13o.cenarios.mjs'
import { runCenariosSegurancaPreparatoria } from './src__lib__protocoloSegurancaPreparatoria.cenarios.mjs'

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
      detalhe: (erro && erro.stack ? String(erro.stack).split('\n')[0] : String(erro)),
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
