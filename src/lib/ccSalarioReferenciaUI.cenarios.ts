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
import type { ResultadoCenario } from '@/lib/comissoes.cenarios'
import {
  normalizarSalarioSnapshot,
  prepararSnapshotSalario,
  type CamposSalarioSnapshot,
} from '@/lib/ccSalarioProporcionalPersistencia'
import { calcularSalarioProporcional } from '@/lib/ccSalarioProporcional'
import {
  resolverBaseEfetiva,
  montarEntradaSnapshot,
  estadoInicialDoAjuste,
  desalinhamentoDoAjuste,
  parseDias,
  parseValorMonetario,
  textoParaCentavosOuZero,
  centavosParaTexto,
} from '@/lib/ccSalarioReferenciaUI'

export function runCenariosSalarioReferenciaUI(): ResultadoCenario[] {
  const cenarios: ResultadoCenario[] = []
  const push = (cenario: string, detalhe: string, ok: boolean) =>
    cenarios.push({ cenario, detalhe, ok })

  const CONTRACTUAL = 235050 // R$ 2.350,50 do cadastro (cc_salarios, intocado)

  // ——— helpers de tela (idênticos aos usados no ContrachequeMensal) ———
  const baseDaTela = (
    modo: 'integral' | 'proporcional',
    diasTexto: string,
    snapshot: ReturnType<typeof normalizarSalarioSnapshot> | null,
    salarioContratualCentavos: number | null,
  ) => resolverBaseEfetiva({ modo, diasTexto, snapshot, salarioContratualCentavos })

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
      `base=${base?.valorCentavos}; origem=${base?.origem}; refs=[${snapGravado.referenciaManualCentavos}, ${snapAntigo.referenciaManualCentavos}]`,
      base?.valorCentavos === CONTRACTUAL &&
        base?.origem === 'gravado' &&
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
    const base = baseDaTela('integral', '', snap, CONTRACTUAL)
    push(
      'EF-B integral com referência manual 1.621,00 usa a referência como vencimento',
      `base=${base?.valorCentavos}; origem=${base?.origem}`,
      base?.valorCentavos === 162100 && base?.origem === 'manual',
    )
  }

  // EF-C — proporcional SEM referência manual: motor sobre o salário do cadastro.
  {
    const snap = normalizarSalarioSnapshot({ sal_modalidade: 'integral', salario_base: 2350.5 })
    const base = baseDaTela('proporcional', '15', snap, CONTRACTUAL)
    push(
      'EF-C proporcional sem referência manual: 2.350,50 × 15 ÷30 pelo MOTOR',
      `base=${base?.valorCentavos}; origem=${base?.origem}`,
      base?.valorCentavos === 117525 && base?.origem === 'motor',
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
    const base = baseDaTela('proporcional', '9', snap, CONTRACTUAL)
    push(
      'EF-D proporcional com referência manual: motor sobre 1.621,00 (9 ÷30)',
      `base=${base?.valorCentavos}; origem=${base?.origem}`,
      base?.valorCentavos === 48630 && base?.origem === 'motor',
    )
  }

  // EF-E — Beatriz 08/2026: ref. 1621,00 + 6 dias ÷30 → 324,20 (motor real).
  {
    // Estado da tela DEPOIS de digitar a referência e escolher proporcional:
    // snapshot ainda sem ajuste; a referência mora no CONTROLE (texto).
    const snap = normalizarSalarioSnapshot({ sal_modalidade: 'integral', salario_base: 0 })
    const refCentavos = textoParaCentavosOuZero('1.621,00')
    // A resolverBaseEfetiva consome a referência via snapshot — a tela monta
    // o snapshot de trabalho juntando o gravado + a referência digitada:
    const snapTrabalho = normalizarSalarioSnapshot({
      sal_modalidade: 'proporcional',
      salario_base: snap.valorAplicadoCentavos !== null ? snap.valorAplicadoCentavos / 100 : null,
      sal_referencia_manual: refCentavos / 100,
    })
    const base = baseDaTela('proporcional', '6', snapTrabalho, CONTRACTUAL)
    push(
      'EF-E Beatriz 08/2026: ref. 1.621,00 + 6 dias ÷30 → 324,20 pelo motor (exemplo não fixado no código)',
      `refCentavos=${refCentavos}; base=${base?.valorCentavos}; origem=${base?.origem}`,
      refCentavos === 162100 && base?.valorCentavos === 32420 && base?.origem === 'motor',
    )
  }

  // EF-F — ida-e-volta Beatriz: salvar → ler idêntico.
  {
    const base = baseDaTela(
      'proporcional',
      '6',
      normalizarSalarioSnapshot({ sal_referencia_manual: 1621 }),
      null,
    )
    const entrada = montarEntradaSnapshot({
      modo: 'proporcional',
      diasTexto: '6',
      baseIntegralCentavos: null,
      baseEfetivaCentavos: base?.valorCentavos ?? null,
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
      `payload=${JSON.stringify(r.payload)}; baseDepois=${baseDepois?.valorCentavos}/${baseDepois?.origem}`,
      r.ok &&
        r.payload.sal_referencia_manual === null &&
        r.payload.salario_base === 2350.5 &&
        baseDepois?.valorCentavos === CONTRACTUAL &&
        baseDepois?.origem === 'gravado',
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
      `ref=${outroMes.referenciaManualCentavos}; aplicado=${outroMes.valorAplicadoCentavos}; base=${base?.valorCentavos}`,
      outroMes.referenciaManualCentavos === null &&
        outroMes.valorAplicadoCentavos === null &&
        base?.valorCentavos === CONTRACTUAL &&
        base?.origem === 'cadastro',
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
      `ref=${lido.referenciaManualCentavos}; base=${base?.valorCentavos}; origem=${base?.origem}; ui=[${ui.usarReferenciaManual}]`,
      lido.referenciaManualCentavos === null &&
        base?.valorCentavos === 117525 &&
        base?.origem === 'gravado' &&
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
    const casos: Array<[string, number | null]> = [
      ['1621', 162100],
      ['1.621,00', 162100],
      ['1.621,5', 162150],
      ['0,00', null],
      ['', null],
      ['abc', null],
      ['-5', null],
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
