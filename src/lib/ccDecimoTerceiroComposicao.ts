/**
 * 13º SALÁRIO — COMPOSIÇÃO DA PRIMEIRA PARCELA (Build B2a.2A)
 * ========================================================================
 * Função PURA (sem banco, sem interface, sem persistência): recebe por
 * PARÂMETRO admissão, ano de referência, data de referência (now
 * parametrizado), o histórico de salários com vigências, os contracheques do
 * ano com suas grades, o mês de pagamento da primeira parcela (fev–nov, default
 * novembro) e o critério dos avos — e compõe o resultado reutilizando:
 *
 *   - classificarCompetencias (Build B2a.1, ccDecimoTerceiroIntegracao.ts) para
 *     classificar as 12 competências e extrair comissão/DSR da grade;
 *   - salarioVigenteNaCompetencia (ccContracheque.ts) para o salário
 *     contratual de referência na competência de CORTE (mês ANTERIOR ao
 *     pagamento) — NUNCA o salário de dezembro;
 *   - calcularPrimeiraParcela13o (ccDecimoTerceiro.ts) para TODA a
 *     matemática (avos, médias, rubricas) — nada é recalculado aqui. A entrada
 *     vai em REAIS (os valores da grade já vêm em reais; sem conversão
 *     duplicada) e a saída, em CENTAVOS, é propagada como o motor devolve.
 *
 * Pendências propagadas (distinguindo zero real de contracheque vazio e de
 * competência ausente):
 *   - 'preenchida_sem_variaveis' → zero REAL (integra o divisor do motor);
 *   - 'vazia' / 'ausente' exigíveis (<= mês de referência) → PENDÊNCIA
 *     (insuficiente no motor; não integra o divisor; pendenciaExigivel);
 *   - 'futura' (> mês de referência) NUNCA vira remuneração zero confirmada:
 *     não vai ao motor e fica listada como pendência futura;
 *   - salário de referência ausente na competência de corte → pendência,
 *     erroCalculo e total null (nunca um valor errado).
 *
 * Recusas do motor e ausência de salário NÃO derrubam a resposta: a resposta
 * sai ok=true com erroCalculo, total null e naoDefinitivo=true.
 *
 * A composição da SEGUNDA PARCELA (Build B2a.2B.1) está na seção ao final.
 *
 * FORA DO ESCOPO (próximas builds): tributação, ajuste posterior,
 * carregarBase13o (leitura do banco), interface e persistência.
 *
 * ========================================================================
 * SEGUNDA PARCELA (Build B2a.2B.1) — `comporSegundaParcela13o`:
 * classificação (B2a.1) + salário VIGENTE EM DEZEMBRO (ccContracheque) +
 * motor da 2ª parcela (B1b). Diferenças centrais da 1ª parcela:
 *   - avos DEVIDOS até DEZEMBRO (nunca limitados aos adquiridos até nov);
 *   - salário de dezembro NUNCA é o de referência da 1ª parcela;
 *   - variáveis EXCLUSIVAMENTE até novembro (corte nov/ano) — o mês parcial
 *     de admissão entra nas variáveis mesmo sem gerar avo;
 *   - contracheque de DEZEMBRO ausente NÃO impede a conclusão (não é
 *     pendência impeditiva) — a conclusão é matemático-remuneratória e
 *     NÃO representa homologação financeira.
 */
import {
  calcularPrimeiraParcela13o,
  calcularSegundaParcela13o,
  type MemoriaPrimeiraParcela,
  type MemoriaSegundaParcela,
} from './ccDecimoTerceiro'
import {
  classificarCompetencias,
  type Classificacao13o,
  type ClassificacaoCompetencia,
  type CompetenciaClassificada,
  type ContrachequeEntrada,
} from './ccDecimoTerceiroIntegracao'
import { salarioVigenteNaCompetencia, type SalarioVigencia } from './ccContracheque'

/** Mês de pagamento da 1ª parcela: padrão novembro; permitido fev–nov. */
export const MES_PAGAMENTO_PADRAO = 11
export const MES_PAGAMENTO_MIN = 2
export const MES_PAGAMENTO_MAX = 11

/** Critério dos avos aceito na composição (o motor é quem calcula). */
export type CriterioAvosComposicao = 'projetados' | 'adquiridos'

/** Competência utilizada no cálculo, com a classificação da B2a.1 e a fonte. */
export interface CompetenciaUtilizada {
  competencia: string // YYYY-MM
  mes: number
  ano: number
  classificacao: ClassificacaoCompetencia
  /** De onde os valores desta competência saíram (ou por que não entram). */
  fonte: 'grade_lancamentos' | 'zero_real' | 'sem_dados' | 'nao_utilizada'
  comissao: number
  dsr: number
  /** Entra como variável efetiva na chamada do motor. */
  usadaNoCalculo: boolean
}

/** Uma pendência propagada/gerada pela composição. */
export interface PendenciaComposicao {
  competencia: string
  motivo: string
  /** true = competência exigível (<= mês de referência) ainda sem dados/salário. */
  exigivel: boolean
  /** true = competência futura (> mês de referência), aguardando fechamento. */
  futura: boolean
}

export interface EntradaComposicao {
  /** Data de início do vínculo (Cadastro Funcional), YYYY-MM-DD. */
  admissaoYmd: string
  /** Ano do 13º calculado. */
  ano: number
  /** Data de referência YYYY-MM-DD (default: agora; testes passam data fixa). */
  dataReferenciaYmd?: string | null
  /** Histórico de salários com vigências (cc_salarios). */
  salarios: SalarioVigencia[]
  /** Identificador do colaborador (filtragem das vigências). */
  funcionarioId: string
  /** Contracheques do ano com as grades (cc_contracheques + cc_lancamentos). */
  contracheques: ContrachequeEntrada[]
  /** Mês de pagamento da 1ª parcela (fev–nov; default novembro). */
  mesPagamento?: number | null
  /**
   * Critério dos avos: 'projetados' (até dez/ano) | 'adquiridos' (até o MENOR
   * entre o mês de pagamento da 1ª parcela e a competência da referência).
   */
  criterioAvos: CriterioAvosComposicao
}

export interface Composicao13o {
  ano: number
  /** Data de referência efetivamente usada (YYYY-MM-DD). */
  dataReferenciaYmd: string
  /** Mês de pagamento da 1ª parcela (2..11). */
  mesPagamento: number
  /** Competência de corte das médias e do salário de referência (mês anterior). */
  corteMedias: { mes: number; ano: number }
  /** Salário contratual de referência usado (reais) ou null quando ausente. */
  salarioReferencia: number | null
  /** Competência cuja vigência foi consultada (a de corte). */
  competenciaSalarioReferencia: string
  criterioAvos: CriterioAvosComposicao
  /**
   * Competência limite dos avos: projetados → dez/ano; adquiridos → MENOR
   * entre o mês de pagamento da 1ª parcela e a competência disponível na
   * referência.
   */
  competenciaAvos: { criterio: CriterioAvosComposicao; competencia: string }
  /** Classificação completa das competências (B2a.1), sem alteração. */
  classificacao: Classificacao13o
  /** Competências utilizadas, com classificação e fonte. */
  competenciasUtilizadas: CompetenciaUtilizada[]
  /** Memória de cálculo do motor (a própria, sem cópia de fórmulas). */
  memoria: MemoriaPrimeiraParcela | null
  /** Pendências (propagadas da classificação + salário/recusa do motor). */
  pendencias: PendenciaComposicao[]
  /** Existe pendência exigível (competência ou salário de referência). */
  pendenciaExigivel: boolean
  /** true = valor provisório (qualquer pendência presente ou sem cálculo). */
  naoDefinitivo: boolean
  /** Erro de recusa do motor ou ausência de salário (null quando calculou). */
  erroCalculo: string | null
  /** Primeira parcela total em CENTAVOS (saída do motor); null sem cálculo. */
  totalPrimeiraParcelaCentavos: number | null
}

export type ResultadoComposicao =
  | { ok: true; erro: null; composicao: Composicao13o }
  | { ok: false; erro: string; composicao: null }

const pad2 = (n: number) => String(n).padStart(2, '0')
const comp = (mes: number, ano: number) => `${ano}-${pad2(mes)}`

function hojeYMD(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/** Fonte declarada de uma competência utilizada. */
function fonteDa(c: CompetenciaClassificada): CompetenciaUtilizada['fonte'] {
  if (c.classificacao === 'preenchida_com_variaveis') return 'grade_lancamentos'
  if (c.classificacao === 'preenchida_sem_variaveis') return 'zero_real'
  if (c.classificacao === 'futura' || c.classificacao === 'anterior_admissao')
    return 'nao_utilizada'
  return 'sem_dados' // vazia | ausente
}

const isFutura = (c: CompetenciaClassificada) => c.classificacao === 'futura'
const isPreAdmissao = (c: CompetenciaClassificada) => c.classificacao === 'anterior_admissao'
/** Zero real confirmado (grade com variáveis, ou outras rubricas sem comissão). */
const isZeroReal = (c: CompetenciaClassificada) =>
  c.classificacao === 'preenchida_com_variaveis' || c.classificacao === 'preenchida_sem_variaveis'

/**
 * Compõe a PRIMEIRA PARCELA do 13º: classificação (B2a.1) + salário vigente na
 * competência de corte (ccContracheque) + motor (ccDecimoTerceiro). Pura:
 * recebe tudo por parâmetro, não consulta o banco, não muta os parâmetros.
 */
export function comporPrimeiraParcela13o(entrada: EntradaComposicao): ResultadoComposicao {
  if (entrada === null || typeof entrada !== 'object') {
    return { ok: false, erro: 'Entrada ausente ou inválida.', composicao: null }
  }

  const { ano, admissaoYmd, criterioAvos } = entrada
  if (criterioAvos !== 'projetados' && criterioAvos !== 'adquiridos') {
    return {
      ok: false,
      erro: "Critério dos avos inválido: use 'projetados' ou 'adquiridos'.",
      composicao: null,
    }
  }
  if (typeof entrada.funcionarioId !== 'string' || !entrada.funcionarioId.trim()) {
    return {
      ok: false,
      erro: 'Identificador do colaborador ausente (necessário para resolver as vigências de salário).',
      composicao: null,
    }
  }

  // Mês de pagamento: fev–nov (default novembro).
  const mesPagamento =
    entrada.mesPagamento == null || entrada.mesPagamento === 0
      ? MES_PAGAMENTO_PADRAO
      : entrada.mesPagamento
  if (
    typeof mesPagamento !== 'number' ||
    !Number.isInteger(mesPagamento) ||
    mesPagamento < MES_PAGAMENTO_MIN ||
    mesPagamento > MES_PAGAMENTO_MAX
  ) {
    return {
      ok: false,
      erro: `Mês de pagamento da primeira parcela inválido: use ${MES_PAGAMENTO_MIN} (fevereiro) a ${MES_PAGAMENTO_MAX} (novembro).`,
      composicao: null,
    }
  }

  // Competência de corte: mês ANTERIOR ao pagamento (médias + salário ref).
  const corte = mesPagamento === 1 ? { mes: 12, ano: ano - 1 } : { mes: mesPagamento - 1, ano }
  const competenciaCorte = comp(corte.mes, corte.ano)

  // ---- CLASSIFICAÇÃO (B2a.1) — a única fonte das variáveis ----------------
  const classif = classificarCompetencias({
    ano,
    admissaoYmd,
    dataReferenciaYmd: entrada.dataReferenciaYmd,
    contracheques: Array.isArray(entrada.contracheques) ? entrada.contracheques : [],
    salarios: [],
  })
  if (!classif.ok) {
    return { ok: false, erro: classif.erro, composicao: null }
  }
  const classificacao = classif.classificacao

  // ---- SALÁRIO DE REFERÊNCIA (vigência na competência de corte) -----------
  // Serviço existente salarioVigenteNaCompetencia; NUNCA o salário de dez.
  const vigencia = salarioVigenteNaCompetencia(
    Array.isArray(entrada.salarios) ? entrada.salarios : [],
    entrada.funcionarioId,
    corte.mes,
    corte.ano,
  )
  const salarioReferencia = vigencia ? vigencia.valor : null

  // ---- COMPETÊNCIAS UTILIZADAS --------------------------------------------
  const competenciasUtilizadas: CompetenciaUtilizada[] = classificacao.competencias.map((c) => ({
    competencia: c.competencia,
    mes: c.mes,
    ano: c.ano,
    classificacao: c.classificacao,
    fonte: fonteDa(c),
    comissao: c.comissao,
    dsr: c.dsr,
    usadaNoCalculo: !isFutura(c) && !isPreAdmissao(c) && isZeroReal(c),
  }))

  // ---- PENDÊNCIAS PROPAGADAS ----------------------------------------------
  const pendencias: PendenciaComposicao[] = []
  for (const c of classificacao.competencias) {
    if (isFutura(c)) {
      pendencias.push({
        competencia: c.competencia,
        motivo:
          'Competência futura — aguardando fechamento; NÃO tratada como remuneração zero confirmada.',
        exigivel: false,
        futura: true,
      })
      continue
    }
    if (c.pendenciaExigivel) {
      pendencias.push({
        competencia: c.competencia,
        motivo:
          c.classificacao === 'ausente'
            ? 'Competência ausente (sem registro em cc_contracheques) — não tratada como zero.'
            : 'Competência com registro sem lançamentos (vazia) — não tratada como zero.',
        exigivel: true,
        futura: false,
      })
    }
  }
  const pendenciaCompetencias = pendencias.some((p) => p.exigivel)
  const competenciaCorteClass = classificacao.competencias.find(
    (c) => c.mes === corte.mes && c.ano === corte.ano,
  )
  const corteFuturo = !!competenciaCorteClass && isFutura(competenciaCorteClass)

  // ---- MOTOR (toda a matemática vem dele) ---------------------------------
  // Limite dos avos adquiridos: o MENOR entre (a) o mês/ano do PAGAMENTO da
  // primeira parcela e (b) a competência temporal disponível na data de
  // referência (mês da referência; referência em ano posterior ao calculado →
  // dez/ano). Assim, um pagamento em novembro limita os avos a novembro mesmo
  // quando a referência já está em dezembro — competência NÃO PAGA ainda não
  // é avo adquirido.
  const refAno = classificacao.dataReferenciaYmd.slice(0, 4)
  const competenciaReferencia =
    refAno > String(ano) ? { mes: 12, ano } : { mes: classificacao.mesReferencia, ano }
  let erroCalculo: string | null = null
  let memoria: MemoriaPrimeiraParcela | null = null
  if (salarioReferencia == null) {
    erroCalculo =
      'Salário de referência ausente: nenhuma vigência de salário cobre a competência de corte (' +
      competenciaCorte +
      ').'
  } else {
    // Variáveis efetivas (REAIS, como vêm da grade): competências dentro do
    // vínculo e não futuras; vazia/ausente exigível = insuficiente (pendência
    // do motor); zero real é zero real e integra o divisor.
    const variaveis = classificacao.competencias
      .filter((c) => !isFutura(c) && !isPreAdmissao(c))
      .map((c) => ({
        mes: c.mes,
        ano: c.ano,
        comissao: c.comissao, // reais — o motor converte para centavos
        dsr: c.dsr,
        insuficiente: c.pendenciaExigivel,
      }))
    const avosAte =
      criterioAvos === 'adquiridos'
        ? { mes: Math.min(mesPagamento, competenciaReferencia.mes), ano }
        : null
    const motor = calcularPrimeiraParcela13o({
      admissaoYmd,
      anoReferencia: ano,
      salarioContratual: salarioReferencia, // reais — o motor converte
      criterioAvos,
      avosAteCompetencia: avosAte,
      corteMedias: corte,
      competenciaPagamento: { mes: mesPagamento, ano },
      variaveis,
    })
    if (motor.ok) {
      memoria = motor.memoria
    } else {
      erroCalculo = motor.erro
    }
  }

  const salarioPendencia =
    salarioReferencia == null && !corteFuturo
      ? [
          {
            competencia: competenciaCorte,
            motivo: erroCalculo ?? 'Salário de referência ausente.',
            exigivel: true,
            futura: false,
          },
        ]
      : erroCalculo
        ? [
            {
              competencia: competenciaCorte,
              motivo: erroCalculo,
              exigivel: false,
              futura: corteFuturo,
            },
          ]
        : []
  const pendenciaExigivel = pendenciaCompetencias || salarioPendencia.some((p) => p.exigivel)
  const totalPrimeiraParcelaCentavos = memoria ? memoria.totalPrimeiraParcelaCentavos : null

  return {
    ok: true,
    erro: null,
    composicao: {
      ano,
      dataReferenciaYmd: classificacao.dataReferenciaYmd,
      mesPagamento,
      corteMedias: corte,
      salarioReferencia,
      competenciaSalarioReferencia: competenciaCorte,
      criterioAvos,
      competenciaAvos: {
        criterio: criterioAvos,
        // Adquiridos: MENOR entre o mês de pagamento e a competência de
        // referência (mesma regra do avosAte passado ao motor).
        competencia:
          criterioAvos === 'adquiridos'
            ? comp(Math.min(mesPagamento, competenciaReferencia.mes), ano)
            : comp(12, ano),
      },
      classificacao,
      competenciasUtilizadas,
      memoria,
      pendencias: [...salarioPendencia, ...pendencias],
      pendenciaExigivel,
      naoDefinitivo: pendenciaExigivel || totalPrimeiraParcelaCentavos == null,
      erroCalculo,
      totalPrimeiraParcelaCentavos,
    },
  }
}
