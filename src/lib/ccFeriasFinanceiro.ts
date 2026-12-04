/** F2: motor puro de remuneração de férias. Valores em centavos inteiros.
 * Não escreve no banco, não confirma pagamentos, nem altera o mensal/13º.
 * Usa apenas a aritmética progressiva e validação de tabelas já existentes.
 * A provisão do recibo é estimativa; a apuração por competência é independente.
 */
import {
  dataValida,
  diasCorridos,
  distribuirCompetencias,
  limiteAbono,
  type Intervalo,
} from './ccFeriasDireitos'
import {
  calcularInssDecimoTerceiro as inssProgressivo,
  calcularIrrfDecimoTerceiro as irrfProgressivo,
  type TabelaTributos13o,
} from './ccTributosDecimo'
import { validarTabelaTributos13o } from './ccTabelasTributos13o'
function exigir(ok: unknown, msg: string): asserts ok {
  if (!ok) throw new Error(msg)
}
function cent(v: number, nome: string): number {
  exigir(Number.isSafeInteger(v) && v >= 0, `${nome}: informe centavos inteiros não negativos`)
  return v
}
function inteiro(v: number, min: number, max: number, nome: string): number {
  exigir(Number.isSafeInteger(v) && v >= min && v <= max, `${nome} inválido`)
  return v
}
function texto(v: string, nome: string) {
  exigir(typeof v === 'string' && v.trim().length > 0, `${nome} obrigatório`)
}
function data(s: string) {
  exigir(dataValida(s), `Data inválida: ${s}`)
}
function comp(s: string) {
  exigir(
    /^\d{4}-(0[1-9]|1[0-2])$/.test(s) && s.slice(0, 4) !== '0000',
    `Competência inválida: ${s}`,
  )
}
function arred(n: bigint, d: bigint): number {
  exigir(n >= 0n && d > 0n, 'Fração inválida')
  return cent(Number((2n * n + d) / (2n * d)), 'Resultado')
}
function soma(v: readonly number[]): number {
  return cent(
    v.reduce((a, b) => a + cent(b, 'Parcela'), 0),
    'Soma',
  )
}
function proporcional(v: number, dias: number, divisor: number) {
  return arred(BigInt(v) * BigInt(dias), BigInt(divisor))
}
function mesAnterior(s: string) {
  comp(s)
  const y = Number(s.slice(0, 4)),
    m = Number(s.slice(5))
  exigir(y > 1 || m > 1, 'Competência fora do intervalo')
  return m === 1
    ? `${String(y - 1).padStart(4, '0')}-12`
    : `${s.slice(0, 4)}-${String(m - 1).padStart(2, '0')}`
}
export function janelaMedias(admissao: string, concessao: string): string[] {
  data(admissao)
  data(concessao)
  exigir(admissao <= concessao, 'Concessão anterior à admissão')
  const out: string[] = []
  let m = concessao.slice(0, 7)
  for (let i = 0; i < 12; i++) {
    m = mesAnterior(m)
    if (m < admissao.slice(0, 7)) break
    out.unshift(m)
  }
  return out
}
export interface VigenciaFerias {
  id: string
  inicio: string
  fim?: string | null
  valorCentavos: number
}
export function salarioNaData(
  vigencias: readonly VigenciaFerias[],
  referencia: string,
): VigenciaFerias | null {
  data(referencia)
  const ids = new Set<string>()
  for (const v of vigencias) {
    texto(v.id, 'ID salarial')
    exigir(!ids.has(v.id), 'Vigência duplicada')
    ids.add(v.id)
    data(v.inicio)
    if (v.fim) {
      data(v.fim)
      exigir(v.fim >= v.inicio, 'Vigência invertida')
    }
    exigir(cent(v.valorCentavos, 'Salário') > 0, 'Salário deve ser positivo')
  }
  const sel = vigencias.filter((v) => v.inicio <= referencia && (!v.fim || v.fim >= referencia))
  exigir(sel.length <= 1, 'Vigências salariais sobrepostas na data')
  return sel[0] ? { ...sel[0] } : null
}
export type HistoricoVariavel =
  | {
      competencia: string
      origem: 'folha' | 'manual'
      comissaoCentavos: number
      dsrCentavos: number
      outrasCentavos?: number
      referencia: string
    }
  | { competencia: string; origem: 'zero_confirmado'; referencia: string }
export interface MediaEntrada {
  admissao: string
  concessao: string
  historico: readonly HistoricoVariavel[]
  semVariaveisConfirmado?: string
  divisorAlternativo?: { valor: number; justificativa: string }
}
export function apurarMedias(e: MediaEntrada) {
  const janela = janelaMedias(e.admissao, e.concessao),
    map = new Map<string, HistoricoVariavel>()
  for (const h of e.historico) {
    comp(h.competencia)
    exigir(!map.has(h.competencia), 'Competência duplicada')
    texto(h.referencia, 'Origem do histórico')
    exigir(['folha', 'manual', 'zero_confirmado'].includes(h.origem), 'Origem inválida')
    if (h.origem !== 'zero_confirmado') {
      cent(h.comissaoCentavos, 'Comissão')
      cent(h.dsrCentavos, 'DSR')
      cent(h.outrasCentavos ?? 0, 'Outras variáveis')
    }
    map.set(h.competencia, h)
  }
  if (e.semVariaveisConfirmado !== undefined) {
    texto(e.semVariaveisConfirmado, 'Confirmação sem variáveis')
    exigir(
      !janela.some((m) => {
        const h = map.get(m)
        return (
          h &&
          h.origem !== 'zero_confirmado' &&
          soma([h.comissaoCentavos, h.dsrCentavos, h.outrasCentavos ?? 0]) > 0
        )
      }),
      'Histórico contradiz ausência de variáveis',
    )
  }
  const linhas = janela.map((competencia) => {
    const h = map.get(competencia)
    return h
      ? { ...h }
      : e.semVariaveisConfirmado !== undefined
        ? { competencia, origem: 'zero_confirmado' as const, referencia: e.semVariaveisConfirmado }
        : { competencia, origem: 'ausente' as const }
  })
  const pendencias = linhas
    .filter((h) => h.origem === 'ausente')
    .map((h) => `Histórico ausente: ${h.competencia}`)
  if (!janela.length && e.semVariaveisConfirmado === undefined)
    pendencias.push(
      'Sem competências anteriores: confirme a ausência de variáveis ou apure o caso especial',
    )
  const divisor = e.divisorAlternativo
    ? inteiro(e.divisorAlternativo.valor, 1, 12, 'Divisor alternativo')
    : janela.length || 1
  if (e.divisorAlternativo) texto(e.divisorAlternativo.justificativa, 'Justificativa do divisor')
  const valores = linhas.filter(
    (h): h is Extract<HistoricoVariavel, { origem: 'folha' | 'manual' }> =>
      h.origem === 'folha' || h.origem === 'manual',
  )
  const totais = {
    comissao: soma(valores.map((h) => h.comissaoCentavos)),
    dsr: soma(valores.map((h) => h.dsrCentavos)),
    outras: soma(valores.map((h) => h.outrasCentavos ?? 0)),
  }
  return {
    janela,
    linhas,
    divisor,
    divisorAlternativo: e.divisorAlternativo ? { ...e.divisorAlternativo } : null,
    totais,
    medias: Object.fromEntries(
      Object.entries(totais).map(([k, v]) => [k, proporcional(v, 1, divisor)]),
    ) as typeof totais,
    pendencias,
  }
}
export interface EntradaFeriasFinanceiro {
  admissao: string
  concessao: string
  gozo: Intervalo
  pagamentoPrevisto: string
  vigencias: readonly VigenciaFerias[]
  historico: readonly HistoricoVariavel[]
  semVariaveisConfirmado?: string
  divisorAlternativo?: MediaEntrada['divisorAlternativo']
  direitoDias: number
  saldoDisponivelDias: number
  abonoDias?: number
  abonoJaUtilizadoDias?: number
  outrosFixosCentavos?: number
  tabelas: readonly TabelaTributos13o[]
  dependentes?: number
  outrasDeducoesIrrfCentavos?: number
  outrasBasesMensais?: readonly {
    competencia: string
    valorCentavos: number
    origem: 'estimada' | 'confirmada'
  }[]
}
function tabelasValidas(ts: readonly TabelaTributos13o[]) {
  const arr = [...ts]
  for (const t of arr) {
    const v = validarTabelaTributos13o(t)
    // Cast apenas tipográfico: com strict:false o tsc não estreita a união via `asserts ok`.
    exigir(v.ok, `Tabela inválida: ${v.ok ? '' : (v as { erros: string[] }).erros.join('; ')}`)
  }
  for (let i = 0; i < arr.length; i++)
    for (let j = i + 1; j < arr.length; j++)
      exigir(
        arr[i].competenciaFim < arr[j].competenciaInicio ||
          arr[j].competenciaFim < arr[i].competenciaInicio,
        'Tabelas com vigências sobrepostas',
      )
  return arr
}
function tabelaNaComp(ts: readonly TabelaTributos13o[], m: string) {
  return ts.find((t) => t.competenciaInicio <= m && m <= t.competenciaFim) ?? null
}
/** Rateio cumulativo: a soma dos centavos por competência é exatamente o valor do recibo. */
function rateio(v: number, dias: readonly number[]) {
  const total = soma(dias)
  let acumulado = 0,
    anterior = 0
  return dias.map((d) => {
    acumulado += d
    const atual = proporcional(v, acumulado, total),
      parcela = atual - anterior
    anterior = atual
    return parcela
  })
}
export function calcularFeriasFinanceiro(e: EntradaFeriasFinanceiro) {
  data(e.admissao)
  data(e.concessao)
  data(e.pagamentoPrevisto)
  exigir(
    e.admissao <= e.concessao && e.concessao <= e.gozo.inicio && e.pagamentoPrevisto >= e.admissao,
    'Datas incompatíveis',
  )
  const dias = inteiro(diasCorridos(e.gozo.inicio, e.gozo.fim), 1, 30, 'Dias de gozo'),
    direito = inteiro(e.direitoDias, 1, 30, 'Direito'),
    saldo = inteiro(e.saldoDisponivelDias, 0, direito, 'Saldo'),
    abono = inteiro(e.abonoDias ?? 0, 0, 10, 'Abono'),
    anterior = inteiro(e.abonoJaUtilizadoDias ?? 0, 0, 10, 'Abono anterior')
  exigir(dias + abono <= saldo, 'Gozo e abono excedem o saldo legal')
  exigir(abono + anterior <= limiteAbono(direito), 'Abono excede limite')
  const ts = tabelasValidas(e.tabelas),
    salario = salarioNaData(e.vigencias, e.concessao),
    medias = apurarMedias(e),
    pendencias = [...medias.pendencias],
    avisos: string[] = []
  const outros = cent(e.outrosFixosCentavos ?? 0, 'Outros fixos'),
    dep = inteiro(e.dependentes ?? 0, 0, 100, 'Dependentes'),
    ded = cent(e.outrasDeducoesIrrfCentavos ?? 0, 'Deduções')
  if (!salario) pendencias.push('Salário vigente não localizado')
  // Não arredondar a média antes de calcular a rubrica proporcional.
  const rubricas = (d: number) => ({
    salario: proporcional(salario?.valorCentavos ?? 0, d, 30),
    comissoes: arred(BigInt(medias.totais.comissao) * BigInt(d), BigInt(30 * medias.divisor)),
    dsr: arred(BigInt(medias.totais.dsr) * BigInt(d), BigInt(30 * medias.divisor)),
    outrasVariaveis: arred(BigInt(medias.totais.outras) * BigInt(d), BigInt(30 * medias.divisor)),
    outrosFixos: proporcional(outros, d, 30),
  })
  const gozo = rubricas(dias),
    vAbono = rubricas(abono),
    valorGozo = soma(Object.values(gozo)),
    valorAbono = soma(Object.values(vAbono)),
    tercoTotal = proporcional(soma([valorGozo, valorAbono]), 1, 3),
    tercoGozo = proporcional(valorGozo, 1, 3),
    tercoAbono = tercoTotal - tercoGozo
  const bruto = soma([valorGozo, valorAbono, tercoGozo, tercoAbono]),
    baseInss = soma([valorGozo, tercoGozo]),
    baseIrrf = soma([baseInss, tercoAbono])
  const tabelaPagamento = tabelaNaComp(ts, e.pagamentoPrevisto.slice(0, 7))
  if (!tabelaPagamento) pendencias.push('Tabela tributária do pagamento indisponível')
  // Método provisório do recibo: base de férias gozadas integral, tabela do pagamento.
  // Não equivale ao INSS mensal devido; não reutilizar composição do 13º.
  const provisao = tabelaPagamento ? inssProgressivo(baseInss, tabelaPagamento) : null
  const irrf =
    tabelaPagamento && provisao
      ? irrfProgressivo(
          baseIrrf,
          provisao.totalInssCentavos,
          { dependentes: dep, outrasDeducoesCentavos: ded },
          tabelaPagamento,
        )
      : null
  const meses = distribuirCompetencias(e.gozo),
    pesos = meses.map((m) => m.dias),
    rv = rateio(valorGozo, pesos),
    rt = rateio(tercoGozo, pesos),
    rp = provisao ? rateio(provisao.totalInssCentavos, pesos) : null
  const outras = new Map<
    string,
    NonNullable<EntradaFeriasFinanceiro['outrasBasesMensais']>[number]
  >()
  for (const o of e.outrasBasesMensais ?? []) {
    comp(o.competencia)
    cent(o.valorCentavos, 'Outra base INSS')
    exigir(o.origem === 'estimada' || o.origem === 'confirmada', 'Origem da base inválida')
    exigir(!outras.has(o.competencia), 'Base mensal duplicada')
    outras.set(o.competencia, o)
  }
  const competencias = meses.map((m, i) => {
    const t = tabelaNaComp(ts, m.competencia),
      o = outras.get(m.competencia),
      base = soma([rv[i], rt[i]]),
      total = t && o ? inssProgressivo(soma([base, o.valorCentavos]), t).totalInssCentavos : null,
      sem = t && o ? inssProgressivo(o.valorCentavos, t).totalInssCentavos : null
    if (!t) avisos.push(`Tabela de INSS indisponível: ${m.competencia}`)
    if (!o || o.origem !== 'confirmada') avisos.push(`Base mensal não confirmada: ${m.competencia}`)
    return {
      ...m,
      valorGozoCentavos: rv[i],
      tercoCentavos: rt[i],
      baseInssFeriasCentavos: base,
      provisaoRateadaCentavos: rp?.[i] ?? null,
      outraBase: o ? { ...o } : null,
      tabela: t ? { id: t.id, versao: t.versao } : null,
      inssMensalTotalCentavos: total,
      inssIncrementalFeriasCentavos: total !== null && sem !== null ? total - sem : null,
      conciliacaoConfirmada: !!t && o?.origem === 'confirmada',
    }
  })
  const liquido =
    provisao && irrf ? bruto - provisao.totalInssCentavos - irrf.irrfFinalCentavos : null
  return {
    versao: 'ferias-f2.1',
    entrada: {
      admissao: e.admissao,
      concessao: e.concessao,
      gozo: { ...e.gozo },
      pagamentoPrevisto: e.pagamentoPrevisto,
      direitoDias: direito,
      saldoDisponivelDias: saldo,
      abonoJaUtilizadoDias: anterior,
      outrosFixosCentavos: outros,
      dependentes: dep,
      outrasDeducoesIrrfCentavos: ded,
    },
    dias,
    abonoDias: abono,
    salario,
    medias,
    gozo,
    abono: vAbono,
    valorGozoCentavos: valorGozo,
    valorAbonoCentavos: valorAbono,
    tercoGozoCentavos: tercoGozo,
    tercoAbonoCentavos: tercoAbono,
    brutoCentavos: bruto,
    baseInssCentavos: baseInss,
    baseIrrfCentavos: baseIrrf,
    tabelaPagamento: tabelaPagamento
      ? (JSON.parse(JSON.stringify(tabelaPagamento)) as TabelaTributos13o)
      : null,
    provisaoInss: provisao,
    irrf,
    liquidoEstimadoCentavos: liquido,
    competencias,
    pendencias,
    avisos,
    aptoConferencia: pendencias.length === 0,
    conciliacaoMensalCompleta:
      pendencias.length === 0 && competencias.every((c) => c.conciliacaoConfirmada),
  }
}
/** Só compara pagamento líquido confirmado; não recalcula retenção de pagamentos anteriores.
 * Antecipações com tributação própria precisam de revisão antes da quitação. */
export function saldoFinanceiroInformativo(
  liquidoCentavos: number,
  pagamentos: readonly { id: string; valorLiquidoCentavos: number; data: string }[],
) {
  cent(liquidoCentavos, 'Líquido')
  const ids = new Set<string>()
  for (const p of pagamentos) {
    texto(p.id, 'Pagamento')
    data(p.data)
    exigir(!ids.has(p.id), 'Pagamento duplicado')
    ids.add(p.id)
    cent(p.valorLiquidoCentavos, 'Pagamento')
  }
  const pago = soma(pagamentos.map((p) => p.valorLiquidoCentavos))
  return {
    liquidoCentavos,
    pagoCentavos: pago,
    saldoCentavos: liquidoCentavos - pago,
    apenasInformativo: true as const,
  }
}
