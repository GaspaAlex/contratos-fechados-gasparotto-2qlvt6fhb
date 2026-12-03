/** B2a.3 — adaptador de leitura real. Não calcula, não grava, não cria registros. */
import {
  carregarBase13oComFontes,
  type SolicitacaoBase13o,
  type ResultadoBase13o,
} from '@/lib/ccDecimoTerceiroBase'
import { getLocalTodayYMD } from '@/lib/date-utils'
import { listarParticipantesResolvidos } from '@/services/ccParticipantes'
import { listarCadastroFuncional } from '@/services/ccFuncional'
import { getSalarios } from '@/services/ccSalarios'
import { getContrachequesDoColaborador, getLancamentos } from '@/services/ccContracheques'

export type { Base13o, ResultadoBase13o } from '@/lib/ccDecimoTerceiroBase'

/** A interface futura deve passar o vinculoId de cc_participantes. */
export function carregarBase13o(
  entrada: Omit<SolicitacaoBase13o, 'dataReferenciaYmd'> & { dataReferenciaYmd?: string },
): Promise<ResultadoBase13o> {
  return carregarBase13oComFontes(
    { ...entrada, dataReferenciaYmd: entrada.dataReferenciaYmd ?? getLocalTodayYMD() },
    {
      listarParticipantesResolvidos,
      listarCadastroFuncional,
      getSalarios,
      getContrachequesDoColaborador,
      getLancamentos,
    },
  )
}
