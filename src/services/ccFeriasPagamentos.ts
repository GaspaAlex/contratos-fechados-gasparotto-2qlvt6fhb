import pb from '@/lib/pocketbase/client'
import { verificarAcessoContracheques } from '@/lib/contrachequesAuth'
import { listarTabelasTributos13o } from '@/services/ccTabelasTributos13o'
import { conferirHistoricoParaImpressao } from '@/services/ccFeriasMemorias'
import { hojeFerias, type IdentidadeFerias, type RevisaoFerias } from '@/lib/ccFeriasVisao'
import type { RegistroMemoriaFerias } from '@/lib/ccFeriasMemorias'
import { prepararPagamentoFerias, type AcaoPagamentoFerias } from '@/lib/ccFeriasPagamentos'
export async function registrarPagamentoFerias(
  i: IdentidadeFerias,
  admissao: string,
  r: RevisaoFerias,
  rs: readonly RegistroMemoriaFerias[],
  gozoId: string,
  acao: AcaoPagamentoFerias,
  motivo: string,
) {
  if (!pb.authStore.isValid || verificarAcessoContracheques(pb.authStore.record) !== 'autorizado')
    throw new Error('Acesso restrito')
  const atuais = await conferirHistoricoParaImpressao(i, r, rs)
  const tabelas = acao.tipo === 'quitacao' ? await listarTabelasTributos13o() : []
  const body = prepararPagamentoFerias(
    i,
    admissao,
    r,
    hojeFerias(),
    atuais,
    gozoId,
    acao,
    tabelas,
    motivo,
    crypto.randomUUID(),
  )
  return pb
    .collection('cc_eventos_ferias')
    .create<RegistroMemoriaFerias>(body, { requestKey: null })
}
