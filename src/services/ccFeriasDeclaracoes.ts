import pb from '@/lib/pocketbase/client'
import { verificarAcessoContracheques } from '@/lib/contrachequesAuth'
import { hojeFerias, type IdentidadeFerias, type RevisaoFerias } from '@/lib/ccFeriasVisao'
import {
  lerDeclaracoes,
  prepararDeclaracao,
  type DeclaracaoFerias,
  type SituacaoDeclaracao,
} from '@/lib/ccFeriasDeclaracoes'
import { buscarRevisaoFerias } from '@/services/ccFerias'
const COLECAO = 'cc_declaracoes_ferias_v2'
function acesso() {
  if (!pb.authStore.isValid || verificarAcessoContracheques(pb.authStore.record) !== 'autorizado')
    throw new Error('Acesso restrito')
}
export async function listarDeclaracoesFerias(i: IdentidadeFerias, periodo: string) {
  acesso()
  const linhas = await pb
    .collection(COLECAO)
    .getFullList<DeclaracaoFerias>({
      filter: pb.filter('origem = {:o} && pessoa_id = {:p} && periodo = {:d}', {
        o: i.origem,
        p: i.pessoa_id,
        d: periodo,
      }),
      sort: 'numero',
      requestKey: null,
    })
  lerDeclaracoes(i, periodo, linhas)
  return linhas
}
export async function registrarDeclaracaoFerias(
  i: IdentidadeFerias,
  admissao: string,
  r: RevisaoFerias,
  periodo: string,
  anteriores: readonly DeclaracaoFerias[],
  situacao: SituacaoDeclaracao,
  motivo: string,
) {
  acesso()
  const atual = await buscarRevisaoFerias(i)
  if (!atual || atual.id !== r.id) throw new Error('Direitos alterados. Atualize os dados.')
  const linhas = await listarDeclaracoesFerias(i, periodo)
  if (JSON.stringify(linhas.map((d) => d.id)) !== JSON.stringify(anteriores.map((d) => d.id)))
    throw new Error('Declarações alteradas. Consulte novamente.')
  const entrada = prepararDeclaracao(
    i,
    admissao,
    atual,
    hojeFerias(),
    periodo,
    linhas,
    situacao,
    motivo,
    crypto.randomUUID(),
  )
  // Trigger valida atomicamente revisão, identidade, sequência e base. Sem retry.
  return pb.collection(COLECAO).create<DeclaracaoFerias>(entrada, { requestKey: null })
}
