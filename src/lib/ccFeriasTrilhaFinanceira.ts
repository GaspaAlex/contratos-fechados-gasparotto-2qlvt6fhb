/** F3B — contrato puro preliminar. Não grava, transfere ou quita no banco. */
import { dataValida, type GozoFerias } from './ccFeriasDireitos'
import { calcularFeriasFinanceiro, type EntradaFeriasFinanceiro } from './ccFeriasFinanceiro'
export type MemoriaFerias = ReturnType<typeof calcularFeriasFinanceiro>
export interface ContextoTrilhaFerias {
  admissao: string
  revisaoDireitosId: string
  gozo: GozoFerias
}
interface EventoBase {
  id: string
  numero: number
  anterior: string
  data: string
  motivo: string
}
export type EventoTrilhaFerias = EventoBase &
  (
    | {
        tipo: 'calculo'
        revisaoDireitosId: string
        entrada: EntradaFeriasFinanceiro
        memoria: MemoriaFerias
      }
    | { tipo: 'antecipacao'; valorCentavos: number }
    | {
        tipo: 'quitacao'
        calculoId: string
        valorCentavos: number
        conciliacaoAntecipacoes?: string
      }
    | { tipo: 'historico_quitado'; valorCentavos: number | null }
    | { tipo: 'anulacao'; alvo: string }
  )
function exigir(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg)
}
function texto(v: unknown, min = 1, max = 2000): v is string {
  return typeof v === 'string' && v === v.trim() && v.length >= min && v.length <= max
}
function idOk(v: unknown): v is string {
  return typeof v === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(v) && v !== 'base'
}
function civil(v: string) {
  return typeof v === 'string' && v >= '1900-01-01' && v <= '2999-12-31' && dataValida(v)
}
function dinheiro(v: unknown): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= 100000000000
}
function canon(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']'
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    return (
      '{' +
      Object.keys(o)
        .filter((k) => o[k] !== undefined)
        .sort()
        .map((k) => JSON.stringify(k) + ':' + canon(o[k]))
        .join(',') +
      '}'
    )
  }
  return JSON.stringify(v)
}
/** Congela os insumos e o resultado; o consumidor deve persistir ambos como JSON. */
export function prepararMemoriaFerias(entrada: EntradaFeriasFinanceiro) {
  const copia = JSON.parse(JSON.stringify(entrada)) as EntradaFeriasFinanceiro
  const memoria = calcularFeriasFinanceiro(copia)
  exigir(
    memoria.aptoConferencia &&
      memoria.liquidoEstimadoCentavos !== null &&
      dinheiro(memoria.liquidoEstimadoCentavos),
    'Cálculo incompleto',
  )
  return { entrada: copia, memoria }
}
/** Revalida uma memória com o motor atual. Não usar para reinterpretar documentos históricos
 * após troca de versão do motor; preservar a saída original e selecionar seu validador versionado. */
export function conferirMemoriaFerias(entrada: EntradaFeriasFinanceiro, memoria: MemoriaFerias) {
  const nova = prepararMemoriaFerias(entrada).memoria
  exigir(canon(nova) === canon(memoria), 'Memória divergente do cálculo')
  return nova
}
/** Valida uma trilha de UMA concessão. IDs e sequência global/identidade serão também
 * verificados na futura persistência. Não pressupõe que ausência de eventos significa não pagamento. */
export function apurarTrilhaFinanceira(
  ctx: ContextoTrilhaFerias,
  eventos: readonly EventoTrilhaFerias[],
  hoje: string,
) {
  exigir(
    civil(hoje) && civil(ctx.admissao) && ctx.admissao <= hoje && idOk(ctx.revisaoDireitosId),
    'Contexto inválido',
  )
  exigir(
    idOk(ctx.gozo.id) &&
      civil(ctx.gozo.inicio) &&
      civil(ctx.gozo.fim) &&
      ctx.gozo.inicio <= ctx.gozo.fim &&
      ctx.admissao <= ctx.gozo.inicio,
    'Gozo inválido',
  )
  exigir(eventos.length <= 1000, 'Trilha extensa')
  const ids = new Set<string>(),
    ativos: EventoTrilhaFerias[] = []
  let anterior = 'base',
    n = 0
  const totalPago = () =>
    ativos.reduce(
      (s, e) => s + (e.tipo === 'antecipacao' || e.tipo === 'quitacao' ? e.valorCentavos : 0),
      0,
    )
  const calculoAtual = () =>
    [...ativos]
      .reverse()
      .find((e): e is Extract<EventoTrilhaFerias, { tipo: 'calculo' }> => e.tipo === 'calculo')
  for (const e of eventos) {
    exigir(
      idOk(e.id) && !ids.has(e.id) && e.numero === ++n && e.anterior === anterior,
      'Sequência ou ID divergente',
    )
    ids.add(e.id)
    anterior = e.id
    exigir(
      civil(e.data) && e.data <= hoje && e.data >= ctx.admissao && texto(e.motivo, 5),
      'Data ou motivo inválido',
    )
    if (e.tipo === 'anulacao') {
      const alvo = ativos[ativos.length - 1]
      exigir(
        alvo && alvo.id === e.alvo && e.data >= alvo.data,
        'Anule primeiro os eventos dependentes, em ordem inversa',
      )
      ativos.pop()
      continue
    }
    exigir(
      !ativos.some((x) => x.tipo === 'historico_quitado'),
      'Histórico quitado: anule o registro antes de novo lançamento',
    )
    if (e.tipo === 'calculo') {
      exigir(
        idOk(e.revisaoDireitosId) &&
          e.entrada.admissao === ctx.admissao &&
          e.entrada.gozo.inicio === ctx.gozo.inicio &&
          e.entrada.gozo.fim === ctx.gozo.fim,
        'Cálculo não corresponde ao gozo',
      )
      conferirMemoriaFerias(e.entrada, e.memoria)
      const anteriorCalc = calculoAtual()
      exigir(
        !anteriorCalc ||
          anteriorCalc.revisaoDireitosId !== e.revisaoDireitosId ||
          canon(anteriorCalc.memoria) !== canon(e.memoria),
        'Cálculo idêntico',
      )
    } else if (e.tipo === 'antecipacao') {
      exigir(
        dinheiro(e.valorCentavos) &&
          e.valorCentavos > 0 &&
          !ativos.some((x) => x.tipo === 'quitacao'),
        'Antecipação inválida ou posterior à quitação',
      )
      exigir(
        !ativos.some(
          (x) =>
            x.tipo === 'antecipacao' && x.valorCentavos === e.valorCentavos && x.data === e.data,
        ),
        'Antecipação possivelmente duplicada',
      )
      exigir(dinheiro(totalPago() + e.valorCentavos), 'Total pago fora do limite')
    } else if (e.tipo === 'quitacao') {
      const c = calculoAtual()
      exigir(
        c && c.id === e.calculoId && c.entrada.pagamentoPrevisto === e.data && e.data >= c.data,
        'Cálculo ou data de pagamento divergente',
      )
      exigir(
        !ativos.some((x) => x.tipo === 'quitacao'),
        'Quitação já registrada; diferenças exigem apuração específica',
      )
      exigir(
        ativos.every(
          (x) => (x.tipo !== 'antecipacao' && x.tipo !== 'quitacao') || x.data <= e.data,
        ),
        'Pagamento anterior a evento financeiro existente',
      )
      const saldo = c.memoria.liquidoEstimadoCentavos! - totalPago()
      exigir(
        dinheiro(e.valorCentavos) && saldo >= 0 && e.valorCentavos === saldo,
        'Quitação deve corresponder ao saldo não negativo',
      )
      if (totalPago() > 0)
        exigir(
          texto(e.conciliacaoAntecipacoes, 5),
          'Conciliação financeira e tributária dos pagamentos anteriores obrigatória',
        )
    } else if (e.tipo === 'historico_quitado') {
      exigir(
        ativos.length === 0 && (e.valorCentavos === null || dinheiro(e.valorCentavos)),
        'Histórico quitado inválido ou trilha já existente',
      )
    } else throw new Error('Tipo de evento inválido')
    ativos.push(e)
  }
  const c = calculoAtual(),
    historico = ativos.find(
      (e): e is Extract<EventoTrilhaFerias, { tipo: 'historico_quitado' }> =>
        e.tipo === 'historico_quitado',
    )
  const pago = historico
    ? historico.valorCentavos
    : ativos.some((e) => e.tipo === 'antecipacao' || e.tipo === 'quitacao')
      ? totalPago()
      : null
  const saldo = !historico && c && pago !== null ? c.memoria.liquidoEstimadoCentavos! - pago : null
  return {
    calculo: c ?? null,
    pagoCentavos: pago,
    saldoCentavos: saldo,
    historicoQuitado: !!historico,
    ativos: ativos.map((e) => e.id),
    situacao: historico
      ? 'historico_quitado'
      : saldo === 0 && ativos.some((e) => e.tipo === 'quitacao')
        ? 'quitacao_registrada'
        : saldo !== null && saldo < 0
          ? 'excedente_a_conferir'
          : pago !== null
            ? 'pagamento_registrado'
            : c
              ? 'calculado_sem_pagamento_confirmado'
              : 'historico_desconhecido',
    gozoCancelado: ctx.gozo.estado === 'cancelado',
    somenteInformativo: true as const,
  }
}

/** Validação preliminar de nova operação (leitura histórica permanece disponível).
 * A futura camada de persistência deve buscar o contexto no servidor, não confiar no cliente. */
export function validarNovoEventoTrilhaFerias(
  ctx: ContextoTrilhaFerias,
  anteriores: readonly EventoTrilhaFerias[],
  novo: EventoTrilhaFerias,
  hoje: string,
) {
  exigir(
    ctx.gozo.estado !== 'cancelado' || novo.tipo === 'anulacao',
    'Gozo cancelado: somente anulação administrativa',
  )
  if (novo.tipo === 'calculo')
    exigir(novo.revisaoDireitosId === ctx.revisaoDireitosId, 'Revisão de direitos desatualizada')
  if (novo.tipo === 'quitacao') {
    const estado = apurarTrilhaFinanceira(ctx, anteriores, hoje)
    exigir(
      estado.calculo && estado.calculo.revisaoDireitosId === ctx.revisaoDireitosId,
      'Reconfira o cálculo com a revisão atual',
    )
  }
  return apurarTrilhaFinanceira(ctx, [...anteriores, novo], hoje)
}
