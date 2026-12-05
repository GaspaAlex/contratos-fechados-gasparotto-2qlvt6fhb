/** Declaração de quitação dos dias históricos da base, sem datas/valores inventados.
 * Não é recibo, não cria gozo, não altera saldo nem compõe total financeiro. */
import { projetarFerias, type IdentidadeFerias, type RevisaoFerias } from './ccFeriasVisao'
export type SituacaoDeclaracao = 'quitado' | 'revogado'
export interface EntradaDeclaracao extends IdentidadeFerias {
  periodo: string
  revisao_id: string
  numero: number
  anterior: string
  operacao: string
  situacao: SituacaoDeclaracao
  direito: number
  gozo_anterior: number
  abono_anterior: number
  motivo: string
}
export interface DeclaracaoFerias extends EntradaDeclaracao {
  id: string
  created: string
}
function exigir(ok: unknown, msg: string): asserts ok {
  if (!ok) throw new Error(msg)
}
export function baseDeclaravel(
  i: IdentidadeFerias,
  admissao: string,
  r: RevisaoFerias,
  hoje: string,
  periodo: string,
) {
  const v = projetarFerias(i, admissao, r, hoje)
  const b = v.estado?.bases[periodo]
  exigir(
    v.periodos.some((p) => p.chave === periodo && p.estado === 'adquirido') &&
      b?.estado === 'confirmado' &&
      b.gozoAnterior + b.abonoAnterior > 0,
    'Confirme os dias históricos do período primeiro.',
  )
  if (!b || b.estado !== 'confirmado') throw new Error('Base indisponível')
  return { direito: b.direito, gozo_anterior: b.gozoAnterior, abono_anterior: b.abonoAnterior }
}
export function lerDeclaracoes(
  i: IdentidadeFerias,
  periodo: string,
  linhas: readonly DeclaracaoFerias[],
) {
  exigir(linhas.length <= 1000, 'Histórico extenso')
  const ids = new Set<string>(),
    ops = new Set<string>()
  let anterior = 'base',
    situacao: SituacaoDeclaracao = 'revogado',
    numero = 0
  for (const d of linhas) {
    exigir(
      d.vinculo_id === i.vinculo_id &&
        d.origem === i.origem &&
        d.pessoa_id === i.pessoa_id &&
        d.periodo === periodo &&
        d.numero === ++numero &&
        d.anterior === anterior &&
        !!d.id &&
        !ids.has(d.id) &&
        !!d.operacao &&
        !ops.has(d.operacao),
      'Trilha histórica divergente',
    )
    exigir(
      (d.situacao === 'quitado' || d.situacao === 'revogado') && d.situacao !== situacao,
      'Transição histórica inválida',
    )
    exigir(
      [d.direito, d.gozo_anterior, d.abono_anterior].every(Number.isSafeInteger) &&
        d.direito >= 0 &&
        d.direito <= 30 &&
        d.gozo_anterior >= 0 &&
        d.abono_anterior >= 0 &&
        d.abono_anterior <= 10 &&
        d.gozo_anterior + d.abono_anterior > 0 &&
        d.gozo_anterior + d.abono_anterior <= d.direito,
      'Dias históricos inválidos',
    )
    exigir(
      typeof d.motivo === 'string' && d.motivo.trim().length >= 5 && d.motivo.length <= 2000,
      'Justificativa inválida',
    )
    ids.add(d.id)
    ops.add(d.operacao)
    anterior = d.id
    situacao = d.situacao
  }
  return linhas[linhas.length - 1] ?? null
}
export function prepararDeclaracao(
  i: IdentidadeFerias,
  admissao: string,
  r: RevisaoFerias,
  hoje: string,
  periodo: string,
  linhas: readonly DeclaracaoFerias[],
  situacao: SituacaoDeclaracao,
  motivo: string,
  operacao: string,
): EntradaDeclaracao {
  const base = baseDeclaravel(i, admissao, r, hoje, periodo)
  const ultima = lerDeclaracoes(i, periodo, linhas)
  exigir(
    (situacao === 'quitado' || situacao === 'revogado') &&
      situacao !== (ultima?.situacao ?? 'revogado'),
    'Situação já registrada',
  )
  exigir(
    motivo === motivo.trim() && motivo.length >= 5 && motivo.length <= 2000,
    'Informe a justificativa',
  )
  exigir(
    /^[a-zA-Z0-9_-]{16,80}$/.test(operacao) &&
      !linhas.some((d) => d.operacao === operacao) &&
      linhas.length < 1000,
    'Operação inválida',
  )
  return {
    ...i,
    ...base,
    periodo,
    revisao_id: r.id,
    numero: linhas.length + 1,
    anterior: ultima?.id ?? 'base',
    operacao,
    situacao,
    motivo,
  }
}
