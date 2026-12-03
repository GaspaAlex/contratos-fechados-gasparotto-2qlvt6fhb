/**
 * CENÁRIOS — BUILD B2a.2A: COMPOSIÇÃO DA PRIMEIRA PARCELA DO 13º (integração)
 * ========================================================================
 * Suíte (run-cenarios.mjs: CONTRACHEQUES_B2A2A). Função PURA
 * `comporPrimeiraParcela13o` executada de verdade no prebuild; nada toca o
 * banco. Reutiliza SEM duplicar fórmulas: classificarCompetencias (B2a.1),
 * salarioVigenteNaCompetencia (ccContracheque) e calcularPrimeiraParcela13o
 * (B1a — avos, médias e rubricas).
 *
 * Fixtures AUTORITATIVAS (as mesmas da B2a.2B.1; a composição é genérica):
 *   KAIQUE  (adm. 15/06/2026, salário 2.350): jun 120/0 · jul 300/28,83 ·
 *           ago 150/14,42 · set 0 real OU VAZIO · out 400/0 · nov 550/167,39
 *   BEATRIZ (adm. 26/08/2026, salário 2.350): ago 45/4,32 · set 360/36 ·
 *           out 880/169,23 · nov 1.100/334,78 (ago integra variáveis, sem avo)
 *   NAYARA  (adm. 25/09/2026, salário 1.900): set vencimento fixo SEM
 *           comissão/DSR (zero real, sem avo) · out 260/50 · nov 1.100/334,78
 *
 * Cobertura (19 cenários A–S):
 *   B2A2A-A Kaique set VAZIO → 759,30 PROVISÓRIO (set insuficiente)
 *   B2A2A-B Kaique set ZERO REAL → 744,52 (7/12 avos; dezembro fora do corte)
 *   B2A2A-C Kaique avos ADQUIRIDOS (ref. nov/2026) → 6/12 = 638,16
 *   B2A2A-D Beatriz 4/12 projetados → 474,70 (ago na média, sem avo)
 *   B2A2A-E Beatriz 3/12 adquiridos → 356,02
 *   B2A2A-F Nayara 3/12 projetados → 256,88 (set zero real, sem avo)
 *   B2A2A-G Nayara 2/12 adquiridos → 171,24
 *   B2A2A-H pagamento OUT/2026 → corte e salário ref. = SET/2026
 *   B2A2A-I reajuste no ano: salário ref. = vigência do corte (2.350,00)
 *   B2A2A-J ausência de salário de referência → pendência EXIGÍVEL, total null
 *   B2A2A-K competências futuras: avos adquiridos = min(pagamento, referência)
 *   B2A2A-L propagação de pendências dentro do corte
 *   B2A2A-M admissão/ano 2027 (funcionamento genérico)
 *   B2A2A-N recusas de validação (nunca valor errado)
 *   B2A2A-O mês de pagamento default = novembro
 */
import type { ResultadoCenario } from './comissoes.cenarios'
import {
  comporAjustePosterior13oComTributos,
  type EntradaComposicaoAjuste13o,
  comporPrimeiraParcela13o,
  comporSegundaParcela13o,
  comporSegundaParcela13oComTributos,
  type EntradaComposicaoSegundaComTributos,
} from './ccDecimoTerceiroComposicao'
import { TABELA_TRIBUTOS_13O_2026 } from './ccTributosDecimo'
import type { ContrachequeEntrada, LancamentoEntrada } from './ccDecimoTerceiroIntegracao'
import type { SalarioVigencia } from './ccContracheque'

const cent = (reais: number) => Math.round(reais * 100)

/** Lançamento da grade (cc_lancamentos) — só o que a extração usa. */
const lanc = (natureza: string, valor: number, naturezaTipo = 'vencimento'): LancamentoEntrada => ({
  natureza,
  natureza_tipo: naturezaTipo,
  valor,
  origem: null,
})

/** Contracheque de fixture (cc_contracheques + grade). */
const cc = (mes: number, lancamentos: LancamentoEntrada[]): ContrachequeEntrada => ({
  competencia_mes: mes,
  competencia_ano: 2026,
  status: 'rascunho',
  lancamentos,
})

const vig = (
  id: string,
  funcionario: string,
  valor: number,
  vigencia_inicio: string,
): SalarioVigencia => ({ id, funcionario, valor, vigencia_inicio, vigencia_fim: '' })

/* ------------------------------------------------------------------ KAIQUE */
const kaiqueCCs = (set: LancamentoEntrada[] | null) => {
  const lista = [
    cc(6, [lanc('Comissão', 120)]),
    cc(7, [lanc('Comissão', 300), lanc('DSR sobre comissões', 28.83)]),
    cc(8, [lanc('Comissão', 150), lanc('DSR sobre comissões', 14.42)]),
    cc(9, set === null ? [] : set), // null → registro EXISTE, zero lançamentos
    cc(10, [lanc('Comissão', 400)]),
    cc(11, [lanc('Comissão', 550), lanc('DSR sobre comissões', 167.39)]),
  ]
  return lista
}
const kaiqueSalarios = (corteValor = 2350, vigenciaInicioCorte = '2026-06-01') =>
  corteValor === 2350 && vigenciaInicioCorte === '2026-06-01'
    ? [vig('sal-kaique', 'fix-kaique', 2350, '2026-06-01')]
    : [
        vig('sal-kaique-1', 'fix-kaique', 2000, '2026-06-01'),
        vig('sal-kaique-2', 'fix-kaique', corteValor, vigenciaInicioCorte),
      ]
const kaiqueEntrada = (set: LancamentoEntrada[] | null) => ({
  admissaoYmd: '2026-06-15',
  ano: 2026,
  dataReferenciaYmd: '2026-12-01' as string | null,
  salarios: kaiqueSalarios(),
  funcionarioId: 'fix-kaique',
  contracheques: kaiqueCCs(set),
})

/* ----------------------------------------------------------------- BEATRIZ */
const beatrizEntrada = {
  admissaoYmd: '2026-08-26',
  ano: 2026,
  dataReferenciaYmd: '2026-12-01' as string | null,
  salarios: [vig('sal-beatriz', 'fix-beatriz', 2350, '2026-08-01')],
  funcionarioId: 'fix-beatriz',
  contracheques: [
    cc(8, [lanc('Comissão', 45), lanc('DSR sobre comissões', 4.32)]),
    cc(9, [lanc('Comissão', 360), lanc('DSR sobre comissões', 36)]),
    cc(10, [lanc('Comissão', 880), lanc('DSR sobre comissões', 169.23)]),
    cc(11, [lanc('Comissão', 1100), lanc('DSR sobre comissões', 334.78)]),
  ],
}

/* ------------------------------------------------------------------ NAYARA */
const nayaraEntrada = {
  admissaoYmd: '2026-09-25',
  ano: 2026,
  dataReferenciaYmd: '2026-12-01' as string | null,
  salarios: [vig('sal-nayara', 'fix-nayara', 1900, '2026-09-25')],
  funcionarioId: 'fix-nayara',
  contracheques: [
    // Set preenchido com lançamento remuneratório SEM comissão/DSR → zero real.
    cc(9, [lanc('Salário Contratual', 1900)]),
    cc(10, [lanc('Comissão', 260), lanc('DSR sobre comissões', 50)]),
    cc(11, [lanc('Comissão', 1100), lanc('DSR sobre comissões', 334.78)]),
  ],
}

export function runCenariosDecimoTerceiroComposicao(): ResultadoCenario[] {
  const out: ResultadoCenario[] = []
  const push = (cenario: string, detalhe: string, ok: boolean) => out.push({ cenario, detalhe, ok })

  // ---- B2A2A-A — Kaique set VAZIO → 759,30 PROVISÓRIO ----------------------
  {
    const r = comporPrimeiraParcela13o({ ...kaiqueEntrada(null), criterioAvos: 'projetados' })
    const c = r.ok ? r.composicao : null
    const m = c?.memoria ?? null
    push(
      'B2A2A-A Kaique set VAZIO → 759,30 PROVISÓRIO (set insuficiente: pendência, sem avo, fora do divisor)',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} total=${m?.totalPrimeiraParcelaCentavos} ` +
        `avos=${m?.avosUtilizados} divisorComissao=${m?.medias.comissao.divisor} ` +
        `pendenciaExigivel=${c?.pendenciaExigivel} naoDefinitivo=${c?.naoDefinitivo}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        m?.totalPrimeiraParcelaCentavos === cent(759.3) &&
        m?.avosUtilizados === 7 &&
        m?.medias.comissao.divisor === 4 &&
        c.pendenciaExigivel === true &&
        c.naoDefinitivo === true,
    )
  }

  // ---- B2A2A-B — Kaique set ZERO REAL → 744,52 ------------------------------
  {
    const r = comporPrimeiraParcela13o({
      ...kaiqueEntrada([lanc('Comissão', 0)]),
      criterioAvos: 'projetados',
    })
    const c = r.ok ? r.composicao : null
    const m = c?.memoria ?? null
    push(
      'B2A2A-B Kaique set com ZERO REAL (lançamento Comissão 0) → 744,52 (7/12 avos; completo: dezembro fora do corte)',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} total=${m?.totalPrimeiraParcelaCentavos} ` +
        `avos=${m?.avosUtilizados} divisorComissao=${m?.medias.comissao.divisor} ` +
        `pendenciaExigivel=${c?.pendenciaExigivel} naoDefinitivo=${c?.naoDefinitivo}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        m?.totalPrimeiraParcelaCentavos === cent(744.52) &&
        m?.avosUtilizados === 7 &&
        m?.medias.comissao.divisor === 5 &&
        c.pendenciaExigivel === false &&
        c.naoDefinitivo === false &&
        m.avosAdquiridos === 6 &&
        !c.pendencias.some((p) => p.competencia > '2026-10'),
    )
  }

  // ---- B2A2A-C — Kaique avos ADQUIRIDOS → 6/12 = 638,16 ---------------------
  {
    const r = comporPrimeiraParcela13o({
      ...kaiqueEntrada([lanc('Comissão', 0)]),
      criterioAvos: 'adquiridos',
    })
    const c = r.ok ? r.composicao : null
    const m = c?.memoria ?? null
    push(
      'B2A2A-C Kaique avos ADQUIRIDOS (ref. nov/2026, set zero real) → 6/12 = 638,16',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} total=${m?.totalPrimeiraParcelaCentavos} ` +
        `competenciaAvos=${JSON.stringify(c?.competenciaAvos)}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        m?.totalPrimeiraParcelaCentavos === cent(638.16) &&
        m?.avosUtilizados === 6 &&
        c.competenciaAvos.criterio === 'adquiridos' &&
        c.competenciaAvos.competencia === '2026-11',
    )
  }

  // ---- B2A2A-D — Beatriz 4/12 projetados → 474,70 ---------------------------
  {
    const r = comporPrimeiraParcela13o({ ...beatrizEntrada, criterioAvos: 'projetados' })
    const c = r.ok ? r.composicao : null
    const m = c?.memoria ?? null
    push(
      'B2A2A-D Beatriz 4/12 projetados → 474,70 (ago na média, sem avo: dia 26 → 6 dias de vínculo)',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} total=${m?.totalPrimeiraParcelaCentavos} avos=${m?.avosUtilizados}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        m?.totalPrimeiraParcelaCentavos === cent(474.7) &&
        m?.avosUtilizados === 4,
    )
  }

  // ---- B2A2A-E — Beatriz 3/12 adquiridos → 356,02 ---------------------------
  {
    const r = comporPrimeiraParcela13o({ ...beatrizEntrada, criterioAvos: 'adquiridos' })
    const c = r.ok ? r.composicao : null
    const m = c?.memoria ?? null
    push(
      'B2A2A-E Beatriz 3/12 adquiridos (ref. nov/2026) → 356,02',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} total=${m?.totalPrimeiraParcelaCentavos} avos=${m?.avosUtilizados}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        m?.totalPrimeiraParcelaCentavos === cent(356.02) &&
        m?.avosUtilizados === 3,
    )
  }

  // ---- B2A2A-F — Nayara 3/12 projetados → 256,88 ----------------------------
  {
    const r = comporPrimeiraParcela13o({ ...nayaraEntrada, criterioAvos: 'projetados' })
    const c = r.ok ? r.composicao : null
    const m = c?.memoria ?? null
    push(
      'B2A2A-F Nayara 3/12 projetados → 256,88 (set preenchida sem comissão/DSR; dia 25 → sem avo)',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} total=${m?.totalPrimeiraParcelaCentavos} avos=${m?.avosUtilizados} ` +
        `pendExigivel=${c?.pendenciaExigivel}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        m?.totalPrimeiraParcelaCentavos === cent(256.88) &&
        m?.avosUtilizados === 3 &&
        c.pendenciaExigivel === false &&
        c.naoDefinitivo === false,
    )
  }

  // ---- B2A2A-G — Nayara 2/12 adquiridos → 171,24 ----------------------------
  {
    const r = comporPrimeiraParcela13o({ ...nayaraEntrada, criterioAvos: 'adquiridos' })
    const c = r.ok ? r.composicao : null
    const m = c?.memoria ?? null
    push(
      'B2A2A-G Nayara 2/12 adquiridos (ref. nov/2026) → 171,24',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} total=${m?.totalPrimeiraParcelaCentavos} avos=${m?.avosUtilizados}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        m?.totalPrimeiraParcelaCentavos === cent(171.24) &&
        m?.avosUtilizados === 2,
    )
  }

  // ---- B2A2A-H — pagamento OUT/2026 → corte e salário ref. = SET/2026 -------
  {
    const r = comporPrimeiraParcela13o({
      ...kaiqueEntrada([lanc('Comissão', 0)]),
      criterioAvos: 'projetados',
      mesPagamento: 10,
    })
    const c = r.ok ? r.composicao : null
    const m = c?.memoria ?? null
    push(
      'B2A2A-H pagamento OUT/2026 → corte das médias e salário ref. = SET/2026 (mês anterior)',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} corte=${JSON.stringify(c?.corteMedias)} ` +
        `salarioRef=${c?.salarioReferencia} competenciaRef=${c?.competenciaSalarioReferencia} avos=${m?.avosUtilizados}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        c.corteMedias.mes === 9 &&
        c.corteMedias.ano === 2026 &&
        c.salarioReferencia === 2350 &&
        c.competenciaSalarioReferencia === '2026-09' &&
        m?.avosUtilizados === 7,
    )
  }

  // ---- B2A2A-I — reajuste no ano: salário ref. = vigência do corte ----------
  {
    const r = comporPrimeiraParcela13o({
      ...kaiqueEntrada([lanc('Comissão', 0)]),
      criterioAvos: 'projetados',
      salarios: kaiqueSalarios(2350, '2026-10-01'),
    })
    const c = r.ok ? r.composicao : null
    push(
      'B2A2A-I reajuste no ano: salário de referência = vigência do corte out/2026 (2.350,00, não a inicial 2.000,00)',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} salarioRef=${c?.salarioReferencia} corte=${JSON.stringify(c?.corteMedias)}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        c.salarioReferencia === 2350 &&
        c.corteMedias.mes === 10,
    )
  }

  // ---- B2A2A-J — ausência de salário de referência --------------------------
  {
    const r = comporPrimeiraParcela13o({
      ...kaiqueEntrada([lanc('Comissão', 0)]),
      criterioAvos: 'projetados',
      salarios: [],
    })
    const c = r.ok ? r.composicao : null
    push(
      'B2A2A-J ausência de salário de referência → pendência EXIGÍVEL, erroCalculo e total null (nunca um valor errado)',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} salarioRef=${c?.salarioReferencia} ` +
        `pendExigivel=${c?.pendenciaExigivel} total=${c?.totalPrimeiraParcelaCentavos}`,
      r.ok &&
        !!c &&
        c.salarioReferencia === null &&
        c.erroCalculo !== null &&
        c.pendenciaExigivel === true &&
        c.naoDefinitivo === true &&
        c.totalPrimeiraParcelaCentavos === null &&
        c.memoria === null,
    )
  }

  // ---- B2A2A-K — futuras: avos adquiridos = min(pagamento, referência) ------
  {
    const r = comporPrimeiraParcela13o({
      ...kaiqueEntrada([lanc('Comissão', 0)]),
      criterioAvos: 'adquiridos',
      dataReferenciaYmd: '2026-10-15',
    })
    const c = r.ok ? r.composicao : null
    const m = c?.memoria ?? null
    const nov = c?.classificacao.competencias.find((x) => x.mes === 11)
    const dez = c?.classificacao.competencias.find((x) => x.mes === 12)
    push(
      'B2A2A-K competências futuras (nov/dez com ref. out/2026): nunca zero confirmado, fora do corte, avos adquiridos = min(pagamento, referência) = 5 (jun parcial computa)',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} nov=${nov?.classificacao} dez=${dez?.classificacao} ` +
        `avos=${m?.avosUtilizados} futuras=${c?.pendencias.filter((p) => p.futura).length}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        nov?.classificacao === 'futura' &&
        dez?.classificacao === 'futura' &&
        m?.avosUtilizados === 5 &&
        !c.pendencias.some((p) => p.futura) &&
        !c.naoDefinitivo,
    )
  }

  // ---- B2A2A-L — propagação: exigíveis vs futuras ---------------------------
  {
    const r = comporPrimeiraParcela13o({
      ...kaiqueEntrada(null),
      criterioAvos: 'projetados',
      dataReferenciaYmd: '2026-10-15',
    })
    const c = r.ok ? r.composicao : null
    const exigiveis = c?.pendencias.filter((p) => p.exigivel).map((p) => p.competencia) ?? []
    const futuras = c?.pendencias.filter((p) => p.futura).map((p) => p.competencia) ?? []
    push(
      'B2A2A-L propagação: set vazia exigível, nov/dez futuras fora do corte, zero real NÃO gera pendência',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} exigiveis=${JSON.stringify(exigiveis)} ` +
        `futuras=${JSON.stringify(futuras)} pendenciaExigivel=${c?.pendenciaExigivel} naoDefinitivo=${c?.naoDefinitivo}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        exigiveis.includes('2026-09') &&
        !exigiveis.includes('2026-11') &&
        !exigiveis.includes('2026-12') &&
        !futuras.includes('2026-11') &&
        !futuras.includes('2026-12') &&
        c.pendenciaExigivel === true &&
        c.naoDefinitivo === true,
    )
  }

  // ---- B2A2A-M — admissão/ano 2027 (funcionamento genérico) ------------------
  {
    const r = comporPrimeiraParcela13o({
      admissaoYmd: '2027-06-15',
      ano: 2027,
      dataReferenciaYmd: '2027-12-01',
      salarios: [vig('sal-kaique-m', 'fix-kaique', 2350, '2027-06-01')],
      funcionarioId: 'fix-kaique',
      contracheques: [
        cc(6, [lanc('Comissão', 120)]),
        cc(7, [lanc('Comissão', 300), lanc('DSR sobre comissões', 28.83)]),
        cc(8, [lanc('Comissão', 150), lanc('DSR sobre comissões', 14.42)]),
        cc(9, []), // vazia — exigível sem registro de variáveis
        cc(10, [lanc('Comissão', 400)]),
        cc(11, [lanc('Comissão', 550), lanc('DSR sobre comissões', 167.39)]),
      ].map((contracheque) => ({ ...contracheque, competencia_ano: 2027 })),
      criterioAvos: 'projetados',
    })
    const c = r.ok ? r.composicao : null
    const m = c?.memoria ?? null
    push(
      'B2A2A-M admissão/ano 2027 (funcionamento genérico): set vazia → 759,30 provisório, mesma aritmética',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} total=${m?.totalPrimeiraParcelaCentavos} avos=${m?.avosUtilizados} ` +
        `pendExigivel=${c?.pendenciaExigivel}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        m?.totalPrimeiraParcelaCentavos === cent(759.3) &&
        m?.avosUtilizados === 7 &&
        c.pendenciaExigivel === true,
    )
  }

  // ---- B2A2A-N — recusas de validação ----------------------------------------
  {
    const r1 = comporPrimeiraParcela13o({
      ...kaiqueEntrada([lanc('Comissão', 0)]),
      criterioAvos: 'invalido' as never,
    })
    const r2 = comporPrimeiraParcela13o({
      ...kaiqueEntrada([lanc('Comissão', 0)]),
      criterioAvos: 'projetados',
      mesPagamento: 1,
    })
    const r3 = comporPrimeiraParcela13o({
      ...kaiqueEntrada([lanc('Comissão', 0)]),
      criterioAvos: 'projetados',
      mesPagamento: 12,
    })
    const r4 = comporPrimeiraParcela13o({
      ...kaiqueEntrada([lanc('Comissão', 0)]),
      criterioAvos: 'projetados',
      mesPagamento: 13,
    })
    const r5 = comporPrimeiraParcela13o({
      ...kaiqueEntrada([lanc('Comissão', 0)]),
      criterioAvos: 'projetados',
      funcionarioId: '  ',
    })
    push(
      'B2A2A-N recusas: critério inválido, pagamento jan/dez/13, funcionárioId vazio (nunca valor errado)',
      `r1=${r1.ok ? 'ACEITOU' : r1.erro} r2=${r2.ok ? 'ACEITOU' : r2.erro} r3=${r3.ok ? 'ACEITOU' : r3.erro} ` +
        `r4=${r4.ok ? 'ACEITOU' : r4.erro} r5=${r5.ok ? 'ACEITOU' : r5.erro}`,
      !r1.ok && !r2.ok && !r3.ok && !r4.ok && !r5.ok,
    )
  }

  // ---- B2A2A-O — mês de pagamento default = novembro --------------------------
  {
    const rNull = comporPrimeiraParcela13o({
      ...kaiqueEntrada(null),
      criterioAvos: 'projetados',
      mesPagamento: null,
    })
    const rUndef = comporPrimeiraParcela13o({
      ...kaiqueEntrada(null),
      criterioAvos: 'projetados',
      mesPagamento: undefined,
    })
    const cNull = rNull.ok ? rNull.composicao : null
    const cUndef = rUndef.ok ? rUndef.composicao : null
    push(
      'B2A2A-O mês de pagamento default (null/omissor) = novembro (mesmo resultado do explícito)',
      `null total=${cNull?.memoria?.totalPrimeiraParcelaCentavos} corte=${JSON.stringify(cNull?.corteMedias)} ` +
        `undefined total=${cUndef?.memoria?.totalPrimeiraParcelaCentavos}`,
      rNull.ok &&
        rUndef.ok &&
        !!cNull &&
        !!cUndef &&
        cNull.mesPagamento === 11 &&
        cUndef.mesPagamento === 11 &&
        cNull.memoria?.totalPrimeiraParcelaCentavos === cent(759.3) &&
        cUndef.memoria?.totalPrimeiraParcelaCentavos === cent(759.3),
    )
  }

  // B2b correção 2 — regressões da janela da primeira parcela.
  {
    const entrada = kaiqueEntrada([lanc('Comissão', 0)])
    const r = comporPrimeiraParcela13o({
      ...entrada,
      criterioAvos: 'projetados',
      contracheques: entrada.contracheques.filter((c) => c.competencia_mes <= 10),
    })
    const p = r.composicao
    push(
      'B2A2A-P ausência de novembro e dezembro não bloqueia 1ª parcela',
      `total=${p?.totalPrimeiraParcelaCentavos} pendencias=${p?.pendencias.length}`,
      r.ok &&
        !!p &&
        p.totalPrimeiraParcelaCentavos === 74452 &&
        !p.naoDefinitivo &&
        p.pendencias.length === 0 &&
        p.competenciasUtilizadas.filter((x) => x.usadaNoCalculo).length === 5,
    )
  }
  {
    const r = comporPrimeiraParcela13o({
      ...kaiqueEntrada([lanc('Comissão', 0)]),
      criterioAvos: 'projetados',
      dataReferenciaYmd: '2026-09-30',
    })
    const p = r.composicao
    push(
      'B2A2A-Q competência futura dentro do corte impede conclusão',
      `provisorio=${p?.naoDefinitivo} futuras=${p?.pendencias
        .filter((x) => x.futura)
        .map((x) => x.competencia)
        .join(',')}`,
      r.ok &&
        !!p &&
        p.naoDefinitivo &&
        !p.pendenciaExigivel &&
        p.pendencias.some((x) => x.futura && x.competencia === '2026-10') &&
        !p.pendencias.some((x) => x.competencia > '2026-10') &&
        p.memoria?.avosProjetados === 7 &&
        p.memoria.avosAdquiridos === 4,
    )
  }
  {
    const entrada = kaiqueEntrada([])
    const r = comporPrimeiraParcela13o({
      ...entrada,
      criterioAvos: 'projetados',
      contracheques: entrada.contracheques.map((x) =>
        x.competencia_mes === 9 ? { ...x, status: 'pago', salario_base: 2350 } : x,
      ),
    })
    const p = r.composicao
    push(
      'B2A2A-R setembro pago sem variáveis e dezembro ausente: 744,52 completo',
      `total=${p?.totalPrimeiraParcelaCentavos} divisor=${p?.memoria?.medias.comissao.divisor}`,
      r.ok &&
        !!p &&
        p.totalPrimeiraParcelaCentavos === 74452 &&
        !p.naoDefinitivo &&
        p.memoria?.medias.comissao.divisor === 5 &&
        p.memoria.avosAdquiridos === 6,
    )
  }
  {
    const r = comporPrimeiraParcela13o({
      ...kaiqueEntrada([lanc('Comissão', 0)]),
      criterioAvos: 'projetados',
      mesPagamento: 10,
    })
    const p = r.composicao
    push(
      'B2A2A-S avos projetados independentes do limite dos adquiridos em outubro',
      `projetados=${p?.memoria?.avosProjetados} adquiridos=${p?.memoria?.avosAdquiridos}`,
      r.ok &&
        !!p &&
        p.memoria?.avosProjetados === 7 &&
        p.memoria.avosAdquiridos === 5 &&
        p.memoria.avosUtilizados === 7 &&
        !p.naoDefinitivo,
    )
  }
  return out
}

/** Lançamento da grade (cc_lancamentos) — só o que a extração usa. */
const lancS = (
  natureza: string,
  valor: number,
  naturezaTipo = 'vencimento',
): LancamentoEntrada => ({
  natureza,
  natureza_tipo: naturezaTipo,
  valor,
  origem: null,
})

/** Contracheque de fixture (cc_contracheques + grade). */
const ccS = (mes: number, lancamentos: LancamentoEntrada[]): ContrachequeEntrada => ({
  competencia_mes: mes,
  competencia_ano: 2026,
  status: 'rascunho',
  lancamentos,
})

/* ------------------------------------------------------------------ KAIQUE */
const kaiqueCCsS = (set: LancamentoEntrada[] | null, comDez: LancamentoEntrada[] | null = null) => {
  const lista = [
    ccS(6, [lancS('Comissão', 120)]),
    ccS(7, [lancS('Comissão', 300), lancS('DSR sobre comissões', 28.83)]),
    ccS(8, [lancS('Comissão', 150), lancS('DSR sobre comissões', 14.42)]),
    ccS(9, set === null ? [] : set), // null → registro EXISTE, zero lançamentos
    ccS(10, [lancS('Comissão', 400)]),
    ccS(11, [lancS('Comissão', 550), lancS('DSR sobre comissões', 167.39)]),
  ]
  if (comDez !== null) lista.push(ccS(12, comDez))
  return lista
}
const kaiqueSalariosS = (dezValor = 2350) =>
  dezValor === 2350
    ? [vig('sal-kaique', 'fix-kaique', 2350, '2026-06-01')]
    : [
        vig('sal-kaique-1', 'fix-kaique', 2350, '2026-06-01'),
        vig('sal-kaique-2', 'fix-kaique', dezValor, '2026-12-01'),
      ]
const kaiqueEntradaS = (
  set: LancamentoEntrada[] | null,
  comDez: LancamentoEntrada[] | null = null,
) => ({
  admissaoYmd: '2026-06-15',
  ano: 2026,
  dataReferenciaYmd: '2026-12-01' as string | null,
  salarios: kaiqueSalariosS(),
  funcionarioId: 'fix-kaique',
  contracheques: kaiqueCCsS(set, comDez),
})

/* ------------------------------------------------- asserts de valores fixos */
const kaiqueEsperado = {
  avos: 7,
  fixa: cent(1370.83),
  comissao: cent(138.18),
  dsr: cent(19.15),
  bruto: cent(1528.16),
}
const beatrizEsperado = {
  avos: 4,
  fixa: cent(783.33),
  comissao: cent(216.82),
  dsr: cent(49.48),
  bruto: cent(1049.63),
}
const nayaraEsperado = {
  avos: 3,
  fixa: cent(475.0),
  comissao: cent(123.64),
  dsr: cent(34.98),
  bruto: cent(633.62),
}

export function runCenariosDecimoTerceiroComposicaoSegunda(): ResultadoCenario[] {
  const out: ResultadoCenario[] = []
  const push = (cenario: string, detalhe: string, ok: boolean) => out.push({ cenario, detalhe, ok })

  // ---- B2A2B1-A — Kaique set zero real + dez ausente → COMPLETO 1.528,16 --
  {
    const r = comporSegundaParcela13o(kaiqueEntradaS([lancS('Comissão', 0)]))
    const c = r.ok ? r.composicao : null
    const m = c?.memoria ?? null
    push(
      'B2A2B1-A Kaique (set zero real, dez ausente) → avos 7, fixa 1.370,83, reflexo com. 138,18, DSR 19,15, bruto 1.528,16, matematicamente COMPLETO',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} avos=${c?.avos} fixa=${m?.rubricas.fixaCentavos} ` +
        `com=${m?.rubricas.comissaoCentavos} dsr=${m?.rubricas.dsrCentavos} bruto=${m?.decimoTerceiroBrutoCentavos} ` +
        `conclusao=${c?.conclusaoRemuneratoria}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        c.avos === kaiqueEsperado.avos &&
        c.salarioDezembro === 2350 &&
        c.memoria !== null &&
        c.memoria.rubricas.fixaCentavos === kaiqueEsperado.fixa &&
        c.memoria.rubricas.comissaoCentavos === kaiqueEsperado.comissao &&
        c.memoria.rubricas.dsrCentavos === kaiqueEsperado.dsr &&
        c.memoria.decimoTerceiroBrutoCentavos === kaiqueEsperado.bruto &&
        c.memoria.divisores.fixa === 12 &&
        c.memoria.divisores.reflexoVariaveis === 11 &&
        c.memoria.definitivo === true &&
        c.pendenciasImpeditivas.length === 0 &&
        c.conclusaoRemuneratoria === 'completo',
    )
  }

  // ---- B2A2B1-B — Kaique set VAZIO + dez ausente → MESMO bruto, PROVISÓRIO
  {
    const r = comporSegundaParcela13o(kaiqueEntradaS(null))
    const c = r.ok ? r.composicao : null
    const m = c?.memoria ?? null
    push(
      'B2A2B1-B Kaique (set VAZIO, dez ausente) → MESMO bruto 1.528,16, PROVISÓRIO com pendência IMPEDITIVA de setembro',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} bruto=${m?.decimoTerceiroBrutoCentavos} ` +
        `conclusao=${c?.conclusaoRemuneratoria} impeditivas=${JSON.stringify(c?.pendenciasImpeditivas.map((p) => p.competencia))}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        c.memoria !== null &&
        c.memoria.decimoTerceiroBrutoCentavos === kaiqueEsperado.bruto &&
        c.memoria.definitivo === false &&
        c.pendenciasImpeditivas.some((p) => p.competencia === '2026-09') &&
        c.pendenciasInformativas.every((p) => p.competencia !== '2026-09') &&
        c.conclusaoRemuneratoria === 'provisorio',
    )
  }

  // ---- B2A2B1-C — Beatriz → 1.049,63 --------------------------------------
  {
    const r = comporSegundaParcela13o(beatrizEntrada)
    const c = r.ok ? r.composicao : null
    const m = c?.memoria ?? null
    const ago = c?.competenciasUtilizadas.find((x) => x.mes === 8)
    push(
      'B2A2B1-C Beatriz (dez ausente) → avos 4 (ago integra variáveis SEM avo), fixa 783,33, reflexo com. 216,82, DSR 49,48, bruto 1.049,63, COMPLETO',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} avos=${c?.avos} fixa=${m?.rubricas.fixaCentavos} ` +
        `com=${m?.rubricas.comissaoCentavos} dsr=${m?.rubricas.dsrCentavos} bruto=${m?.decimoTerceiroBrutoCentavos} ` +
        `conclusao=${c?.conclusaoRemuneratoria}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        c.avos === beatrizEsperado.avos &&
        c.salarioDezembro === 2350 &&
        c.memoria !== null &&
        c.memoria.rubricas.fixaCentavos === beatrizEsperado.fixa &&
        c.memoria.rubricas.comissaoCentavos === beatrizEsperado.comissao &&
        c.memoria.rubricas.dsrCentavos === beatrizEsperado.dsr &&
        c.memoria.decimoTerceiroBrutoCentavos === beatrizEsperado.bruto &&
        // ago integra as VARIÁVEIS (zero real da admissão parcial) sem gerar avo:
        ago?.usadaNoCalculo === true &&
        c.memoria.totais.comissaoCentavos === cent(45 + 360 + 880 + 1100) &&
        c.memoria.totais.dsrCentavos === cent(4.32 + 36 + 169.23 + 334.78) &&
        c.pendenciasImpeditivas.length === 0 &&
        c.conclusaoRemuneratoria === 'completo',
    )
  }

  // ---- B2A2B1-D — Nayara → 633,62 ------------------------------------------
  {
    const r = comporSegundaParcela13o(nayaraEntrada)
    const c = r.ok ? r.composicao : null
    const m = c?.memoria ?? null
    const set = c?.competenciasUtilizadas.find((x) => x.mes === 9)
    push(
      'B2A2B1-D Nayara (dez ausente) → avos 3 (set preenchido zero real, SEM avo), fixa 475,00, reflexo com. 123,64, DSR 34,98, bruto 633,62, COMPLETO',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} avos=${c?.avos} fixa=${m?.rubricas.fixaCentavos} ` +
        `com=${m?.rubricas.comissaoCentavos} dsr=${m?.rubricas.dsrCentavos} bruto=${m?.decimoTerceiroBrutoCentavos} ` +
        `conclusao=${c?.conclusaoRemuneratoria}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        c.avos === nayaraEsperado.avos &&
        c.salarioDezembro === 1900 &&
        c.memoria !== null &&
        c.memoria.rubricas.fixaCentavos === nayaraEsperado.fixa &&
        c.memoria.rubricas.comissaoCentavos === nayaraEsperado.comissao &&
        c.memoria.rubricas.dsrCentavos === nayaraEsperado.dsr &&
        c.memoria.decimoTerceiroBrutoCentavos === nayaraEsperado.bruto &&
        // set preenchido (zero real) integra as VARIÁVEIS, sem avo:
        set?.usadaNoCalculo === true &&
        set?.fonte === 'zero_real' &&
        c.pendenciasImpeditivas.length === 0 &&
        c.conclusaoRemuneratoria === 'completo',
    )
  }

  // ---- B2A2B1-E — salário de dezembro DIFERENTE do de novembro -------------
  {
    const r = comporSegundaParcela13o(kaiqueEntradaS([lancS('Comissão', 0)], []))
    const c = r.ok ? r.composicao : null
    const comReajuste = comporSegundaParcela13o({
      ...kaiqueEntradaS([lancS('Comissão', 0)], []),
      salarios: kaiqueSalariosS(2600),
    })
    const cReaj = comReajuste.ok ? comReajuste.composicao : null
    push(
      'B2A2B1-E salário de DEZEMBRO diferente do de novembro: fixa usa a vigência de dez (2.600,00 → 1.516,67), não a de nov',
      `ok=${comReajuste.ok} erro=${cReaj?.erroCalculo ?? '—'} salarioDez=${cReaj?.salarioDezembro} ` +
        `fixa=${cReaj?.memoria?.rubricas.fixaCentavos} (base sem reajuste: ${c?.memoria?.rubricas.fixaCentavos})`,
      comReajuste.ok &&
        !!cReaj &&
        cReaj.salarioDezembro === 2600 &&
        cReaj.memoria !== null &&
        cReaj.memoria.rubricas.fixaCentavos === cent(1516.67) &&
        cReaj.memoria.decimoTerceiroBrutoCentavos ===
          cReaj.memoria.rubricas.fixaCentavos + cent(138.18) + cent(19.15) &&
        !!c &&
        c.salarioDezembro === 2350,
    )
  }

  // ---- B2A2B1-F — ausência de salário contratual aplicável a DEZEMBRO ------
  {
    const r = comporSegundaParcela13o({ ...kaiqueEntradaS([lancS('Comissão', 0)]), salarios: [] })
    const c = r.ok ? r.composicao : null
    push(
      'B2A2B1-F ausência de salário contratual aplicável a DEZEMBRO → pendência exigível, não definitivo, bruto null (padrão ok/erroCalculo, nunca valor errado)',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} pendExigivel=${c?.pendenciaExigivel} ` +
        `naoDefinitivo=${c?.naoDefinitivo} bruto=${c?.memoria?.decimoTerceiroBrutoCentavos} conclusao=${c?.conclusaoRemuneratoria}`,
      r.ok &&
        !!c &&
        c.salarioDezembro === null &&
        c.erroCalculo !== null &&
        c.pendenciaExigivel === true &&
        c.naoDefinitivo === true &&
        c.memoria === null &&
        c.pendenciasImpeditivas.some((p) => p.competencia === '2026-12') &&
        c.conclusaoRemuneratoria === 'erro_que_impossibilita',
    )
  }

  // ---- B2A2B1-G — dez AUSENTE com jan–nov preenchidos → COMPLETO ----------
  {
    const r = comporSegundaParcela13o({
      admissaoYmd: '2026-06-15',
      ano: 2026,
      dataReferenciaYmd: '2026-12-01',
      salarios: [vig('sal-kaique-g', 'fix-kaique', 2350, '2026-06-01')],
      funcionarioId: 'fix-kaique',
      contracheques: [
        ccS(6, [lancS('Comissão', 120)]),
        ccS(7, [lancS('Comissão', 300), lancS('DSR sobre comissões', 28.83)]),
        ccS(8, [lancS('Comissão', 150), lancS('DSR sobre comissões', 14.42)]),
        ccS(9, [lancS('Comissão', 0)]),
        ccS(10, [lancS('Comissão', 400)]),
        ccS(11, [lancS('Comissão', 550), lancS('DSR sobre comissões', 167.39)]),
        // dez: SEM registro (ausente) — não impede.
      ],
    })
    const c = r.ok ? r.composicao : null
    const dezClass = c?.classificacao.competencias.find((x) => x.mes === 12)
    const dezPend = c?.pendenciasInformativas.find((p) => p.competencia === '2026-12')
    push(
      'B2A2B1-G ausência do contracheque de DEZEMBRO com jan–nov preenchidos → COMPLETO (dez não impede a 2ª parcela regular; pendência apenas informativa)',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} dezClass=${dezClass?.classificacao} ` +
        `dezInfo=${dezPend ? 'sim' : 'não'} bruto=${c?.memoria?.decimoTerceiroBrutoCentavos} conclusao=${c?.conclusaoRemuneratoria}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        dezClass?.classificacao === 'ausente' &&
        dezPend !== undefined &&
        dezPend.impeditiva === false &&
        c.memoria !== null &&
        c.memoria.decimoTerceiroBrutoCentavos === kaiqueEsperado.bruto &&
        c.pendenciasImpeditivas.length === 0 &&
        c.conclusaoRemuneratoria === 'completo',
    )
  }

  // ---- B2A2B1-H — novembro FUTURO em relação à referência temporal ---------
  {
    const r = comporSegundaParcela13o({
      ...kaiqueEntradaS([lancS('Comissão', 0)]),
      dataReferenciaYmd: '2026-10-15',
    })
    const c = r.ok ? r.composicao : null
    const nov = c?.classificacao.competencias.find((x) => x.mes === 11)
    const dez = c?.classificacao.competencias.find((x) => x.mes === 12)
    const novInfo = c?.pendenciasInformativas.find((p) => p.competencia === '2026-11')
    push(
      'B2A2B1-H novembro FUTURO (ref. 15/10/2026) → ainda indisponível: NÃO atrasado, NÃO completo, bruto provisório sem nov/dez',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} nov=${nov?.classificacao} dez=${dez?.classificacao} ` +
        `impeditivas=${JSON.stringify(c?.pendenciasImpeditivas.map((p) => p.competencia))} ` +
        `conclusao=${c?.conclusaoRemuneratoria} bruto=${c?.memoria?.decimoTerceiroBrutoCentavos}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        nov?.classificacao === 'futura' &&
        dez?.classificacao === 'futura' &&
        c.pendenciasImpeditivas.every((p) => p.futura) &&
        c.pendenciasImpeditivas.length === 0 &&
        novInfo !== undefined &&
        novInfo.futura === true &&
        novInfo.exigivel === false &&
        c.memoria !== null &&
        c.memoria.totais.comissaoCentavos === cent(120 + 300 + 150 + 400) &&
        c.conclusaoRemuneratoria === 'provisorio' &&
        c.naoDefinitivo === true,
    )
  }

  // ---- B2A2B1-I — novembro exigível com contracheque AUSENTE --------------
  {
    const r = comporSegundaParcela13o({
      admissaoYmd: '2026-06-15',
      ano: 2026,
      dataReferenciaYmd: '2026-12-01',
      salarios: [vig('sal-kaique-i', 'fix-kaique', 2350, '2026-06-01')],
      funcionarioId: 'fix-kaique',
      contracheques: [
        ccS(6, [lancS('Comissão', 120)]),
        ccS(7, [lancS('Comissão', 300), lancS('DSR sobre comissões', 28.83)]),
        ccS(8, [lancS('Comissão', 150), lancS('DSR sobre comissões', 14.42)]),
        ccS(9, [lancS('Comissão', 0)]),
        ccS(10, [lancS('Comissão', 400)]),
        // nov: SEM registro — exigível ausente → IMPEDITIVA.
      ],
    })
    const c = r.ok ? r.composicao : null
    const nov = c?.classificacao.competencias.find((x) => x.mes === 11)
    const novPend = c?.pendenciasImpeditivas.find((p) => p.competencia === '2026-11')
    push(
      'B2A2B1-I novembro EXIGÍVEL com contracheque AUSENTE → pendência IMPEDITIVA, cálculo PROVISÓRIO (não completo)',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} novClass=${nov?.classificacao} ` +
        `novPend=${novPend ? `exigivel=${novPend.exigivel} futura=${novPend.futura}` : 'ausente'} ` +
        `conclusao=${c?.conclusaoRemuneratoria} bruto=${c?.memoria?.decimoTerceiroBrutoCentavos}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        nov?.classificacao === 'ausente' &&
        novPend !== undefined &&
        novPend.exigivel === true &&
        novPend.futura === false &&
        novPend.impeditiva === true &&
        c.memoria !== null &&
        c.memoria.definitivo === false &&
        c.conclusaoRemuneratoria === 'provisorio' &&
        c.naoDefinitivo === true,
    )
  }

  // ---- B2A2B1-J — variáveis em DEZEMBRO NÃO integram o bruto ---------------
  {
    const r = comporSegundaParcela13o(
      kaiqueEntradaS(
        [lancS('Comissão', 0)],
        [lancS('Comissão', 999.99), lancS('DSR sobre comissões', 250)],
      ),
    )
    const c = r.ok ? r.composicao : null
    const m = c?.memoria ?? null
    const dez = c?.competenciasUtilizadas.find((x) => x.mes === 12)
    const dezNaJanelaMotor = m?.competencias.some((x) => x.competencia === '2026-12') ?? false
    push(
      'B2A2B1-J variáveis presentes em DEZEMBRO → NÃO integram o bruto da 2ª parcela (corte nov; mesmos 1.528,16 do cenário A)',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} bruto=${m?.decimoTerceiroBrutoCentavos} ` +
        `dezUtilizada=${dez?.usadaNoCalculo} dezNaJanelaMotor=${dezNaJanelaMotor} conclusao=${c?.conclusaoRemuneratoria}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        c.memoria !== null &&
        c.memoria.decimoTerceiroBrutoCentavos === kaiqueEsperado.bruto &&
        c.memoria.totais.comissaoCentavos === cent(120 + 300 + 150 + 400 + 550) &&
        c.memoria.totais.dsrCentavos === cent(28.83 + 14.42 + 167.39) &&
        dez?.usadaNoCalculo === false &&
        dez?.fonte === 'nao_utilizada' &&
        dezNaJanelaMotor === false &&
        c.conclusaoRemuneratoria === 'completo',
    )
  }

  // ---- B2A2B1-K — recusas de validação --------------------------------------
  {
    const r1 = comporSegundaParcela13o(
      null as unknown as Parameters<typeof comporSegundaParcela13o>[0],
    )
    const r2 = comporSegundaParcela13o({
      ...kaiqueEntradaS([lancS('Comissão', 0)]),
      admissaoYmd: '15/06/2026',
    })
    const r3 = comporSegundaParcela13o({ ...kaiqueEntradaS([lancS('Comissão', 0)]), ano: 2025 })
    push(
      'B2A2B1-K recusas: entrada nula, admissão inválida, ano anterior à admissão (ok:false, nunca valor errado)',
      `r1=${r1.ok ? 'ACEITOU' : r1.erro} r2=${r2.ok ? 'ACEITOU' : r2.erro} r3=${r3.ok ? 'ACEITOU' : r3.erro}`,
      !r1.ok && !r2.ok && !r3.ok,
    )
  }

  return out
}

/** B2a.2B.2 — composição ponta a ponta: classificação, bruto e tributos. */
export function runCenariosDecimoTerceiroComposicaoSegundaTributos(): ResultadoCenario[] {
  const out: ResultadoCenario[] = []
  const base = kaiqueEntradaS([lancS('Comissão', 0)])
  const tabelas = [TABELA_TRIBUTOS_13O_2026]
  const adiantamento = (valor: number) => [{ descricao: 'Simulação', valor }]
  const entrada = (extras: Partial<EntradaComposicaoSegundaComTributos> = {}) => ({
    ...base,
    tabelasTributos: tabelas,
    ...extras,
  })
  const verificar = (
    cenario: string,
    dados: EntradaComposicaoSegundaComTributos,
    teste: (
      c: NonNullable<ReturnType<typeof comporSegundaParcela13oComTributos>['composicao']>,
    ) => boolean,
  ) => {
    const r = comporSegundaParcela13oComTributos(dados)
    const c = r.composicao
    out.push({
      cenario: `B2A2B2-${cenario}`,
      ok: r.ok && c !== null && teste(c),
      detalhe: c
        ? `bruto=${c.brutoCentavos} INSS=${c.inssCentavos} IRRF=${c.irrfCentavos} ` +
          `adiantamentos=${c.totalAdiantamentosSimuladosCentavos} líquido sem adiantamentos=${c.liquidoSemAdiantamentosCentavos} ` +
          `saldo simulado=${c.saldoLiquidoSimuladoCentavos} completo=${c.matematicamenteCompleto} ` +
          `pendências=${JSON.stringify(c.pendencias)} erroTributos=${c.erroTributos}`
        : `recusado: ${r.erro}`,
    })
  }
  const valores =
    (bruto: number, inss: number, irrf: number, adi: number, semAdi: number, saldo: number) =>
    (c: NonNullable<ReturnType<typeof comporSegundaParcela13oComTributos>['composicao']>) =>
      c.brutoCentavos === bruto &&
      c.inssCentavos === inss &&
      c.irrfCentavos === irrf &&
      c.totalAdiantamentosSimuladosCentavos === adi &&
      c.liquidoSemAdiantamentosCentavos === semAdi &&
      c.saldoLiquidoSimuladoCentavos === saldo &&
      c.adiantamentosInformados &&
      c.matematicamenteCompleto &&
      c.modo === 'simulacao' &&
      c.memoriaTributaria?.baseIntegralCentavos === bruto &&
      c.memoriaTributaria?.tabelaAplicavel?.id === TABELA_TRIBUTOS_13O_2026.id &&
      c.remuneracao.memoria?.totalAdiantamentosCentavos === 0 &&
      c.pendencias.length === 0 &&
      c.erroTributos === null

  verificar(
    'A Kaique: bruto 1.528,16; saldo simulado 669,03',
    entrada({ adiantamentosSimulados: adiantamento(744.52) }),
    valores(152816, 11461, 0, 74452, 141355, 66903),
  )
  verificar(
    'B Beatriz: bruto 1.049,63; saldo simulado 496,21',
    entrada({ ...beatrizEntrada, adiantamentosSimulados: adiantamento(474.7) }),
    valores(104963, 7872, 0, 47470, 97091, 49621),
  )
  verificar(
    'C Nayara: bruto 633,62; saldo simulado 329,22',
    entrada({ ...nayaraEntrada, adiantamentosSimulados: adiantamento(256.88) }),
    valores(63362, 4752, 0, 25688, 58610, 32922),
  )
  verificar(
    'D adiantamento não informado: líquido sem dedução disponível, saldo simulado nulo',
    entrada(),
    (c) =>
      c.brutoCentavos === 152816 &&
      c.inssCentavos === 11461 &&
      c.irrfCentavos === 0 &&
      c.liquidoSemAdiantamentosCentavos === 141355 &&
      c.saldoLiquidoSimuladoCentavos === null &&
      c.totalAdiantamentosSimuladosCentavos === null &&
      !c.adiantamentosInformados &&
      c.matematicamenteCompleto &&
      c.modo === 'simulacao',
  )
  verificar(
    'E lista vazia explícita: simulação sem adiantamentos',
    entrada({ adiantamentosSimulados: [] }),
    valores(152816, 11461, 0, 0, 141355, 141355),
  )
  verificar(
    'F múltiplos adiantamentos, deduzidos uma única vez',
    entrada({
      adiantamentosSimulados: [
        { descricao: 'A', valor: 300 },
        { descricao: 'B', valor: 444.52 },
      ],
    }),
    (c) =>
      valores(152816, 11461, 0, 74452, 141355, 66903)(c) &&
      c.memoriaTributaria?.adiantamentos.length === 2,
  )
  verificar(
    'G saldo negativo válido e apenas informativo',
    entrada({ adiantamentosSimulados: adiantamento(1600) }),
    (c) => valores(152816, 11461, 0, 160000, 141355, -18645)(c) && c.saldoNegativo,
  )
  verificar(
    'H setembro vazio: mesmo saldo, pendência impede conclusão matemática',
    entrada({ ...kaiqueEntradaS(null), adiantamentosSimulados: adiantamento(744.52) }),
    (c) =>
      c.brutoCentavos === 152816 &&
      c.saldoLiquidoSimuladoCentavos === 66903 &&
      !c.matematicamenteCompleto &&
      c.memoriaTributaria?.definitivo === false &&
      c.pendencias.filter((p) => p.competencia === '2026-09').length === 1 &&
      !c.pendencias.some((p) => p.competencia === '2026-12'),
  )
  verificar(
    'I novembro futuro: pendência não é atraso e não se perde na tributação',
    entrada({
      dataReferenciaYmd: '2026-10-31',
      contracheques: base.contracheques.filter((c) => c.competencia_mes < 11),
    }),
    (c) =>
      !c.matematicamenteCompleto &&
      c.memoriaTributaria?.definitivo === false &&
      c.pendencias.some((p) => p.competencia === '2026-11' && p.motivo.includes('futura')) &&
      c.remuneracao.pendenciasInformativas.some(
        (p) => p.competencia === '2026-11' && p.futura && !p.exigivel,
      ) &&
      !c.pendencias.some((p) => p.competencia === '2026-12'),
  )
  verificar(
    'J tabela de 2026 não se estende a 2027: bruto disponível, tributos/saldos nulos',
    entrada({
      ano: 2027,
      admissaoYmd: '2027-06-15',
      dataReferenciaYmd: '2027-12-01',
      salarios: [vig('sal-2027', base.funcionarioId, 2350, '2027-06-01')],
      contracheques: base.contracheques.map((c) => ({ ...c, competencia_ano: 2027 })),
      adiantamentosSimulados: adiantamento(744.52),
    }),
    (c) =>
      c.brutoCentavos === 152816 &&
      c.inssCentavos === null &&
      c.irrfCentavos === null &&
      c.liquidoSemAdiantamentosCentavos === null &&
      c.saldoLiquidoSimuladoCentavos === null &&
      c.totalAdiantamentosSimuladosCentavos === 74452 &&
      !c.matematicamenteCompleto &&
      c.memoriaTributaria?.tabelaAplicavel === null &&
      c.pendencias.some((p) => p.competencia === '2027-12'),
  )
  verificar(
    'K salário de dezembro ausente: sem bruto e sem tributos',
    entrada({ salarios: [] }),
    (c) =>
      c.brutoCentavos === null &&
      c.memoriaTributaria === null &&
      c.inssCentavos === null &&
      c.irrfCentavos === null &&
      c.saldoLiquidoSimuladoCentavos === null &&
      !c.matematicamenteCompleto &&
      c.remuneracao.conclusaoRemuneratoria === 'erro_que_impossibilita' &&
      c.pendencias.length > 0,
  )
  verificar(
    'L adiantamento negativo recusado; bruto preservado',
    entrada({ adiantamentosSimulados: adiantamento(-1) }),
    (c) =>
      c.brutoCentavos === 152816 &&
      c.memoriaTributaria === null &&
      c.saldoLiquidoSimuladoCentavos === null &&
      !!c.erroTributos &&
      !c.matematicamenteCompleto,
  )
  const alta: Partial<EntradaComposicaoSegundaComTributos> = {
    admissaoYmd: '2024-01-01',
    salarios: [vig('sal-alto', base.funcionarioId, 6500, '2024-01-01')],
    contracheques: Array.from({ length: 11 }, (_, i) => ccS(i + 1, [lancS('Comissão', 0)])),
    adiantamentosSimulados: adiantamento(1000),
  }
  verificar(
    'M vínculo anterior ao ano, IRRF positivo e redutor: bruto 6.500',
    entrada(alta),
    (c) =>
      valores(650000, 71150, 56993, 100000, 521857, 421857)(c) &&
      c.remuneracao.avos === 12 &&
      c.memoriaTributaria?.irrf?.reducao.aplicadaCentavos === 11318,
  )
  verificar(
    'N dependentes e outras deduções chegam ao motor em reais',
    entrada({ ...alta, dependentes: 2, outrasDeducoesIrrf: 200 }),
    (c) =>
      valores(650000, 71150, 41065, 100000, 537785, 437785)(c) &&
      c.memoriaTributaria?.irrf?.deducoesLegais.dependentesQuantidade === 2 &&
      c.memoriaTributaria?.irrf?.deducoesLegais.outrasCentavos === 20000 &&
      c.memoriaTributaria?.irrf?.criterioEscolhido === 'legais',
  )
  verificar(
    'O bruto zero válido: admissão em dezembro com menos de 15 dias',
    entrada({ admissaoYmd: '2026-12-18', contracheques: [], adiantamentosSimulados: [] }),
    (c) => valores(0, 0, 0, 0, 0, 0)(c) && c.remuneracao.avos === 0,
  )
  verificar(
    'P dezembro com variáveis não altera tributos da segunda parcela regular',
    entrada({
      ...kaiqueEntradaS([lancS('Comissão', 0)], [lancS('Comissão', 999.99)]),
      adiantamentosSimulados: adiantamento(744.52),
    }),
    valores(152816, 11461, 0, 74452, 141355, 66903),
  )
  verificar(
    'Q deduções inválidas: sem tributos, sem saldo simulado',
    entrada({ dependentes: -1, adiantamentosSimulados: adiantamento(744.52) }),
    (c) =>
      c.brutoCentavos === 152816 &&
      c.memoriaTributaria === null &&
      !!c.erroTributos &&
      !c.matematicamenteCompleto &&
      c.saldoLiquidoSimuladoCentavos === null,
  )
  return out
}

/** B2a.2C — ajuste posterior integrado, somente simulação e fixtures fixas. */
export function runCenariosDecimoTerceiroComposicaoAjuste(): ResultadoCenario[] {
  const out: ResultadoCenario[] = []
  const base: EntradaComposicaoAjuste13o = {
    ano: 2026,
    admissaoYmd: '2026-06-15',
    dataReferenciaYmd: '2027-01-05',
    contracheques: kaiqueCCsS(
      [lancS('Comissão', 0)],
      [lancS('Comissão', 550), lancS('DSR sobre comissões', 167.39)],
    ),
    fechamentoAnterior: {
      comissoesAnteriores: { somaAteNovembro: 1520, divisor: 11, reflexoApurado: 138.18 },
      dsrAnteriores: { somaAteNovembro: 210.64, divisor: 11, reflexoApurado: 19.15 },
      decimoBrutoOriginal: 1528.16,
      inssAnteriormenteRetido: 114.61,
      irrfAnteriormenteRetido: 0,
    },
    tabelasTributos: [TABELA_TRIBUTOS_13O_2026],
  }
  type Resultado = ReturnType<typeof comporAjustePosterior13oComTributos>
  type C = NonNullable<Resultado['composicao']>
  const verificar = (
    cenario: string,
    extras: Partial<EntradaComposicaoAjuste13o>,
    teste: (c: C) => boolean,
  ) => {
    const r = comporAjustePosterior13oComTributos({ ...base, ...extras })
    const c = r.composicao
    out.push({
      cenario: `B2A2C-${cenario}`,
      ok: r.ok && c !== null && teste(c),
      detalhe: c
        ? `dez=${c.dezembro.classificacao} brutoOriginal=${c.brutoOriginalCentavos} ajuste=${c.ajusteBrutoCentavos} revisado=${c.brutoRevisadoCentavos} INSS=${c.inssRevisadoCentavos} IRRF=${c.irrfRevisadoCentavos} difINSS=${c.diferencaInssCentavos} difIRRF=${c.diferencaIrrfCentavos} líquido=${c.ajusteLiquidoSimuladoCentavos} completo=${c.matematicamenteCompleto} pendências=${JSON.stringify(c.pendencias)} erro=${c.erroCalculo ?? c.erroTributos}`
        : `recusado: ${r.erro}`,
    })
  }
  const recusa = (cenario: string, extras: Partial<EntradaComposicaoAjuste13o>) => {
    const r = comporAjustePosterior13oComTributos({ ...base, ...extras })
    out.push({
      cenario: `B2A2C-${cenario}`,
      ok: !r.ok && r.composicao === null,
      detalhe: `erro=${r.erro}`,
    })
  }
  const correto = (c: C) =>
    c.matematicamenteCompleto &&
    c.modo === 'simulacao' &&
    c.pendencias.length === 0 &&
    c.memoriaRemuneratoria?.reflexosRevisados.comissao.reflexoCentavos === 17250 &&
    c.memoriaRemuneratoria?.reflexosRevisados.dsr.reflexoCentavos === 3150 &&
    c.memoriaRemuneratoria?.diferencas.comissaoCentavos === 3432 &&
    c.memoriaRemuneratoria?.diferencas.dsrCentavos === 1235 &&
    c.ajusteBrutoCentavos === 4667 &&
    c.brutoOriginalCentavos === 152816 &&
    c.brutoRevisadoCentavos === 157483 &&
    c.inssRevisadoCentavos === 11811 &&
    c.diferencaInssCentavos === 350 &&
    c.diferencaIrrfCentavos === 0 &&
    c.ajusteLiquidoSimuladoCentavos === 4317 &&
    c.memoriaTributaria?.competenciaTributaria === '2026-12'
  verificar('A Kaique: ajuste bruto 46,67 e líquido 43,17', {}, correto)
  verificar(
    'B dezembro ausente: não definitivo',
    { contracheques: base.contracheques.slice(0, -1) },
    (c) =>
      c.dezembro.classificacao === 'ausente' &&
      !c.matematicamenteCompleto &&
      c.memoriaRemuneratoria?.dezembroInformado === false &&
      c.pendenciasCompetencias.some((p) => p.competencia === '2026-12' && p.exigivel && !p.futura),
  )
  verificar(
    'C dezembro vazio: não é zero',
    { contracheques: [...base.contracheques.slice(0, -1), ccS(12, [])] },
    (c) =>
      c.dezembro.classificacao === 'vazia' &&
      !c.matematicamenteCompleto &&
      c.memoriaRemuneratoria?.dezembroComVariavelZero === false &&
      c.pendenciasCompetencias.some((p) => p.competencia === '2026-12' && p.exigivel),
  )
  verificar(
    'D dezembro futuro mesmo com registros: sem atraso e sem inclusão',
    { dataReferenciaYmd: '2026-11-30' },
    (c) =>
      c.dezembro.classificacao === 'futura' &&
      !c.matematicamenteCompleto &&
      c.memoriaRemuneratoria?.dezembroInformado === false &&
      c.pendenciasCompetencias.some(
        (p) => p.competencia === '2026-12' && p.futura && !p.exigivel,
      ) &&
      c.memoriaRemuneratoria?.totaisAnuais.comissaoCentavos === 152000,
  )
  verificar(
    'E dezembro preenchido com zero: ajuste negativo completo',
    { contracheques: [...base.contracheques.slice(0, -1), ccS(12, [lancS('Salário', 2350)])] },
    (c) =>
      c.dezembro.classificacao === 'preenchida_sem_variaveis' &&
      c.matematicamenteCompleto &&
      c.memoriaRemuneratoria?.dezembroComVariavelZero === true &&
      c.ajusteBrutoCentavos === -1311 &&
      c.brutoRevisadoCentavos === 151505 &&
      c.diferencaInssCentavos === -99 &&
      c.ajusteLiquidoSimuladoCentavos === -1212,
  )
  verificar(
    'F setembro vazio: pendência mesmo com dezembro completo',
    {
      contracheques: kaiqueCCsS(null, [
        lancS('Comissão', 550),
        lancS('DSR sobre comissões', 167.39),
      ]),
    },
    (c) =>
      !c.matematicamenteCompleto &&
      c.ajusteBrutoCentavos === 4667 &&
      c.pendenciasCompetencias.some((p) => p.competencia === '2026-09'),
  )
  verificar(
    'G competências anteriores ao vínculo excluídas',
    { contracheques: [ccS(1, [lancS('Comissão', 9000)]), ...base.contracheques] },
    (c) => correto(c) && c.competenciasUtilizadas[0].usadaNoCalculo === false,
  )
  const anual = Array.from({ length: 12 }, (_, i) =>
    ccS(i + 1, [lancS('Comissão', 100), lancS('DSR sobre comissões', 10)]),
  )
  const anteriorAnual = {
    comissoesAnteriores: { somaAteNovembro: 1100, divisor: 11, reflexoApurado: 100 },
    dsrAnteriores: { somaAteNovembro: 110, divisor: 11, reflexoApurado: 10 },
    decimoBrutoOriginal: 2460,
    inssAnteriormenteRetido: 197.08,
    irrfAnteriormenteRetido: 0,
  }
  verificar(
    'H vínculo iniciado em junho do ano anterior: todos os 12 meses e ajuste zero',
    { admissaoYmd: '2025-06-15', contracheques: anual, fechamentoAnterior: anteriorAnual },
    (c) =>
      c.matematicamenteCompleto &&
      c.admissaoYmd === '2025-06-15' &&
      c.memoriaRemuneratoria?.competenciasConsideradas === 12 &&
      c.memoriaRemuneratoria?.totaisAnuais.comissaoCentavos === 120000 &&
      c.ajusteBrutoCentavos === 0 &&
      c.ajusteLiquidoSimuladoCentavos === 0,
  )
  verificar(
    'I histórico anterior preservado apesar de valores atuais diferentes',
    {
      fechamentoAnterior: {
        ...base.fechamentoAnterior,
        comissoesAnteriores: { somaAteNovembro: 1100, divisor: 11, reflexoApurado: 100 },
        decimoBrutoOriginal: 1489.98,
      },
    },
    (c) =>
      c.matematicamenteCompleto &&
      c.memoriaRemuneratoria?.reflexosAnteriores.comissao.somaCentavos === 110000 &&
      c.memoriaRemuneratoria?.diferencas.comissaoCentavos === 7250 &&
      c.ajusteBrutoCentavos === 8485 &&
      c.brutoRevisadoCentavos === 157483,
  )
  verificar(
    'J sem tabela: líquido e tributos indisponíveis',
    { tabelasTributos: [] },
    (c) =>
      c.ajusteBrutoCentavos === 4667 &&
      c.brutoRevisadoCentavos === 157483 &&
      c.inssRevisadoCentavos === null &&
      c.irrfRevisadoCentavos === null &&
      c.ajusteLiquidoSimuladoCentavos === null &&
      !c.matematicamenteCompleto,
  )
  verificar(
    'K dependentes inválidos: erro tributário sem líquido',
    { dependentes: -1 },
    (c) =>
      !!c.erroTributos && c.ajusteLiquidoSimuladoCentavos === null && !c.matematicamenteCompleto,
  )
  verificar(
    'L outras deduções negativas: recusadas',
    { outrasDeducoesIrrf: -1 },
    (c) =>
      !!c.erroTributos && c.ajusteLiquidoSimuladoCentavos === null && !c.matematicamenteCompleto,
  )
  recusa('M admissão inválida', { admissaoYmd: '2026-02-30' })
  recusa('N admissão posterior ao ano', { admissaoYmd: '2027-01-01' })
  recusa('O bruto anterior incompatível', {
    fechamentoAnterior: { ...base.fechamentoAnterior, decimoBrutoOriginal: 10 },
  })
  recusa('P retenção anterior inválida', {
    fechamentoAnterior: { ...base.fechamentoAnterior, inssAnteriormenteRetido: -1 },
  })
  recusa('Q divisor histórico diferente de 11', {
    fechamentoAnterior: {
      ...base.fechamentoAnterior,
      comissoesAnteriores: { ...base.fechamentoAnterior.comissoesAnteriores, divisor: 12 },
    },
  })
  verificar(
    'R 2027 sem tabela própria não usa 2026',
    {
      ano: 2027,
      admissaoYmd: '2026-06-15',
      dataReferenciaYmd: '2028-01-05',
      contracheques: anual.map((c) => ({ ...c, competencia_ano: 2027 })),
      fechamentoAnterior: anteriorAnual,
    },
    (c) =>
      c.ajusteBrutoCentavos === 0 &&
      c.memoriaTributaria?.competenciaTributaria === '2027-12' &&
      c.ajusteLiquidoSimuladoCentavos === null &&
      !c.matematicamenteCompleto,
  )
  verificar(
    'S IRRF e INSS recalculados sobre bruto integral revisado',
    {
      admissaoYmd: '2025-06-15',
      contracheques: anual,
      fechamentoAnterior: {
        ...anteriorAnual,
        decimoBrutoOriginal: 6500,
        inssAnteriormenteRetido: 711.5,
        irrfAnteriormenteRetido: 569.93,
      },
    },
    (c) =>
      c.matematicamenteCompleto &&
      c.brutoRevisadoCentavos === 650000 &&
      c.inssRevisadoCentavos === 71150 &&
      c.irrfRevisadoCentavos === 56993 &&
      c.ajusteLiquidoSimuladoCentavos === 0,
  )
  // Conferência independente: base 5.874,50; IRRF 706,76; redutor 99,86; IRRF final 606,90.
  verificar(
    'T IRRF positivo com diferenças sobre a base integral',
    {
      admissaoYmd: '2025-06-15',
      contracheques: anual.map((c) => ({
        ...c,
        lancamentos: [lancS('Comissão', 200), lancS('DSR sobre comissões', 10)],
      })),
      fechamentoAnterior: {
        ...anteriorAnual,
        decimoBrutoOriginal: 6500,
        inssAnteriormenteRetido: 711.5,
        irrfAnteriormenteRetido: 569.93,
      },
    },
    (c) =>
      c.matematicamenteCompleto &&
      c.ajusteBrutoCentavos === 10000 &&
      c.brutoRevisadoCentavos === 660000 &&
      c.inssRevisadoCentavos === 72550 &&
      c.diferencaInssCentavos === 1400 &&
      c.irrfRevisadoCentavos === 60690 &&
      c.diferencaIrrfCentavos === 3697 &&
      c.ajusteLiquidoSimuladoCentavos === 4903,
  )
  return out
}
