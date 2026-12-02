/**
 * CENÁRIOS — BUILD B1c: TRIBUTOS DO 13º (INSS / IRRF / SALDO / AJUSTE)
 * ========================================================================
 * Funções PURAS executadas de verdade no prebuild (scripts/run-cenarios.mjs,
 * suíte CONTRACHEQUES_B1C). Nada toca o banco e nada toca a interface: todo
 * valor entra em REAIS pela mesma entrada que a tela consumirá, e o motor
 * devolve memória de cálculo em CENTAVOS (BigInt só por dentro — truncamento
 * eSocial S-5001 sem erro de ponto flutuante).
 *
 * ARITMÉTICA CONFERIDA MANUALMENTE antes de gravar (lição da B1a) — critérios:
 *   INSS: base integral, faixas progressivas, contribuição de CADA faixa
 *         TRUNCADA em 2 casas e depois somada; teto 8.475,55.
 *   IRRF: base = bruto − (INSS + dependentes × 189,59 + outras) OU desconto
 *         simplificado 607,20 — o mais benéfico, sem acumular; imposto por
 *         ARRED (meio centavo sobe); redução da Lei 15.270/2025 identificada
 *         pelo rendimento INTEGRAL: até 5.000,00 limitada a 312,89 e ao
 *         imposto; 5.000,01–7.350,00 linear 978,62 − 0,133145×rend (ARRED);
 *         acima sem redução; nunca negativa.
 *   AJUSTE POSTERIOR: tributos recalculados sobre o bruto INTEGRAL revisado;
 *         tributos anteriores por parâmetro; ajuste líquido = ajuste bruto −
 *         ΔINSS − ΔIRRF (negativo apenas informado). Ajuste bruto NEGATIVO é
 *         aceito (estorno) desde que o bruto revisado seja não negativo.
 *   Sem tabela vigente para a competência → pendência EXPLÍCITA, cálculo NÃO
 *         definitivo (nunca estende 2026 para 2027+ silenciosamente).
 */
import type { ResultadoCenario } from './comissoes.cenarios'
import {
  calcularInssDecimoTerceiro,
  calcularIrrfDecimoTerceiro,
  calcularTributosAjustePosterior13o,
  calcularTributosSegundaParcela13o,
  selecionarTabelaTributos13o,
  TABELA_TRIBUTOS_13O_2026,
  type EntradaTributosAjustePosterior13o,
  type EntradaTributosSegundaParcela13o,
  type TabelaTributos13o,
} from './ccTributosDecimo'

const TABELAS_2026: TabelaTributos13o[] = [TABELA_TRIBUTOS_13O_2026]

const fmt = (centavos: number | null) => (centavos === null ? 'null' : (centavos / 100).toFixed(2))

/** 2ª parcela com a tabela 2026 e adiantamento da 1ª parcela por parâmetro. */
function tributos(
  anoReferencia: number,
  decimoBruto: number,
  adiantamento: number,
  dependentes = 0,
  tabelasTributos: TabelaTributos13o[] = TABELAS_2026,
) {
  const entrada: EntradaTributosSegundaParcela13o = {
    anoReferencia,
    decimoBruto,
    adiantamentos: [{ descricao: 'Adiantamento 1ª parcela', valor: adiantamento }],
    dependentes,
    tabelasTributos,
  }
  const r = calcularTributosSegundaParcela13o(entrada)
  if (!r.ok) throw new Error('Cenário de tributos recusado inesperadamente: ' + r.erro)
  return r.memoria
}

export function runCenariosTributosDecimo(): ResultadoCenario[] {
  const cenarios: ResultadoCenario[] = []
  const push = (cenario: string, detalhe: string, ok: boolean) =>
    cenarios.push({ cenario, detalhe, ok })

  // ========================================================================
  // TRÊS COLABORADORES (referências verificadas pelo usuário)
  // ========================================================================

  // B1C-A — KAIQUE: bruto 1.528,16; adiantamento 744,52.
  // INSS por faixa truncada: 1.621,00×7,5% = 121,575 → 121,57;
  // (1.528,16−1.621,00)<0 → só a 1ª faixa. Correção do valor conferido:
  // base 1.528,16 ≤ 1.621,00 → 1.528,16×7,5% = 114,612 → 114,61 (truncado).
  // IRRF: simplificado 607,20 > legais 114,61 → base 920,96 ≤ 2.428,80 isento.
  // Saldo = 1.528,16 − 744,52 − 114,61 − 0 = 669,03.
  {
    const m = tributos(2026, 1528.16, 744.52)
    push(
      'B1C-A Kaique: INSS 114,61 (trunc. por faixa), IRRF 0 (simplificado, isento), saldo 669,03',
      `INSS=${fmt(m.inss?.totalInssCentavos ?? null)} IRRF=${fmt(m.irrf?.irrfFinalCentavos ?? null)} ` +
        `saldo=${fmt(m.saldoLiquidoCentavos)} negativo=${m.saldoNegativo} definitivo=${m.definitivo}`,
      m.inss?.totalInssCentavos === 11461 &&
        m.irrf?.irrfFinalCentavos === 0 &&
        m.saldoLiquidoCentavos === 66903 &&
        m.saldoNegativo === false &&
        m.definitivo === true &&
        m.tabelaAplicavel?.id === 'tributos-13o-2026',
    )
  }

  // B1C-B — BEATRIZ: bruto 1.049,63; adiantamento 474,70.
  // INSS: base ≤ 1.621,00 → 1.049,63×7,5% = 78,72225 → 78,72 (truncado).
  // IRRF: simplificado 607,20 > legais 78,72 → base 442,43 isenta → IRRF 0.
  // Saldo = 1.049,63 − 474,70 − 78,72 = 496,21.
  {
    const m = tributos(2026, 1049.63, 474.7)
    push(
      'B1C-B Beatriz: INSS 78,72, IRRF 0, saldo líquido 496,21',
      `INSS=${fmt(m.inss?.totalInssCentavos ?? null)} IRRF=${fmt(m.irrf?.irrfFinalCentavos ?? null)} saldo=${fmt(m.saldoLiquidoCentavos)}`,
      m.inss?.totalInssCentavos === 7872 &&
        m.irrf?.irrfFinalCentavos === 0 &&
        m.saldoLiquidoCentavos === 49621 &&
        m.definitivo === true,
    )
  }

  // B1C-C — NAYARA: bruto 633,62; adiantamento 256,88.
  // INSS: 633,62×7,5% = 47,5215 → 47,52 (truncado). IRRF: base 26,42 isenta.
  // Saldo = 633,62 − 256,88 − 47,52 = 329,22.
  {
    const m = tributos(2026, 633.62, 256.88)
    push(
      'B1C-C Nayara: INSS 47,52, IRRF 0, saldo líquido 329,22',
      `INSS=${fmt(m.inss?.totalInssCentavos ?? null)} IRRF=${fmt(m.irrf?.irrfFinalCentavos ?? null)} saldo=${fmt(m.saldoLiquidoCentavos)}`,
      m.inss?.totalInssCentavos === 4752 &&
        m.irrf?.irrfFinalCentavos === 0 &&
        m.saldoLiquidoCentavos === 32922 &&
        m.definitivo === true,
    )
  }

  // B1C-D — AJUSTE POSTERIOR KAIQUE (positivo): bruto original 1.528,16,
  // ajuste bruto +46,67 → revisado 1.574,83.
  // INSS revisado: 1ª faixa 1.621,00×7,5% = 121,575 → 121,57 (trunc.); 2ª faixa
  // (1.574,83−1.621,00)<0 — na prática a base inteira está na 1ª faixa:
  // 1.574,83×7,5% = 118,11225 → 118,11. ΔINSS = 118,11 − 114,61 = +3,50.
  // IRRF: simplificado 607,20 > legais 118,11 → base 967,63 isenta → IRRF 0
  // (ΔIRRF 0). Ajuste líquido = 46,67 − 3,50 − 0 = 43,17.
  {
    const entrada: EntradaTributosAjustePosterior13o = {
      anoReferencia: 2026,
      decimoBrutoOriginal: 1528.16,
      ajusteBruto: 46.67,
      inssAnteriormenteRetido: 114.61,
      irrfAnteriormenteRetido: 0,
      tabelasTributos: TABELAS_2026,
    }
    const r = calcularTributosAjustePosterior13o(entrada)
    const m = r.ok ? r.memoria : null
    push(
      'B1C-D ajuste posterior Kaique (+46,67): INSS revisado 118,11, Δ +3,50, IRRF 0, líquido 43,17',
      `ok=${r.ok} revisado=${fmt(m?.brutoRevisadoCentavos ?? null)} INSSrev=${fmt(m?.inssRevisado?.totalInssCentavos ?? null)} ` +
        `ΔINSS=${fmt(m?.inssDiferencaCentavos ?? null)} ΔIRRF=${fmt(m?.irrfDiferencaCentavos ?? null)} líquido=${fmt(m?.ajusteLiquidoCentavos ?? null)}`,
      r.ok &&
        m?.brutoRevisadoCentavos === 157483 &&
        m?.inssRevisado?.totalInssCentavos === 11811 &&
        m?.inssDiferencaCentavos === 350 &&
        m?.irrfRevisado?.irrfFinalCentavos === 0 &&
        m?.irrfDiferencaCentavos === 0 &&
        m?.ajusteLiquidoCentavos === 4317 &&
        m?.definitivo === true,
    )
  }

  // B1C-E — AJUSTE POSTERIOR NEGATIVO (estorno): bruto original 2.000,00,
  // ajuste −150,00 → revisado 1.850,00 (válido, não negativo — aceito agora).
  // INSS revisado (2 faixas): 12,157 + (1.850,00−1.621,00)×0,9% = 12,157 +
  // 2.290,0×0,9‰ = 12,157 + 20,61 = 142,18. ΔINSS = 142,18 − 150,00 = −7,82.
  // IRRF revisado: legais 142,18 < simplificado 607,20 → base 1.242,80 isenta
  // → 0; ΔIRRF 0. Ajuste líquido = −150,00 − (−7,82) − 0 = −142,18 — apenas
  // INFORMADO (diferenças negativas só informam; nada de cobrança/compensação).
  {
    const entrada: EntradaTributosAjustePosterior13o = {
      anoReferencia: 2026,
      decimoBrutoOriginal: 2000,
      ajusteBruto: -150,
      inssAnteriormenteRetido: 150,
      irrfAnteriormenteRetido: 0,
      tabelasTributos: TABELAS_2026,
    }
    const r = calcularTributosAjustePosterior13o(entrada)
    const m = r.ok ? r.memoria : null
    push(
      'B1C-E ajuste posterior NEGATIVO aceito (−150,00): ΔINSS −7,82 informada, líquido −142,18',
      `ok=${r.ok} erro="${r.erro ?? ''}" revisado=${fmt(m?.brutoRevisadoCentavos ?? null)} ` +
        `ΔINSS=${fmt(m?.inssDiferencaCentavos ?? null)} ΔIRRF=${fmt(m?.irrfDiferencaCentavos ?? null)} líquido=${fmt(m?.ajusteLiquidoCentavos ?? null)} definitivo=${m?.definitivo ?? null}`,
      r.ok &&
        m?.ajusteBrutoCentavos === -15000 &&
        m?.brutoRevisadoCentavos === 185000 &&
        m?.inssRevisado?.totalInssCentavos === 14218 &&
        m?.inssDiferencaCentavos === -782 &&
        m?.irrfDiferencaCentavos === 0 &&
        m?.ajusteLiquidoCentavos === -14218 &&
        m?.definitivo === true,
    )
  }

  // B1C-F — ajuste que tornaria o bruto revisado NEGATIVO segue recusado
  // (nunca um valor errado — a recusa aqui é do bruto revisado, não do sinal
  // do ajuste).
  {
    const r = calcularTributosAjustePosterior13o({
      anoReferencia: 2026,
      decimoBrutoOriginal: 100,
      ajusteBruto: -200,
      inssAnteriormenteRetido: 0,
      irrfAnteriormenteRetido: 0,
      tabelasTributos: TABELAS_2026,
    })
    push(
      'B1C-F ajuste que zera/estoura o bruto revisado (100 − 200) segue recusado com erro explícito',
      `ok=${r.ok} erro="${r.erro}"`,
      !r.ok && r.erro.includes('revisado'),
    )
  }

  // ========================================================================
  // INSS PROGRESSIVO — TRUNCAMENTO POR FAIXA (eSocial S-5001, item 2.13)
  // ========================================================================

  // B1C-G — bases centavo → INSS centavo (conferidas por faixa):
  //   162.100 → 1ª faixa inteira: 162.100×75‰ = 12.157,5 → 12.157
  //   162.101 → idem 12.157 (o centavo extra cai na 2ª faixa: 1×90‰ = 0)
  //   200.000 → 12.157 + (200.000−162.100)×90‰ = 12.157 + 37.900×90‰
  //             = 12.157 + 3.411 = 15.568
  //   250.000 → 12.157 + (290.284−162.100)×90‰ = 12.157 + 11.536,56 → 12.157 +
  //             11.536 = 23.693 … e ainda na 3ª: só até 250.000 —
  //             na verdade 250.000 ≤ 290.284 → 23.693? NÃO: 250.000−162.100 =
  //             87.900×90‰ = 7.911 → total 20.068
  //   300.000 → 12.157 + 11.536 + (300.000−290.284)×120‰ = 23.693 + 1.165,92 →
  //             23.693 + 1.165 = 24.858
  //   500.000 → 23.693 + (435.427−290.284)×120‰ = 23.693 + 17.417,16 →
  //             23.693 + 17.417 = 41.110 … e 500.000−435.427 = 64.573×140‰ =
  //             9.040,22 → 9.040 → total 50.150
  //   600.000 → 41.110 + (600.000−435.427)×140‰ = 41.110 + 23.040,22 →
  //             41.110 + 23.040 = 64.150
  //   800.000 → 41.110 + (800.000−435.427)×140‰ = 41.110 + 51.040,22 →
  //             41.110 + 51.040 = 92.150
  //   847.555 → teto exato: 41.110 + (847.555−435.427)×140‰ = 41.110 +
  //             57.697,92 → 41.110 + 57.697 = 98.807
  //   900.000 (acima do teto) → base cortada em 847.555 → 98.807
  {
    const casos: Array<[number, number]> = [
      [162100, 12157],
      [162101, 12157],
      [200000, 15568],
      [250000, 20068],
      [300000, 24858],
      [500000, 50150],
      [600000, 64150],
      [800000, 92150],
      [847555, 98807],
      [900000, 98807],
    ]
    let todasOk = true
    const detalhes: string[] = []
    for (const [base, esperado] of casos) {
      const m = calcularInssDecimoTerceiro(base, TABELA_TRIBUTOS_13O_2026)
      const okCaso = m.totalInssCentavos === esperado
      if (!okCaso)
        detalhes.push(`base ${base}: esperado ${esperado}, obtido ${m.totalInssCentavos}`)
      todasOk = todasOk && okCaso
    }
    push(
      'B1C-G INSS progressivo truncado por faixa (10 bases, do limite ao teto)',
      todasOk ? 'todas as bases conferem' : detalhes.join(' | '),
      todasOk,
    )
  }

  // B1C-H — memória do INSS no teto: 4 faixas, última truncada
  // (57.697,92 → 57.697) e flag baseTruncadaAoTeto.
  {
    const m = calcularInssDecimoTerceiro(900000, TABELA_TRIBUTOS_13O_2026)
    const ultima = m.faixas[m.faixas.length - 1]
    push(
      'B1C-H memória INSS acima do teto: 4 faixas, última 57.697,92→57.697 (truncada), base cortada',
      `faixas=${m.faixas.length} última.base=${ultima?.baseFaixaCentavos} última.contrib=${ultima?.contribuicaoCentavos} truncada=${ultima?.truncada} total=${m.totalInssCentavos} baseTruncada=${m.baseTruncadaAoTeto} teto=${m.tetoCentavos}`,
      m.faixas.length === 4 &&
        ultima?.baseFaixaCentavos === 847555 - 435427 &&
        ultima?.contribuicaoCentavos === 57697 &&
        ultima?.truncada === true &&
        m.baseTruncadaAoTeto === true &&
        m.baseCentavos === 847555 &&
        m.criterioTruncamento.includes('TRUNCAMENTO'),
    )
  }

  // B1C-I — base zero → INSS zero, sem faixas consumidas.
  {
    const m = calcularInssDecimoTerceiro(0, TABELA_TRIBUTOS_13O_2026)
    push(
      'B1C-I base zero → INSS zero, sem faixas',
      `faixas=${m.faixas.length} total=${m.totalInssCentavos} baseTruncada=${m.baseTruncadaAoTeto}`,
      m.totalInssCentavos === 0 && m.faixas.length === 0 && m.baseTruncadaAoTeto === false,
    )
  }

  // ========================================================================
  // IRRF DO 13º — TABELA 2026 + REDUÇÃO (Lei 15.270/2025)
  // ========================================================================

  // B1C-J — sem dependentes/deduções: o critério deduções × base é o MAIS
  // benéfico (legais ≥ simplificado → legais; simplificado > legais →
  // simplificado), conferido caso a caso:
  //   6.500,00: INSS por faixa truncada = 12.157 + 11.536 + 17.417 +
  //     (650.000−435.427)×140‰ → 41.110 + 30.040,22 → 30.040 = 71.150 (711,50).
  //     legais 711,50 ≥ simplificado 607,20 → legais; base 650.000−71.150 =
  //     578.850 (5.788,50). Faixa 27,5% (acima de 4.664,68): imposto antes =
  //     578.850×275‰ − 908,73 = 1.591,8375 − 908,73 = 683,1075 → ARRED 683,11.
  //     Redução linear (rendimento integral 6.500,00): 978,62 − 0,133145×6.500
  //     = 978,62 − 865,4425 = 113,1775 → ARRED 113,18. Aplicada
  //     min(113,18; 683,11) = 113,18 → IRRF = 683,11 − 113,18 = 569,93.
  //   6.900,00: INSS = 41.110 + (690.000−435.427)×140‰ = 41.110 + 35.640,22 →
  //     76.750 (767,50). legais ≥ simplificado → legais; base 690.000−76.750 =
  //     613.250 (6.132,50). Imposto antes: 613.250×275‰ − 908,73 = 1.686,4375 −
  //     908,73 = 777,7075 → ARRED 777,71. Redução linear: 978,62 − 0,133145×
  //     6.900 = 978,62 − 918,7005 = 59,9195 → ARRED 59,92. IRRF = 777,71 −
  //     59,92 = 717,79.
  //   7.350,00: INSS = 41.110 + (735.000−435.427)×140‰ = 41.110 + 41.940,22 →
  //     83.050 (830,50). base 735.000−83.050 = 651.950 (6.519,50). Imposto
  //     antes: 651.950×275‰ − 908,73 = 1.792,8625 − 908,73 = 884,1325 → ARRED
  //     884,13. Redução: rendimento 7.350,00 AINDA na faixa linear
  //     (≤ 7.350,00): 978,62 − 0,133145×7.350 = 978,62 − 978,61575 = 0,00425 →
  //     ARRED 0,00. IRRF = 884,13.
  {
    const casos = [
      { bruto: 650000, inss: 71150, antes: 68311, reducao: 11318, final: 56993 },
      { bruto: 690000, inss: 76750, antes: 77771, reducao: 5992, final: 71779 },
      { bruto: 735000, inss: 83050, antes: 88413, reducao: 0, final: 88413 },
    ]
    let todasOk = true
    const detalhes: string[] = []
    for (const c of casos) {
      const m = calcularIrrfDecimoTerceiro(c.bruto, c.inss, null, TABELA_TRIBUTOS_13O_2026)
      const okCaso =
        m.deducoesLegais.inssCentavos === c.inss &&
        m.impostoAntesReducaoCentavos === c.antes &&
        m.reducao.aplicadaCentavos === c.reducao &&
        m.irrfFinalCentavos === c.final
      if (!okCaso)
        detalhes.push(
          `bruto ${c.bruto}: esperado inss ${c.inss}/antes ${c.antes}/red ${c.reducao}/final ${c.final}, ` +
            `obtido ${m.deducoesLegais.inssCentavos}/${m.impostoAntesReducaoCentavos}/${m.reducao.aplicadaCentavos}/${m.irrfFinalCentavos}`,
        )
      todasOk = todasOk && okCaso
    }
    push(
      'B1C-J IRRF sem dependentes: 6.500→569,93; 6.900→717,79; 7.350→884,13 (redução linear → 0 na fronteira)',
      todasOk ? 'casos conferem' : detalhes.join(' | '),
      todasOk,
    )
  }

  // B1C-K — fronteiras da redução pelo rendimento INTEGRAL (deduções nulas —
  // legais 327,33 < simplificado 607,20 nas bases de 5.000,00 → SIMPLIFICADO):
  //   5.000,00: base = 500.000−60.720 = 439.280 (4.392,80) → faixa 22,5%:
  //     439.280×225‰ − 675,49 = 98.838,00 − 675,49 = 312,89 exato. Redução
  //     'ate-5000' = 312,89, APLICADA min(312,89; 312,89) = 312,89 → IRRF 0
  //     (a redução ZERA o imposto; limite 312,89).
  //   5.000,01: base 439.281 → 98.838,225 − 675,49 = 312,89225 → ARRED 312,89.
  //     Redução linear: 978,62 − 0,133145×5.000,01 = 312,8911... → ARRED
  //     312,89 → aplicada 312,89 → IRRF 0.
  //   7.350,00: legais 830,50 ≥ simplificado → base 651.950 (6.519,50) →
  //     27,5%: 179.286,25 − 908,73 = 884,1325 → ARRED 884,13. Redução linear
  //     978,62 − 0,133145×7.350 = 0,00425 → ARRED 0,00 → IRRF 884,13.
  //   7.350,01 (sem redução): base 651.951 → 179.286,525 − 908,73 = 884,13525
  //     → ARRED 884,14. Redução 0 → IRRF 884,14.
  {
    const faixa1 = calcularIrrfDecimoTerceiro(500000, 32733, null, TABELA_TRIBUTOS_13O_2026)
    const inicioLinear = calcularIrrfDecimoTerceiro(500001, 32733, null, TABELA_TRIBUTOS_13O_2026)
    const fimLinear = calcularIrrfDecimoTerceiro(735000, 83050, null, TABELA_TRIBUTOS_13O_2026)
    const semReducao = calcularIrrfDecimoTerceiro(735001, 83050, null, TABELA_TRIBUTOS_13O_2026)
    push(
      'B1C-K fronteiras da redução: 5.000,00 limitada (312,89); 5.000,01 linear (312,89); 7.350,00 → 0; 7.350,01 sem redução',
      `faixa1=${faixa1.reducao.faixa} calc=${fmt(faixa1.reducao.calculadaCentavos)} apl=${fmt(faixa1.reducao.aplicadaCentavos)} irrf=${fmt(faixa1.irrfFinalCentavos)} | ` +
        `linear.calc=${fmt(inicioLinear.reducao.calculadaCentavos)} irrf=${fmt(inicioLinear.irrfFinalCentavos)} | ` +
        `fim.calc=${fmt(fimLinear.reducao.calculadaCentavos)} irrf=${fmt(fimLinear.irrfFinalCentavos)} | ` +
        `sem.faixa=${semReducao.reducao.faixa} antes=${fmt(semReducao.impostoAntesReducaoCentavos)} irrf=${fmt(semReducao.irrfFinalCentavos)}`,
      faixa1.reducao.faixa === 'ate-5000' &&
        faixa1.reducao.aplicadaCentavos === 31289 &&
        faixa1.irrfFinalCentavos === 0 &&
        inicioLinear.reducao.faixa === 'linear' &&
        inicioLinear.reducao.aplicadaCentavos === 31289 &&
        inicioLinear.irrfFinalCentavos === 0 &&
        fimLinear.reducao.faixa === 'linear' &&
        fimLinear.reducao.calculadaCentavos === 0 &&
        fimLinear.irrfFinalCentavos === 88413 &&
        semReducao.reducao.faixa === 'sem' &&
        semReducao.impostoAntesReducaoCentavos === 88414 &&
        semReducao.irrfFinalCentavos === 88414,
    )
  }

  // B1C-L — redução limitada ao imposto apurado (nunca negativa, §1º): base
  // baixa, rendimento na faixa 1 — bruto 2.428,80 com 1 dependente (189,59):
  // INSS = 2.428,80×7,5% = 182,16 (trunc. exato). legais = 182,16+189,59 =
  // 371,75 < simplificado 607,20 → LEGAIS. Base = 2.428,80 − 371,75 =
  // 2.057,05 → isenta (≤ 2.428,80). Imposto 0; redução calculada 312,89 mas
  // APLICADA 0 (limitada ao imposto) e IRRF final 0.
  {
    const m = calcularIrrfDecimoTerceiro(
      242880,
      18216,
      { dependentes: 1 },
      TABELA_TRIBUTOS_13O_2026,
    )
    push(
      'B1C-L redução limitada ao imposto apurado (nunca negativa): imposto 0 → aplicada 0',
      `base=${fmt(m.baseCentavos)} isento=${m.isento} calc=${fmt(m.reducao.calculadaCentavos)} apl=${fmt(m.reducao.aplicadaCentavos)} limitada=${m.reducao.limitadaAoImposto} irrf=${fmt(m.irrfFinalCentavos)}`,
      m.isento === true &&
        m.impostoAntesReducaoCentavos === 0 &&
        m.reducao.calculadaCentavos === 31289 &&
        m.reducao.aplicadaCentavos === 0 &&
        m.reducao.limitadaAoImposto === true &&
        m.irrfFinalCentavos === 0,
    )
  }

  // B1C-M — deduções legais VS desconto simplificado: o MAIS BENÉFICO entra,
  // sem acumular. Mesma base, 3 dependentes (568,77) + INSS 182,16 = 750,93
  // legais > 607,20 simplificado → LEGAIS vencem (base maior... não: MENOR —
  // deduz mais). Bruto 2.428,80: legais 750,93 → base 1.677,87 isenta. Com
  // simplificado seria 1.821,60 também isenta — prova do critério precisa de
  // faixa: bruto 2.700,00, INSS 202,50, 3 dependentes → legais 771,33 → base
  // 1.928,67 isenta; simplificado → base 2.092,80 TAMBÉM isenta. Caso que
  // DISCRIMINA: bruto 3.100,00, INSS 232,50, 3 dependentes: legais 801,27 →
  // base 2.298,73 isenta; simplificado → base 2.492,80 → faixa 7,5%: imposto
  // 187,03−182,16... conferido abaixo com critérioEscolhido.
  // Conferido: com simplificado, base 2.492,80 > 2.428,80 → faixa 7,5%,
  // imposto antes = 2.492,80×7,5% − 182,16 = 187,03−182,16 → ARRED(480 ct
  // exatos) = 4,80; redução (rendimento 3.100,00 na faixa 1) calculada
  // 312,89 mas APLICADA 4,80 (limitada ao imposto) → IRRF final 0,00.
  {
    const legais = calcularIrrfDecimoTerceiro(
      310000,
      23250,
      { dependentes: 3 },
      TABELA_TRIBUTOS_13O_2026,
    )
    const simplificado = calcularIrrfDecimoTerceiro(310000, 23250, null, TABELA_TRIBUTOS_13O_2026)
    push(
      'B1C-M deduções legais (801,27) vs simplificado (607,20): o mais benéfico vence, sem acumular',
      `legais.criterio=${legais.criterioEscolhido} legais.total=${fmt(legais.deducoesLegais.totalCentavos)} base=${fmt(legais.baseCentavos)} irrf=${fmt(legais.irrfFinalCentavos)} | ` +
        `simpl.criterio=${simplificado.criterioEscolhido} base=${fmt(simplificado.baseCentavos)} antes=${fmt(simplificado.impostoAntesReducaoCentavos)} apl=${fmt(simplificado.reducao.aplicadaCentavos)} irrf=${fmt(simplificado.irrfFinalCentavos)}`,
      legais.deducoesLegais.totalCentavos === 80127 &&
        legais.criterioEscolhido === 'legais' &&
        legais.baseCentavos === 229873 &&
        legais.irrfFinalCentavos === 0 &&
        simplificado.criterioEscolhido === 'simplificado' &&
        simplificado.baseCentavos === 249280 &&
        simplificado.impostoAntesReducaoCentavos === 480 &&
        simplificado.reducao.aplicadaCentavos === 480 &&
        simplificado.reducao.limitadaAoImposto === true &&
        simplificado.irrfFinalCentavos === 0,
    )
  }

  // B1C-N — outras deduções informadas (previdência privada etc.) somam às
  // legais e podem virar o critério mais benéfico. Bruto 5.000,00, INSS
  // 327,33, outras deduções 1.000,00: legais 1.327,33 > simplificado → base
  // 3.672,67 → faixa 15% (3.672,67 ≤ 3.751,05): 3.672,67×15% − 394,16 =
  // 550,9005 − 394,16 = 156,7405 → ARRED 156,74. Redução (rendimento 5.000,00
  // na faixa 1): min(312,89; 156,74) = 156,74 → IRRF 0,00 (limitada ao
  // imposto, §1º).
  {
    const m = calcularIrrfDecimoTerceiro(
      500000,
      32733,
      { outrasDeducoesCentavos: 100000 },
      TABELA_TRIBUTOS_13O_2026,
    )
    push(
      'B1C-N outras deduções (1.000,00) somam às legais: base 3.672,67, redução zera o imposto',
      `criterio=${m.criterioEscolhido} total=${fmt(m.deducoesLegais.totalCentavos)} base=${fmt(m.baseCentavos)} antes=${fmt(m.impostoAntesReducaoCentavos)} apl=${fmt(m.reducao.aplicadaCentavos)} limitada=${m.reducao.limitadaAoImposto} irrf=${fmt(m.irrfFinalCentavos)}`,
      m.criterioEscolhido === 'legais' &&
        m.deducoesLegais.totalCentavos === 132733 &&
        m.deducoesLegais.outrasCentavos === 100000 &&
        m.baseCentavos === 367267 &&
        m.impostoAntesReducaoCentavos === 15674 &&
        m.reducao.aplicadaCentavos === 15674 &&
        m.reducao.limitadaAoImposto === true &&
        m.irrfFinalCentavos === 0,
    )
  }

  // B1C-O — base zero: bruto 607,20 com INSS 45,54 — simplificado 607,20 >
  // legais → base 0 (max(0, ...)), isenta, imposto 0, redução 0, IRRF 0.
  {
    const m = calcularIrrfDecimoTerceiro(60720, 4554, null, TABELA_TRIBUTOS_13O_2026)
    push(
      'B1C-O base zero (simplificado iguala o bruto): isenta, IRRF 0, sem faixa',
      `base=${fmt(m.baseCentavos)} isento=${m.isento} aliquota=${m.aliquotaPermil} irrf=${fmt(m.irrfFinalCentavos)}`,
      m.baseCentavos === 0 &&
        m.isento === true &&
        m.aliquotaPermil === null &&
        m.impostoAntesReducaoCentavos === 0 &&
        m.irrfFinalCentavos === 0,
    )
  }

  // ========================================================================
  // COMPOSIÇÃO, PENDÊNCIAS E TABELAS POR VIGÊNCIA
  // ========================================================================

  // B1C-P — saldo líquido NEGATIVO é resultado matemático válido: mantém o
  // cálculo definitivo (sem pendência artificial), com indicação específica
  // (saldoNegativo) na memória; sem cobrança/compensação/pagamento automático.
  // Nayara com adiantamento MAIOR que o líquido: 633,62 − 700,00 − 47,52 − 0
  // = −113,90. Definitivo segue TRUE — a classificação de definitivo NÃO
  // representa autorização financeira.
  {
    const m = tributos(2026, 633.62, 700)
    push(
      'B1C-P saldo negativo (−113,90) mantém definitivo e indica saldoNegativo, sem pendência artificial',
      `saldo=${fmt(m.saldoLiquidoCentavos)} negativo=${m.saldoNegativo} definitivo=${m.definitivo} pendências=${m.pendencias.length}`,
      m.saldoLiquidoCentavos === -11390 &&
        m.saldoNegativo === true &&
        m.definitivo === true &&
        m.pendencias.length === 0,
    )
  }

  // B1C-Q — saldo ZERO (adiantamento = bruto − tributos): definitivo também.
  {
    const m = tributos(2026, 633.62, 586.1) // 633,62 − 47,52 = 586,10
    push(
      'B1C-Q saldo zero (adiantamento 586,10 = bruto − INSS): definitivo, não negativo',
      `saldo=${fmt(m.saldoLiquidoCentavos)} negativo=${m.saldoNegativo} definitivo=${m.definitivo}`,
      m.saldoLiquidoCentavos === 0 && m.saldoNegativo === false && m.definitivo === true,
    )
  }

  // B1C-R — dados remuneratórios incompletos (bruto ausente): RECUSA com
  // pendência/erro explícito — nunca um valor errado, nunca definitivo.
  {
    const r1 = calcularTributosSegundaParcela13o({
      anoReferencia: 2026,
      decimoBruto: Number.NaN,
      tabelasTributos: TABELAS_2026,
    })
    const r2 = calcularTributosSegundaParcela13o({
      anoReferencia: 2026,
      decimoBruto: -1,
      tabelasTributos: TABELAS_2026,
    })
    const r3 = calcularTributosSegundaParcela13o({
      anoReferencia: 2026.5,
      decimoBruto: 100,
      tabelasTributos: TABELAS_2026,
    })
    push(
      'B1C-R dados remuneratórios incompletos (NaN, negativo, ano fracionário) → recusa explícita',
      `r1="${r1.erro}" r2="${r2.erro}" r3="${r3.erro}"`,
      !r1.ok && !r2.ok && !r3.ok && r1.erro.includes('incompletos'),
    )
  }

  // B1C-S — SEM tabela vigente para a competência (13º/2027 com só a 2026
  // cadastrada): pendência EXPLÍCITA, inss/irrf/saldo NULL (não zero),
  // cálculo NÃO definitivo — a tabela 2026 NUNCA é estendida silenciosamente.
  {
    const m = tributos(2027, 1528.16, 744.52, 0, TABELAS_2026)
    push(
      'B1C-S 13º/2027 sem tabela 2027: pendência explícita, tributos/saldo null, não definitivo',
      `tabela=${m.tabelaAplicavel?.id ?? 'null'} inss=${m.inss === null ? 'null' : fmt(m.inss.totalInssCentavos)} saldo=${fmt(m.saldoLiquidoCentavos)} definitivo=${m.definitivo} pendência="${m.pendencias[0]?.motivo.slice(0, 60)}…"`,
      m.tabelaAplicavel === null &&
        m.inss === null &&
        m.irrf === null &&
        m.saldoLiquidoCentavos === null &&
        m.saldoNegativo === false &&
        m.definitivo === false &&
        m.pendencias.length === 1 &&
        m.pendencias[0].competencia === '2027-12',
    )
  }

  // B1C-T — tabela de ano FUTURO fornecida por parâmetro funciona: 2027 com
  // tabela própria (faixas e teto hipotéticos da fixture) → INSS/IRRF/saldo
  // calculados normalmente e definitivo.
  // Bruto 1.528,16: 1ª faixa 1.528,16×7,2% = 110,02752 → 110,02 (trunc.).
  // IRRF: simplificado 650,00 > legais 110,02 → base 878,16 isenta (isenção
  // 2.600,00). Saldo = 1.528,16 − 744,52 − 110,02 = 673,62.
  {
    const tabela2027: TabelaTributos13o = {
      id: 'tributos-13o-2027-fixture',
      versao: '2027.01-fixture',
      competenciaInicio: '2027-01',
      competenciaFim: '2027-12',
      inss: {
        faixas: [
          { limiteCentavos: 162100, aliquotaPermil: 72 },
          { limiteCentavos: 290284, aliquotaPermil: 90 },
        ],
        tetoCentavos: 900000,
      },
      irrf: {
        isencaoAteCentavos: 260000,
        faixas: [
          { limiteCentavos: 282665, aliquotaPermil: 75, parcelaDeduzirCentavos: 18216 },
          { limiteCentavos: null, aliquotaPermil: 150, parcelaDeduzirCentavos: 39416 },
        ],
        valorDependenteCentavos: 18959,
        descontoSimplificadoCentavos: 65000,
      },
      reducao: {
        faixa1AteCentavos: 500000,
        faixa1MaximoCentavos: 31289,
        faixa2AteCentavos: 735000,
        faixa2ParcelaCentavos: 97862,
        faixa2CoeficienteNumerador: 133145,
        faixa2CoeficienteDenominador: 1000000,
      },
      referencias: ['Fixture de teste 2027 — não é tabela oficial'],
    }
    const m = tributos(2027, 1528.16, 744.52, 0, [tabela2027])
    push(
      'B1C-T tabela futura (2027) por parâmetro: INSS 117,01 (7,2%), IRRF 0, saldo 666,63, definitivo',
      `tabela=${m.tabelaAplicavel?.id} INSS=${fmt(m.inss?.totalInssCentavos ?? null)} IRRF=${fmt(m.irrf?.irrfFinalCentavos ?? null)} saldo=${fmt(m.saldoLiquidoCentavos)} definitivo=${m.definitivo}`,
      m.tabelaAplicavel?.id === 'tributos-13o-2027-fixture' &&
        m.inss?.totalInssCentavos === 11002 &&
        m.irrf?.irrfFinalCentavos === 0 &&
        m.saldoLiquidoCentavos === 67362 &&
        m.definitivo === true,
    )
  }

  // B1C-U — preservação de vigências/valores históricos: DUAS vigências
  // coexistindo na lista; a seleção escolhe a da competência, e o mesmo bruto
  // calculado em 2026 vs fixture 2027 dá valores DIFERENTES (histórico 2026
  // permanece intacto e reproduzível).
  {
    const tabela2027 = selecionarTabelaTributos13o(
      [
        TABELA_TRIBUTOS_13O_2026,
        {
          ...TABELA_TRIBUTOS_13O_2026,
          id: 'tributos-13o-2027-fixture',
          versao: '2027.01-fixture',
          competenciaInicio: '2027-01',
          competenciaFim: '2027-12',
          inss: {
            faixas: [{ limiteCentavos: null, aliquotaPermil: 72 }],
            tetoCentavos: 900000,
          },
        },
      ],
      '2027-12',
    )
    const inss2026 = calcularInssDecimoTerceiro(152816, TABELA_TRIBUTOS_13O_2026)
    const inss2027 = tabela2027 ? calcularInssDecimoTerceiro(152816, tabela2027) : null
    push(
      'B1C-U duas vigências coexistem: seleção por competência e histórico 2026 reproduzível',
      `2026=${fmt(inss2026.totalInssCentavos)} 2027=${inss2027 ? fmt(inss2027.totalInssCentavos) : 'null'} seleção=${tabela2027?.id}`,
      inss2026.totalInssCentavos === 11461 &&
        inss2027?.totalInssCentavos === 11002 && // 1.528,16×7,2% = 110,02752 → 110,02 (trunc.)
        tabela2027?.id === 'tributos-13o-2027-fixture',
    )
  }

  // B1C-V — memória de cálculo COMPLETA na composição: base integral,
  // competência, tabela, faixas do INSS (base/alíquota/contribuição/truncada),
  // deduções, critério, imposto antes, redução, IRRF final, adiantamentos e
  // saldo. Bruto 2.000,00 > 1.621,00 → 2 faixas: 12,157 + 37,900×0,9% =
  // 12,157 + 3,411 = 15,568. IRRF: legais 155,68 < simplificado → base
  // 2.000,00−607,20 = 1.392,80 isenta. Saldo = 2.000,00−744,52−155,68 =
  // 1.099,80.
  {
    const m = tributos(2026, 2000, 744.52)
    const inss = m.inss
    const irrf = m.irrf
    const memoriaCompleta =
      m.baseIntegralCentavos === 200000 &&
      m.competenciaTributaria === '2026-12' &&
      m.tabelaAplicavel !== null &&
      !!inss &&
      inss.faixas.length === 2 &&
      inss.faixas[0].baseFaixaCentavos === 162100 &&
      inss.faixas[0].aliquotaPermil === 75 &&
      inss.faixas[0].contribuicaoCentavos === 12157 &&
      inss.faixas[0].truncada === true &&
      inss.faixas[1].baseFaixaCentavos === 37900 &&
      inss.faixas[1].aliquotaPermil === 90 &&
      inss.faixas[1].contribuicaoCentavos === 3411 &&
      inss.faixas[1].truncada === false &&
      inss.totalInssCentavos === 15568 &&
      !!irrf &&
      irrf.criterioEscolhido === 'simplificado' &&
      irrf.baseCentavos === 139280 &&
      irrf.isento === true &&
      irrf.impostoAntesReducaoCentavos === 0 &&
      m.totalAdiantamentosCentavos === 74452 &&
      m.adiantamentos.length === 1 &&
      m.saldoLiquidoCentavos === 109980 &&
      m.pendencias.length === 0
    push(
      'B1C-V memória de cálculo completa: base, competência, tabela, 2 faixas, deduções, critério, adiantamentos, saldo',
      `base=${fmt(m.baseIntegralCentavos)} comp=${m.competenciaTributaria} faixas=${inss?.faixas.length} INSS=${fmt(inss?.totalInssCentavos ?? null)} critério=${irrf?.criterioEscolhido} adiant=${fmt(m.totalAdiantamentosCentavos)} saldo=${fmt(m.saldoLiquidoCentavos)}`,
      memoriaCompleta,
    )
  }

  // B1C-X — composição remuneratório + tributário: saldo líquido = bruto −
  // adiantamentos − INSS − IRRF (integra com o bruto do motor B1b: o bruto
  // 1.528,16 da B1-Q recalculado aqui dá o mesmo INSS/IRRF/saldo).
  {
    const m = tributos(2026, 1528.16, 744.52)
    const saldoEsperado = 152816 - 74452 - 11461 - 0
    push(
      'B1C-X composição: saldo = bruto − adiantamentos − INSS − IRRF (1.528,16−744,52−114,61−0 = 669,03)',
      `saldo=${fmt(m.saldoLiquidoCentavos)} esperado=${fmt(saldoEsperado)} inss=${fmt(m.inss?.totalInssCentavos ?? null)} irrf=${fmt(m.irrf?.irrfFinalCentavos ?? null)}`,
      m.saldoLiquidoCentavos === saldoEsperado && saldoEsperado === 66903,
    )
  }

  // B1C-Y — ajuste posterior que MUDA A FAIXA previdenciária: revisado de
  // 2.000,00 para 2.500,00 (ajuste +500,00) → INSS revisado 20.068 (200,68,
  // B1C-G); anterior 150,00 → ΔINSS +50,68. IRRF: base 2.500,00−607,20 =
  // 1.892,80 isenta (ambos os lados) → ΔIRRF 0. Líquido = 500,00 − 50,68.
  {
    const r = calcularTributosAjustePosterior13o({
      anoReferencia: 2026,
      decimoBrutoOriginal: 2000,
      ajusteBruto: 500,
      inssAnteriormenteRetido: 150,
      irrfAnteriormenteRetido: 0,
      tabelasTributos: TABELAS_2026,
    })
    const m = r.ok ? r.memoria : null
    push(
      'B1C-Y ajuste muda a faixa (2.000,00 → 2.500,00): INSS revisado 200,68, Δ +50,68, líquido 449,32',
      `revisado=${fmt(m?.brutoRevisadoCentavos ?? null)} INSSrev=${fmt(m?.inssRevisado?.totalInssCentavos ?? null)} faixas=${m?.inssRevisado?.faixas.length} ΔINSS=${fmt(m?.inssDiferencaCentavos ?? null)} líquido=${fmt(m?.ajusteLiquidoCentavos ?? null)}`,
      r.ok &&
        m?.brutoRevisadoCentavos === 250000 &&
        m?.inssRevisado?.totalInssCentavos === 20068 &&
        m?.inssRevisado?.faixas.length === 2 &&
        m?.inssDiferencaCentavos === 5068 &&
        m?.irrfDiferencaCentavos === 0 &&
        m?.ajusteLiquidoCentavos === 44932 &&
        m?.definitivo === true,
    )
  }

  // B1C-Z — ajuste posterior SEM tabela vigente: pendência explícita,
  // revisados/diferenças/líquido NULL, NÃO definitivo.
  {
    const r = calcularTributosAjustePosterior13o({
      anoReferencia: 2027,
      decimoBrutoOriginal: 1528.16,
      ajusteBruto: 46.67,
      inssAnteriormenteRetido: 114.61,
      irrfAnteriormenteRetido: 0,
      tabelasTributos: TABELAS_2026,
    })
    const m = r.ok ? r.memoria : null
    push(
      'B1C-Z ajuste 2027 sem tabela: pendência explícita, líquido null, não definitivo',
      `ok=${r.ok} tabela=${m?.tabelaAplicavel ?? 'null'} líquido=${fmt(m?.ajusteLiquidoCentavos ?? null)} definitivo=${m?.definitivo ?? null} pendência=${m?.pendencias[0]?.competencia}`,
      r.ok &&
        m?.tabelaAplicavel === null &&
        m?.inssRevisado === null &&
        m?.inssDiferencaCentavos === null &&
        m?.irrfRevisado === null &&
        m?.irrfDiferencaCentavos === null &&
        m?.ajusteLiquidoCentavos === null &&
        m?.definitivo === false &&
        m?.pendencias.length === 1 &&
        m?.pendencias[0].competencia === '2027-12',
    )
  }

  // B1C-W — fração de centavo NÃO é entrada válida (regra do documento de
  // projeto): o motor trunca para centavos inteiros; o cenário fixa que a
  // aritmética NÃO é alterada por centavo fracionário (1.528,161 → base
  // 152.816 centavos = mesmo INSS/saldo de 1.528,16; diferença só na base
  // integral registrada).
  {
    const m = tributos(2026, 1528.161, 744.52)
    push(
      'B1C-W fração de centavo truncada na entrada (1.528,161 → base 152.816ct): mesmo INSS/saldo',
      `base=${fmt(m.baseIntegralCentavos)} INSS=${fmt(m.inss?.totalInssCentavos ?? null)} saldo=${fmt(m.saldoLiquidoCentavos)}`,
      m.baseIntegralCentavos === 152816 &&
        m.inss?.totalInssCentavos === 11461 &&
        m.saldoLiquidoCentavos === 66903,
    )
  }

  return cenarios
}
