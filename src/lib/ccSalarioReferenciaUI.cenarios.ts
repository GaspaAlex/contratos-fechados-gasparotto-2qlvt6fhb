/**
 * CENÁRIOS — CONTRACHEQUES E2: EDIÇÃO DO SALÁRIO DE REFERÊNCIA (INTERFACE)
 * ========================================================================
 * Função PURA executada de verdade no prebuild (scripts/run-cenarios.mjs).
 * Nada toca o banco — exercita as REGRAS DE TELA do C4-E2 exatamente como o
 * ContrachequeMensal as usa, via src/lib/ccSalarioReferenciaUI.ts (mesmas
 * funções chamadas pela interface), sobre a camada C4-E1 e o MOTOR REAL:
 *
 *   EF-A  integral SEM referência manual = comportamento atual (cadastro)
 *   EF-B  integral COM referência manual = vencimento é a própria referência
 *   EF-C  proporcional SEM referência manual = motor sobre o salário do cadastro
 *   EF-D  proporcional COM referência manual = motor sobre a referência
 *   EF-E  Beatriz 08/2026: ref. 1621,00 + 6 dias ÷30 → aplicado 324,20 (motor real)
 *   EF-F  ida-e-volta Beatriz: salvar → ler idêntico (1621,00/6/30/324,20)
 *   EF-G  remover ajuste: salvar de volta ao cadastro (campo null) e o
 *         aplicado volta ao contratual; cc_salarios não está no caminho
 *   EF-H  trocar de competência não propaga o ajuste (outro registro)
 *   EF-I  contracheque antigo (pré-0121) continua lendo intacto ao reabrir
 *   EF-J  salvar recusa referência manual ativa em zero (nada é gravado)
 */
import type { ResultadoCenario } from './comissoes.cenarios'
import {
  normalizarSalarioSnapshot,
  prepararSnapshotSalario,
  type CamposSalarioSnapshot,
  type SalarioSnapshotNormalizado,
} from './ccSalarioProporcionalPersistencia'
import { calcularSalarioProporcional } from './ccSalarioProporcional'
import {
  resolverBaseEfetiva,
  resolverBaseIntegral,
  montarEntradaSnapshot,
  estadoInicialDoAjuste,
  desalinhamentoDoAjuste,
  parseDias,
  parseValorMonetario,
  textoParaCentavosOuZero,
  centavosParaTexto,
} from './ccSalarioReferenciaUI'

export function runCenariosSalarioReferenciaUI(): ResultadoCenario[] {
  const cenarios: ResultadoCenario[] = []
  const push = (cenario: string, detalhe: string, ok: boolean) =>
    cenarios.push({ cenario, detalhe, ok })

  const CONTRACTUAL = 235050 // R$ 2.350,50 do cadastro (cc_salarios, intocado)

  // ——— helpers de tela (idênticos aos usados no ContrachequeMensal) ———
  // integral: a base INTEGRAL alimenta a EFETIVA (mesma sequência do useMemo);
  // proporcional: a EFETIVA resolve direto (gravado, motor ou null).
  const baseDaTela = (
    modo: 'integral' | 'proporcional',
    diasTexto: string,
    snapshot: SalarioSnapshotNormalizado | null,
    salarioContratualCentavos: number | null,
    usarReferenciaManual = false,
    referenciaManualCentavos = 0,
  ) => {
    const baseIntegral = resolverBaseIntegral({
      usarReferenciaManual,
      referenciaManualCentavos,
      snapshot,
      salarioContratualCentavos,
      salarioCentavosGravado: snapshot?.valorAplicadoCentavos ?? null,
    })
    return resolverBaseEfetiva({
      modo,
      usarReferenciaManual,
      referenciaManualCentavos,
      diasTexto,
      snapshot,
      baseIntegralCentavos: baseIntegral,
      salarioContratualCentavos,
    })
  }

  // EF-A — integral SEM referência manual: comportamento atual.
  {
    const snapGravado = normalizarSalarioSnapshot({
      sal_modalidade: 'integral',
      salario_base: 2350.5,
      sal_referencia_manual: null,
    })
    const snapAntigo = normalizarSalarioSnapshot({
      sal_modalidade: 'integral',
      salario_base: 2350.5,
    })
    const base = baseDaTela('integral', '', snapGravado, CONTRACTUAL)
    push(
      'EF-A integral sem referência manual usa o salário do cadastro (comportamento atual)',
      `base=${base}; origem=gravado; refs=[${snapGravado.referenciaManualCentavos}, ${snapAntigo.referenciaManualCentavos}]`,
      base === CONTRACTUAL &&
        snapGravado.referenciaManualCentavos === null &&
        snapAntigo.referenciaManualCentavos === null,
    )
  }

  // EF-B — integral COM referência manual: o vencimento é a referência.
  {
    const snap = normalizarSalarioSnapshot({
      sal_modalidade: 'integral',
      salario_base: 1621, // valor aplicado gravado (= a referência)
      sal_referencia_manual: 1621,
    })
    const base = baseDaTela('integral', '', snap, CONTRACTUAL, true, 162100)
    push(
      'EF-B integral com referência manual 1.621,00 usa a referência como vencimento',
      `base=${base}; origem=manual`,
      base === 162100,
    )
  }

  // EF-C — proporcional SEM referência manual: motor sobre o salário do cadastro.
  {
    const snap = normalizarSalarioSnapshot({ sal_modalidade: 'integral', salario_base: 2350.5 })
    const base = baseDaTela('proporcional', '15', snap, CONTRACTUAL)
    push(
      'EF-C proporcional sem referência manual: 2.350,50 × 15 ÷30 pelo MOTOR',
      `base=${base}; origem=motor`,
      base === 117525,
    )
  }

  // EF-D — proporcional COM referência manual: motor sobre a referência.
  {
    const snap = normalizarSalarioSnapshot({
      sal_modalidade: 'proporcional',
      sal_dias_remunerados: 3,
      sal_divisor: 30,
      salario_base: 162.1,
      sal_referencia_manual: 1621,
    })
    // A tela mantém os dias GRAVADOS; mudei para 9 dias → motor sobre a ref.
    const base = baseDaTela('proporcional', '9', snap, CONTRACTUAL, true, 162100)
    push(
      'EF-D proporcional com referência manual: motor sobre 1.621,00 (9 ÷30)',
      `base=${base}; origem=motor`,
      base === 48630,
    )
  }

  // EF-E — Beatriz 08/2026: ref. 1621,00 + 6 dias ÷30 → 324,20 (motor real).
  {
    // Estado da tela DEPOIS de digitar a referência e escolher proporcional:
    // snapshot ainda sem ajuste; a referência mora no CONTROLE (texto).
    const snap = normalizarSalarioSnapshot({ sal_modalidade: 'integral', salario_base: 0 })
    const refCentavos = textoParaCentavosOuZero('1.621,00')
    // A referência digitada mora no CONTROLE (texto → centavos), não no
    // snapshot gravado — exatamente como o ContrachequeMensal monta os dois
    // useMemo (baseIntegral/baseEfetiva) na tela.
    const base = baseDaTela('proporcional', '6', snap, CONTRACTUAL, true, refCentavos)
    push(
      'EF-E Beatriz 08/2026: ref. 1.621,00 + 6 dias ÷30 → 324,20 pelo motor (exemplo não fixado no código)',
      `refCentavos=${refCentavos}; base=${base}; origem=motor`,
      refCentavos === 162100 && base === 32420,
    )
  }

  // EF-F — ida-e-volta Beatriz: salvar → ler idêntico.
  {
    const base = baseDaTela(
      'proporcional',
      '6',
      normalizarSalarioSnapshot({ sal_referencia_manual: 1621 }),
      null,
      true,
      162100,
    )
    const entrada = montarEntradaSnapshot({
      modo: 'proporcional',
      diasTexto: '6',
      baseIntegralCentavos: null,
      baseEfetivaCentavos: base,
      usarReferenciaManual: true,
      referenciaManualCentavos: 162100,
    })
    const r = prepararSnapshotSalario(entrada)
    const lido = normalizarSalarioSnapshot(r.ok ? (r.payload as CamposSalarioSnapshot) : null)
    const restaurado = estadoInicialDoAjuste(lido)
    push(
      'EF-F Beatriz salvar→reabrir: 1621,00 / 6 dias / 30 / 324,20 recuperados idênticos',
      `ref=${lido.referenciaManualCentavos}; dias=${lido.diasRemunerados}; divisor=${lido.divisor}; aplicado=${lido.valorAplicadoCentavos}; ui=[${restaurado.usarReferenciaManual}; ${restaurado.referenciaManualTexto}]`,
      r.ok &&
        lido.referenciaManualCentavos === 162100 &&
        lido.diasRemunerados === 6 &&
        lido.divisor === 30 &&
        lido.valorAplicadoCentavos === 32420 &&
        restaurado.usarReferenciaManual === true &&
        restaurado.referenciaManualTexto === '1.621,00',
    )
  }

  // EF-G — remover o ajuste: salvar de volta ao cadastro (campo null).
  {
    const snapComAjuste = normalizarSalarioSnapshot({
      sal_modalidade: 'proporcional',
      sal_dias_remunerados: 6,
      sal_divisor: 30,
      salario_base: 324.2,
      sal_referencia_manual: 1621,
    })
    // Usuário DESLIGA o checkbox (remover o ajuste) e volta ao modo integral:
    const entrada = montarEntradaSnapshot({
      modo: 'integral',
      diasTexto: '',
      baseIntegralCentavos: CONTRACTUAL,
      baseEfetivaCentavos: null,
      usarReferenciaManual: false,
      referenciaManualCentavos: 0,
    })
    const r = prepararSnapshotSalario(entrada)
    const lido = normalizarSalarioSnapshot(r.ok ? (r.payload as CamposSalarioSnapshot) : null)
    const baseDepois = baseDaTela('integral', '', lido, CONTRACTUAL)
    push(
      'EF-G remover ajuste: campo null gravado; valor aplicado volta ao contratual',
      `payload=${JSON.stringify(r.payload)}; baseDepois=${baseDepois}`,
      r.ok &&
        r.payload.sal_referencia_manual === null &&
        r.payload.salario_base === 2350.5 &&
        baseDepois === CONTRACTUAL,
    )
    void snapComAjuste
  }

  // EF-H — trocar de competência não propaga o ajuste (outro registro).
  {
    // O AJUSTE EXISTE só no registro do mês (snapshot gravado). A tela de
    // OUTRO mês lê o PRÓPRIO registro (sem ajuste) e usa o cadastro LOCAL:
    const outroMes = normalizarSalarioSnapshot({ sal_modalidade: 'integral', salario_base: 0 })
    const base = baseDaTela('integral', '', outroMes, CONTRACTUAL)
    push(
      'EF-H trocar de competência: registro de outro mês lê SEM ajuste e usa o cadastro local',
      `ref=${outroMes.referenciaManualCentavos}; aplicado=${outroMes.valorAplicadoCentavos}; base=${base}`,
      outroMes.referenciaManualCentavos === null &&
        outroMes.valorAplicadoCentavos === null &&
        base === CONTRACTUAL,
    )
  }

  // EF-I — contracheque antigo (pré-0121) continua lendo intacto ao reabrir.
  {
    const lido = normalizarSalarioSnapshot({
      sal_modalidade: 'proporcional',
      sal_dias_remunerados: 15,
      sal_divisor: 30,
      salario_base: 1175.25,
    } as CamposSalarioSnapshot)
    const base = baseDaTela('proporcional', '15', lido, CONTRACTUAL)
    const ui = estadoInicialDoAjuste(lido)
    push(
      'EF-I contracheque antigo sem campo novo lê intacto (valor GRAVADO, sem recálculo, sem ajuste na UI)',
      `ref=${lido.referenciaManualCentavos}; base=${base}; origem=gravado; ui=[${ui.usarReferenciaManual}]`,
      lido.referenciaManualCentavos === null &&
        base === 117525 &&
        ui.usarReferenciaManual === false,
    )
  }

  // EF-J — salvar recusa referência manual ativa em zero (nada é gravado).
  {
    const r = prepararSnapshotSalario(
      montarEntradaSnapshot({
        modo: 'integral',
        diasTexto: '',
        baseIntegralCentavos: CONTRACTUAL,
        baseEfetivaCentavos: null,
        usarReferenciaManual: true,
        referenciaManualCentavos: textoParaCentavosOuZero('0,00'),
      }),
    )
    push(
      'EF-J salvar com referência manual ativa em ZERO recusa e não grava nada',
      `ok=${r.ok}; erro=${r.erro}; payload=${JSON.stringify(r.payload)}`,
      !r.ok && Object.keys(r.payload).length === 0,
    )
  }

  // ——— extras de máscara/validação dos campos (mesmas funções da UI) ———
  {
    // Máscara dígito a dígito (mascaraCentavos) ANTES do parse — como o campo
    // real da tela ("1621" → "16,21" → parse; "1.621,00" → centavos diretos).
    const casos: Array<[string, number | null]> = [
      ['162100', 162100], // digitação dígito a dígito: 1.621,00
      ['1.621,00', 162100],
      ['1.621,5', 16215], // a máscara mantém TODOS os dígitos: 162,15
      ['R$ 1.621,00', 162100],
      ['0,00', null],
      ['', null],
      ['abc', null],
      ['-5', 5], // sinal é descartado pela máscara (só dígitos); 0 → null
    ]
    const falhas = casos.filter(([t, esp]) => parseValorMonetario(t) !== esp)
    push(
      'EF-K parseValorMonetario (máscara 2 casas) nos formatos digitados',
      falhas.map(([t]) => t).join(', ') || 'todos ok',
      falhas.length === 0 && parseValorMonetario('1.621,00') === 162100,
    )
    const dias: Array<[string, number | null]> = [
      ['6', 6],
      ['31', 31],
      ['0', null],
      ['32', null],
      ['1a', null],
      ['2,5', null],
    ]
    const falhasDias = dias.filter(([t, esp]) => parseDias(t) !== esp)
    push(
      'EF-L parseDias aceita 1..31 e recusa vazio/fora de faixa/fracionário',
      falhasDias.map(([t]) => t).join(', ') || 'todos ok',
      falhasDias.length === 0,
    )
    push(
      'EF-M centavosParaTexto/centavos↔texto idempotentes (1.621,00)',
      `${centavosParaTexto(162100)}`,
      centavosParaTexto(162100) === '1.621,00' &&
        textoParaCentavosOuZero(centavosParaTexto(162100)) === 162100,
    )
    const snapGrav = normalizarSalarioSnapshot({ sal_referencia_manual: 1621 })
    const uiGrav = estadoInicialDoAjuste(snapGrav)
    push(
      'EF-N desalinhamento: referência digitada ≠ gravada marca alteração não salva',
      `texto=${uiGrav.referenciaManualTexto}; desalinhadoMudou=${desalinhamentoDoAjuste(snapGrav, true, '1.700,00')}; desalinhadoIgual=${desalinhamentoDoAjuste(snapGrav, true, '1.621,00')}; removendo=${desalinhamentoDoAjuste(snapGrav, false, '')}`,
      desalinhamentoDoAjuste(snapGrav, true, '1.700,00') === true &&
        desalinhamentoDoAjuste(snapGrav, true, '1.621,00') === false &&
        desalinhamentoDoAjuste(snapGrav, false, '') === true,
    )
  }

  return cenarios
}
