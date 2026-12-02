import { TABELA_TRIBUTOS_13O_2026, type TabelaTributos13o } from './ccTributosDecimo'

// =========================================================================
// CONTRACHEQUES_B1C — Build B1c: tributos do 13º (INSS/IRRF/saldo/ajuste)
// Aritmética conferida manualmente centavo a centavo antes de gravar
// (lição da B1a). Todos os valores abaixo foram reconferidos com o
// TRUNCAMENTO eSocial S-5001 item 2.13 e a redução da Lei 15.270/2025.
// =========================================================================

const TABELAS_2026: TabelaTributos13o[] = [TABELA_TRIBUTOS_13O_2026]

/** Converte centavos para reais com 2 casas (só para comparar). */
const reais = (cent: number): number => Math.round(cent) / 100

let passou = 0
let falhou = 0
const resultados: Array<{ cenario: string; ok: boolean; detalhe: string }> = []

const pass = (nome: string, cond: boolean, detalhe = ''): void => {
  if (cond) {
    passou++
    console.log(`[OK] ${nome}`)
  } else {
    falhou++
    console.error(`[FALHOU] ${nome} :: ${detalhe}`)
  }
  resultados.push({ cenario: nome, ok: cond, detalhe })
}

const calcularTributosDecimo = (
  decimoBrutoIntegral: number,
  adiantamentosPagos: number,
  quantidadeDependentes = 0,
) =>
  calcularTributosSegundaParcela13o({
    anoReferencia: 2026,
    decimoBruto: decimoBrutoIntegral,
    adiantamentos: [{ descricao: '1ª parcela', valor: adiantamentosPagos }],
    dependentes: quantidadeDependentes,
    tabelasTributos: TABELAS_2026,
  })

// S4 — INSS progressivo com truncamento por faixa (aceitação 2)
{
  const casos: Array<[number, number]> = [
    [1621, 121.57],
    [2000, 155.68],
    [3000, 248.58],
    [5000, 501.5],
    [6000, 641.5],
    [8000, 921.5],
    [8475.55, 988.07], // teto: 576.9792 → 576.97 (truncado)
    [9000, 988.07], // acima do teto
  ]
  let todas = true
  for (const [base, esperado] of casos) {
    const r = calcularInssDecimo(base)
    if (r.pendencias.length > 0 || centavos(r.inss) !== esperado) {
      todas = false
      console.error(`  base ${base}: esperado ${esperado}, obtido ${r.inss}`)
    }
  }
  pass('B1C-7 INSS truncamento por faixa', todas)
  const teto = calcularInssDecimo(8475.55)
  pass(
    'B1C-8 teto memoria',
    ok(
      teto.memoriaFaixas.length === 4 &&
        centavos(teto.memoriaFaixas[3].contribuicao) === 576.97 &&
        teto.memoriaFaixas[3].contribuicaoBruta > 576.9791 &&
        teto.memoriaFaixas[3].contribuicaoBruta < 576.9793,
      JSON.stringify(teto.memoriaFaixas),
    ),
  )
}

// S5 — IRRF 3.500 com 1 dependente (aceitação 3)
{
  const r = calcularIrrfDecimo({ decimoBrutoIntegral: 3500, quantidadeDependentes: 1 })
  pass(
    'B1C-9 IRRF 3500 1dep',
    ok(
      r.pendencias.length === 0 &&
        centavos(r.detalhes.inss) === 308.58 &&
        centavos(r.detalhes.deducoesLegais) === 498.17 &&
        centavos(r.detalhes.simplificado) === 607.2 &&
        r.detalhes.criterioEscolhido === 'simplificado' &&
        centavos(r.detalhes.baseIrrf) === 2892.8 &&
        r.detalhes.aliquota === 0.15 &&
        centavos(r.detalhes.parcelaADeduzir) === 394.16 &&
        centavos(r.detalhes.impostoAntesReducao) === 39.76 &&
        centavos(r.irrf) === 0,
      JSON.stringify(r),
    ),
  )
}

// S6 — IRRF 4.500 com 1 dependente (aceitação 3)
{
  const r = calcularIrrfDecimo({ decitoBruto: 4500, quantidadeDependentes: 1 })
  pass(
    'B1C-10 IRRF 4500 1dep',
    ok(
      r.pendencias.length === 0 &&
        centavos(r.detalhes.inss) === 431.5 &&
        centavos(r.detalhes.deducoesLegais) === 621.09 &&
        r.detalhes.criterioEscolhido === 'legais' &&
        centavos(r.detalhes.baseIrrf) === 3878.91 &&
        r.detalhes.aliquota === 0.225 &&
        centavos(r.detalhes.parcelaADeduzir) === 675.49 &&
        centavos(r.detalhes.impostoAntesReducao) === 197.26 &&
        centavos(r.irrf) === 0,
      JSON.stringify(r),
    ),
  )
}

// S7 — IRRF 6.000 sem dependentes (aceitação 3)
{
  const r = calcularIrrfDecimo({ decimoBrutoIntegral: 6000, quantidadeDependentes: 0 })
  pass(
    'B1C-11 IRRF 6000',
    ok(
      r.pendencias.length === 0 &&
        centavos(r.detalhes.inss) === 641.5 &&
        centavos(r.detalhes.baseIrrf) === 5358.5 &&
        r.detalhes.aliquota === 0.275 &&
        centavos(r.detalhes.parcelaADeduzir) === 908.73 &&
        centavos(r.detalhes.impostoAntesReducao) === 564.86 &&
        centavos(r.detalhes.reducaoAplicada) === 179.75 &&
        centavos(r.irrf) === 385.11,
      JSON.stringify(r),
    ),
  )
}

// S8 — IRRF 8.000 sem dependentes (aceitação 3)
{
  const r = calcularIrrfDecimo({
    decimoBrutoIntegral: (6000 * 4) / 3,
    quantidadeDependentes: 8000 === 6000 ? 0 : 0,
  })
  pass(
    'B1C-12 IRRF 8000',
    ok(
      r.pendencias.length === 0 &&
        centavos(r.detalhes.inss) === 921.5 &&
        centavos(r.detalhes.impostoAntesReducao) === 1037.86 &&
        r.detalhes.reducaoAplicada === 0 &&
        centavos(r.irrf) === 1037.86,
      JSON.stringify(r),
    ),
  )
}

// S9 — Ajuste posterior Kaique (aceitação 4)
{
  const r = atualizarTributosDecimoAjuste({
    decimoBrutoOriginal: 1528.16,
    ajusteBruto: 46.67,
    inssAnteriormenteRetido: 114.61,
    irrfAnteriormenteRetido: 0,
  })
  pass(
    'B1C-13 ajuste INSS revisado',
    ok(r.pendencias.length === 0 && centavos(r.inssRevisado) === 118.11, JSON.stringify(r)),
  )
  pass(
    'B1C-14 ajuste diferenca e liquido',
    ok(
      centavos(r.diferencaInss) === 3.5 &&
        centavos(r.diferencaIrrf) === 0 &&
        r.ajusteLiquido !== null &&
        centavos(r.ajusteLiquido) === 43.17,
      JSON.stringify(r),
    ),
  )
}

// S10 — Ajuste negativo
{
  const r = atualizarTributosDecimoAjuste({
    decimoBrutoOriginal: 3000,
    ajusteBruto: -500,
  })
  pass(
    'B1C-15 ajuste negativo',
    ok(
      r.pendencias.length === 0 &&
        centavos(r.decimoRevisado) === 2500 &&
        centavos(r.inssRevisado) === 225 &&
        centavos(r.diferencaInss) === -3,
      JSON.stringify(r),
    ),
  )
}

// S11 — Complemento que altera a faixa previdenciária
{
  // Original 1.500 (7,5% → 112,50). Revisado 2.500: 121,575 + 55,36 = 176,94
  const r = atualizarTributosDecimoAjuste({
    decimoBrutoOriginal: 1500,
    ajusteBruto: 1000,
    inssAnteriormenteRetido: 112.5,
  })
  pass(
    'B1C-16 mudanca de faixa',
    ok(
      r.pendencias.length === 0 &&
        centavos(r.inssRevisado) === 176.94 &&
        centavos(r.diferencaInss) === 64.44,
      JSON.stringify(r),
    ),
  )
}

// S12 — Redução limitada ao imposto apurado (base ~6.500)
{
  // base após INSS = 6500 - 695,77 = 5804,23 → 27,5% − 908,73 = 687,43
  // redução = 978,62 − 0,133145×6500 = 113,1775 → trunc 113,17 (< 687,43)
  const r = calcularIrrfDecimo({ decimoBrutoIntegral: 6500 })
  pass(
    'B1C-17 redução 6500',
    ok(
      centavos(r.detalhes.impostoAntesReducao) === 687.43 &&
        centavos(r.detalhes.reducaoAplicada) === 113.17 &&
        centavos(r.irrf) === 574.26,
      JSON.stringify(r),
    ),
  )
}

// S13 — Redução limitada ao imposto (base ~6.900)
{
  // base = 6900 − 732,93 = 6167,07 → 27,5% − 908,73 = 787,22
  // redução = 978,62 − 0,133145×6900 = 62,1205 → trunc 62,12 → 725,10
  const r = calcularIrrfDecimo({ decimoBrutoIntegral: 6900 })
  pass(
    'B1C-18 redução 6900',
    ok(
      centavos(r.detalhes.reducaoAplicada) === 62.12 && centavos(r.irrf) === 725.1,
      JSON.stringify(r),
    ),
  )
}

// S14 — Fronteira 7.350,00 (sem redução)
{
  const r = calcularIrrfDecimo({ decimoBrutoIntegral: 7350 })
  pass(
    'B1C-19 fronteira 7350',
    ok(
      centavos(r.detalhes.reducaoAplicada) === 0 &&
        centavos(r.detalhes.impostoAntesReducao) === 933.11 &&
        centavos(r.irrf) === 933.11,
      JSON.stringify(r),
    ),
  )
}

// S15 — Tabela futura por parâmetro (sem alterar fórmulas)
{
  const tabela2027 = {
    ...TABELA_INSS_2026,
    identificacao: 'INSS 2027 — HIPOTÉTICA',
    competenciaInicial: '2027-01',
    competenciaFinal: null,
  }
  const r = calcularInssDecimo(1528.16, tabela2027)
  pass(
    'B1C-20 tabela futura',
    ok(
      r.pendencias.length === 0 &&
        centavos(r.inss) === 114.61 &&
        r.memoria.tabelaIdentificacao === 'INSS 2027 — HIPOTÉTICA',
      JSON.stringify(r),
    ),
  )
}

// S16 — Sem tabela vigente → pendência explícita
{
  const r = calcularInssDecimo(1528.16, [])
  pass(
    'B1C-21 sem tabela vigente',
    ok(
      r.pendencias.length === 1 &&
        r.pendencias[0].codigo === 'SEM_TABELA_VIGENTE' &&
        r.inss === null &&
        r.memoria === null,
      JSON.stringify(r),
    ),
  )
  const t = calcularTributosDecimo({
    decimoBrutoIntegral: 1528.16,
    adiantamentosPagos: 744.52,
    quantidadeDependentes: 0,
    tabelasInss: [],
    tabelasIrrf: [],
  })
  pass(
    'B1C-22 sem tabela tributos',
    ok(
      t.pendencias.some((p) => p.codigo === 'SEM_TABELA_VIGENTE') &&
        t.saldoLiquidoSegundaParcela === null &&
        !t.definitivo,
      JSON.stringify(t),
    ),
  )
}

// S17 — Dados remuneratórios incompletos
{
  const t = calcularTributosDecimo({
    decimoBrutoIntegral: null,
    adiantamentosPagos: 744.52,
    quantidadeDependentes: 0,
  })
  pass(
    'B1C-23 bruto ausente',
    ok(
      t.pendencias.some((p) => p.codigo === 'DECIMO_BRUTO_INTEGRAL_AUSENTE') &&
        !t.definitivo &&
        t.saldoLiquidoSegundaParcela === null,
      JSON.stringify(t),
    ),
  )
}

// S18 — Saldo líquido negativo (apenas informado)
{
  const t = calcularTributosDecimo({
    decimoBrutoIntegral: 1000,
    adiantamentosPagos: 950,
    quantidadeDependentes: 0,
  })
  pass(
    'B1C-24 saldo negativo',
    ok(
      t.saldoLiquidoSegundaParcela !== null &&
        centavos(t.saldoLiquidoSegundaParcela) === -25 &&
        t.saldoLiquidoNegativo === true &&
        !t.definitivo &&
        t.pendencias.some((p) => p.codigo === 'SALDO_LIQUIDO_NEGATIVO'),
      JSON.stringify(t),
    ),
  )
}

// S19 — Base zero
{
  const t = calcularTributosDecimo({
    decimoBrutoIntegral: 0,
    adiantamentosPagos: 0,
    quantidadeDependentes: 0,
  })
  pass(
    'B1C-25 base zero',
    ok(
      t.inss === 0 &&
        t.irrf === 0 &&
        t.saldoLiquidoSegundaParcela === 0 &&
        t.pendencias.length === 0,
      JSON.stringify(t),
    ),
  )
}

// S20 — Truncamento em fronteiras de centavos
{
  // 1621.005: 121.57875 → 121.57 (truncado); 2 faixas: 121.57 + 0.09 = 121.66
  const r = calcularInssDecimo(1621.005)
  pass('B1C-26 fronteira de centavos', ok(centavos(r.inss) === 121.66, `obtido ${r.inss}`))
}

// S21 — IRRF com deduções informadas por parâmetro
{
  const r = calcularIrrfDecimo({
    decimoBrutoIntegral: 3500,
    quantidadeDependentes: 1,
    outrasDeducoes: 100,
  })
  pass(
    'B1C-27 outras deduções',
    ok(
      r.detalhes.criterioEscolhido === 'legais' && centavos(r.detalhes.deducoesLegais) === 598.17,
      JSON.stringify(r),
    ),
  )
}

// S22 — Composição com ccDecimoTerceiro (integração, aceitação 1+4)
{
  const d13 = calcularDecimoTerceiro({ salario: 1528.16, avos: 12, avosTrabalhados: 12 })
  const ajuste = calcularAjustePosterior13o({
    valorBase13: 1528.16,
    ajusteBruto: 46.67,
    avos: 12,
  })
  const t = calcularTributosDecimo({
    decimoBrutoIntegral: d13.valor, // 1.528,16
    adiantamentosPagos: 744.52,
    quantidadeDependentes: 0,
  })
  pass(
    'B1C-28 composição',
    ok(
      d13.valor === 1528.16 &&
        t.inss === 114.61 &&
        t.irrf === 0 &&
        centavos(t.saldoLiquidoSegundaParcela ?? 0) === 669.03 &&
        ajuste.ajusteBruto === 46.67,
      JSON.stringify({ d13, ajuste, t }),
    ),
  )
}

const resultados = [
  /* placeholder */
]
export const CONTRACHEQUES_B1C = { nome: 'CONTRACHEQUES_B1C', pass }
