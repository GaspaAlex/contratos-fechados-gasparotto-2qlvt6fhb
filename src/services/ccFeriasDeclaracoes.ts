/** F6B: I/O explícito das declarações históricas de férias. Sem retry,
 * sem gravação em montagem/consulta e SEM efeito financeiro. */
import pb from '@/lib/pocketbase/client'
import { verificarAcessoContracheques } from '@/lib/contrachequesAuth'
import { buscarRevisaoFerias } from '@/services/ccFerias'
import { hojeFerias, type IdentidadeFerias, type RevisaoFerias } from '@/lib/ccFeriasVisao'
import {
  prepararDeclaracaoFerias,
  prepararRevogacaoDeclaracao,
  type DeclaracaoFerias,
} from '@/lib/ccFeriasDeclaracoes'
const COLECAO = 'cc_declaracoes_ferias'

function acesso() {
  if (!pb.authStore.isValid || verificarAcessoContracheques(pb.authStore.record) !== 'autorizado')
    throw new Error('Acesso restrito')
}

export async function listarDeclaracoesFerias(i: IdentidadeFerias) {
  acesso()
  return pb.collection(COLECAO).getFullList<DeclaracaoFerias>({
    filter: pb.filter('origem = {:o} && pessoa_id = {:p}', { o: i.origem, p: i.pessoa_id }),
    sort: 'numero',
    requestKey: null,
  })
}

export async function registrarDeclaracaoFerias(
  i: IdentidadeFerias,
  revisao: RevisaoFerias,
  periodo: string,
  tipo: 'quitacao_total' | 'quitacao_parcial',
  justificativa: string,
): Promise<DeclaracaoFerias> {
  acesso()
  const atual = await buscarRevisaoFerias(i)
  if (!atual || atual.id !== revisao.id)
    throw new Error('Direitos alterados; recarregue a subaba e declare novamente.')
  const rs = await listarDeclaracoesFerias(i)
  if (rs.some((r) => r.periodo === periodo && r.estado === 'ativa'))
    throw new Error('Já existe declaração ativa para este período.')
  const numero = rs.reduce((n, r) => Math.max(n, r.numero), 0) + 1
  const body = prepararDeclaracaoFerias(
    {
      vinculo_id: i.vinculo_id,
      origem: i.origem,
      pessoa_id: i.pessoa_id,
      periodo,
      tipo,
      justificativa,
    },
    numero,
    crypto.randomUUID(),
  )
  // O hook (cc_df_insert_guard) e os índices SQL verificam novamente sequência,
  // identidade e duplicidade antes de gravar.
  return pb.collection(COLECAO).create<DeclaracaoFerias>(body, { requestKey: null })
}

export async function revogarDeclaracaoFerias(
  i: IdentidadeFerias,
  revisao: RevisaoFerias,
  original: DeclaracaoFerias,
  justificativa: string,
): Promise<DeclaracaoFerias> {
  acesso()
  const atual = await buscarRevisaoFerias(i)
  if (!atual || atual.id !== revisao.id)
    throw new Error('Direitos alterados; recarregue a subaba e revogue novamente.')
  const rs = await listarDeclaracoesFerias(i)
  const alvo = rs.find((r) => r.id === original.id)
  if (!alvo || alvo.estado !== 'ativa')
    throw new Error('Declaração inexistente ou já revogada; consulte novamente.')
  const numero = rs.reduce((n, r) => Math.max(n, r.numero), 0) + 1
  const body = {
    ...prepararRevogacaoDeclaracao(alvo, justificativa, crypto.randomUUID(), numero),
    estado: 'revogada' as const,
    dados: { ...alvo.dados, revogada_por: original.id },
  }
  // O hook (cc_df_insert_guard) e o trigger cc_rf_declaracao_guard validam
  // novamente identidade, sequência e duplicidade antes de gravar.
  return pb.collection(COLECAO).create<DeclaracaoFerias>(body, { requestKey: null })
}

/** Consulta somente leitura para a interface: nunca grava durante a leitura. */
export async function consultarDeclaracoesFerias(i: IdentidadeFerias, hoje: string = hojeFerias()) {
  void hoje
  const rs = await listarDeclaracoesFerias(i)
  return rs
}
