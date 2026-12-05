/** F4A: leitura da última revisão e cadastro explícito. Sem gravação na montagem. */
import pb from '@/lib/pocketbase/client'
import { verificarAcessoContracheques } from '@/lib/contrachequesAuth'
import {
  hojeFerias,
  prepararRevisaoCadastroFerias,
  prepararRevisaoMovimentoFerias,
  type MovimentoFerias,
  type IdentidadeFerias,
  type RevisaoFerias,
} from '@/lib/ccFeriasVisao'

import { conferirCancelamentoFerias } from '@/lib/ccFeriasPagamentos'
import type { RegistroMemoriaFerias } from '@/lib/ccFeriasMemorias'

const COLECAO = 'cc_revisoes_ferias'
function exigirAcesso() {
  if (!pb.authStore.isValid || verificarAcessoContracheques(pb.authStore.record) !== 'autorizado')
    throw new Error('Acesso restrito')
}
export async function buscarRevisaoFerias(i: IdentidadeFerias): Promise<RevisaoFerias | null> {
  exigirAcesso()
  const lista = await pb.collection(COLECAO).getList<RevisaoFerias>(1, 1, {
    filter: pb.filter('origem = {:o} && pessoa_id = {:p}', { o: i.origem, p: i.pessoa_id }),
    sort: '-numero',
    requestKey: null,
  })
  return lista.items[0] ?? null
}
export async function salvarCadastroFerias(
  i: IdentidadeFerias,
  admissao: string,
  anterior: RevisaoFerias | null,
  motivo: string,
  acao: Parameters<typeof prepararRevisaoCadastroFerias>[6],
): Promise<RevisaoFerias> {
  exigirAcesso()
  const atual = await buscarRevisaoFerias(i)
  if ((atual?.id ?? null) !== (anterior?.id ?? null))
    throw new Error('Histórico atualizado em outra janela. Recarregue e confira os dados.')
  const entrada = prepararRevisaoCadastroFerias(
    i,
    admissao,
    atual,
    hojeFerias(),
    motivo,
    crypto.randomUUID(),
    acao,
  )
  // Sem retry automático. Sequência/identidade revalidadas pelo servidor.
  return await pb.collection(COLECAO).create<RevisaoFerias>(entrada, { requestKey: null })
}

/** Ações explícitas; sem retry automático e sem mutações financeiras. */
export async function salvarMovimentoFerias(
  i: IdentidadeFerias,
  admissao: string,
  anterior: RevisaoFerias,
  motivo: string,
  acao: MovimentoFerias,
): Promise<RevisaoFerias> {
  exigirAcesso()
  const atual = await buscarRevisaoFerias(i)
  if (!atual || atual.id !== anterior.id)
    throw new Error('Histórico atualizado em outra janela. Recarregue e confira os dados.')
  const entrada = prepararRevisaoMovimentoFerias(
    i,
    admissao,
    atual,
    hojeFerias(),
    motivo,
    crypto.randomUUID(),
    acao,
  )
  // Preflight específico; o trigger 0129 revalida atomicamente no INSERT.
  if (acao.tipo === 'transicao' && acao.estado === 'cancelado' && acao.lista !== 'recessos') {
    const financeiros = await pb
      .collection('cc_eventos_ferias')
      .getFullList<RegistroMemoriaFerias>({
        filter: pb.filter('origem = {:o} && pessoa_id = {:p}', { o: i.origem, p: i.pessoa_id }),
        sort: 'numero',
        requestKey: null,
      })
    conferirCancelamentoFerias(i, financeiros, acao.lista, acao.id)
  }
  return await pb.collection(COLECAO).create<RevisaoFerias>(entrada, { requestKey: null })
}
