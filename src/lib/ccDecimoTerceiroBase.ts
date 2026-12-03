/** B2a.3 — carregamento somente leitura, com fontes injetáveis para QA sem banco. */
import type { SalarioVigencia } from '@/lib/ccContracheque'
import type { ContrachequeEntrada, LancamentoEntrada } from '@/lib/ccDecimoTerceiroIntegracao'
import type { ParticipanteResolvido } from '@/lib/ccParticipantes'

export interface SolicitacaoBase13o {
  /** ID de cc_participantes, NÃO o ID usado nas coleções financeiras. */
  vinculoId: string
  ano: number
  /** Data civil local, capturada uma vez na chamada. */
  dataReferenciaYmd: string
}

type ContrachequeFonte = Omit<ContrachequeEntrada, 'lancamentos'> & {
  id: string
  funcionario_id: string
  tipo: string
}
type LancamentoFonte = LancamentoEntrada & { id: string; contracheque: string }

/** Somente funções de leitura; nenhum cliente de banco neste módulo. */
export interface FontesBase13o {
  listarParticipantesResolvidos: () => Promise<ParticipanteResolvido[]>
  listarCadastroFuncional: () => Promise<Array<{ id: string; admissao: string | null }>>
  getSalarios: () => Promise<SalarioVigencia[]>
  getContrachequesDoColaborador: (funcionarioId: string) => Promise<ContrachequeFonte[]>
  getLancamentos: (contrachequeId: string) => Promise<LancamentoFonte[]>
}

/** Dados em reais e datas civis, diretamente compatíveis com as composições.
 * Não contém tabelas tributárias, adiantamentos ou fechamentos presumidos. */
export interface Base13o {
  vinculoId: string
  funcionarioId: string
  nome: string
  ano: number
  dataReferenciaYmd: string
  admissaoYmd: string
  salarios: SalarioVigencia[]
  contracheques: ContrachequeEntrada[]
}

export type EtapaLeitura13o =
  | 'entrada'
  | 'participantes'
  | 'cadastro_funcional'
  | 'salarios'
  | 'contracheques'
  | 'lancamentos'
export type ResultadoBase13o =
  | { ok: true; base: Base13o; erro: null; etapa: null }
  | { ok: false; base: null; erro: string; etapa: EtapaLeitura13o }

const recusar = (etapa: EtapaLeitura13o, erro: string): ResultadoBase13o => ({
  ok: false,
  base: null,
  erro,
  etapa,
})

/** Validação de datas civis, sem conversão de fuso ou de moeda. */
function dataCivilValida(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const [a, m, d] = v.split('-').map(Number)
  return a >= 1900 && a <= 2999 && m >= 1 && m <= 12 && d >= 1 && d <= new Date(a, m, 0).getDate()
}

// Os serviços existentes interpolam IDs em filtros PocketBase. Aceitar só IDs alfanuméricos.
const idValido = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9]+$/.test(v)

/** Resolve por vínculo e usa apenas a identidade financeira correspondente.
 * Uma consulta rejeitada nunca é convertida em lista vazia ou valor zero.
 * Lacunas legítimas (sem salário ou sem contracheque) seguem para os motores.
 */
export async function carregarBase13oComFontes(
  entrada: SolicitacaoBase13o,
  fontes: FontesBase13o,
): Promise<ResultadoBase13o> {
  if (
    !entrada ||
    !idValido(entrada.vinculoId) ||
    !Number.isInteger(entrada.ano) ||
    entrada.ano < 1900 ||
    entrada.ano > 2999 ||
    !dataCivilValida(entrada.dataReferenciaYmd)
  ) {
    return recusar('entrada', 'Informe vínculo, ano e data de referência válidos.')
  }
  const { vinculoId, ano, dataReferenciaYmd } = entrada
  let etapa: EtapaLeitura13o = 'participantes'
  try {
    const participantes = await fontes.listarParticipantesResolvidos()
    const selecionados = participantes.filter((p) => p.vinculoId === vinculoId)
    if (selecionados.length !== 1)
      return recusar(etapa, 'Vínculo não encontrado ou ambíguo na lista de participantes ativos.')
    const participante = selecionados[0]
    const funcionarioId = participante.funcionarioId || participante.colaboradorId
    if (
      !idValido(funcionarioId) ||
      (participante.funcionarioId && participante.colaboradorId) ||
      participantes.some(
        (p) => p.vinculoId !== vinculoId && (p.funcionarioId || p.colaboradorId) === funcionarioId,
      )
    ) {
      return recusar(etapa, 'Identidade financeira ausente ou ambígua para o vínculo selecionado.')
    }

    etapa = 'cadastro_funcional'
    const cadastros = (await fontes.listarCadastroFuncional()).filter((c) => c.id === vinculoId)
    const admissaoYmd = cadastros[0]?.admissao
    if (cadastros.length !== 1 || !dataCivilValida(admissaoYmd)) {
      return recusar(
        etapa,
        'Data de admissão válida obrigatória no Cadastro Funcional do vínculo selecionado.',
      )
    }

    etapa = 'salarios'
    const salarios: SalarioVigencia[] = []
    const idsSalarios = new Set<string>()
    for (const s of await fontes.getSalarios()) {
      if (s.funcionario !== funcionarioId) continue
      const inicio = s.vigencia_inicio?.slice(0, 10)
      const fim = s.vigencia_fim?.slice(0, 10) || ''
      if (
        !idValido(s.id) ||
        idsSalarios.has(s.id) ||
        !dataCivilValida(inicio) ||
        (fim !== '' && (!dataCivilValida(fim) || fim < inicio)) ||
        typeof s.valor !== 'number' ||
        !Number.isFinite(s.valor) ||
        s.valor < 0
      ) {
        return recusar(
          etapa,
          'Vigência salarial inválida ou duplicada. Confira o histórico salarial.',
        )
      }
      idsSalarios.add(s.id)
      salarios.push({
        id: s.id,
        funcionario: s.funcionario,
        valor: s.valor,
        vigencia_inicio: inicio,
        vigencia_fim: fim,
      })
    }

    etapa = 'contracheques'
    const registros = await fontes.getContrachequesDoColaborador(funcionarioId)
    const doAno: ContrachequeFonte[] = []
    const ids = new Set<string>()
    const meses = new Set<number>()
    for (const cc of registros) {
      if (cc.funcionario_id !== funcionarioId || cc.tipo !== 'folha') {
        return recusar(etapa, 'Consulta retornou demonstrativo de outra identidade ou tipo.')
      }
      if (!Number.isInteger(cc.competencia_ano))
        return recusar(etapa, 'Ano de contracheque inválido.')
      if (cc.competencia_ano !== ano) continue
      if (
        !idValido(cc.id) ||
        ids.has(cc.id) ||
        !Number.isInteger(cc.competencia_mes) ||
        cc.competencia_mes < 1 ||
        cc.competencia_mes > 12 ||
        meses.has(cc.competencia_mes)
      ) {
        return recusar(
          etapa,
          'Contracheque inválido ou duplicado na mesma competência. Confira o histórico.',
        )
      }
      ids.add(cc.id)
      meses.add(cc.competencia_mes)
      doAno.push(cc)
    }
    doAno.sort((a, b) => a.competencia_mes - b.competencia_mes)

    etapa = 'lancamentos'
    const contracheques: ContrachequeEntrada[] = []
    // Máximo de 12 leituras de grades. Uma falha rejeita a base completa.
    for (const cc of doAno) {
      const grade = await fontes.getLancamentos(cc.id)
      const idsLancamentos = new Set<string>()
      const lancamentos: LancamentoEntrada[] = []
      for (const l of grade) {
        if (
          !idValido(l.id) ||
          idsLancamentos.has(l.id) ||
          l.contracheque !== cc.id ||
          typeof l.valor !== 'number' ||
          !Number.isFinite(l.valor)
        ) {
          return recusar(
            etapa,
            `Lançamento inválido, duplicado ou de outro contracheque (${ano}-${String(cc.competencia_mes).padStart(2, '0')}).`,
          )
        }
        idsLancamentos.add(l.id)
        // Preservar a grade inteira: o classificador decide o que é variável.
        lancamentos.push({
          natureza: l.natureza,
          natureza_tipo: l.natureza_tipo,
          valor: l.valor,
          origem: l.origem,
        })
      }
      contracheques.push({
        competencia_mes: cc.competencia_mes,
        competencia_ano: cc.competencia_ano,
        status: cc.status,
        comissao_ativa: cc.comissao_ativa,
        comissao_total: cc.comissao_total,
        dsr_total: cc.dsr_total,
        salario_base: cc.salario_base,
        salario_nao_cadastrado: cc.salario_nao_cadastrado,
        lancamentos,
      })
    }
    return {
      ok: true,
      erro: null,
      etapa: null,
      base: {
        vinculoId,
        funcionarioId,
        nome: participante.nome,
        ano,
        dataReferenciaYmd,
        admissaoYmd,
        salarios,
        contracheques,
      },
    }
  } catch {
    // Não revelar o conteúdo da resposta do servidor nem calcular sobre leitura parcial.
    return recusar(
      etapa,
      `Não foi possível concluir a leitura de ${etapa}. Tente novamente; nenhum cálculo deve usar dados parciais.`,
    )
  }
}
