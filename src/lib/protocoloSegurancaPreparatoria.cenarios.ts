/**
 * CENÁRIOS SEC-P — contrato da lib protocoloSegurancaPreparatoria (31 cenários).
 * Import RELATIVO (padrão do projeto).
 */
import {
  CAMPOS_CONTINUIDADE,
  REGRAS_ANTERIORES,
  REGRAS_NOVAS,
  gravacaoInternaPermitida,
  protocoloAutorizado,
  regraProtocoloConforma,
  regraUsersUpdateConforma,
  sanitizarCreateProtocolo,
  sanitizarUpdateProtocolo,
  usersUpdateAutorizado,
  type UsuarioApi,
} from './protocoloSegurancaPreparatoria'

export type ResultadoCenario = { cenario: string; ok: boolean; detalhe: string }

const GESTOR: UsuarioApi = { autenticado: true, perfil: 'gestor', id: 'u-gestor' }
const COLAB: UsuarioApi = { autenticado: true, perfil: 'colaborador', id: 'u-colab' }
const OUTRO_COLAB: UsuarioApi = { autenticado: true, perfil: 'colaborador', id: 'u-outro' }
const ANON: UsuarioApi = { autenticado: false }

const OPERACOES = ['list', 'view', 'create', 'update', 'delete'] as const

export function runCenariosSegurancaPreparatoria(): ResultadoCenario[] {
  const r: ResultadoCenario[] = []
  const t = (cenario: string, ok: boolean, detalhe = '') => r.push({ cenario, ok, detalhe })

  // ---------- R1: autenticação nas 5 operações ----------
  for (const op of OPERACOES) {
    t(
      'SEC-P-' + (r.length + 1) + ' protocolo.' + op + ' sem autenticação é bloqueado',
      protocoloAutorizado(op, ANON) === false,
      'esperado bloqueio, obtido ' + (protocoloAutorizado(op, ANON) ? 'permitido' : 'bloqueado'),
    )
  }
  t(
    'SEC-P-6 protocolo.list com gestor autenticado é permitido',
    protocoloAutorizado('list', GESTOR) === true,
  )
  t(
    'SEC-P-7 protocolo.update com colaborador autenticado é permitido',
    protocoloAutorizado('update', COLAB) === true,
  )

  // ---------- R2: users.perfil ----------
  t(
    'SEC-P-8 colaborador NÃO altera o próprio perfil',
    usersUpdateAutorizado(COLAB, COLAB.id!, true) === false,
  )
  t(
    'SEC-P-9 gestor pode alterar perfil (próprio ou de terceiros)',
    usersUpdateAutorizado(GESTOR, COLAB.id!, true) === true,
  )
  t(
    'SEC-P-10 colaborador edita o próprio registro SEM enviar perfil',
    usersUpdateAutorizado(COLAB, COLAB.id!, false) === true,
  )
  t(
    'SEC-P-11 colaborador NÃO edita registro de outro usuário',
    usersUpdateAutorizado(COLAB, OUTRO_COLAB.id!, false) === false,
  )
  t(
    'SEC-P-12 usuário não autenticado não faz update de users',
    usersUpdateAutorizado(ANON, COLAB.id!, false) === false,
  )

  // ---------- R3: create de protocolo ----------
  const createComContinuacoes = sanitizarCreateProtocolo({
    nome: 'Cliente Teste',
    status: 'Aguardando',
    caso_origem: 'proto-raiz',
    protocolo_anterior: 'proto-anterior',
    tipo_continuidade: 'Novo ajuizamento',
    caso_continuacoes: ['proto-x'],
  })
  t(
    'SEC-P-13 create: caso_continuacoes enviado por cliente é descartado',
    createComContinuacoes.descartados.length === 1 &&
      createComContinuacoes.descartados[0] === 'caso_continuacoes' &&
      (createComContinuacoes.payload.caso_continuacoes as string[]).length === 0,
  )
  t(
    'SEC-P-14 create: caso_origem continua gravável (novo protocolo do mesmo caso)',
    createComContinuacoes.payload.caso_origem === 'proto-raiz',
  )
  t(
    'SEC-P-15 create: protocolo_anterior continua gravável',
    createComContinuacoes.payload.protocolo_anterior === 'proto-anterior',
  )
  t(
    'SEC-P-16 create: tipo_continuidade continua gravável',
    createComContinuacoes.payload.tipo_continuidade === 'Novo ajuizamento',
  )
  const createNormal = sanitizarCreateProtocolo({ nome: 'Cliente Normal', status: 'Aguardando' })
  t(
    'SEC-P-17 create: cadastro normal sem continuidade não é afetado',
    createNormal.descartados.length === 0 && createNormal.payload.nome === 'Cliente Normal',
  )

  // ---------- R4: update de protocolo ----------
  const updateTodos = sanitizarUpdateProtocolo({
    status: 'Procedente',
    caso_origem: 'proto-raiz',
    protocolo_anterior: 'proto-anterior',
    caso_continuacoes: ['proto-x'],
    tipo_continuidade: 'Novo ajuizamento',
  })
  t(
    'SEC-P-18 update: os 4 campos de continuidade são descartados',
    updateTodos.descartados.length === CAMPOS_CONTINUIDADE.length,
  )
  t(
    'SEC-P-19 update: edição normal de outros campos preservada',
    updateTodos.payload.status === 'Procedente' && !('caso_origem' in updateTodos.payload),
  )
  const updateSoContinuidade = sanitizarUpdateProtocolo({ tipo_continuidade: '' })
  t(
    'SEC-P-20 update: envio VAZIO de campo de continuidade também é descartado (imutável)',
    updateSoContinuidade.descartados.length === 1 &&
      !('tipo_continuidade' in updateSoContinuidade.payload),
  )
  const updateComissao = sanitizarUpdateProtocolo({ valor: 1500, observacoes: 'pgto' })
  t(
    'SEC-P-21 update: campos de comissão/observações não são tocados',
    updateComissao.descartados.length === 0 && updateComissao.payload.valor === 1500,
  )

  // ---------- R5: gravações internas do servidor ----------
  t(
    'SEC-P-22 gravação interna do servidor (hook) não é sanitizada',
    gravacaoInternaPermitida() === true,
  )

  // ---------- Guard-rails de regra (presença, string-compare assimétrico) ----------
  const regraProtoAuth = "@request.auth.id != ''"
  for (const op of OPERACOES) {
    t(
      'SEC-P-' + (23 + OPERACOES.indexOf(op)) + ' regra protocolo.' + op + ' exige autenticação',
      regraProtocoloConforma(
        op === 'create' ? REGRAS_NOVAS.protocolo.create : regraProtoAuth,
        op,
      ) === true,
    )
  }
  const regraCreate = "@request.auth.id != '' && @request.body.caso_continuacoes:isset != true"
  t(
    'SEC-P-28b regra protocolo.create blinda caso_continuacoes via :isset',
    regraProtocoloConforma(regraCreate, 'create') === true &&
      regraProtoAuth.includes('caso_continuacoes:isset') === false,
  )
  const regraUsers =
    "@request.auth.id != '' && (id = @request.auth.id && @request.body.perfil:isset != true || @request.auth.perfil = 'gestor')"
  t(
    'SEC-P-28 regra users.update conforme (dono sem perfil + gestor)',
    regraUsersUpdateConforma(regraUsers) === true,
  )
  t(
    'SEC-P-29 regra users.update ANTERIOR (sem proteção) não conforma',
    regraUsersUpdateConforma(REGRAS_ANTERIORES.users.update) === false,
  )
  t(
    'SEC-P-30 regra protocolo vazia (anterior) não conforma',
    regraProtocoloConforma('', 'list') === false,
  )
  const regraSemAuth =
    '!(@request.body.caso_origem:isset) && !(@request.body.tipo_continuidade:isset)'
  t(
    'SEC-P-31 regra sem exigência de auth não conforma',
    regraProtocoloConforma(regraSemAuth, 'update') === false,
  )
  t(
    'SEC-P-32 regra create sem :isset de caso_continuacoes não conforma',
    regraProtocoloConforma(regraProtoAuth, 'create') === false,
  )

  return r
}
