/**
 * SERVIÇO — CADASTRO FUNCIONAL, FÉRIAS E 13º (módulo Contracheques)
 * ========================================================================
 * Único ponto de acesso ao banco para as collections novas
 * (cc_participantes.campos funcionais, cc_ferias, cc_13o_pagamentos).
 * Restrito às regras do módulo (só o usuário autorizado vê — o PocketBase
 * devolve 403/404 para qualquer outro).
 */
import { Collections } from '@/lib/pocketbase/types'
import client from '@/lib/pocketbase/client'

/** Cadastro funcional de um participante (campos de cc_participantes). */
export interface CadastroFuncional {
  id: string
  admissao: string | null // YYYY-MM-DD (date do PocketBase)
  cargo: string
  departamento: string
}

/** Lista o cadastro funcional de todos os vínculos de cc_participantes. */
export async function listarCadastroFuncional(): Promise<CadastroFuncional[]> {
  const rows = await client
    .collection(Collections.CcParticipantes)
    .getFullList({ sort: '-created', requestKey: null })
  return rows.map((r) => ({
    id: r.id,
    admissao: (r.admissao as string) || null,
    cargo: (r.cargo as string) || '',
    departamento: (r.departamento as string) || '',
  }))
}

/** Salva admissão/cargo/departamento de um vínculo existente. */
export async function salvarCadastroFuncional(
  id: string,
  dados: { admissao: string | null; cargo: string; departamento: string },
): Promise<void> {
  await client.collection(Collections.CcParticipantes).update(id, {
    admissao: dados.admissao || '',
    cargo: dados.cargo || '',
    departamento: dados.departamento || '',
  })
}

/** Férias usufruídas (cc_ferias), opcionalmente de um participante. */
export interface FeriasRow {
  id: string
  participante: string
  inicio: string
  fim: string
  observacao: string
}

export async function listarFerias(participanteId?: string): Promise<FeriasRow[]> {
  const filter = participanteId ? `participante="${participanteId}"` : undefined
  const rows = await client
    .collection(Collections.CcFerias)
    .getFullList({ filter, sort: '-inicio', requestKey: null })
  return rows.map((r) => ({
    id: r.id,
    participante: r.participante as string,
    inicio: String(r.inicio).slice(0, 10),
    fim: String(r.fim).slice(0, 10),
    observacao: (r.observacao as string) || '',
  }))
}

export async function criarFerias(dados: {
  participante: string
  inicio: string
  fim: string
  observacao?: string
}): Promise<FeriasRow> {
  const rec = await client.collection(Collections.CcFerias).create({
    participante: dados.participante,
    inicio: dados.inicio,
    fim: dados.fim,
    observacao: dados.observacao || '',
  })
  return {
    id: rec.id,
    participante: rec.participante as string,
    inicio: String(rec.inicio).slice(0, 10),
    fim: String(rec.fim).slice(0, 10),
    observacao: (rec.observacao as string) || '',
  }
}

export async function atualizarFerias(
  id: string,
  dados: { inicio: string; fim: string; observacao?: string },
): Promise<void> {
  await client.collection(Collections.CcFerias).update(id, {
    inicio: dados.inicio,
    fim: dados.fim,
    observacao: dados.observacao || '',
  })
}

export async function excluirFerias(id: string): Promise<void> {
  await client.collection(Collections.CcFerias).delete(id)
}

/** Parcelas do 13º pagas (cc_13o_pagamentos). */
export interface Pagamento13oRow {
  id: string
  participante: string
  ano: number
  parcela: 1 | 2
  pagaEm: string
}

export async function listarPagamentos13o(participanteId?: string): Promise<Pagamento13oRow[]> {
  const filter = participanteId ? `participante="${participanteId}"` : undefined
  const rows = await client
    .collection(Collections.Cc13oPagamentos)
    .getFullList({ filter, sort: '-ano,-parcela', requestKey: null })
  return rows.map((r) => ({
    id: r.id,
    participante: r.participante as string,
    ano: Number(r.ano),
    parcela: Number(r.parcela) as 1 | 2,
    pagaEm: String(r.paga_em).slice(0, 10),
  }))
}

export async function registrarPagamento13o(dados: {
  participante: string
  ano: number
  parcela: 1 | 2
  pagaEm: string
}): Promise<void> {
  await client.collection(Collections.Cc13oPagamentos).create({
    participante: dados.participante,
    ano: dados.ano,
    parcela: dados.parcela,
    paga_em: dados.pagaEm,
  })
}

export async function excluirPagamento13o(id: string): Promise<void> {
  await client.collection(Collections.Cc13oPagamentos).delete(id)
}
