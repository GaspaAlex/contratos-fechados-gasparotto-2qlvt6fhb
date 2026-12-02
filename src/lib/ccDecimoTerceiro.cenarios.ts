/**
 * CENÁRIOS — BUILD B1a: PRIMEIRA PARCELA | B1b: SEGUNDA PARCELA E AJUSTE
 * ========================================================================
 * Funções PURAS executadas de verdade no prebuild (scripts/run-cenarios.mjs,
 * suíte CONTRACHEQUES_B1). Nada toca o banco: admissão, salário, variáveis
 * (comissões e DSR) e critérios entram por PARÂMETRO, no mesmo formato que a
 * tela consumirá (admissão do Cadastro Funcional). Nenhum parâmetro de nome/
 * identificador — o motor é independente de quem é o colaborador.
 *
 * Fixtures Kaique/Beatriz/Nayara são APENAS referências de validação com os
 * dados já verificados nos registros: nenhum nome, id ou ano está fixado no
 * motor (B1-N prova a genericidade).
 *
 * Cobertura:
 *   B1-A/B  Kaique: 7/12 → 744,52 | 6/12 → 638,16
 *   B1-C/D  Beatriz: 4/12 → 474,70 | 3/12 → 356,02 (ago parcial na média, sem avo)
 *   B1-E/F  Nayara: 3/12 → 256,88 | 2/12 → 171,24 (set parcial com zero real)
 *
 * Critério "adquiridos": avos adquiridos ATÉ NOVEMBRO/2026 (competência de
 * referência da contagem = nov/2026); as MÉDIAS mantêm corte out/2026 — janelas
 * distintas por desenho.
 *   B1-G    mês parcial de admissão entra na média mas não gera avo
 *   B1-H    competência válida com variável zero real → integra o divisor
 *   B1-I    competência ausente → PENDÊNCIA (não zero, não entra no divisor)
 *   B1-J    competência marcada insuficiente → pendência idem
 *   B1-K    arredondamento na fronteira de meio centavo (,005 → para cima;
 *           avos projetados jan–dez = 12: fixa 6ct + DSR 601ct = 607ct)
 *   B1-L    ajuste manual de avos com justificativa refletido na memória
 *   B1-M    genericidade: admissão fev/2027, referência 2027 (11 avos,
 *           fixa 1.145,83 + comissões 183,33 + DSR 18,33 = 1.347,49)
 *   B1-N    independência de nome/identificador (nenhum parâmetro existe)
 *   B1-O    memória de cálculo completa (admissão, competências, divisor,
 *           médias, avos, critério, rubricas)
 *   B1-P    recusas: admissão posterior ao ano, salário ausente, ajuste sem
 *           justificativa, critério inválido (nunca um valor errado)
 *
 * BUILD B1b (segunda parcela — Método B, arts. 76/77 do Decreto 10.854/2021 —
 * e ajuste posterior das variáveis de dezembro):
 *   B1-Q    Kaique 2ª parcela: fixa 1.370,83 + comissões 138,18 + DSR 19,15
 *           → bruto 1.528,16; adiantamento 744,52 → saldo 783,64
 *   B1-R    Beatriz 2ª parcela: fixa 783,33 + comissões 216,82 + DSR 49,48
 *           → bruto 1.049,63; adiantamento 474,70 → saldo 574,93
 *   B1-S    Nayara 2ª parcela: fixa 475,00 + comissões 123,64 + DSR 34,98
 *           → bruto 633,62; adiantamento 256,88 → saldo 376,74
 *   B1-T    Kaique ajuste posterior (dez 550,00/167,39): reflexos definitivos
 *           172,50 e 31,50; diferenças 34,32 e 12,35; ajuste bruto 46,67
 *   B1-U    saldo ZERO e saldo NEGATIVO (reportado, sem compensação)
 *   B1-V    ausência de adiantamentos e MÚLTIPLOS adiantamentos somados
 *   B1-W    ano completo (12 avos): fixa = salário integral; divisor 11 fixo
 *   B1-X    admissão após 2026 (motor genérico, sem ano fixo no código)
 *   B1-Y    reajuste salarial no ano: a fixa usa o salário de DEZEMBRO
 *   B1-Z    competência ausente → não definitivo; variável zero → definitivo
 *   B1-AA   ajuste posterior negativo (diferença devolvida, sem compensação)
 *   B1-AB   dezembro SEM informações vs dezembro com variável ZERO
 */
import type { ResultadoCenario } from './comissoes.cenarios'
import {
  calcularPrimeiraParcela13o,
  calcularSegundaParcela13o,
  calcularAjustePosterior13o,
  type EntradaAjustePosterior,
  type EntradaPrimeiraParcela,
  type EntradaSegundaParcela,
  type VariavelCompetencia,
} from './ccDecimoTerceiro'

const cent = (reais: number) => Math.round(reais * 100)

/** Competência de variável (reais), no formato mínimo que a tela enviará. */
const vcomp = (
  mes: number,
  comissao: number,
  dsr: number,
  ano = 2026,
  insuficiente = false,
): VariavelCompetencia => ({ mes, ano, comissao, dsr, insuficiente })

/** Executa o motor com os parâmetros base de um caso e devolve a memória. */
function calc(entrada: EntradaPrimeiraParcela) {
  const r = calcularPrimeiraParcela13o(entrada)
  if (!r.ok) throw new Error('Cenário recusado inesperadamente: ' + r.erro)
  return r.memoria
}

export function runCenariosDecimoTerceiro(): ResultadoCenario[] {
  const cenarios: ResultadoCenario[] = []
  const push = (cenario: string, detalhe: string, ok: boolean) =>
    cenarios.push({ cenario, detalhe, ok })

  // ---- KAIQUE — admissão 15/06/2026, salário 2.350,00 --------------------
  // Médias corte out/2026 (mês parcial jun incluído): comissões 120+300+150+0+
  // 400 = 970 / 5 = 194; DSR 0+28,83+14,42+0+0 = 43,25 / 5 = 8,65.
  const kaique = {
    admissaoYmd: '2026-06-15',
    anoReferencia: 2026,
    salarioContratual: 2350,
    corteMedias: { mes: 10, ano: 2026 },
    variaveis: [
      vcomp(6, 120, 0),
      vcomp(7, 300, 28.83),
      vcomp(8, 150, 14.42),
      vcomp(9, 0, 0), // zero real — competência válida, entra no divisor
      vcomp(10, 400, 0),
    ],
  }

  // B1-A — Kaique 7/12 avos (projetados até dez/2026): TOTAL 744,52.
  {
    const m = calc({ ...kaique, criterioAvos: 'projetados' })
    push(
      'B1-A Kaique 7/12 avos (projetados): fixa 685,42 + comissões 56,58 + DSR 2,52 → 744,52',
      `fixa=${m.rubricas.fixaCentavos / 100} comissões=${m.rubricas.comissaoCentavos / 100} ` +
        `DSR=${m.rubricas.dsrCentavos / 100} total=${m.totalPrimeiraParcelaCentavos / 100}`,
      m.avosUtilizados === 7 &&
        m.rubricas.fixaCentavos === cent(685.42) &&
        m.rubricas.comissaoCentavos === cent(56.58) &&
        m.rubricas.dsrCentavos === cent(2.52) &&
        m.totalPrimeiraParcelaCentavos === cent(744.52),
    )
  }

  // B1-B — Kaique 6/12 avos (adquiridos até nov/2026): TOTAL 638,16.
  {
    const m = calc({
      ...kaique,
      criterioAvos: 'adquiridos',
      avosAteCompetencia: { mes: 11, ano: 2026 },
    })
    push(
      'B1-B Kaique 6/12 avos (adquiridos até nov/2026): TOTAL 638,16',
      `avos=${m.avosUtilizados} total=${m.totalPrimeiraParcelaCentavos / 100}`,
      m.avosUtilizados === 6 && m.totalPrimeiraParcelaCentavos === cent(638.16),
    )
  }

  // ---- BEATRIZ — admissão 26/08/2026, salário 2.350,00 --------------------
  // ago (mês parcial, 6 dias de vínculo) ENTRA NA MÉDIA mas NÃO gera avo.
  const beatriz = {
    admissaoYmd: '2026-08-26',
    anoReferencia: 2026,
    salarioContratual: 2350,
    corteMedias: { mes: 10, ano: 2026 },
    variaveis: [vcomp(8, 45, 4.32), vcomp(9, 360, 36), vcomp(10, 880, 169.23)],
  }

  // B1-C — Beatriz 4/12 avos (projetados): TOTAL 474,70.
  {
    const m = calc({ ...beatriz, criterioAvos: 'projetados' })
    const ago = m.mesesAvo.find((x) => x.competencia === '2026-08')
    push(
      'B1-C Beatriz 4/12 avos: ago parcial (6 dias) na média, sem avo → 474,70',
      `avos=${m.avosUtilizados} ago.dias=${ago?.diasVinculo} ago.computado=${ago?.computado} ` +
        `total=${m.totalPrimeiraParcelaCentavos / 100}`,
      m.avosUtilizados === 4 &&
        !!ago &&
        ago.diasVinculo === 6 &&
        ago.computado === false &&
        m.rubricas.fixaCentavos === cent(391.67) &&
        m.rubricas.comissaoCentavos === cent(71.39) &&
        m.rubricas.dsrCentavos === cent(11.64) &&
        m.totalPrimeiraParcelaCentavos === cent(474.7),
    )
  }

  // B1-D — Beatriz 3/12 avos (adquiridos até nov/2026): TOTAL 356,02.
  {
    const m = calc({
      ...beatriz,
      criterioAvos: 'adquiridos',
      avosAteCompetencia: { mes: 11, ano: 2026 },
    })
    push(
      'B1-D Beatriz 3/12 avos (adquiridos até nov/2026): TOTAL 356,02',
      `avos=${m.avosUtilizados} total=${m.totalPrimeiraParcelaCentavos / 100}`,
      m.avosUtilizados === 3 && m.totalPrimeiraParcelaCentavos === cent(356.02),
    )
  }

  // ---- NAYARA — admissão 25/09/2026, salário 1.900,00 ---------------------
  // set (mês parcial, 6 dias) com comissão 0 REAL e DSR 0 — entra na média,
  // não gera avo.
  const nayara = {
    admissaoYmd: '2026-09-25',
    anoReferencia: 2026,
    salarioContratual: 1900,
    corteMedias: { mes: 10, ano: 2026 },
    variaveis: [vcomp(9, 0, 0), vcomp(10, 260, 50)],
  }

  // B1-E — Nayara 3/12 avos (projetados): TOTAL 256,88.
  {
    const m = calc({ ...nayara, criterioAvos: 'projetados' })
    push(
      'B1-E Nayara 3/12 avos: set parcial (6 dias) com ZERO REAL na média → 256,88',
      `avos=${m.avosUtilizados} total=${m.totalPrimeiraParcelaCentavos / 100}`,
      m.avosUtilizados === 3 &&
        m.rubricas.fixaCentavos === cent(237.5) &&
        m.rubricas.comissaoCentavos === cent(16.25) &&
        m.rubricas.dsrCentavos === cent(3.13) &&
        m.totalPrimeiraParcelaCentavos === cent(256.88),
    )
  }

  // B1-F — Nayara 2/12 avos (adquiridos até nov/2026): TOTAL 171,24.
  {
    const m = calc({
      ...nayara,
      criterioAvos: 'adquiridos',
      avosAteCompetencia: { mes: 11, ano: 2026 },
    })
    push(
      'B1-F Nayara 2/12 avos (adquiridos até nov/2026): TOTAL 171,24',
      `avos=${m.avosUtilizados} total=${m.totalPrimeiraParcelaCentavos / 100}`,
      m.avosUtilizados === 2 && m.totalPrimeiraParcelaCentavos === cent(171.24),
    )
  }

  // ---- CENÁRIOS DE BORDA ---------------------------------------------------
  // B1-G — mês parcial de admissão entra na média mas não gera avo.
  {
    const m = calc({
      admissaoYmd: '2026-05-20',
      anoReferencia: 2026,
      salarioContratual: 3000,
      criterioAvos: 'projetados',
      corteMedias: { mes: 8, ano: 2026 },
      variaveis: [vcomp(5, 100, 10), vcomp(6, 100, 10), vcomp(7, 100, 10), vcomp(8, 100, 10)],
    })
    const mai = m.mesesAvo.find((x) => x.competencia === '2026-05')
    push(
      'B1-G mês parcial de admissão (20/05, 12 dias) entra na média mas não gera avo',
      `mai.dias=${mai?.diasVinculo} mai.computado=${mai?.computado} avosUtilizados=${m.avosUtilizados}`,
      !!mai && mai.diasVinculo === 12 && mai.computado === false && m.avosUtilizados === 7,
    )
  }

  // B1-H — competência válida com variável ZERO REAL entra no divisor.
  {
    const m = calc({
      admissaoYmd: '2026-01-10',
      anoReferencia: 2026,
      salarioContratual: 1200,
      criterioAvos: 'projetados',
      corteMedias: { mes: 4, ano: 2026 },
      variaveis: [vcomp(1, 0, 0), vcomp(2, 200, 20), vcomp(3, 0, 0), vcomp(4, 400, 40)],
    })
    push(
      'B1-H competência válida com zero real (jan e mar) integra o divisor',
      `divisor=${m.medias.comissao.divisor} totalComissao=${m.medias.comissao.totalCentavos / 100}`,
      m.medias.comissao.divisor === 4 &&
        m.medias.comissao.totalCentavos === cent(600) &&
        m.medias.comissao.mediaCentavos === cent(150),
    )
  }

  // B1-I — competência AUSENTE → pendência (não zero, não entra no divisor).
  {
    const m = calc({
      admissaoYmd: '2026-01-01',
      anoReferencia: 2026,
      salarioContratual: 1200,
      criterioAvos: 'projetados',
      corteMedias: { mes: 4, ano: 2026 },
      variaveis: [vcomp(1, 100, 10), vcomp(2, 200, 20), vcomp(4, 400, 40)], // mar ausente
    })
    const mar = m.competenciasMedias.find((x) => x.competencia === '2026-03')
    push(
      'B1-I competência ausente (mar) marcada como PENDÊNCIA, não zero',
      `mar.status=${mar?.status} pendências=${m.pendencias.length} divisor=${m.medias.comissao.divisor}`,
      mar?.status === 'pendente' &&
        m.pendencias.length === 1 &&
        m.pendencias[0].competencia === '2026-03' &&
        m.medias.comissao.divisor === 3,
    )
  }

  // B1-J — competência marcada insuficiente → pendência idem (não zero).
  {
    const m = calc({
      admissaoYmd: '2026-01-01',
      anoReferencia: 2026,
      salarioContratual: 1200,
      criterioAvos: 'projetados',
      corteMedias: { mes: 3, ano: 2026 },
      variaveis: [vcomp(1, 100, 10), vcomp(2, 200, 20, 2026, true), vcomp(3, 400, 40)],
    })
    const fev = m.competenciasMedias.find((x) => x.competencia === '2026-02')
    push(
      'B1-J competência marcada insuficiente (fev) → pendência, fora do divisor',
      `fev.status=${fev?.status} divisor=${m.medias.comissao.divisor}`,
      fev?.status === 'pendente' && m.pendencias.length === 1 && m.medias.comissao.divisor === 2,
    )
  }

  // B1-K — arredondamento na fronteira de meio centavo (estilo ARRED/Excel).
  // Avos "projetados" = projetados até DEZEMBRO do ano de referência:
  // admissão 01/01/2026 → jan–dez/2026 completos = 12 avos.
  // fixa: 12 centavos × 12/24 = 6 centavos exatos (sem arredondamento).
  // DSR: 1.201 centavos de média × 12/24 = 600,5 centavos — MEIA-CENTENA
  // na fronteira → ARRED para cima → 601 centavos (o ponto do teste).
  // total: 6 + 0 + 601 = 607 centavos.
  {
    const m = calc({
      admissaoYmd: '2026-01-01',
      anoReferencia: 2026,
      salarioContratual: 0.12,
      criterioAvos: 'projetados',
      corteMedias: { mes: 1, ano: 2026 },
      variaveis: [vcomp(1, 0, 12.01)],
    })
    const mediaDsr = m.medias.dsr.mediaCentavos // 1201 (12,01)
    push(
      'B1-K fronteira de meio centavo: fixa 6ct; DSR 600,5ct → 601 (sobe); total 607ct',
      `avos=${m.avosUtilizados} fixa=${m.rubricas.fixaCentavos} mediaDsr=${mediaDsr} dsr=${m.rubricas.dsrCentavos} total=${m.totalPrimeiraParcelaCentavos}`,
      m.avosUtilizados === 12 &&
        m.rubricas.fixaCentavos === 6 &&
        mediaDsr === 1201 &&
        m.rubricas.dsrCentavos === 601 &&
        m.totalPrimeiraParcelaCentavos === 607,
    )
  }

  // B1-L — ajuste manual de avos com justificativa refletido na memória.
  {
    const m = calc({
      ...kaique,
      criterioAvos: 'adquiridos',
      avosAteCompetencia: { mes: 9, ano: 2026 },
      ajusteAvos: { avos: 5, justificativa: 'Reconhecimento de vínculo anterior não anotado.' },
    })
    push(
      'B1-L ajuste manual de 5 avos com justificativa substitui base e fica na memória',
      `criterio=${m.criterioAvos} avos=${m.avosUtilizados} just="${m.ajusteManual?.justificativa}" fixa=${m.rubricas.fixaCentavos / 100} comissoes=${m.rubricas.comissaoCentavos / 100} DSR=${m.rubricas.dsrCentavos / 100} total=${m.totalPrimeiraParcelaCentavos / 100}`,
      m.criterioAvos === 'ajuste_manual' &&
        m.avosUtilizados === 5 &&
        m.ajusteManual !== null &&
        m.ajusteManual.justificativa.includes('não anotado') &&
        m.rubricas.fixaCentavos === cent(489.58) &&
        m.rubricas.comissaoCentavos === cent(40.42) &&
        m.rubricas.dsrCentavos === cent(1.8) &&
        m.totalPrimeiraParcelaCentavos === cent(531.8),
    )
  }

  // B1-M — genericidade: admissão fev/2027, referência 2027 (nenhum ano fixo).
  {
    const m = calc({
      admissaoYmd: '2027-02-10',
      anoReferencia: 2027,
      salarioContratual: 2500,
      criterioAvos: 'projetados',
      corteMedias: { mes: 10, ano: 2027 },
      variaveis: [
        vcomp(2, 80, 8, 2027),
        vcomp(3, 160, 16, 2027),
        vcomp(4, 240, 24, 2027),
        vcomp(5, 320, 32, 2027),
        vcomp(6, 400, 40, 2027),
        vcomp(7, 480, 48, 2027),
        vcomp(8, 560, 56, 2027),
        vcomp(9, 640, 64, 2027),
        vcomp(10, 720, 72, 2027),
      ],
    })
    push(
      'B1-M admissão fev/2027 (novo colaborador) — motor genérico, sem ano fixo',
      `avos=${m.avosUtilizados} fixa=${m.rubricas.fixaCentavos / 100} comissoes=${m.rubricas.comissaoCentavos / 100} DSR=${m.rubricas.dsrCentavos / 100} total=${m.totalPrimeiraParcelaCentavos / 100}`,
      m.avosUtilizados === 11 &&
        m.avosProjetados === 11 &&
        m.competenciasMedias.length === 9 &&
        m.medias.comissao.divisor === 9 &&
        m.medias.comissao.mediaCentavos === cent(400) &&
        m.medias.dsr.mediaCentavos === cent(40) &&
        m.rubricas.fixaCentavos === cent(1145.83) &&
        m.rubricas.comissaoCentavos === cent(183.33) &&
        m.rubricas.dsrCentavos === cent(18.33) &&
        m.totalPrimeiraParcelaCentavos === cent(1347.49),
    )
  }

  // B1-N — independência de nome/identificador: a API não tem sequer parâmetro
  // de nome/id; o mesmo conjunto de parâmetros sempre devolve o mesmo valor.
  {
    const base = { ...kaique, criterioAvos: 'projetados' } as EntradaPrimeiraParcela
    const r1 = calcularPrimeiraParcela13o(base)
    const r2 = calcularPrimeiraParcela13o({ ...base })
    const mesmaAssinatura =
      !('nome' in base) && !('colaborador' in base) && !('funcionarioId' in base)
    const deterministico =
      r1.ok &&
      r2.ok &&
      r1.memoria.totalPrimeiraParcelaCentavos === r2.memoria.totalPrimeiraParcelaCentavos
    push(
      'B1-N motor independente de nome/identificador (API sem parâmetro de identidade)',
      `sem campo de nome/id na entrada=${mesmaAssinatura}; determinístico=${deterministico}`,
      mesmaAssinatura &&
        deterministico &&
        r1.ok &&
        r1.memoria.totalPrimeiraParcelaCentavos === cent(744.52),
    )
  }

  // B1-O — memória de cálculo completa (B1-A revisitada em detalhe).
  {
    const m = calc({ ...kaique, criterioAvos: 'projetados' })
    const comissOk = m.competenciasMedias.every(
      (c) => c.status === 'incluida' && c.comissaoCentavos !== null && c.dsrCentavos !== null,
    )
    push(
      'B1-O memória completa: admissão, critério, competências com valores, divisor, médias, rubricas',
      `admissao=${m.admissaoUtilizada} criterio="${m.criterioDescricao}" competencias=${m.competenciasMedias.length} ` +
        `divisor=${m.medias.comissao.divisor} mediaCom=${m.medias.comissao.mediaCentavos / 100} ` +
        `mediaDsr=${m.medias.dsr.mediaCentavos / 100} pendencias=${m.pendencias.length}`,
      m.admissaoUtilizada === '2026-06-15' &&
        m.anoReferencia === 2026 &&
        m.criterioDescricao.includes('projetados') &&
        m.avosProjetados === 7 &&
        m.avosUtilizados === 7 &&
        m.competenciasMedias.length === 5 &&
        comissOk &&
        m.medias.comissao.totalCentavos === cent(970) &&
        m.medias.comissao.divisor === 5 &&
        m.medias.comissao.mediaCentavos === cent(194) &&
        m.medias.dsr.totalCentavos === cent(43.25) &&
        m.medias.dsr.divisor === 5 &&
        m.medias.dsr.mediaCentavos === cent(8.65) &&
        m.pendencias.length === 0 &&
        m.janelaAvo.fim === '2026-12',
    )
  }

  // B1-P — recusas (nunca um valor errado).
  {
    const r1 = calcularPrimeiraParcela13o({
      ...kaique,
      criterioAvos: 'projetados',
      anoReferencia: 2025, // admissão posterior ao ano de referência
    })
    const r2 = calcularPrimeiraParcela13o({
      ...kaique,
      criterioAvos: 'projetados',
      salarioContratual: 0,
    })
    const r3 = calcularPrimeiraParcela13o({
      ...kaique,
      criterioAvos: 'projetados',
      ajusteAvos: { avos: 8, justificativa: '   ' },
    })
    const r4 = calcularPrimeiraParcela13o({
      ...kaique,
      criterioAvos: 'adquiridos' as EntradaPrimeiraParcela['criterioAvos'],
      avosAteCompetencia: null,
    })
    const okRecusas =
      !r1.ok &&
      !r2.ok &&
      !r3.ok &&
      !r4.ok &&
      r1.erro.includes('posterior') &&
      r2.erro.includes('Salário') &&
      r3.erro.includes('justificativa') &&
      r4.erro.includes('competência')
    push(
      'B1-P recusas: admissão posterior, salário zero, ajuste sem justificativa, adquiridos sem competência',
      okRecusas ? 'todas recusadas com erro explícito' : 'ALGUMA ACEITA (não deveria!)',
      okRecusas,
    )
  }

  // ========================================================================
  // BUILD B1b — SEGUNDA PARCELA (Método B, arts. 76/77 do Decreto
  // 10.854/2021) E AJUSTE POSTERIOR DAS VARIÁVEIS DE DEZEMBRO
  // ========================================================================

  /** Helper da 2ª parcela (mesmo contrato do calc da 1ª). */
  const calc2 = (entrada: EntradaSegundaParcela) => {
    const r = calcularSegundaParcela13o(entrada)
    if (!r.ok) throw new Error('Cenário 2ª parcela recusado inesperadamente: ' + r.erro)
    return r.memoria
  }
  /** Helper do ajuste posterior. */
  const calcAj = (entrada: EntradaAjustePosterior) => {
    const r = calcularAjustePosterior13o(entrada)
    if (!r.ok) throw new Error('Cenário de ajuste recusado inesperadamente: ' + r.erro)
    return r.memoria
  }
  /** Valor em reais (para o detalhe). */
  const fmt = (centavos: number) => (centavos / 100).toFixed(2)

  // Fixtures de variáveis da 2ª parcela (jan–nov/2026; somas conferidas):
  // Kaique: comissões 1.520,00; DSR 210,64. Beatriz: 2.385,00; 544,33.
  // Nayara: 1.360,00; 384,78. As três somam 6/4/3 competências válidas —
  // irrelevante para o reflexo (divisor FIXO = 11, arts. 76/77).
  const kaique2 = {
    admissaoYmd: '2026-06-15',
    anoReferencia: 2026,
    salarioDezembro: 2350,
    avos: 7,
    corteVariaveis: { mes: 11, ano: 2026 },
    variaveis: [
      vcomp(6, 120, 0),
      vcomp(7, 300, 28.83),
      vcomp(8, 150, 14.42),
      vcomp(9, 0, 0), // zero real
      vcomp(10, 400, 0),
      vcomp(11, 550, 167.39),
    ],
  }
  const beatriz2 = {
    admissaoYmd: '2026-08-26',
    anoReferencia: 2026,
    salarioDezembro: 2350,
    avos: 4,
    corteVariaveis: { mes: 11, ano: 2026 },
    variaveis: [
      vcomp(8, 45, 4.32),
      vcomp(9, 360, 36),
      vcomp(10, 880, 169.23),
      vcomp(11, 1100, 334.78),
    ],
  }
  const nayara2 = {
    admissaoYmd: '2026-09-25',
    anoReferencia: 2026,
    salarioDezembro: 1900,
    avos: 3,
    corteVariaveis: { mes: 11, ano: 2026 },
    variaveis: [
      vcomp(9, 0, 0), // zero real
      vcomp(10, 260, 50),
      vcomp(11, 1100, 334.78),
    ],
  }

  // B1-Q — Kaique 2ª parcela: 1.370,83 + 138,18 + 19,15 → 1.528,16; saldo 783,64.
  {
    const m = calc2({
      ...kaique2,
      adiantamentos: [{ descricao: 'Adiantamento 1ª parcela', valor: 744.52 }],
    })
    push(
      'B1-Q Kaique 2ª parcela: fixa 1.370,83 + comissões 138,18 + DSR 19,15 → bruto 1.528,16; adiant. 744,52 → saldo 783,64',
      `fixa=${fmt(m.rubricas.fixaCentavos)} comissões=${fmt(m.rubricas.comissaoCentavos)} DSR=${fmt(m.rubricas.dsrCentavos)} ` +
        `bruto=${fmt(m.decimoTerceiroBrutoCentavos)} adiantamentos=${fmt(m.totalAdiantamentosCentavos)} saldo=${fmt(m.saldoBrutoCentavos)} definitivo=${m.definitivo}`,
      m.rubricas.fixaCentavos === cent(1370.83) &&
        m.rubricas.comissaoCentavos === cent(138.18) &&
        m.rubricas.dsrCentavos === cent(19.15) &&
        m.decimoTerceiroBrutoCentavos === cent(1528.16) &&
        m.totalAdiantamentosCentavos === cent(744.52) &&
        m.saldoBrutoCentavos === cent(783.64) &&
        m.definitivo === true &&
        m.divisores.fixa === 12 &&
        m.divisores.reflexoVariaveis === 11,
    )
  }

  // B1-R — Beatriz 2ª parcela: 783,33 + 216,82 + 49,48 → 1.049,63; saldo 574,93.
  {
    const m = calc2({
      ...beatriz2,
      adiantamentos: [{ descricao: 'Adiantamento 1ª parcela', valor: 474.7 }],
    })
    push(
      'B1-R Beatriz 2ª parcela: fixa 783,33 + comissões 216,82 + DSR 49,48 → bruto 1.049,63; adiant. 474,70 → saldo 574,93',
      `fixa=${fmt(m.rubricas.fixaCentavos)} comissões=${fmt(m.rubricas.comissaoCentavos)} DSR=${fmt(m.rubricas.dsrCentavos)} ` +
        `bruto=${fmt(m.decimoTerceiroBrutoCentavos)} saldo=${fmt(m.saldoBrutoCentavos)}`,
      m.rubricas.fixaCentavos === cent(783.33) &&
        m.rubricas.comissaoCentavos === cent(216.82) &&
        m.rubricas.dsrCentavos === cent(49.48) &&
        m.decimoTerceiroBrutoCentavos === cent(1049.63) &&
        m.saldoBrutoCentavos === cent(574.93) &&
        m.definitivo === true,
    )
  }

  // B1-S — Nayara 2ª parcela: 475,00 + 123,64 + 34,98 → 633,62; saldo 376,74.
  {
    const m = calc2({
      ...nayara2,
      adiantamentos: [{ descricao: 'Adiantamento 1ª parcela', valor: 256.88 }],
    })
    push(
      'B1-S Nayara 2ª parcela: fixa 475,00 + comissões 123,64 + DSR 34,98 → bruto 633,62; adiant. 256,88 → saldo 376,74',
      `fixa=${fmt(m.rubricas.fixaCentavos)} comissões=${fmt(m.rubricas.comissaoCentavos)} DSR=${fmt(m.rubricas.dsrCentavos)} ` +
        `bruto=${fmt(m.decimoTerceiroBrutoCentavos)} saldo=${fmt(m.saldoBrutoCentavos)}`,
      m.rubricas.fixaCentavos === cent(475) &&
        m.rubricas.comissaoCentavos === cent(123.64) &&
        m.rubricas.dsrCentavos === cent(34.98) &&
        m.decimoTerceiroBrutoCentavos === cent(633.62) &&
        m.saldoBrutoCentavos === cent(376.74) &&
        m.definitivo === true,
    )
  }

  // B1-T — Kaique ajuste posterior (dezembro 550,00/167,39 incluído):
  // reflexos definitivos 1.720,00/12 = 172,50 e 378,03/12 = 31,5025 → 31,50.
  // Diferenças: 172,50 − 138,18 = +34,32 e 31,50 − 19,15 = +12,35.
  // Ajuste bruto = +46,67. Valores ANTERIORES por parâmetro (nada é
  // reconstruído de dados que possam ter mudado); parte fixa preservada.
  {
    const m = calcAj({
      anoReferencia: 2026,
      admissaoYmd: '2026-06-15', // jan–mai/2026 fora do vínculo — excluídos
      variaveis: [...kaique2.variaveis, vcomp(12, 550, 167.39)],
      comissoesAnteriores: { somaAteNovembro: 1520, divisor: 11, reflexoApurado: 138.18 },
      dsrAnteriores: { somaAteNovembro: 210.64, divisor: 11, reflexoApurado: 19.15 },
    })
    push(
      'B1-T Kaique ajuste posterior: definitivos 172,50 e 31,50; diferenças +34,32 e +12,35; ajuste bruto 46,67',
      `revisados=${fmt(m.reflexosRevisados.comissao.reflexoCentavos)} e ${fmt(m.reflexosRevisados.dsr.reflexoCentavos)} ` +
        `diferenças=${m.diferencas.comissaoCentavos}ct e ${m.diferencas.dsrCentavos}ct ajuste=${m.ajusteBrutoCentavos}ct definitivo=${m.definitivo}`,
      m.reflexosRevisados.comissao.reflexoCentavos === cent(172.5) &&
        m.reflexosRevisados.dsr.reflexoCentavos === cent(31.5) &&
        m.diferencas.comissaoCentavos === 3432 &&
        m.diferencas.dsrCentavos === 1235 &&
        m.ajusteBrutoCentavos === 4667 &&
        m.definitivo === true && // jun–dez/2026 completos (admissão filtra jan–mai)
        m.competenciasConsideradas === 7 &&
        m.dezembroInformado === true &&
        m.dezembroComVariavelZero === false &&
        m.reflexosAnteriores.comissao.reflexoCentavos === cent(138.18) &&
        m.reflexosAnteriores.dsr.reflexoCentavos === cent(19.15),
    )
  }

  // B1-U — saldo ZERO (adiantamento exatamente igual ao bruto) e saldo
  // NEGATIVO (adiantamento maior que o bruto) — apenas REPORTADOS, sem
  // gerar pagamento, cobrança ou compensação automática.
  {
    const zero = calc2({
      ...nayara2,
      adiantamentos: [{ descricao: 'Adiantamento total', valor: 633.62 }],
    })
    const neg = calc2({
      ...nayara2,
      adiantamentos: [{ descricao: 'Adiantamento maior', valor: 700 }],
    })
    push(
      'B1-U saldo zero (633,62 pago) e saldo negativo (−66,38) reportados sem compensação',
      `saldoZero=${fmt(zero.saldoBrutoCentavos)} saldoNegativo=${fmt(neg.saldoBrutoCentavos)}`,
      zero.saldoBrutoCentavos === 0 &&
        zero.decimoTerceiroBrutoCentavos === cent(633.62) &&
        neg.saldoBrutoCentavos === cent(633.62) - cent(700) &&
        neg.saldoBrutoCentavos < 0,
    )
  }

  // B1-V — ausência de adiantamentos (saldo = bruto) e MÚLTIPLOS adiantamentos
  // somados (sem duplicidade: cada um entra uma única vez, como informado).
  {
    const sem = calc2({ ...beatriz2, adiantamentos: [] })
    const multi = calc2({
      ...beatriz2,
      adiantamentos: [
        { descricao: '1ª parcela', valor: 400 },
        { descricao: 'Vale 13º', valor: 74.7 },
      ],
    })
    push(
      'B1-V sem adiantamentos (saldo = bruto 1.049,63) e múltiplos somados (474,70 → saldo 574,93)',
      `sem.adiantamentos=${fmt(sem.totalAdiantamentosCentavos)} sem.saldo=${fmt(sem.saldoBrutoCentavos)} multi=${fmt(multi.totalAdiantamentosCentavos)} saldo=${fmt(multi.saldoBrutoCentavos)}`,
      sem.totalAdiantamentosCentavos === 0 &&
        sem.saldoBrutoCentavos === cent(1049.63) &&
        multi.totalAdiantamentosCentavos === cent(474.7) &&
        multi.adiantamentosDeduzidos.length === 2 &&
        multi.saldoBrutoCentavos === cent(574.93),
    )
  }

  // B1-W — ano completo, 12 avos: fixa = salário integral de dezembro;
  // reflexos com divisor 11 FIXO (independe da quantidade de competências
  // trabalhadas — aqui só 2 competências informadas).
  {
    const m = calc2({
      admissaoYmd: '2026-01-01',
      anoReferencia: 2026,
      salarioDezembro: 2000,
      avos: 12,
      corteVariaveis: { mes: 11, ano: 2026 },
      variaveis: [vcomp(5, 500, 55), vcomp(11, 600, 66)],
    })
    push(
      'B1-W ano completo 12 avos: fixa 2.000,00; reflexos 100,00 e 11,00 (divisor 11 fixo)',
      `fixa=${fmt(m.rubricas.fixaCentavos)} comissões=${fmt(m.rubricas.comissaoCentavos)} DSR=${fmt(m.rubricas.dsrCentavos)} bruto=${fmt(m.decimoTerceiroBrutoCentavos)} consideradas=${m.totais.competenciasConsideradas}`,
      m.avosDevidos === 12 &&
        m.rubricas.fixaCentavos === cent(2000) &&
        m.rubricas.comissaoCentavos === cent(100) &&
        m.rubricas.dsrCentavos === cent(11) &&
        m.decimoTerceiroBrutoCentavos === cent(2111) &&
        m.totais.competenciasConsideradas === 2 &&
        m.divisores.reflexoVariaveis === 11,
    )
  }

  // B1-X — novo colaborador admitido APÓS 2026 (admissão mar/2027,
  // referência 2027): avos 10/12, salário 3.100,00. Nenhum ano ou valor
  // fixado no motor (genericidade).
  {
    const m = calc2({
      admissaoYmd: '2027-03-05',
      anoReferencia: 2027,
      salarioDezembro: 3100,
      avos: 10,
      corteVariaveis: { mes: 11, ano: 2027 },
      variaveis: [vcomp(4, 100, 10, 2027), vcomp(5, 200, 20, 2027), vcomp(11, 700, 70, 2027)],
    })
    push(
      'B1-X admissão mar/2027 (genérico): fixa 2.583,33 + comissões 90,91 + DSR 9,09 → bruto 2.683,33',
      `fixa=${fmt(m.rubricas.fixaCentavos)} comissões=${fmt(m.rubricas.comissaoCentavos)} DSR=${fmt(m.rubricas.dsrCentavos)} bruto=${fmt(m.decimoTerceiroBrutoCentavos)}`,
      m.rubricas.fixaCentavos === cent(2583.33) &&
        m.rubricas.comissaoCentavos === 9091 &&
        m.rubricas.dsrCentavos === 909 &&
        m.decimoTerceiroBrutoCentavos === cent(2683.33) &&
        m.anoReferencia === 2027,
    )
  }

  // B1-Y — reajuste salarial durante o ano: a PARTE FIXA da 2ª parcela usa o
  // SALÁRIO CONTRATUAL VIGENTE EM DEZEMBRO (2.800,00 pós-reajuste).
  {
    const m = calc2({
      admissaoYmd: '2026-01-01',
      anoReferencia: 2026,
      salarioDezembro: 2800,
      avos: 12,
      corteVariaveis: { mes: 11, ano: 2026 },
      variaveis: [vcomp(1, 120, 12)],
    })
    push(
      'B1-Y reajuste no ano: fixa usa o salário de dezembro (12 avos × 2.800/12 = 2.800,00)',
      `fixa=${fmt(m.rubricas.fixaCentavos)} salarioDezembro=${fmt(m.salarioDezembroCentavos)}`,
      m.rubricas.fixaCentavos === cent(2800) && m.salarioDezembroCentavos === cent(2800),
    )
  }

  // B1-Z — competência AUSENTE na 2ª parcela → pendência e NÃO definitivo;
  // competência válida com variáveis ZERO reais entra na soma com zero e o
  // resultado segue definitivo (dezembro NÃO é exigido para a 2ª parcela).
  {
    const ausente = calc2({
      ...nayara2,
      variaveis: [vcomp(9, 0, 0), vcomp(10, 260, 50)], // nov/2026 AUSENTE
    })
    push(
      'B1-Z nov ausente → pendência e não definitivo; zero real integra e segue definitivo',
      `pendências=${ausente.pendencias.length} 1ª=${ausente.pendencias[0]?.competencia} definitivo=${ausente.definitivo} comissões=${fmt(ausente.totais.comissaoCentavos)}`,
      ausente.definitivo === false &&
        ausente.pendencias.length === 1 &&
        ausente.pendencias[0].competencia === '2026-11' &&
        ausente.totais.comissaoCentavos === cent(260),
    )
  }

  // B1-AA — ajuste posterior NEGATIVO: dezembro abaixo da média → diferenças
  // negativas (a devolver), reportadas sem cobrança/compensação automática.
  // Comissões: 11 × 100 + 50 = 1.150 → 1.150/12 = 95,8333 → 95,83 (−4,17).
  // DSR: 11 × 10 + 5 = 115 → 115/12 = 9,5833 → 9,58 (−0,42). Ajuste −4,59.
  {
    const m = calcAj({
      anoReferencia: 2026,
      variaveis: [
        vcomp(1, 100, 10),
        vcomp(2, 100, 10),
        vcomp(3, 100, 10),
        vcomp(4, 100, 10),
        vcomp(5, 100, 10),
        vcomp(6, 100, 10),
        vcomp(7, 100, 10),
        vcomp(8, 100, 10),
        vcomp(9, 100, 10),
        vcomp(10, 100, 10),
        vcomp(11, 100, 10),
        vcomp(12, 50, 5),
      ],
      comissoesAnteriores: { somaAteNovembro: 1100, divisor: 11, reflexoApurado: 100 },
      dsrAnteriores: { somaAteNovembro: 110, divisor: 11, reflexoApurado: 10 },
    })
    push(
      'B1-AA ajuste posterior negativo: definitivos 95,83 e 9,58; diferenças −4,17 e −0,42; ajuste −4,59',
      `revisados=${fmt(m.reflexosRevisados.comissao.reflexoCentavos)} e ${fmt(m.reflexosRevisados.dsr.reflexoCentavos)} ` +
        `diferenças=${m.diferencas.comissaoCentavos}ct e ${m.diferencas.dsrCentavos}ct ajuste=${m.ajusteBrutoCentavos}ct`,
      m.reflexosRevisados.comissao.reflexoCentavos === cent(95.83) &&
        m.reflexosRevisados.dsr.reflexoCentavos === cent(9.58) &&
        m.diferencas.comissaoCentavos === -417 &&
        m.diferencas.dsrCentavos === -42 &&
        m.ajusteBrutoCentavos === -459 &&
        m.definitivo === true,
    )
  }

  // B1-AB — dezembro SEM informações (pendência, ajuste não definitivo)
  // VERSUS dezembro com variáveis ZERO reais (informado; zero entra na soma;
  // a pendência aqui vem das competências jan–out ausentes, não de dezembro).
  {
    const semDez = calcAj({
      anoReferencia: 2026,
      variaveis: [vcomp(1, 100, 10), vcomp(2, 100, 10)],
      comissoesAnteriores: { somaAteNovembro: 200, divisor: 11, reflexoApurado: 18.18 },
      dsrAnteriores: { somaAteNovembro: 20, divisor: 11, reflexoApurado: 1.82 },
    })
    const dezZero = calcAj({
      anoReferencia: 2026,
      variaveis: [vcomp(1, 100, 10), vcomp(2, 100, 10), vcomp(12, 0, 0)],
      comissoesAnteriores: { somaAteNovembro: 200, divisor: 11, reflexoApurado: 18.18 },
      dsrAnteriores: { somaAteNovembro: 20, divisor: 11, reflexoApurado: 1.82 },
    })
    push(
      'B1-AB dezembro ausente → pendência/não definitivo; dezembro com zero real → informado/definitivo',
      `semDez: def=${semDez.definitivo} dezInformado=${semDez.dezembroInformado} | dezZero: def=${dezZero.definitivo} dezInformado=${dezZero.dezembroInformado} dezZero=${dezZero.dezembroComVariavelZero}`,
      semDez.definitivo === false &&
        semDez.dezembroInformado === false &&
        semDez.pendencias.some((p) => p.competencia === '2026-12') &&
        dezZero.dezembroInformado === true &&
        dezZero.dezembroComVariavelZero === true &&
        dezZero.reflexosRevisados.comissao.reflexoCentavos === 1667 && // 200 ÷ 12 = 16,6667 → 16,67
        dezZero.reflexosRevisados.dsr.reflexoCentavos === 167, // 20 ÷ 12 = 1,6667 → 1,67
    )
  }

  return cenarios
}
