/** F3B v1: contrato do lançamento, independente do SDK. Entrada de cálculo é memória
 * declarada/conferida pelo gestor; não constitui prova da origem salarial ou de transferência. */
import { diasCorridos, sobrepostos } from './ccFeriasDireitos'
import { validarEstadoFerias, type EstadoFeriasV1 } from './ccFeriasPersistencia'
import {
  apurarTrilhaFinanceira,
  validarNovoEventoTrilhaFerias,
  type EventoTrilhaFerias,
} from './ccFeriasTrilhaFinanceira'
import type { TabelaTributos13o } from './ccTributosDecimo'
export type EventoFinanceiroV1 = EventoTrilhaFerias & { abonoId?: string }
export interface LinhaFinanceiraV1 {
  gozoId: string
  evento: EventoFinanceiroV1
}
function exigir(ok: unknown, msg: string): asserts ok {
  if (!ok) throw new Error(msg)
}
function canon(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']'
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    return (
      '{' +
      Object.keys(o)
        .sort()
        .map((k) => JSON.stringify(k) + ':' + canon(o[k]))
        .join(',') +
      '}'
    )
  }
  return JSON.stringify(v)
}
const camposPorTipo: Record<string, string[]> = {
  calculo: ['revisaoDireitosId', 'entrada', 'memoria', 'abonoId'],
  antecipacao: ['valorCentavos'],
  quitacao: ['calculoId', 'valorCentavos', 'conciliacaoAntecipacoes'],
  historico_quitado: ['valorCentavos', 'abonoId'],
  anulacao: ['alvo'],
}
export function validarLancamentoFinanceiroFerias(
  estado: EstadoFeriasV1,
  revisaoId: string,
  admissao: string,
  hoje: string,
  anteriores: readonly LinhaFinanceiraV1[],
  gozoId: string,
  novo: EventoFinanceiroV1,
  tabelasAtivas: readonly TabelaTributos13o[],
) {
  const ap = validarEstadoFerias(estado, hoje, admissao)
  exigir(anteriores.length < 2000, 'Histórico financeiro extenso; revisão técnica necessária')
  exigir(
    novo &&
      typeof novo === 'object' &&
      !Array.isArray(novo) &&
      Object.prototype.hasOwnProperty.call(camposPorTipo, novo.tipo),
    'Evento financeiro inválido',
  )
  exigir(
    Object.keys(novo).every((k) =>
      [
        'id',
        'numero',
        'anterior',
        'data',
        'motivo',
        'tipo',
        ...camposPorTipo[novo.tipo as string],
      ].includes(k),
    ),
    'Campos financeiros não permitidos',
  )
  exigir(!anteriores.some((x) => x.evento.id === novo.id), 'ID de evento já utilizado')
  const g = estado.historico.gozos.find((x) => x.id === gozoId)
  exigir(g, 'Concessão não localizada')
  const gozo = g as NonNullable<typeof g>
  const ctx = { admissao, revisaoDireitosId: revisaoId, gozo }
  const hs = anteriores.filter((x) => x.gozoId === gozoId).map((x) => x.evento)
  const atual = apurarTrilhaFinanceira(ctx, hs, hoje)
  const resultado = validarNovoEventoTrilhaFerias(ctx, hs, novo, hoje)
  if (novo.tipo === 'anulacao') return resultado
  // A correção de direitos preserva concessões canceladas. Não permitir repetir pagamento
  // sobre um novo ID com datas sobrepostas enquanto a trilha antiga não for corrigida.
  const outros = estado.historico.gozos.filter((x) => x.id !== gozoId)
  const ativosOutros: EventoFinanceiroV1[] = []
  for (const outro of outros) {
    const ev = anteriores.filter((x) => x.gozoId === outro.id).map((x) => x.evento)
    if (!ev.length) continue
    const r = apurarTrilhaFinanceira(
      { admissao, revisaoDireitosId: revisaoId, gozo: outro },
      ev,
      hoje,
    )
    const ativos = ev.filter((x) => r.ativos.includes(x.id))
    ativosOutros.push(...ativos)
    exigir(
      !(
        sobrepostos(gozo, outro) &&
        ativos.some((x) => ['antecipacao', 'quitacao', 'historico_quitado'].includes(x.tipo))
      ),
      'Concessão sobreposta com registro financeiro ativo',
    )
  }
  const vinculoAbono = (id: string | undefined) => {
    if (id === undefined) return null
    exigir(typeof id === 'string' && id.length <= 80, 'Vínculo de abono inválido')
    const a = estado.historico.abonos.find(
      (x) => x.id === id && x.periodo === gozo.periodo && x.estado !== 'cancelado',
    )
    exigir(a, 'Abono não localizado no período ou cancelado')
    exigir(!ativosOutros.some((x) => x.abonoId === id), 'Abono já vinculado a outra concessão')
    return a!
  }
  if (novo.tipo === 'calculo' || novo.tipo === 'historico_quitado') {
    const abono = vinculoAbono(novo.abonoId)
    const anterioresAtivos = hs.filter((x) => atual.ativos.includes(x.id))
    exigir(
      anterioresAtivos.every((x) => x.tipo !== 'calculo' || x.abonoId === novo.abonoId),
      'Vínculo de abono mudou; anule a memória anterior',
    )
    if (novo.tipo === 'calculo') {
      const saldo = ap.saldos[gozo.periodo]
      exigir(saldo, 'Direito não confirmado')
      const s = saldo!
      const diasAbono = abono?.dias ?? 0
      exigir((novo.entrada.abonoDias ?? 0) === diasAbono, 'Dias de abono divergentes')
      exigir(
        novo.entrada.direitoDias === s.direito &&
          novo.entrada.saldoDisponivelDias ===
            s.disponivelProgramar + diasCorridos(gozo.inicio, gozo.fim) + diasAbono,
        'Direito/saldo divergente do histórico confirmado',
      )
      exigir(
        (novo.entrada.abonoJaUtilizadoDias ?? 0) === s.abonados + s.reservadosAbono - diasAbono,
        'Abono anterior divergente',
      )
    }
  }
  if (novo.tipo === 'quitacao') {
    const calc = hs.find((x) => x.id === novo.calculoId)
    exigir(calc?.tipo === 'calculo', 'Memória não localizada')
    if (calc?.tipo === 'calculo') vinculoAbono(calc.abonoId)
  }
  // Revalida tabela vigente no lançamento de cálculo ou quitação, sem reinterpretar
  // eventos históricos quando o catálogo for atualizado.
  const c =
    novo.tipo === 'calculo'
      ? novo
      : novo.tipo === 'quitacao'
        ? hs.find((x) => x.id === novo.calculoId)
        : undefined
  if (c?.tipo === 'calculo') {
    const competencias = [
      c.entrada.pagamentoPrevisto.slice(0, 7),
      ...c.memoria.competencias.map((x) => x.competencia),
    ]
    for (const m of competencias) {
      const ativas = tabelasAtivas.filter((t) => t.competenciaInicio <= m && m <= t.competenciaFim)
      const usadas = c.entrada.tabelas.filter(
        (t) => t.competenciaInicio <= m && m <= t.competenciaFim,
      )
      exigir(
        ativas.length <= 1 && canon(ativas) === canon(usadas),
        'Tabela tributária ativa mudou ou diverge da memória',
      )
    }
  }
  return resultado
}
