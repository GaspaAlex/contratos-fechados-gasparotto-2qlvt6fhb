/** B3.2 — decisões puras da interface. Não grava, não calcula folha. */
import type {
  Composicao13o,
  ComposicaoSegundaComTributos13o,
} from '@/lib/ccDecimoTerceiroComposicao'
import type { AdiantamentoTributos13o, TabelaTributos13o } from '@/lib/ccTributosDecimo'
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
