/** F3A: revisão íntegra e não financeira por identidade. Sem I/O. */
import {
  apurarDireitos,
  dataValida,
  type BaseHistorica,
  type HistoricoFerias,
  type RegimeFerias,
  type ReinicioAquisitivo,
} from './ccFeriasDireitos'
export interface EstadoFeriasV1 {
  versao: 1
  admissao: string
  regime: RegimeFerias
  bases: Record<string, BaseHistorica>
  historico: HistoricoFerias
  reinicios: ReinicioAquisitivo[]
}
function exigir(ok: unknown, mensagem: string): asserts ok {
  if (!ok) throw new Error(mensagem)
}
function objeto(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}
function campos(
  v: unknown,
  obrig: string[],
  opcionais: string[] = [],
): asserts v is Record<string, unknown> {
  exigir(objeto(v), 'Objeto inválido')
  exigir(
    obrig.every((k) => Object.prototype.hasOwnProperty.call(v, k)) &&
      Object.keys(v).every((k) => obrig.includes(k) || opcionais.includes(k)),
    'Campos inválidos ou não permitidos',
  )
}
function txt(v: unknown, max = 2000): asserts v is string {
  exigir(typeof v === 'string' && v.trim().length > 0 && v.length <= max, 'Texto inválido')
}
function civil(v: unknown): asserts v is string {
  exigir(
    typeof v === 'string' && dataValida(v) && v >= '1900-01-01' && v <= '2999-12-31',
    'Data civil inválida',
  )
}
function int(v: unknown, min: number, max: number): asserts v is number {
  exigir(
    typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max,
    'Inteiro inválido',
  )
}
function lista(v: unknown): asserts v is unknown[] {
  exigir(Array.isArray(v) && v.length <= 1000, 'Lista inválida ou extensa')
}
function status(v: unknown) {
  exigir(v === 'programado' || v === 'efetivado' || v === 'cancelado', 'Estado inválido')
}
function id(v: unknown) {
  txt(v, 80)
  exigir(/^[a-zA-Z0-9_-]+$/.test(v), 'ID inválido')
}
function opcTexto(v: unknown) {
  if (v !== undefined) txt(v)
}
export function validarEstadoFerias(dados: unknown, hoje: string, admissaoCadastro: string) {
  civil(hoje)
  civil(admissaoCadastro)
  campos(dados, ['versao', 'admissao', 'regime', 'bases', 'historico', 'reinicios'])
  const dv = dados as Record<string, unknown> // cast tipográfico mínimo (F3A): asserts ok local não estreita sob strict:false
  exigir(dv.versao === 1, 'Versão de revisão inválida')
  civil(dv.admissao)
  exigir(dv.admissao === admissaoCadastro && dv.admissao <= hoje, 'Admissão divergente do cadastro')
  exigir(dv.regime === 'clt' || dv.regime === 'domestico', 'Regime inválido')
  exigir(objeto(dv.bases) && Object.keys(dv.bases).length <= 1000, 'Bases inválidas')
  for (const [chave, b0] of Object.entries(dv.bases)) {
    const b = b0 as Record<string, unknown> // cast tipográfico mínimo (F3A)
    civil(chave)
    exigir(objeto(b), 'Base inválida')
    if (b.estado === 'desconhecido') campos(b, ['estado'])
    else {
      campos(b, ['estado', 'direito', 'gozoAnterior', 'abonoAnterior', 'justificativa'])
      exigir(b.estado === 'confirmado', 'Estado da base inválido')
      int(b.direito, 0, 30)
      int(b.gozoAnterior, 0, 30)
      int(b.abonoAnterior, 0, 10)
      txt(b.justificativa)
      exigir(
        b.gozoAnterior + b.abonoAnterior <= b.direito && b.abonoAnterior <= b.direito / 3,
        'Base histórica excede direito',
      )
    }
  }
  lista(dv.reinicios)
  for (const r0 of dv.reinicios as unknown[]) {
    const r = r0 as Record<string, unknown>
    campos(r, ['data', 'justificativa', 'causa'])
    civil(r.data)
    txt(r.justificativa)
    exigir(
      r.causa === 'perda_confirmada' ||
        r.causa === 'coletivas_confirmadas' ||
        r.causa === 'correcao_confirmada',
      'Causa inválida',
    )
  }
  campos(dv.historico, ['gozos', 'abonos', 'recessos', 'ajustes'])
  const h = dv.historico as Record<string, unknown>
  const baseConfirmada = (chave: string) => {
    const b = (dv.bases as Record<string, unknown>)[chave]
    return objeto(b) && b.estado === 'confirmado'
  }
  for (const nomeLista of ['gozos', 'abonos', 'recessos', 'ajustes'] as const) lista(h[nomeLista])
  for (const g0 of h.gozos as unknown[]) {
    const g = g0 as Record<string, unknown>
    campos(g, ['id', 'periodo', 'inicio', 'fim', 'estado', 'modalidade'], ['justificativa'])
    id(g.id)
    civil(g.periodo)
    civil(g.inicio)
    civil(g.fim)
    status(g.estado)
    exigir(
      g.modalidade === 'individual' || g.modalidade === 'historico',
      'Coletivas ainda não habilitadas para lançamento',
    )
    opcTexto(g.justificativa)
    if (g.estado !== 'cancelado') exigir(baseConfirmada(g.periodo), 'Gozo exige base confirmada')
  }
  for (const a0 of h.abonos as unknown[]) {
    const a = a0 as Record<string, unknown>
    campos(a, ['id', 'periodo', 'dias', 'estado'])
    id(a.id)
    civil(a.periodo)
    int(a.dias, 1, 10)
    status(a.estado)
    if (a.estado !== 'cancelado') exigir(baseConfirmada(a.periodo), 'Abono exige base confirmada')
  }
  for (const r0 of h.recessos as unknown[]) {
    const r = r0 as Record<string, unknown>
    campos(r, ['id', 'inicio', 'fim', 'estado'], ['observacao'])
    id(r.id)
    civil(r.inicio)
    civil(r.fim)
    status(r.estado)
    opcTexto(r.observacao)
  }
  for (const a0 of h.ajustes as unknown[]) {
    const a = a0 as Record<string, unknown>
    campos(a, ['id', 'periodo', 'dias', 'justificativa'], ['recessoId', 'cancelado'])
    id(a.id)
    civil(a.periodo)
    int(a.dias, -30, 30)
    txt(a.justificativa)
    if (a.recessoId !== undefined) id(a.recessoId)
    if (a.cancelado !== undefined) exigir(typeof a.cancelado === 'boolean', 'Cancelamento inválido')
  }
  const d = dados as unknown as EstadoFeriasV1
  const resultado = apurarDireitos(d.admissao, hoje, d.bases, d.historico, d.reinicios)
  // Não permitir fatos ativos sem saldo apurável (proporcional/coletivas serão outro fluxo).
  for (const e of [...d.historico.gozos, ...d.historico.abonos])
    if (e.estado !== 'cancelado')
      exigir(resultado.saldos[e.periodo] !== null, 'Direito adquirido necessário')
  return resultado
}
function canon(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']'
  if (objeto(v))
    return (
      '{' +
      Object.keys(v)
        .sort()
        .map((k) => JSON.stringify(k) + ':' + canon(v[k]))
        .join(',') +
      '}'
    )
  return JSON.stringify(v)
}
/** Revisão pode corrigir bases/configuração, mas eventos não desaparecem nem mudam de conteúdo.
 * Cancelar com motivo da revisão e criar ID novo para correção. */
type EventoHistorico = unknown // cast tipográfico mínimo (F3A): strict:false não estreita via asserts ok
export function validarTransicaoFerias(anterior: EstadoFeriasV1 | null, novo: EstadoFeriasV1) {
  if (!anterior) return
  for (const tipo of ['gozos', 'abonos', 'recessos'] as const) {
    for (const velho of anterior.historico[tipo] as EventoHistorico[]) {
      const atual = novo.historico[tipo].find(
        (x) =>
          (x as EventoHistorico & { id: string }).id ===
          (velho as EventoHistorico & { id: string }).id,
      )
      exigir(atual, 'Evento anterior omitido: cancelar em vez de remover')
      const { estado: a, ...restoA } = velho as Record<string, unknown>,
        { estado: b, ...restoB } = atual as unknown as Record<string, unknown>
      exigir(canon(restoA) === canon(restoB), 'Conteúdo do evento imutável; cancele e recrie')
      exigir(
        a === b ||
          (a === 'programado' && (b === 'efetivado' || b === 'cancelado')) ||
          (a === 'efetivado' && b === 'cancelado'),
        'Transição de evento inválida',
      )
    }
  }
  for (const velho of anterior.historico.ajustes as EventoHistorico[]) {
    const atual = novo.historico.ajustes.find(
      (x) =>
        (x as EventoHistorico & { id: string }).id ===
        (velho as EventoHistorico & { id: string }).id,
    )
    exigir(atual, 'Ajuste anterior omitido')
    const { cancelado: a, ...restoA } = velho as Record<string, unknown>,
      { cancelado: b, ...restoB } = atual as unknown as Record<string, unknown>
    exigir(
      canon(restoA) === canon(restoB) && (!a || b === true),
      'Ajuste imutável; cancele e recrie',
    )
  }
  exigir(canon(anterior) !== canon(novo), 'Revisão sem alteração')
}
