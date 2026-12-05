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
    if ([...h.gozos, ...h.abonos, ...h.ajustes].some((e) => e.periodo === acao.periodo))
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
