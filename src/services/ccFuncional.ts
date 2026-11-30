/**
 * SERVIÇO — CADASTRO FUNCIONAL (módulo Contracheques, Build C4-A)
 * ========================================================================
 * Único ponto de acesso aos campos do cadastro funcional de
 * cc_participantes (admissao / cargo / departamento, migration 0118).
 * Restrito às regras da própria collection (só o usuário autorizado do
 * módulo — o PocketBase devolve 403/404 para qualquer outro).
 *
 * Fora do escopo desta rodada (não implementado aqui): férias e 13º.
 */
import client from '@/lib/pocketbase/client'

/** Cadastro funcional de um vínculo de cc_participantes. */
export interface CadastroFuncional {
  id: string
  /** YYYY-MM-DD (date do PocketBase) ou null quando não informada. */
  admissao: string | null
  cargo: string
  departamento: string
}

/** Lista o cadastro funcional de todos os vínculos de cc_participantes. */
export async function listarCadastroFuncional(): Promise<CadastroFuncional[]> {
  const rows = await client
    .collection('cc_participantes')
    .getFullList({ sort: '-created', requestKey: null })
  return rows.map((r) => ({
    id: r.id,
    admissao: r.admissao ? String(r.admissao).slice(0, 10) : null,
    cargo: (r.cargo as string) || '',
    departamento: (r.departamento as string) || '',
  }))
}

/** Salva admissão/cargo/departamento de um vínculo EXISTENTE (update puro). */
export async function salvarCadastroFuncional(
  id: string,
  dados: { admissao: string | null; cargo: string; departamento: string },
): Promise<void> {
  await client.collection('cc_participantes').update(id, {
    admissao: dados.admissao || '',
    cargo: dados.cargo || '',
    departamento: dados.departamento || '',
  })
}
