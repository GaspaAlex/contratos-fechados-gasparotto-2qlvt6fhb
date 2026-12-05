/** F6B: declaração histórica de quitação sem datas individualizadas. Sem I/O.
 * A declaração é um fato documental IMUTÁVEL e NÃO FINANCEIRO: não cria gozo,
 * abono, recibo, data de pagamento nem altera saldo apurado. */
import { dataValida, type BaseHistorica } from './ccFeriasDireitos'
import type { EstadoFeriasV1 } from './ccFeriasPersistencia'

export const TIPOS_DECLARACAO = ['quitacao_total', 'quitacao_parcial'] as const
export type TipoDeclaracao = (typeof TIPOS_DECLARACAO)[number]
export const ESTADOS_DECLARACAO = ['ativa', 'revogada'] as const
export type EstadoDeclaracao = (typeof ESTADOS_DECLARACAO)[number]

export interface DeclaracaoFerias {
  id: string
  numero: number
  vinculo_id: string
  origem: string
  pessoa_id: string
  periodo: string
  tipo: TipoDeclaracao
  estado: EstadoDeclaracao
  justificativa: string
  revogada_por?: string
  dados: DeclaracaoDados
}

export interface DeclaracaoDados {
  tipo: TipoDeclaracao
  periodo: string
  justificativa: string
  revogada_por?: string
}

function exigir(ok: unknown, mensagem: string): asserts ok {
  if (!ok) throw new Error(mensagem)
}
function texto(v: unknown, max = 2000): asserts v is string {
  exigir(typeof v === 'string' && v.trim().length > 0 && v.length <= max, 'Texto inválido')
}
function idValido(v: unknown): asserts v is string {
  texto(v, 80)
  exigir(/^[a-zA-Z0-9_-]+$/.test(v), 'ID inválido')
}
function civil(v: unknown): asserts v is string {
  exigir(
    typeof v === 'string' && dataValida(v) && v >= '1900-01-01' && v <= '2999-12-31',
    'Data civil inválida',
  )
}
function inteiro(v: unknown, min: number, max: number): asserts v is number {
  exigir(
    typeof v === 'number' && Number.isSafeInteger(v) && v >= min && v <= max,
    'Inteiro inválido',
  )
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

/** A declaração só pode recair sobre um período com base confirmada na revisão vigente. */
export function baseDeclaravel(bases: EstadoFeriasV1['bases'], periodo: string): BaseHistorica {
  const b = bases[periodo]
  exigir(b && b.estado === 'confirmado', 'Período sem base confirmada na revisão vigente')
  return b
}

/** Monta o corpo do registro a partir da entrada validada. Operadores ?? / ?. preservados. */
export function prepararDeclaracaoFerias(
  entrada: unknown,
  numero: number,
  idExterno: string,
): DeclaracaoFerias {
  campos(entrada, ['vinculo_id', 'origem', 'pessoa_id', 'periodo', 'tipo', 'justificativa'])
  const e = entrada as Record<string, unknown>
  idValido(e.vinculo_id)
  texto(e.origem, 40)
  idValido(e.pessoa_id)
  civil(e.periodo)
  exigir(e.tipo === 'quitacao_total' || e.tipo === 'quitacao_parcial', 'Tipo inválido')
  texto(e.justificativa)
  inteiro(numero, 1, 999999)
  return {
    vinculo_id: e.vinculo_id,
    origem: e.origem,
    pessoa_id: e.pessoa_id,
    periodo: e.periodo,
    tipo: e.tipo as TipoDeclaracao,
    estado: 'ativa',
    justificativa: e.justificativa,
    dados: {
      tipo: e.tipo as TipoDeclaracao,
      periodo: e.periodo,
      justificativa: e.justificativa,
    },
    numero,
    id: idExterno,
  }
}

/** Revogação: nunca edita a declaração original; cria registro novo imutável. */
export function prepararRevogacaoDeclaracao(
  original: DeclaracaoFerias,
  justificativa: string,
  idExterno: string,
  numero: number,
) {
  exigir(original.estado === 'ativa', 'Declaração já revogada ou inválida')
  texto(justificativa)
  return prepararDeclaracaoFerias(
    {
      vinculo_id: original.vinculo_id,
      origem: original.origem,
      pessoa_id: original.pessoa_id,
      periodo: original.periodo,
      tipo: original.tipo,
      justificativa,
    },
    numero,
    idExterno,
  )
}

/** A declaração é sem efeito sobre saldos: presença não confirma pagamento e
 * ausência não implica inadimplência. */
export function declaracaoAtiva(
  declaracoes: readonly DeclaracaoFerias[],
  periodo: string,
): DeclaracaoFerias | null {
  return declaracoes.find((d) => d.periodo === periodo && d.estado === 'ativa') ?? null
}

/** Estado consolidado por período: a presença de declaração ativa é apenas
 * evidência documental, nunca confirmação financeira. */
export function situacaoDeclaracao(
  declaracoes: readonly DeclaracaoFerias[],
  periodo: string,
): { declarada: boolean; id: string | null; revogada: boolean } {
  const d = declaracaoAtiva(declaracoes, periodo)
  const alguma = declaracoes.some((x) => x.periodo === periodo)
  return {
    declarada: !!d,
    id: d?.id ?? null,
    revogada: alguma && !d,
  }
}
