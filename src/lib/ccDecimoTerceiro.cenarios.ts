/**
 * CENÁRIOS — BUILD B1a: PRIMEIRA PARCELA DO 13º SALÁRIO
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
 */
import type { ResultadoCenario } from './comissoes.cenarios'
import {
  calcularPrimeiraParcela13o,
  type EntradaPrimeiraParcela,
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

  return cenarios
}
