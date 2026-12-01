/**
 * 13º SALÁRIO — PRAZOS E PARCELAS PAGAS (Build Funcional)
 * ========================================================================
 * Regras puras (sem banco). PRAZOS LEGAIS GERAIS (Lei 4.090/62):
 *   • 1ª parcela: entre fevereiro e 30 de novembro (pagamento a critério do
 *     empregador, de fev a 30/11) — o alerta usa o limite de 30/11;
 *   • 2ª parcela: até 20 de dezembro.
 * A confirmação de pagamento é MANUAL (record 13o_pagamentos) — quando a
 * parcela está registrada como paga no ano, o alerta correspondente NÃO é
 * gerado. NENHUM valor de 13º é calculado aqui.
 */
import { dataBR } from './ccFerias'

export interface Parcela13oRecord {
  id: string | null
  participanteId: string
  ano: number
  parcela: 1 | 2
  pagaEm: string // YYYY-MM-DD
  created?: string
}

/** Último dia para a 1ª parcela (30 de novembro) e para a 2ª (20 de dezembro). */
export const PRAZO_PRIMEIRA_PARCELA = (ano: number) => `${ano}-11-30`
export const PRAZO_SEGUNDA_PARCELA = (ano: number) => `${ano}-12-20`

/** Dias restantes até um prazo YMD (negativo = já passou). */
function diasAte(prazo: string, hoje: string): number {
  const [ya, ma] = prazo.split('-').map(Number)
  const [yb, mb, db] = hoje.split('-').map(Number)
  return Math.round((Date.UTC(ya, ma - 1, 30 - 0, 0, 0, 0) - Date.UTC(yb, mb - 1, db)) / 86400000)
}

/** Janelas de antecedência dos alertas de 13º (mesma lógica de férias). */
const JANELAS_13 = [90, 60, 30]

export type Alerta13o = {
  colaborador: string
  parcela: 1 | 2
  mensagem: string
  diasRestantes: number
  urgencia: 'informativo' | 'critico'
}

/**
 * Alertas do 13º do ANO CORRENTE. Só o colaborador com admissão cadastrada
 * entra (sem admissão não há vínculo a alertar). Quando a parcela já está
 * paga (registro manual), o alerta não aparece.
 */
export function alertasDecimoTerceiro(
  colaborador: string,
  participanteId: string,
  pagos: Parcela13oRecord[],
  hojeYmdOverride?: string,
): Alerta13o[] {
  const hoje = hojeYmdOverride ?? hojeYMD()
  const ano = Number(hoje.slice(0, 4))
  const saida: Alerta13o[] = []
  const itens: Array<{ parcela: 1 | 2; prazo: string; rotulo: string }> = [
    {
      parcela: 1,
      prazo: PRAZO_PRIMEIRA_PARCELA(ano),
      rotulo: '1ª parcela do 13º',
    },
    { parcela: 2, prazo: PRAZO_SEGUNDA_PARCELA(ano), rotulo: '2ª parcela do 13º' },
  ]
  for (const it of itens) {
    const pago = pagos.some(
      (p) => p.participanteId === participanteId && p.ano === ano && p.parcela === it.parcela,
    )
    if (pago) continue
    const dias = diasAte(it.prazo, hoje)
    if (dias < 0 || dias > 90) continue
    const urgencia: Alerta13o['urgencia'] = dias <= 30 ? 'critico' : 'informativo'
    saida.push({
      colaborador,
      parcela: it.parcela,
      mensagem:
        it.rotulo +
        ' — vence em ' +
        dataBR(it.prazo) +
        (dias === 0 ? ' (hoje).' : ` (${dias} dia(s)).`),
      diasRestantes: dias,
      urgencia,
    })
  }
  return saida
}

function hojeYMD(): string {
  const d = new Date()
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  )
}

/** Validação do registro manual de pagamento (mensagem ou null = ok). */
export function validarPagamento13o(
  parcela: 1 | 2,
  pagaEm: string,
  anoAtual: number,
): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(pagaEm)) return 'Informe a data do pagamento.'
  if (Number(pagaEm.slice(0, 4)) !== anoAtual) {
    return 'O pagamento deve ser do ano corrente (' + anoAtual + ').'
  }
  if (parcela === 1 && pagaEm > PRAZO_PRIMEIRA_PARCELA(anoAtual)) {
    return 'A 1ª parcela não pode ter sido paga depois de 30/11.'
  }
  if (parcela === 2 && pagaEm > PRAZO_SEGUNDA_PARCELA(anoAtual)) {
    return 'A 2ª parcela não pode ter sido paga depois de 20/12.'
  }
  return null
}

/* ========================================================================
 * BUILD B1a — MOTOR DA PRIMEIRA PARCELA DO 13º (núcleo matemático puro)
 * ========================================================================
 * Biblioteca PURA (sem banco, sem interface, sem persistência): calcula a
 * PRIMEIRA PARCELA do 13º salário para QUALQUER colaborador e QUALQUER ano
 * (inclusive admissões em 2027+) — tudo por PARÂMETROS; nenhuma regra por
 * funcionário ou por ano fixada no código, e nenhum parâmetro de nome/id
 * influencia o resultado.
 *
 * Regras implementadas AQUI (e em nenhum outro lugar):
 *  - AVOS: mês com ≥ 15 dias de vínculo = 1 avo. Dois critérios explícitos:
 *      (a) 'projetados' → avos PROJETADOS até dezembro do ano de referência;
 *      (b) 'adquiridos' → avos ADQUIRIDOS até a competência informada.
 *    Ajuste manual do gestor (com justificativa) substitui a quantidade e é
 *    registrado na memória — NUNCA altera a admissão.
 *  - MÉDIAS (comissões e DSR, separadas): competências COM vínculo da
 *    admissão até a competência de corte, INCLUINDO o mês parcial da
 *    admissão (que entra na média mas NÃO gera avo). Competência válida SEM
 *    variável integra o divisor com valor ZERO (zero real). Competência
 *    AUSENTE/insuficiente é PENDÊNCIA — não é zero, não integra o divisor.
 *    O período das médias é independente do período dos avos. Descontos e
 *    rubricas não remuneratórias não entram (a origem dos dados filtra;
 *    valor negativo é recusado pelo motor).
 *  - PRIMEIRA PARCELA: fator = avos ÷ 24.
 *      fixa      = ARRED(salário contratual de referência × fator; 2)
 *      comissões = ARRED(média comissões × fator; 2)
 *      DSR       = ARRED(média DSR × fator; 2)
 *      total     = soma das três rubricas JÁ arredondadas.
 *    ARRED estilo Excel (meio centavo para cima). As médias guardam
 *    precisão plena (fração exata em aritmética inteira/BigInt) e só as
 *    rubricas finais são arredondadas.
 *  - MEMÓRIA DE CÁLCULO devolvida no resultado (ver MemoriaPrimeiraParcela).
 *  - NÃO implementa nesta etapa: 2ª parcela, ajuste posterior, INSS/IRRF,
 *    interface, persistência nem recibos.
 */

/** Dias mínimos de vínculo no mês para o mês contar como avo. */
export const DIAS_MINIMOS_AVO = 15

/** Divisor do fator da primeira parcela (avos ÷ 24). */
export const DIVISOR_AVOS = 24

export type CriterioAvos = 'projetados' | 'adquiridos' | 'ajuste_manual'

/** Variável de uma competência (reais) — só rubricas remuneratórias. */
export interface VariavelCompetencia {
  /** Mês 1..12. */
  mes: number
  ano: number
  /** Comissão paga na competência (reais; 0 = zero real, competência válida). */
  comissao: number
  /** DSR sobre comissões da competência (reais). */
  dsr: number
  /** true = competência com dados insuficientes → pendência (não integra). */
  insuficiente?: boolean
}

export interface EntradaPrimeiraParcela {
  /** Data de início do vínculo (Cadastro Funcional), YYYY-MM-DD. */
  admissaoYmd: string
  /** Ano do 13º calculado. */
  anoReferencia: number
  /** Salário contratual de referência (reais). */
  salarioContratual: number
  /** Critério dos avos: projetados até dez/ano OU adquiridos até a competência. */
  criterioAvos: 'projetados' | 'adquiridos'
  /** Obrigatório quando criterioAvos = 'adquiridos'. */
  avosAteCompetencia?: { mes: number; ano: number } | null
  /** Competência de corte das médias (ex.: nov/2026 → out/2026). */
  corteMedias: { mes: number; ano: number }
  /** Competência de pagamento (metadado da memória). */
  competenciaPagamento?: { mes: number; ano: number } | null
  /** Variáveis por competência (comissões e DSR, reais). */
  variaveis: VariavelCompetencia[]
  /** Ajuste manual de avos pelo gestor, com justificativa obrigatória. */
  ajusteAvos?: { avos: number; justificativa: string } | null
}

/** Um mês da janela de avos, com os dias de vínculo que nele houve. */
export interface MesAvo {
  competencia: string // YYYY-MM
  diasVinculo: number
  /** true quando o mês não está completo por causa da admissão. */
  mesParcial: boolean
  computado: boolean
}

/** Uma competência da janela das médias (incluída ou pendente). */
export interface CompetenciaMedia {
  competencia: string // YYYY-MM
  status: 'incluida' | 'pendente'
  /** Centavos; null quando pendente. */
  comissaoCentavos: number | null
  dsrCentavos: number | null
  motivoPendencia?: string
}

export interface MediaVariavel {
  totalCentavos: number
  divisor: number
  /** Média em centavos ARREDONDADA só para exibição; o cálculo usa a fração exata. */
  mediaCentavos: number
}

/** Memória de cálculo completa da primeira parcela. */
export interface MemoriaPrimeiraParcela {
  admissaoUtilizada: string
  anoReferencia: number
  competenciaPagamento: string | null
  criterioAvos: CriterioAvos
  criterioDescricao: string
  avosProjetados: number
  avosAdquiridos: number
  avosUtilizados: number
  ajusteManual: { avos: number; justificativa: string } | null
  janelaAvo: { inicio: string; fim: string }
  mesesAvo: MesAvo[]
  competenciasMedias: CompetenciaMedia[]
  medias: { comissao: MediaVariavel; dsr: MediaVariavel }
  pendencias: Array<{ competencia: string; motivo: string }>
  rubricas: { fixaCentavos: number; comissaoCentavos: number; dsrCentavos: number }
  totalPrimeiraParcelaCentavos: number
}

export type ResultadoPrimeiraParcela =
  | { ok: true; erro: null; memoria: MemoriaPrimeiraParcela }
  | { ok: false; erro: string; memoria: null }

const pad2 = (n: number) => String(n).padStart(2, '0')
const comp = (mes: number, ano: number) => `${ano}-${pad2(mes)}`
const ultimoDia = (ano: number, mes: number) => new Date(ano, mes, 0).getDate()

/** Divisão inteira com arredondamento HALF-UP (estilo ARRED do Excel). */
function halfUp(numerador: bigint, denominador: bigint): bigint {
  if (denominador <= 0n) return 0n
  return (numerador * 2n + denominador) / (denominador * 2n)
}

/** Dias de vínculo dentro do mês (mês da admissão = parcial). */
function diasVinculoNoMes(
  admissao: { ano: number; mes: number; dia: number },
  ano: number,
  mes: number,
): number {
  const ultimo = ultimoDia(ano, mes)
  if (ano === admissao.ano && mes === admissao.mes) {
    return Math.max(0, ultimo - admissao.dia + 1)
  }
  return ultimo
}

/** Avos de uma janela de competências (mês com ≥ 15 dias de vínculo). */
function avosDaJanela(
  admissao: { ano: number; mes: number; dia: number },
  inicio: { mes: number; ano: number },
  fim: { mes: number; ano: number },
): { avos: number; meses: MesAvo[]; janela: { inicio: string; fim: string } } {
  const meses: MesAvo[] = []
  let avos = 0
  let [a, m] = [inicio.ano, inicio.mes]
  let guard = 0
  while ((a < fim.ano || (a === fim.ano && m <= fim.mes)) && guard < 1200) {
    const dias = diasVinculoNoMes(admissao, a, m)
    const computado = dias >= DIAS_MINIMOS_AVO
    if (computado) avos++
    meses.push({
      competencia: comp(m, a),
      diasVinculo: dias,
      mesParcial: a === admissao.ano && m === admissao.mes,
      computado,
    })
    if (m === 12) {
      a++
      m = 1
    } else {
      m++
    }
    guard++
  }
  return {
    avos,
    meses,
    janela: { inicio: comp(inicio.mes, inicio.ano), fim: comp(fim.mes, fim.ano) },
  }
}

/**
 * Núcleo do motor da PRIMEIRA PARCELA do 13º. Recebe tudo por parâmetro
 * (admissão do Cadastro Funcional, salário contratual, variáveis por
 * competência, critério dos avos, corte das médias) e devolve o resultado
 * com a memória de cálculo completa. Não muta nada e não toca no banco.
 */
export function calcularPrimeiraParcela13o(
  entrada: EntradaPrimeiraParcela,
): ResultadoPrimeiraParcela {
  if (entrada === null || typeof entrada !== 'object') {
    return { ok: false, erro: 'Entrada ausente ou inválida.', memoria: null }
  }

  // Admissão (YYYY-MM-DD).
  const admissaoStr = String(entrada.admissaoYmd ?? '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(admissaoStr)) {
    return {
      ok: false,
      erro: 'Data de admissão inválida: informe a data de início do vínculo (AAAA-MM-DD).',
      memoria: null,
    }
  }
  const [adAno, adMes, adDia] = admissaoStr.split('-').map(Number)
  if (adMes < 1 || adMes > 12 || adDia < 1 || adDia > 31) {
    return {
      ok: false,
      erro: 'Data de admissão inválida: mês ou dia fora do calendário.',
      memoria: null,
    }
  }
  const admissao = { ano: adAno, mes: adMes, dia: adDia }

  // Ano de referência.
  const ano = entrada.anoReferencia
  if (typeof ano !== 'number' || !Number.isInteger(ano) || ano < 1900 || ano > 2999) {
    return { ok: false, erro: 'Ano de referência inválido.', memoria: null }
  }
  if (admissao.ano > ano) {
    return {
      ok: false,
      erro: `Sem vínculo no ano de referência: a admissão (${admissaoStr}) é posterior a ${ano}.`,
      memoria: null,
    }
  }

  // Salário contratual de referência.
  const salario = entrada.salarioContratual
  if (typeof salario !== 'number' || !Number.isFinite(salario) || salario <= 0) {
    return {
      ok: false,
      erro: 'Salário contratual ausente ou inválido: informe o salário de referência (maior que zero).',
      memoria: null,
    }
  }
  const salarioCentavos = Math.round(salario * 100)
  if (salarioCentavos <= 0) {
    return {
      ok: false,
      erro: 'Salário inválido: não foi possível converter para centavos.',
      memoria: null,
    }
  }

  // Competência de corte das médias.
  const corte = entrada.corteMedias
  if (
    !corte ||
    typeof corte.mes !== 'number' ||
    corte.mes < 1 ||
    corte.mes > 12 ||
    typeof corte.ano !== 'number' ||
    !Number.isInteger(corte.ano)
  ) {
    return { ok: false, erro: 'Competência de corte das médias inválida.', memoria: null }
  }

  // Critério dos avos.
  const criterio = entrada.criterioAvos
  if (criterio !== 'projetados' && criterio !== 'adquiridos') {
    return {
      ok: false,
      erro: "Critério dos avos inválido: use 'projetados' (até dez/ano) ou 'adquiridos' (até a competência informada).",
      memoria: null,
    }
  }
  let avosAte = { mes: 12, ano }
  if (criterio === 'adquiridos') {
    const ate = entrada.avosAteCompetencia
    if (
      !ate ||
      typeof ate.mes !== 'number' ||
      ate.mes < 1 ||
      ate.mes > 12 ||
      typeof ate.ano !== 'number' ||
      !Number.isInteger(ate.ano)
    ) {
      return {
        ok: false,
        erro: "Critério 'adquiridos' exige a competência limite dos avos (avosAteCompetencia).",
        memoria: null,
      }
    }
    avosAte = { mes: ate.mes, ano: ate.ano }
  }

  // Variáveis (comissões e DSR) — recusa lixo; 0 é zero real (competência válida).
  const variaveis: Array<{
    competencia: string
    comissaoCentavos: number
    dsrCentavos: number
    insuficiente: boolean
  }> = []
  const lista = Array.isArray(entrada.variaveis) ? entrada.variaveis : []
  for (const v of lista) {
    if (!v || typeof v !== 'object') {
      return { ok: false, erro: 'Variável de competência inválida.', memoria: null }
    }
    if (
      typeof v.mes !== 'number' ||
      v.mes < 1 ||
      v.mes > 12 ||
      typeof v.ano !== 'number' ||
      !Number.isInteger(v.ano)
    ) {
      return {
        ok: false,
        erro: `Variável com competência inválida (${comp(v?.mes ?? 0, v?.ano ?? 0)}).`,
        memoria: null,
      }
    }
    for (const [campo, valor] of [
      ['comissao', v.comissao],
      ['dsr', v.dsr],
    ] as const) {
      if (typeof valor !== 'number' || !Number.isFinite(valor) || valor < 0) {
        return {
          ok: false,
          erro: `Variável de ${comp(v.mes, v.ano)} com ${campo} inválido: informe um valor maior ou igual a zero.`,
          memoria: null,
        }
      }
    }
    variaveis.push({
      competencia: comp(v.mes, v.ano),
      comissaoCentavos: Math.round(v.comissao * 100),
      dsrCentavos: Math.round(v.dsr * 100),
      insuficiente: v.insuficiente === true,
    })
  }
  const porCompetencia = new Map(variaveis.map((v) => [v.competencia, v]))

  // Ajuste manual de avos (com justificativa).
  let ajuste: { avos: number; justificativa: string } | null = null
  if (entrada.ajusteAvos) {
    const { avos, justificativa } = entrada.ajusteAvos
    if (typeof avos !== 'number' || !Number.isInteger(avos) || avos < 0 || avos > 12) {
      return {
        ok: false,
        erro: 'Ajuste manual de avos inválido: informe de 0 a 12 avos.',
        memoria: null,
      }
    }
    const just = String(justificativa ?? '').trim()
    if (!just) {
      return {
        ok: false,
        erro: 'Ajuste manual de avos exige justificativa do gestor.',
        memoria: null,
      }
    }
    ajuste = { avos, justificativa: just }
  }

  // ---- AVOS -------------------------------------------------------------
  // Janela dos avos: dentro do ano de referência; começa no mês da admissão
  // (quando o vínculo começou no próprio ano) ou em janeiro.
  const inicioAvo = admissao.ano === ano ? { mes: admissao.mes, ano } : { mes: 1, ano }
  const fimProjetados = { mes: 12, ano }
  const proj = avosDaJanela(admissao, inicioAvo, fimProjetados)
  const fimAdquiridos =
    avosAte.ano > ano
      ? fimProjetados
      : avosAte.ano < ano
        ? { mes: 0, ano }
        : { mes: avosAte.mes, ano }
  const adq = avosDaJanela(admissao, inicioAvo, fimAdquiridos)

  let criterioUsado: CriterioAvos = criterio
  let avosUtilizados: number
  let janelaAvo = proj.janela
  if (ajuste) {
    criterioUsado = 'ajuste_manual'
    avosUtilizados = ajuste.avos
    janelaAvo = { inicio: comp(admissao.mes, admissao.ano), fim: 'ajustado manualmente' }
  } else if (criterio === 'projetados') {
    avosUtilizados = proj.avos
  } else {
    avosUtilizados = adq.avos
    janelaAvo = adq.janela
  }

  const criterioDescricao = ajuste
    ? `Ajuste manual do gestor: ${ajuste.avos} avo(s) — justificativa: "${ajuste.justificativa}" (base: ${proj.avos} projetados até dez/${ano}; ${adq.avos} adquiridos).`
    : criterio === 'projetados'
      ? `Avos projetados até dez/${ano} — meses com pelo menos ${DIAS_MINIMOS_AVO} dias de vínculo (${proj.avos} avo(s)).`
      : `Avos adquiridos até ${comp(avosAte.mes, avosAte.ano)} — meses com pelo menos ${DIAS_MINIMOS_AVO} dias de vínculo (${adq.avos} avo(s)).`

  if (avosUtilizados === 0) {
    return {
      ok: false,
      erro: `Nenhum avo computado para ${ano} com o critério informado — a primeira parcela não é devida.`,
      memoria: null,
    }
  }
  if (avosUtilizados > 12) {
    return { ok: false, erro: 'Avos não podem exceder 12.', memoria: null }
  }

  // ---- MÉDIAS (janela independente: da admissão até o corte) -------------
  const competenciasMedias: CompetenciaMedia[] = []
  const pendencias: Array<{ competencia: string; motivo: string }> = []
  let totalComissao = 0n
  let totalDsr = 0n
  let divisor = 0
  let [aM, mM] = [admissao.ano, admissao.mes]
  let guard = 0
  while ((aM < corte.ano || (aM === corte.ano && mM <= corte.mes)) && guard < 1200) {
    const chave = comp(mM, aM)
    const v = porCompetencia.get(chave)
    if (!v) {
      competenciasMedias.push({
        competencia: chave,
        status: 'pendente',
        comissaoCentavos: null,
        dsrCentavos: null,
        motivoPendencia:
          'Competência ausente (sem lançamento de variável) — não integra o divisor.',
      })
      pendencias.push({
        competencia: chave,
        motivo: 'Competência ausente (sem lançamento de variável) — não integra o divisor.',
      })
    } else if (v.insuficiente) {
      competenciasMedias.push({
        competencia: chave,
        status: 'pendente',
        comissaoCentavos: null,
        dsrCentavos: null,
        motivoPendencia: 'Competência com dados insuficientes — não integra o divisor.',
      })
      pendencias.push({
        competencia: chave,
        motivo: 'Competência com dados insuficientes — não integra o divisor.',
      })
    } else {
      // Competência válida: integra o divisor (zero informado = zero real).
      competenciasMedias.push({
        competencia: chave,
        status: 'incluida',
        comissaoCentavos: v.comissaoCentavos,
        dsrCentavos: v.dsrCentavos,
      })
      totalComissao += BigInt(v.comissaoCentavos)
      totalDsr += BigInt(v.dsrCentavos)
      divisor++
    }
    if (mM === 12) {
      aM++
      mM = 1
    } else {
      mM++
    }
    guard++
  }

  if (divisor === 0) {
    return {
      ok: false,
      erro:
        pendencias.length > 0
          ? `Nenhuma competência válida nas médias (${pendencias.length} pendência(s)) — não é possível calcular a média.`
          : 'Nenhuma competência com vínculo na janela das médias — não é possível calcular a média.',
      memoria: null,
    }
  }

  const mediaComissao = halfUp(totalComissao, BigInt(divisor))
  const mediaDsr = halfUp(totalDsr, BigInt(divisor))

  // ---- RUBRICAS (fator = avos ÷ 24; só as rubricas finais são arredondadas)
  const denAvo = BigInt(DIVISOR_AVOS)
  const fixaCentavos = Number(halfUp(BigInt(salarioCentavos) * BigInt(avosUtilizados), denAvo))
  const denVar = denAvo * BigInt(divisor)
  const comissaoCentavos = Number(halfUp(totalComissao * BigInt(avosUtilizados), denVar))
  const dsrCentavos = Number(halfUp(totalDsr * BigInt(avosUtilizados), denVar))
  const totalCentavos = fixaCentavos + comissaoCentavos + dsrCentavos

  const memoria: MemoriaPrimeiraParcela = {
    admissaoUtilizada: admissaoStr,
    anoReferencia: ano,
    competenciaPagamento: entrada.competenciaPagamento
      ? comp(entrada.competenciaPagamento.mes, entrada.competenciaPagamento.ano)
      : null,
    criterioAvos: criterioUsado,
    criterioDescricao,
    avosProjetados: proj.avos,
    avosAdquiridos: adq.avos,
    avosUtilizados,
    ajusteManual: ajuste,
    janelaAvo,
    mesesAvo: proj.meses,
    competenciasMedias,
    medias: {
      comissao: {
        totalCentavos: Number(totalComissao),
        divisor,
        mediaCentavos: Number(mediaComissao),
      },
      dsr: { totalCentavos: Number(totalDsr), divisor, mediaCentavos: Number(mediaDsr) },
    },
    pendencias,
    rubricas: { fixaCentavos, comissaoCentavos, dsrCentavos },
    totalPrimeiraParcelaCentavos: totalCentavos,
  }
  return { ok: true, erro: null, memoria }
}
