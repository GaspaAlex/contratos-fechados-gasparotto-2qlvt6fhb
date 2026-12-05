/** F4A: leitura da última revisão e cadastro explícito. Sem gravação na montagem. */
import pb from '@/lib/pocketbase/client'
import { verificarAcessoContracheques } from '@/lib/contrachequesAuth'
import {
  hojeFerias,
  prepararRevisaoCadastroFerias,
  type IdentidadeFerias,
  type RevisaoFerias,
} from '@/lib/ccFeriasVisao'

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
