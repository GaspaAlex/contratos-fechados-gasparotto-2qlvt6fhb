/** F4A: projeção de leitura e preparação explícita de revisão de cadastro. Sem I/O. */
import {
  apurarDireitos,
  dataValida,
  type BaseHistorica,
  type RegimeFerias,
} from './ccFeriasDireitos'
import {
  validarEstadoFerias,
  validarTransicaoFerias,
  type EstadoFeriasV1,
} from './ccFeriasPersistencia'
import type { ParticipanteResolvido } from './ccParticipantes'

export interface IdentidadeFerias {
  vinculo_id: string
  origem: 'funcionario' | 'colaborador'
  pessoa_id: string
}
export interface RevisaoFerias extends IdentidadeFerias {
  id: string
  numero: number
  anterior: string
  operacao: string
  referencia: string
  motivo: string
  dados: string
}
export function identidadeFerias(p: ParticipanteResolvido): IdentidadeFerias {
  const f = p.funcionarioId,
    c = p.colaboradorId
  if (
    Boolean(f) === Boolean(c) ||
    !/^[a-zA-Z0-9]{1,30}$/.test(p.vinculoId) ||
    !/^[a-zA-Z0-9]{1,30}$/.test(f || c || '')
  )
    throw new Error('Identidade de férias inválida')
  return {
    vinculo_id: p.vinculoId,
    origem: f ? 'funcionario' : 'colaborador',
    pessoa_id: (f || c)!,
  }
}
export function hojeFerias(agora = new Date()): string {
  // Mesmo calendário civil UTC-3 usado pelo hook atual.
  return new Date(agora.getTime() - 3 * 3600000).toISOString().slice(0, 10)
}
export function estadoInicialFerias(admissao: string, regime: RegimeFerias): EstadoFeriasV1 {
  return {
    versao: 1,
    admissao,
    regime,
    bases: {},
    historico: { gozos: [], abonos: [], recessos: [], ajustes: [] },
    reinicios: [],
  }
}
export function projetarFerias(
  i: IdentidadeFerias,
  admissao: string | null,
  revisao: RevisaoFerias | null,
  hoje: string,
) {
  if (!admissao || !dataValida(admissao) || admissao < '1900-01-01' || admissao > hoje)
    throw new Error('Informe uma admissão válida no cadastro funcional.')
  if (!revisao) {
    const vazio = estadoInicialFerias(admissao, 'clt')
    return { estado: null, ...apurarDireitos(admissao, hoje, {}, vazio.historico) }
  }
  if (
    revisao.vinculo_id !== i.vinculo_id ||
    revisao.origem !== i.origem ||
    revisao.pessoa_id !== i.pessoa_id ||
    !Number.isSafeInteger(revisao.numero) ||
    revisao.numero < 1 ||
    !/^[a-zA-Z0-9]{1,30}$/.test(revisao.id)
  )
    throw new Error('Revisão com identidade divergente')
  const estado = JSON.parse(revisao.dados) as EstadoFeriasV1
  return { estado, ...validarEstadoFerias(estado, hoje, admissao) }
}
/** Só configuração inicial e confirmação/correção de base anterior sem eventos no período.
 * Não permite mudança do regime já registrado nem cria gozo/pagamento. */
export function prepararRevisaoCadastroFerias(
  i: IdentidadeFerias,
  admissao: string,
  anterior: RevisaoFerias | null,
  hoje: string,
  motivo: string,
  operacao: string,
  acao:
    | { tipo: 'regime'; regime: RegimeFerias }
    | { tipo: 'base'; periodo: string; base: BaseHistorica },
) {
  const proj = projetarFerias(i, admissao, anterior, hoje)
  if (
    motivo !== motivo.trim() ||
    motivo.length < 5 ||
    motivo.length > 2000 ||
    !/^[a-zA-Z0-9-]{16,80}$/.test(operacao)
  )
    throw new Error('Justificativa ou operação inválida')
  let dados: EstadoFeriasV1
  if (acao.tipo === 'regime') {
    if (anterior) throw new Error('Regime já configurado; alteração exige revisão específica')
    dados = estadoInicialFerias(admissao, acao.regime)
  } else {
    if (!proj.estado) throw new Error('Configure o regime primeiro')
    if (!proj.periodos.some((p) => p.chave === acao.periodo && p.estado === 'adquirido'))
      throw new Error('Período ainda não adquirido')
    const h = proj.estado.historico
    if ([...h.gozos, ...h.abonos].some((e) => e.periodo === acao.periodo))
      throw new Error('Período com eventos; utilize o fluxo de correção de histórico')
    dados = { ...proj.estado, bases: { ...proj.estado.bases, [acao.periodo]: acao.base } }
  }
  validarEstadoFerias(dados, hoje, admissao)
  validarTransicaoFerias(proj.estado, dados)
  return {
    ...i,
    numero: (anterior?.numero ?? 0) + 1,
    anterior: anterior?.id ?? 'base',
    operacao,
    referencia: hoje,
    motivo,
    dados: JSON.stringify(dados),
  }
}

/** F4B: comandos explícitos do gestor; nunca alteram folha ou pagamentos. */
export type MovimentoFerias =
  | { tipo: 'gozo'; periodo: string; inicio: string; fim: string; historico: boolean }
  | { tipo: 'abono'; periodo: string; dias: number; efetivado: boolean }
  | { tipo: 'recesso'; inicio: string; fim: string; efetivado: boolean }
  | { tipo: 'ajuste'; periodo: string; dias: number; recessoId?: string }
  | {
      tipo: 'transicao'
      lista: 'gozos' | 'abonos' | 'recessos'
      id: string
      estado: 'efetivado' | 'cancelado'
    }
  | { tipo: 'cancelar_ajuste'; id: string }

export function prepararRevisaoMovimentoFerias(
  i: IdentidadeFerias,
  admissao: string,
  anterior: RevisaoFerias,
  hoje: string,
  motivo: string,
  operacao: string,
  acao: MovimentoFerias,
) {
  const proj = projetarFerias(i, admissao, anterior, hoje)
  if (!proj.estado || !anterior) throw new Error('Configure o regime primeiro')
  if (
    motivo !== motivo.trim() ||
    motivo.length < 5 ||
    motivo.length > 2000 ||
    !/^[a-zA-Z0-9-]{16,80}$/.test(operacao)
  )
    throw new Error('Justificativa ou operação inválida')
  const h = proj.estado.historico
  let novo = { ...h }
  const p = 'periodo' in acao ? proj.periodos.find((x) => x.chave === acao.periodo) : undefined
  if ('periodo' in acao && !p) throw new Error('Selecione o período de origem')
  if (acao.tipo === 'gozo') {
    if (!p || !proj.saldos[p.chave]) throw new Error('Confirme a base do período adquirido')
    if (!p.inicioConcessivo || acao.inicio < p.inicioConcessivo)
      throw new Error('Gozo anterior à aquisição')
    if (!acao.historico && acao.inicio < hoje)
      throw new Error('Use o registro de gozo histórico para datas passadas')
    novo.gozos = [
      ...h.gozos,
      {
        id: operacao,
        periodo: acao.periodo,
        inicio: acao.inicio,
        fim: acao.fim,
        modalidade: acao.historico ? 'historico' : 'individual',
        estado: acao.historico ? 'efetivado' : 'programado',
        justificativa: motivo,
      },
    ]
  } else if (acao.tipo === 'abono') {
    novo.abonos = [
      ...h.abonos,
      {
        id: operacao,
        periodo: acao.periodo,
        dias: acao.dias,
        estado: acao.efetivado ? 'efetivado' : 'programado',
      },
    ]
  } else if (acao.tipo === 'recesso') {
    if (!acao.efetivado && acao.inicio < hoje)
      throw new Error('Recesso já iniciado: registre após o encerramento ou confira as datas')
    novo.recessos = [
      ...h.recessos,
      {
        id: operacao,
        inicio: acao.inicio,
        fim: acao.fim,
        estado: acao.efetivado ? 'efetivado' : 'programado',
        observacao: motivo,
      },
    ]
  } else if (acao.tipo === 'ajuste') {
    novo.ajustes = [
      ...h.ajustes,
      {
        id: operacao,
        periodo: acao.periodo,
        dias: acao.dias,
        justificativa: motivo,
        ...(acao.recessoId ? { recessoId: acao.recessoId } : {}),
      },
    ]
  } else if (acao.tipo === 'cancelar_ajuste') {
    if (!h.ajustes.some((x) => x.id === acao.id && !x.cancelado))
      throw new Error('Ajuste ativo não localizado')
    novo.ajustes = h.ajustes.map((x) => (x.id === acao.id ? { ...x, cancelado: true } : x))
  } else if (acao.tipo === 'transicao') {
    const e = h[acao.lista].find((x) => x.id === acao.id)
    if (!e || e.estado === 'cancelado' || e.estado === acao.estado)
      throw new Error('Movimento ativo não localizado ou já atualizado')
    if (acao.lista === 'gozos')
      novo.gozos = h.gozos.map((x) => (x.id === acao.id ? { ...x, estado: acao.estado } : x))
    if (acao.lista === 'abonos')
      novo.abonos = h.abonos.map((x) => (x.id === acao.id ? { ...x, estado: acao.estado } : x))
    if (acao.lista === 'recessos')
      novo.recessos = h.recessos.map((x) => (x.id === acao.id ? { ...x, estado: acao.estado } : x))
  } else throw new Error('Movimento não reconhecido')
  const dados = { ...proj.estado, historico: novo }
  validarEstadoFerias(dados, hoje, admissao)
  validarTransicaoFerias(proj.estado, dados)
  return {
    ...i,
    numero: anterior.numero + 1,
    anterior: anterior.id,
    operacao,
    referencia: hoje,
    motivo,
    dados: JSON.stringify(dados),
  }
}
