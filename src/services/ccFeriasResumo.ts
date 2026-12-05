import { buscarRevisaoFerias } from '@/services/ccFerias'
import { listarMemoriasFerias } from '@/services/ccFeriasMemorias'
import { identidadeFerias, hojeFerias } from '@/lib/ccFeriasVisao'
import { consultarResumosFerias, resumirFerias } from '@/lib/ccFeriasResumo'
import type { ParticipanteResolvido } from '@/services/ccParticipantes'
import type { CadastroFuncional } from '@/services/ccFuncional'

/** Leitura explícita, sem criação de registros. Revalida a revisão em torno da leitura financeira. */
export async function carregarResumoFerias(
  participantes: readonly ParticipanteResolvido[],
  cadastros: readonly CadastroFuncional[],
) {
  const hoje = hojeFerias()
  return consultarResumosFerias(
    participantes.map((p) => ({ id: p.vinculoId, nome: p.nome, p })),
    async ({ p }) => {
      const i = identidadeFerias(p)
      const admissao = cadastros.find((c) => c.id === p.vinculoId)?.admissao ?? null
      const r = await buscarRevisaoFerias(i)
      const rs = await listarMemoriasFerias(i)
      const atual = await buscarRevisaoFerias(i)
      if ((r?.id ?? null) !== (atual?.id ?? null))
        throw new Error('Direitos alterados durante a consulta. Consulte novamente.')
      return resumirFerias(i, admissao, r, hoje, rs)
    },
  )
}
