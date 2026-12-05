/** F5A: I/O explícito, sem retry e sem pagamento. */
import pb from '@/lib/pocketbase/client'
import { verificarAcessoContracheques } from '@/lib/contrachequesAuth'
import { buscarRevisaoFerias } from '@/services/ccFerias'
import { listarTabelasTributos13o } from '@/services/ccTabelasTributos13o'
import { hojeFerias, type IdentidadeFerias, type RevisaoFerias } from '@/lib/ccFeriasVisao'
import {
  lerTrilhaFerias,
  prepararRegistroMemoriaFerias,
  type RegistroMemoriaFerias,
  type SimulacaoFerias,
} from '@/lib/ccFeriasMemorias'
const COLECAO = 'cc_eventos_ferias'
function acesso() {
  if (!pb.authStore.isValid || verificarAcessoContracheques(pb.authStore.record) !== 'autorizado')
    throw new Error('Acesso restrito')
}
export async function listarMemoriasFerias(i: IdentidadeFerias) {
  acesso()
  const rs = await pb.collection(COLECAO).getFullList<RegistroMemoriaFerias>({
    filter: pb.filter('origem = {:o} && pessoa_id = {:p}', { o: i.origem, p: i.pessoa_id }),
    sort: 'numero',
    requestKey: null,
  })
  lerTrilhaFerias(i, rs)
  return rs
}
export async function registrarMemoriaFerias(
  i: IdentidadeFerias,
  admissao: string,
  revisao: RevisaoFerias,
  esperados: readonly RegistroMemoriaFerias[],
  gozoId: string,
  abonoId: string,
  simulacao: SimulacaoFerias,
  motivo: string,
  permitirAposAntecipacao = false,
) {
  acesso()
  const atual = await buscarRevisaoFerias(i)
  if (!atual || atual.id !== revisao.id)
    throw new Error('Direitos alterados; recarregue a subaba e simule novamente.')
  const rs = await listarMemoriasFerias(i)
  if (rs.length !== esperados.length || rs.some((r, j) => r.id !== esperados[j].id))
    throw new Error('Histórico financeiro alterado; consulte novamente antes de registrar.')
  const tabelas = await listarTabelasTributos13o()
  const body = prepararRegistroMemoriaFerias(
    i,
    admissao,
    atual,
    hojeFerias(),
    rs,
    gozoId,
    abonoId,
    simulacao,
    tabelas,
    motivo,
    crypto.randomUUID(),
    permitirAposAntecipacao,
  )
  // O hook e os índices SQL verificam novamente cabeças/identidade antes de gravar.
  const novo = await pb
    .collection(COLECAO)
    .create<RegistroMemoriaFerias>(body, { requestKey: null })
  return novo
}

/** Releitura antes da emissão: não imprimir silenciosamente uma revisão que mudou. */
export async function conferirHistoricoParaImpressao(
  i: IdentidadeFerias,
  revisao: RevisaoFerias,
  esperados: readonly RegistroMemoriaFerias[],
) {
  acesso()
  const atual = await buscarRevisaoFerias(i)
  if (!atual || atual.id !== revisao.id)
    throw new Error('Direitos alterados; recarregue a subaba antes de imprimir.')
  const rs = await listarMemoriasFerias(i)
  if (rs.length !== esperados.length || rs.some((r, j) => r.id !== esperados[j].id))
    throw new Error('Histórico financeiro alterado; consulte novamente antes de imprimir.')
  return rs
}
