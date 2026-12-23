/**
 * CONTRATO DOCUMENTADO — Período de Início do Atendimento (Contratos Fechados)
 *
 * Campo `datendimento` (DateField opcional) da coleção contratos_fechados:
 * cruzamento entre a data de fechamento (dcontrato) e o início do atendimento.
 *
 * Regras:
 * - Datas civis "YYYY-MM-DD", comparadas lexicograficamente (mesma regra do
 *   período de fechamento em ContractsTable).
 * - Limites INCLUSIVOS; pode ser informada apenas uma das datas (inicial ou
 *   final), usadas de forma independente ou simultânea.
 * - Registros SEM data de atendimento ficam FORA do resultado enquanto o
 *   período estiver ativo; com o período inativo, a base volta intacta.
 * - Contagem (formato do usuário): "X fechamentos, dos quais Y atendem ao
 *   período" + quantidade Z sem data de atendimento nesse recorte, sempre
 *   sobre a base já filtrada pelos demais critérios (SEM o período de
 *   atendimento).
 * - Formulário: o início do atendimento pode ser IGUAL à data do contrato,
 *   mas nunca posterior a ela; campo vazio é sempre válido (opcional).
 */
import { normalizeDateCivil } from './date-utils'

const CIVIL_RE = /^\d{4}-\d{2}-\d{2}$/

export interface PeriodoAtendimento {
  inicial: string
  final: string
}

/** Período ativo quando qualquer uma das datas está preenchida. */
export function isPeriodoAtendimentoAtivo(p: {
  inicial?: string | null
  final?: string | null
}): boolean {
  return Boolean(p.inicial || p.final)
}

/**
 * O registro (pelo campo datendimento) atende ao período?
 * - Sem data civil válida ⇒ false (fica fora do resultado com o filtro ativo).
 * - Limites inclusivos; limite vazio não restringe.
 */
export function atendimentoNoPeriodo(
  datendimento: string | null | undefined,
  p: { inicial?: string | null; final?: string | null },
): boolean {
  const civil = normalizeDateCivil(datendimento)
  if (!civil || !CIVIL_RE.test(civil)) return false
  if (p.inicial && civil < p.inicial) return false
  if (p.final && civil > p.final) return false
  return true
}

/**
 * Filtra a base pelo período de atendimento. Período inativo ⇒ devolve a
 * MESMA base (mesma referência, sem cópia). Ativo ⇒ somente os que atendem.
 */
export function filtrarPorAtendimento<T extends { datendimento?: string | null }>(
  base: T[],
  p: { inicial?: string | null; final?: string | null },
): T[] {
  if (!isPeriodoAtendimentoAtivo(p)) return base
  return base.filter((c) => atendimentoNoPeriodo(c.datendimento, p))
}

export interface ContagemAtendimento {
  /** Total de fechamentos na base (antes do filtro de atendimento). */
  total: number
  /** Quantos também atendem ao período de início do atendimento. */
  dentro: number
  /** Quantos, nesse recorte, não têm data de atendimento. */
  semData: number
}

/**
 * Contagem do recorte: total antes do filtro, dentro do período e sem data.
 * Período inativo ⇒ null (a contagem nem é exibida).
 */
export function contarAtendimento<T extends { datendimento?: string | null }>(
  base: T[],
  p: { inicial?: string | null; final?: string | null },
): ContagemAtendimento | null {
  if (!isPeriodoAtendimentoAtivo(p)) return null
  const dentro = base.filter((c) => atendimentoNoPeriodo(c.datendimento, p))
  const semData = base.filter((c) => !normalizeDateCivil(c.datendimento)).length
  return { total: base.length, dentro: dentro.length, semData }
}

/**
 * Validação do formulário: início do atendimento posterior à data do contrato
 * é recusado; datas iguais são aceitas; campo vazio/faltante é aceito.
 * Sempre compara datas civis (ignora hora/offset do PocketBase).
 */
export function validarDataAtendimento(
  datendimento?: string | null,
  dcontrato?: string | null,
): boolean {
  const at = normalizeDateCivil(datendimento)
  if (!at) return true
  const dc = normalizeDateCivil(dcontrato)
  if (!dc) return true
  return at <= dc
}
