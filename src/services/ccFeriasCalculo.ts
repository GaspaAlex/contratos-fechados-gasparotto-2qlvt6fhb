/** F4C: apenas consultas. Não cria folha, revisão, memória ou pagamento. */
import pb from '@/lib/pocketbase/client'
import { verificarAcessoContracheques } from '@/lib/contrachequesAuth'
import { getSalarios } from '@/services/ccSalarios'
import { getContrachequesDoColaborador, getLancamentos } from '@/services/ccContracheques'
import { listarTabelasTributos13o } from '@/services/ccTabelasTributos13o'
import { carregarFontesFerias } from '@/lib/ccFeriasCalculoUI'
import type { IdentidadeFerias } from '@/lib/ccFeriasVisao'
export async function consultarFontesCalculoFerias(
  i: IdentidadeFerias,
  admissao: string,
  concessao: string,
) {
  if (!pb.authStore.isValid || verificarAcessoContracheques(pb.authStore.record) !== 'autorizado')
    throw new Error('Acesso restrito')
  return carregarFontesFerias(i, admissao, concessao, {
    salarios: getSalarios,
    folhas: getContrachequesDoColaborador,
    grade: getLancamentos,
    tabelas: listarTabelasTributos13o,
  })
}
