/** F6A: visão gerencial somente leitura. Ausência de informação nunca é zero confirmado. */
import { projetarFerias, type IdentidadeFerias, type RevisaoFerias } from './ccFeriasVisao'
import {
  consultarMemoriasFerias,
  lerTrilhaFerias,
  type RegistroMemoriaFerias,
} from './ccFeriasMemorias'

export function resumirFerias(
  i: IdentidadeFerias,
  admissao: string | null,
  r: RevisaoFerias | null,
  hoje: string,
  registros: readonly RegistroMemoriaFerias[],
) {
  const v = projetarFerias(i, admissao, r, hoje)
  const h = v.estado?.historico
  const trilha = lerTrilhaFerias(i, registros)
  if (trilha.some((x) => !h?.gozos.some((g) => g.id === x.gozoId)))
    throw new Error('Trilha financeira sem concessão correspondente.')
  const periodos = v.periodos.map((p) => {
    const s = v.saldos[p.chave] ?? null
    const b = v.estado?.bases[p.chave]
    return {
      ...p,
      saldo: s,
      historicoSemDatas: b?.estado === 'confirmado' && (b.gozoAnterior > 0 || b.abonoAnterior > 0),
    }
  })
  const concessoes = (h?.gozos ?? [])
    .map((g) => {
      if (!r || !admissao) throw new Error('Concessão sem revisão válida.')
      const f = consultarMemoriasFerias(i, admissao, r, hoje, registros, g.id)
      if (g.estado === 'cancelado' && f.ativos.length)
        throw new Error('Concessão cancelada com eventos financeiros ativos.')
      return {
        id: g.id,
        periodo: g.periodo,
        inicio: g.inicio,
        fim: g.fim,
        estado: g.estado,
        situacao: f.situacao,
        pagoCentavos: f.pagoCentavos,
        saldoCentavos: f.saldoCentavos,
        memoriaDesatualizada: !!f.calculo && f.calculo.revisaoDireitosId !== r.id,
      }
    })
    .filter((g) => g.estado !== 'cancelado')
  const adquiridos = periodos.filter((p) => p.estado === 'adquirido')
  const confirmados = adquiridos.filter((p) => p.saldo !== null)
  return {
    regime: v.estado?.regime ?? null,
    revisao: r?.id ?? null,
    periodos,
    concessoes,
    alertas: v.alertas,
    pendentes: adquiridos.length - confirmados.length,
    saldoLegalConfirmado: confirmados.length
      ? confirmados.reduce((n, p) => n + p.saldo!.saldoLegal, 0)
      : null,
    disponivelConfirmado: confirmados.length
      ? confirmados.reduce((n, p) => n + p.saldo!.disponivelProgramar, 0)
      : null,
    saldoAdministrativoConfirmado: confirmados.length
      ? confirmados.reduce((n, p) => n + p.saldo!.saldoAdministrativo, 0)
      : null,
    historicosSemDatas: periodos.filter((p) => p.historicoSemDatas).length,
    recessos: (h?.recessos ?? []).filter((x) => x.estado !== 'cancelado'),
  }
}
export type ResumoFerias = ReturnType<typeof resumirFerias>
export type LinhaResumoFerias = { id: string; nome: string } & (
  | { resumo: ResumoFerias; erro?: never }
  | { resumo?: never; erro: string }
)
/** Um erro não se converte em saldo zero nem oculta os demais participantes. */
export async function consultarResumosFerias<T extends { id: string; nome: string }>(
  pessoas: readonly T[],
  consultar: (p: T) => Promise<ResumoFerias>,
): Promise<LinhaResumoFerias[]> {
  const linhas: LinhaResumoFerias[] = []
  for (const p of pessoas) {
    try {
      linhas.push({ id: p.id, nome: p.nome, resumo: await consultar(p) })
    } catch (e) {
      linhas.push({
        id: p.id,
        nome: p.nome,
        erro: e instanceof Error ? e.message : 'Não foi possível consultar.',
      })
    }
  }
  return linhas
}
