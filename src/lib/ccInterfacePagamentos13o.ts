/** B3.2 — decisões puras da interface. Não grava, não calcula folha. */
import type {
  Composicao13o,
  ComposicaoAjuste13o,
  ComposicaoSegundaComTributos13o,
} from '@/lib/ccDecimoTerceiroComposicao'
import type { AdiantamentoTributos13o, TabelaTributos13o } from '@/lib/ccTributosDecimo'
import type { Base13o } from '@/lib/ccDecimoTerceiroBase'
import type { HistoricoEventos13o } from '@/services/ccEventos13o'

export function dataEfetivaValida(
  data: string,
  hoje: string,
  ano: number,
  adiantamento = false,
): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data > hoje) return false
  const [a, m, d] = data.split('-').map(Number)
  return (
    a >= ano &&
    a <= 2999 &&
    (!adiantamento || a === ano) &&
    m >= 1 &&
    m <= 12 &&
    d >= 1 &&
    d <= new Date(Date.UTC(a, m, 0)).getUTCDate()
  )
}

/** Uma memória só pode acompanhar pagamento no mês que ela de fato simula. */
export function memoriaAdiantamento13o(
  p: Composicao13o | null | undefined,
  data: string,
): Composicao13o | null {
  if (
    !p ||
    p.naoDefinitivo ||
    !p.memoria ||
    p.totalPrimeiraParcelaCentavos == null ||
    p.pendencias.length ||
    data.slice(0, 7) !== `${p.ano}-${String(p.mesPagamento).padStart(2, '0')}`
  )
    return null
  return p
}

export type ModoAdiantamentos13o = 'registrados' | 'ausencia_confirmada' | 'simulacao'
export function modoAdiantamentos13o(
  h: HistoricoEventos13o | null,
  ausencia: boolean,
): ModoAdiantamentos13o {
  if (h?.adiantamentos.length) return 'registrados'
  if (h && ausencia) return 'ausencia_confirmada'
  return 'simulacao'
}
export function selecionarAdiantamentosInterface13o(
  modo: ModoAdiantamentos13o,
  registrados: AdiantamentoTributos13o[] | null,
  manual: number | null,
): AdiantamentoTributos13o[] | null {
  if (modo === 'registrados') return registrados
  if (modo === 'ausencia_confirmada') return []
  return manual === null ? null : [{ descricao: 'Adiantamento simulado', valor: manual }]
}

export function podeQuitar13o(
  h: HistoricoEventos13o | null,
  modo: ModoAdiantamentos13o,
  s: ComposicaoSegundaComTributos13o | null | undefined,
  tabela: TabelaTributos13o | null | undefined,
): boolean {
  if (
    !h ||
    h.quitacao ||
    h.ajuste ||
    modo === 'simulacao' ||
    !s?.matematicamenteCompleto ||
    s.remuneracao.naoDefinitivo ||
    !s.memoriaTributaria?.definitivo ||
    !tabela
  )
    return false
  if ((modo === 'registrados') !== h.adiantamentos.length > 0) return false
  if (
    s.memoriaTributaria.adiantamentos.length !== h.adiantamentos.length ||
    !s.memoriaTributaria.adiantamentos.every(
      (a, i) => a.valorCentavos === h.adiantamentos[i].valor_centavos,
    )
  )
    return false
  const saldo = s.saldoLiquidoSimuladoCentavos
  const ref = s.memoriaTributaria.tabelaAplicavel
  return (
    saldo !== null &&
    Number.isSafeInteger(saldo) &&
    saldo >= 0 &&
    s.totalAdiantamentosSimuladosCentavos === h.totalAdiantamentosCentavos &&
    !!ref &&
    ref.id === tabela.id &&
    ref.versao === tabela.versao &&
    ref.competenciaInicio === tabela.competenciaInicio &&
    ref.competenciaFim === tabela.competenciaFim &&
    s.remuneracao.ano === h.identidade.ano
  )
}

/** B3.3 — dezembro exige encerramento temporal e conferência explícita do mensal. */
export function dezembroConferido13o(base: Base13o): boolean {
  const registros = base.contracheques.filter(
    (c) => c.competencia_ano === base.ano && c.competencia_mes === 12,
  )
  return (
    base.dataReferenciaYmd >= `${base.ano}-12-31` &&
    registros.length === 1 &&
    (registros[0].status === 'fechado' || registros[0].status === 'pago')
  )
}
export function naturezaAjuste13o(
  valor: number,
): 'pagamento_confirmado' | 'sem_movimento' | 'compensacao_confirmada' {
  return valor > 0 ? 'pagamento_confirmado' : valor < 0 ? 'compensacao_confirmada' : 'sem_movimento'
}
export function podeRegistrarAjuste13o(
  h: HistoricoEventos13o | null,
  a: ComposicaoAjuste13o | null | undefined,
  base: Base13o,
): boolean {
  const q = h?.quitacao
  if (
    !h ||
    !q ||
    h.ajuste ||
    !a ||
    !dezembroConferido13o(base) ||
    h.identidade.ano !== base.ano ||
    h.identidade.vinculoId !== base.vinculoId ||
    h.identidade.funcionarioId !== base.funcionarioId ||
    a.ano !== base.ano ||
    a.dataReferenciaYmd !== base.dataReferenciaYmd ||
    !a.matematicamenteCompleto ||
    !a.memoriaRemuneratoria?.definitivo ||
    !a.memoriaRemuneratoria.dezembroInformado ||
    !a.memoriaTributaria?.definitivo ||
    a.pendencias.length ||
    a.pendenciasCompetencias.length ||
    a.erroCalculo ||
    a.erroTributos
  )
    return false
  const v = a.ajusteLiquidoSimuladoCentavos
  const t = a.memoriaTributaria.tabelaAplicavel
  const congelada = q.dados.tabela as TabelaTributos13o
  const m = q.dados.memoria as ComposicaoSegundaComTributos13o
  return (
    v !== null &&
    Number.isSafeInteger(v) &&
    Math.abs(v) <= 100000000000 &&
    !!t &&
    t.id === congelada.id &&
    t.versao === congelada.versao &&
    t.competenciaInicio === congelada.competenciaInicio &&
    t.competenciaFim === congelada.competenciaFim &&
    a.admissaoYmd === m.remuneracao.admissaoYmd &&
    a.brutoOriginalCentavos === m.brutoCentavos &&
    JSON.stringify(a.memoriaTributaria.semDescontoInss ?? null) ===
      JSON.stringify(m.memoriaTributaria?.semDescontoInss ?? null) &&
    a.memoriaTributaria.inssAnteriorCentavos === m.inssCentavos &&
    a.memoriaTributaria.irrfAnteriorCentavos === m.irrfCentavos
  )
}
