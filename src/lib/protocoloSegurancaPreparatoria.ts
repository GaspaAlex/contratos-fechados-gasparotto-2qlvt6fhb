/**
 * SEC-P — SEGURANÇA PREPARATÓRIA (lib pura, sem acesso a banco)
 * =============================================================
 * Espelho EXECUTÁVEL das regras aplicadas pela migration 0133 e pelos hooks de
 * seguranca_preparatoria.js. Os cenários testam este CONTRATO documentado
 * (padrão do projeto: cenários importam a lib por caminho relativo e testam o
 * contrato — ajusta-se o cenário à lib, não a lib ao cenário).
 *
 * Regras modeladas:
 *   R1. protocolo.list/view/create/update/delete exigem
 *       @request.auth.id != '' (autenticação).
 *   R2. users.update: dono pode editar SOMENTE se o pedido NÃO enviar `perfil`;
 *       gestor pode enviar (incluindo alterar perfil de si mesmo). Outras
 *       autorizações (ex.: superusuário) não são modeladas aqui.
 *   R3. protocolo.create via cliente: caso_continuacoes é RECUSADO pela regra
 *       (@request.body.caso_continuacoes:isset) e, como segunda camada,
 *       descartado pelo hook; caso_origem, protocolo_anterior e
 *       tipo_continuidade continuam graváveis (fluxo "novo protocolo do mesmo
 *       caso").
 *   R4. protocolo.update via cliente: os 4 campos de continuidade são
 *       imutáveis — a regra PocketBase não diferencia PATCH de POST, então a
 *       proteção da EDIÇÃO é feita pelo hook server-side, que restaura o
 *       valor original de qualquer um dos 4 campos enviado (mesmo vazio).
 *   R5. Gravações internas do servidor NÃO passam pelos request hooks nem
 *       pelas regras: podem gravar os campos de continuidade (hook
 *       protocolo_novo_mesmo_caso.js mantém o comportamento).
 */

/** Regras ANTERIORES ao patch, registradas para recuperação manual (regra 1 do usuário). */
export const REGRAS_ANTERIORES = {
  protocolo: {
    list: '',
    view: '',
    create: '',
    update: '',
    delete: '',
  },
  users: {
    list: "id = @request.auth.id || @request.auth.perfil = 'gestor'",
    view: "id = @request.auth.id || @request.auth.perfil = 'gestor'",
    create: "@request.auth.id != '' && @request.auth.perfil = 'gestor'",
    update: 'id = @request.auth.id',
    delete: 'id = @request.auth.id',
  },
} as const

/** Campos de continuidade protegidos contra alteração por clientes da API. */
export const CAMPOS_CONTINUIDADE = [
  'caso_origem',
  'protocolo_anterior',
  'caso_continuacoes',
  'tipo_continuidade',
] as const

export type CampoContinuidade = (typeof CAMPOS_CONTINUIDADE)[number]

export type UsuarioApi = {
  /** true quando a requisição veio de cliente autenticado (auth != nil). */
  autenticado: boolean
  perfil?: 'gestor' | 'colaborador'
  /** id do usuário autenticado (ausente quando não autenticado). */
  id?: string
}

export type Operacao = 'list' | 'view' | 'create' | 'update' | 'delete'

/** R1 — autenticação exigida nas 5 operações de protocolo. */
export function protocoloAutorizado(operacao: Operacao, usuario: UsuarioApi): boolean {
  void operacao
  return !!usuario && usuario.autenticado
}

/** R2 — users.update: dono só sem enviar perfil; gestor pode tudo que podia. */
export function usersUpdateAutorizado(
  usuario: UsuarioApi,
  idAlvo: string,
  enviaPerfil: boolean,
): boolean {
  if (!usuario || !usuario.autenticado) return false
  if (usuario.perfil === 'gestor') return true
  if (usuario.id !== idAlvo) return false
  return !enviaPerfil
}

function enviado(payload: Record<string, unknown>, campo: string): boolean {
  return Object.prototype.hasOwnProperty.call(payload, campo)
}

/** R3 — create: descarta caso_continuacoes; demais campos de continuidade passam. */
export function sanitizarCreateProtocolo(payload: Record<string, unknown>): {
  payload: Record<string, unknown>
  descartados: string[]
} {
  const descartados: string[] = []
  const saida: Record<string, unknown> = { ...payload }
  if (enviado(saida, 'caso_continuacoes')) {
    saida.caso_continuacoes = []
    descartados.push('caso_continuacoes')
  }
  return { payload: saida, descartados }
}

/** R4 — update: qualquer envio dos 4 campos de continuidade é descartado. */
export function sanitizarUpdateProtocolo(payload: Record<string, unknown>): {
  payload: Record<string, unknown>
  descartados: string[]
} {
  const descartados: string[] = []
  const saida: Record<string, unknown> = { ...payload }
  for (const campo of CAMPOS_CONTINUIDADE) {
    if (enviado(saida, campo)) {
      delete saida[campo]
      descartados.push(campo)
    }
  }
  return { payload: saida, descartados }
}

/** R5 — gravação interna do servidor: nunca sanitizada. */
export function gravacaoInternaPermitida(): boolean {
  return true
}

/** Guard-rail: a regra de update do protocolo DEVE conter as exigências (presença, não igualdade). */
export function regraProtocoloConforma(regra: string, operacao: Operacao): boolean {
  if (!regra.includes("@request.auth.id != ''")) return false
  if (operacao === 'create' && !regra.includes('caso_continuacoes:isset')) return false
  return true
}

/** Guard-rail: a regra de update de users DEVE permitir dono sem perfil e gestor. */
export function regraUsersUpdateConforma(regra: string): boolean {
  return (
    regra.includes('id = @request.auth.id') &&
    regra.includes('@request.body.perfil:isset != true') &&
    regra.includes("@request.auth.perfil = 'gestor'")
  )
}

/** Strings exatas das regras efetivas gravadas pela migration 0133. */
export const REGRAS_NOVAS = {
  protocolo: {
    list: "@request.auth.id != ''",
    view: "@request.auth.id != ''",
    create: "@request.auth.id != '' && @request.body.caso_continuacoes:isset != true",
    update: "@request.auth.id != ''",
    delete: "@request.auth.id != ''",
  },
  users: {
    update:
      "@request.auth.id != '' && (id = @request.auth.id && @request.body.perfil:isset != true || @request.auth.perfil = 'gestor')",
  },
} as const
