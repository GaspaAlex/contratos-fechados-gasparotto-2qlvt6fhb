/**
 * 13º SALÁRIO — INTEGRAÇÃO (Build B2a.1): CLASSIFICAÇÃO DE COMPETÊNCIAS
 * ========================================================================
 * Função PURA (sem banco, sem interface, sem persistência): recebe por
 * PARÂMETRO a lista de contracheques do ano com seus lançamentos, os salários
 * vigentes, a admissão (Cadastro Funcional, já pronta) e a data de referência
 * (opcional — default: agora; testes sempre passam data fixa) e classifica cada
 * competência do ano (jan–dez):
 *
 *   preenchida_com_variaveis — registro com lançamento de comissão/DSR na grade
 *   preenchida_sem_variaveis — registro com lançamentos de outras naturezas ou
 *                              salário definido, mas ZERO comissão/DSR
 *   vazia                    — registro existe mas NENHUM lançamento de
 *                              qualquer natureza (mesmo com salário cadastrado)
 *   ausente                  — sem registro em cc_contracheques
 *                              (exigível = mês <= mês de referência)
 *   anterior_admissao        — competência anterior ao início do vínculo
 *   futura                   — competência posterior ao mês de referência
 *
 * Regras desta extração:
 *  - Comissão e DSR saem EXCLUSIVAMENTE da grade de lançamentos:
 *    natureza_tipo = 'vencimento' e natureza começando (normalizada, sem
 *    acento/caixa) por 'comissao' (Comissão, Comissão informada manualmente) ou
 *    'dsr' (DSR sobre comissões). O campo origem NÃO é usado para filtrar.
 *  - Status fechado/pago com salário válido gravado confirma zero quando não há lançamentos.
 *    Rascunhos sem lançamentos permanecem vazios. Grade existente mantém precedência.
 *  - Snapshots (comissao_ativa / comissao_total / dsr_total) são só
 *    INFORMATIVOS: comissao_ativa=false gera apenas a nota "fonte: grade";
 *    comissao_ativa=true divergente gera aviso informativo; NUNCA somam nem
 *    substituem os valores da grade.
 *  - Valores monetários em REAIS (number), como vêm do banco; a soma interna é
 *    feita em centavos para evitar ruído de ponto flutuante.
 *  - Genérico: qualquer colaborador, qualquer ano.
 *
 * FORA DO ESCOPO desta build (B2a.2/B2b): carregarBase13o (leitura do banco) e
 * calcular13o (chamada dos motores ccDecimoTerceiro/ccTributosDecimo). Nenhuma
 * fórmula dos motores é duplicada aqui.
 */

/** Classificação de uma competência do ano para o 13º. */
export type ClassificacaoCompetencia =
  | 'preenchida_com_variaveis'
  | 'preenchida_sem_variaveis'
  | 'vazia'
  | 'ausente'
  | 'anterior_admissao'
  | 'futura'

/** Um lançamento da grade (cc_lancamentos), já resolvido por competência. */
export interface LancamentoEntrada {
  /** Nome da natureza (texto livre; comparação normaliza caixa/acento). */
  natureza: string | null
  /** 'vencimento' | 'desconto' (só vencimento entra). */
  natureza_tipo: string | null
  /** Reais, como vem do banco (null tratado como 0). */
  valor: number | null
  /** IGNORADO nesta extração (não filtra). */
  origem?: string | null
}

/** Um contracheque (cc_contracheques) com a sua grade. */
export interface ContrachequeEntrada {
  competencia_mes: number
  competencia_ano: number
  /** Fechado/pago confirma competência sem lançamentos quando o salário gravado é válido. */
  status?: string | null
  /** Snapshot informativo (nunca soma nem substitui a grade). */
  comissao_ativa?: boolean | null
  comissao_total?: number | null
  dsr_total?: number | null
  /** Salário definido no próprio contracheque (opcional). */
  salario_base?: number | null
  salario_nao_cadastrado?: boolean | null
  lancamentos: LancamentoEntrada[]
}

/** Vigência de salário (cc_salarios) para saber se o mês tem salário definido. */
export interface SalarioVigenciaEntrada {
  valor: number
  /** YYYY-MM-DD. */
  vigencia_inicio: string
  /** YYYY-MM-DD ou null/ausente = vigente indefinidamente. */
  vigencia_fim?: string | null
}

export interface EntradaClassificacao {
  /** Ano do 13º (competências jan–dez deste ano). */
  ano: number
  /** Admissão do Cadastro Funcional (YYYY-MM-DD) — opcional. */
  admissaoYmd?: string | null
  /** Data de referência YYYY-MM-DD (default: agora; testes passam data fixa). */
  dataReferenciaYmd?: string | null
  contracheques: ContrachequeEntrada[]
  salarios?: SalarioVigenciaEntrada[]
}

/** Uma competência classificada, com os valores extraídos da grade. */
export interface CompetenciaClassificada {
  /** YYYY-MM. */
  competencia: string
  mes: number
  ano: number
  classificacao: ClassificacaoCompetencia
  /** Existe registro em cc_contracheques para a competência. */
  temRegistro: boolean
  /** Exigível (mês <= mês de referência) e ainda sem variáveis → pendência. */
  pendenciaExigivel: boolean
  /** Comissão extraída da grade (reais; 0 quando não há). */
  comissao: number
  /** DSR extraído da grade (reais; 0 quando não há). */
  dsr: number
  avisos: string[]
  notas: string[]
}

export interface Classificacao13o {
  ano: number
  /** Data de referência efetivamente usada (YYYY-MM-DD). */
  dataReferenciaYmd: string
  /** Mês de referência (1..12) extraído da data. */
  mesReferencia: number
  /** Admissão usada (YYYY-MM-DD) ou null. */
  admissaoYmd: string | null
  competencias: CompetenciaClassificada[]
  /** Totais extraídos da grade (reais) e em centavos (inteiros). */
  totais: {
    comissao: number
    dsr: number
    comissaoCentavos: number
    dsrCentavos: number
  }
  /** Quantidade de competências por classificação. */
  resumo: Record<ClassificacaoCompetencia, number>
  /** Avisos informativos agregados (snapshots divergentes etc.). */
  avisos: string[]
  /** Notas agregadas (fonte: grade etc.) — não são alerta. */
  notas: string[]
}

export type ResultadoClassificacao =
  | { ok: true; erro: null; classificacao: Classificacao13o }
  | { ok: false; erro: string; classificacao: null }

const pad2 = (n: number) => String(n).padStart(2, '0')
const comp = (mes: number, ano: number) => `${ano}-${pad2(mes)}`

/** Normaliza texto: sem acento, minúsculo, espaços colapsados. */
function normalizar(texto: string | null | undefined): string {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

/** Último dia do mês (YYYY-MM-DD) para comparar vigências. */
function ultimoDiaYmd(ano: number, mes: number): string {
  const dia = new Date(ano, mes, 0).getDate()
  return `${ano}-${pad2(mes)}-${pad2(dia)}`
}

/** Reais (number) com vírgula, para mensagens informativas. */
function fmtReais(centavos: number): string {
  return (centavos / 100).toFixed(2).replace('.', ',')
}

function hojeYMD(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

const RESUMO_VAZIO = (): Record<ClassificacaoCompetencia, number> => ({
  preenchida_com_variaveis: 0,
  preenchida_sem_variaveis: 0,
  vazia: 0,
  ausente: 0,
  anterior_admissao: 0,
  futura: 0,
})

/**
 * Classifica as 12 competências do ano e extrai comissão/DSR da grade.
 * Pura: não lê banco, não muta os parâmetros. Validação no mesmo espírito dos
 * motores (erro descritivo, nunca um valor errado).
 */
export function classificarCompetencias(entrada: EntradaClassificacao): ResultadoClassificacao {
  if (entrada === null || typeof entrada !== 'object') {
    return { ok: false, erro: 'Entrada ausente ou inválida.', classificacao: null }
  }

  // Ano de referência.
  const ano = entrada.ano
  if (typeof ano !== 'number' || !Number.isInteger(ano) || ano < 1900 || ano > 2999) {
    return { ok: false, erro: 'Ano de referência inválido.', classificacao: null }
  }

  // Data de referência (default: agora).
  const refStr = String(entrada.dataReferenciaYmd ?? '').trim() || hojeYMD()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(refStr)) {
    return {
      ok: false,
      erro: 'Data de referência inválida: informe uma data AAAA-MM-DD.',
      classificacao: null,
    }
  }
  const [refAno, refMes] = refStr.split('-').map(Number)
  if (refMes < 1 || refMes > 12) {
    return {
      ok: false,
      erro: 'Data de referência inválida: mês fora do calendário.',
      classificacao: null,
    }
  }

  // Admissão (opcional).
  let admissao: { ano: number; mes: number } | null = null
  const admissaoStr = String(entrada.admissaoYmd ?? '').trim()
  if (admissaoStr) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(admissaoStr)) {
      return {
        ok: false,
        erro: 'Data de admissão inválida: informe o início do vínculo (AAAA-MM-DD) ou omita o campo.',
        classificacao: null,
      }
    }
    const [adAno, adMes] = admissaoStr.split('-').map(Number)
    if (adMes < 1 || adMes > 12) {
      return {
        ok: false,
        erro: 'Data de admissão inválida: mês fora do calendário.',
        classificacao: null,
      }
    }
    admissao = { ano: adAno, mes: adMes }
  }

  // Contracheques do ano, agrupados por competência (duplicidade = aviso).
  const porCompetencia = new Map<
    number,
    { snapshot: ContrachequeEntrada; lancamentos: LancamentoEntrada[]; duplicados: number }
  >()
  const lista = Array.isArray(entrada.contracheques) ? entrada.contracheques : []
  for (const cc of lista) {
    if (!cc || typeof cc !== 'object') {
      return { ok: false, erro: 'Contracheque inválido.', classificacao: null }
    }
    if (
      typeof cc.competencia_mes !== 'number' ||
      cc.competencia_mes < 1 ||
      cc.competencia_mes > 12 ||
      typeof cc.competencia_ano !== 'number' ||
      !Number.isInteger(cc.competencia_ano)
    ) {
      return {
        ok: false,
        erro: `Contracheque com competência inválida (${comp(cc?.competencia_mes ?? 0, cc?.competencia_ano ?? 0)}).`,
        classificacao: null,
      }
    }
    if (cc.competencia_ano !== ano) continue // fora do ano de referência
    const existente = porCompetencia.get(cc.competencia_mes)
    if (existente) {
      existente.lancamentos.push(...(Array.isArray(cc.lancamentos) ? cc.lancamentos : []))
      existente.duplicados++
      continue
    }
    porCompetencia.set(cc.competencia_mes, {
      snapshot: cc,
      lancamentos: Array.isArray(cc.lancamentos) ? cc.lancamentos : [],
      duplicados: 0,
    })
  }

  // Vigências de salário (para "salário definido" em competências sem lançamentos).
  const salarios = Array.isArray(entrada.salarios) ? entrada.salarios : []
  const salarioDefinidoNoMes = (mes: number): boolean => {
    const primeiroDia = `${ano}-${pad2(mes)}-01`
    const ultimoDia = ultimoDiaYmd(ano, mes)
    for (const s of salarios) {
      if (!s || typeof s !== 'object') continue
      if (typeof s.valor !== 'number' || !Number.isFinite(s.valor) || s.valor <= 0) continue
      const ini = String(s.vigencia_inicio ?? '').slice(0, 10)
      if (!/^\d{4}-\d{2}-\d{2}$/.test(ini) || ini > ultimoDia) continue
      const fimBruto = s.vigencia_fim == null ? null : String(s.vigencia_fim).slice(0, 10)
      if (fimBruto && /^\d{4}-\d{2}-\d{2}$/.test(fimBruto) && fimBruto < primeiroDia) continue
      return true
    }
    return false
  }

  // ---- CLASSIFICAÇÃO MÊS A MÊS -------------------------------------------
  const competencias: CompetenciaClassificada[] = []
  const resumo = RESUMO_VAZIO()
  const avisos: string[] = []
  const notas: string[] = []
  let totalComissaoCentavos = 0
  let totalDsrCentavos = 0

  for (let mes = 1; mes <= 12; mes++) {
    const avisosMes: string[] = []
    const notasMes: string[] = []
    const chave = comp(mes, ano)
    const registro = porCompetencia.get(mes)

    const isExigivel = ano < refAno || (ano === refAno && mes <= refMes)
    const isFutura = ano > refAno || (ano === refAno && mes > refMes)
    const isAnteriorAdmissao =
      !!admissao && (admissao.ano > ano || (admissao.ano === ano && mes < admissao.mes))

    let classificacao: ClassificacaoCompetencia
    let comissaoCentavos = 0
    let dsrCentavos = 0
    let temRegistro = false
    let temVariaveis = false
    let temLancamentos = false

    if (registro) {
      temRegistro = true
      for (const l of registro.lancamentos) {
        if (!l || typeof l !== 'object') continue
        temLancamentos = true
        // Extração EXCLUSIVA da grade: vencimento + natureza de comissão/DSR.
        if (normalizar(l.natureza_tipo) !== 'vencimento') continue
        const nat = normalizar(l.natureza)
        const valorCentavos = Math.round(
          (typeof l.valor === 'number' && Number.isFinite(l.valor) ? l.valor : 0) * 100,
        )
        if (nat.startsWith('dsr')) {
          temVariaveis = true
          dsrCentavos += valorCentavos
        } else if (nat.startsWith('comissao')) {
          temVariaveis = true
          comissaoCentavos += valorCentavos
        }
      }

      if (isFutura) {
        classificacao = 'futura'
        notasMes.push(`Competência futura (${chave}) — não exigível em ${refStr}.`)
      } else if (isAnteriorAdmissao) {
        classificacao = 'anterior_admissao'
        notasMes.push(`Competência anterior à admissão (${chave}) — fora do vínculo.`)
      } else if (temVariaveis) {
        classificacao = 'preenchida_com_variaveis'
      } else if (temLancamentos) {
        classificacao = 'preenchida_sem_variaveis'
      } else if (
        (registro.snapshot.status === 'fechado' || registro.snapshot.status === 'pago') &&
        typeof registro.snapshot.salario_base === 'number' &&
        Number.isFinite(registro.snapshot.salario_base) &&
        registro.snapshot.salario_base > 0 &&
        registro.snapshot.salario_nao_cadastrado !== true
      ) {
        classificacao = 'preenchida_sem_variaveis'
      } else if (
        (registro.snapshot.salario_base != null &&
          registro.snapshot.salario_base > 0 &&
          registro.snapshot.salario_nao_cadastrado !== true) ||
        salarioDefinidoNoMes(mes)
      ) {
        // Registro sem NENHUM lançamento, mesmo com salário cadastrado → vazia.
        classificacao = 'vazia'
      } else {
        classificacao = 'vazia'
      }
      if (temLancamentos === false && classificacao === 'vazia') {
        notasMes.push(`Competência ${chave} com registro sem lançamentos (vazia).`)
      }
      if (registro.duplicados > 0) {
        avisosMes.push(
          `Competência ${chave} com ${registro.duplicados + 1} registros de contracheque — lançamentos somados.`,
        )
      }

      // ---- SNAPSHOT: apenas informativo (nunca soma nem substitui) ----
      const snap = registro.snapshot
      if (snap.comissao_ativa === false) {
        notasMes.push(`Snapshot de comissão inativo na competência ${chave} — fonte: grade.`)
      } else if (snap.comissao_ativa === true) {
        const snapCom =
          typeof snap.comissao_total === 'number' && Number.isFinite(snap.comissao_total)
            ? Math.round(snap.comissao_total * 100)
            : null
        const snapDsr =
          typeof snap.dsr_total === 'number' && Number.isFinite(snap.dsr_total)
            ? Math.round(snap.dsr_total * 100)
            : null
        if (snapCom != null && snapCom !== comissaoCentavos) {
          avisosMes.push(
            `Snapshot divergente na competência ${chave}: comissao_total (${fmtReais(snapCom)}) difere da grade (${fmtReais(comissaoCentavos)}) — prevalece a grade.`,
          )
        }
        if (snapDsr != null && snapDsr !== dsrCentavos) {
          avisosMes.push(
            `Snapshot divergente na competência ${chave}: dsr_total (${fmtReais(snapDsr)}) difere da grade (${fmtReais(dsrCentavos)}) — prevalece a grade.`,
          )
        }
      }
    } else if (isFutura) {
      classificacao = 'futura'
      notasMes.push(`Competência futura (${chave}) — não exigível em ${refStr}.`)
    } else if (isAnteriorAdmissao) {
      classificacao = 'anterior_admissao'
      notasMes.push(`Competência anterior à admissão (${chave}) — fora do vínculo.`)
    } else {
      classificacao = 'ausente'
      notasMes.push(`Competência ${chave} sem registro em cc_contracheques.`)
    }

    // Totais: SOMENTE competências com variáveis extraídas da grade e devidas
    // (futura/anterior_admissao têm valores visíveis mas não entram).
    if (temRegistro && classificacao === 'preenchida_com_variaveis') {
      totalComissaoCentavos += comissaoCentavos
      totalDsrCentavos += dsrCentavos
    }

    resumo[classificacao]++
    avisos.push(...avisosMes)
    notas.push(...notasMes)
    competencias.push({
      competencia: chave,
      mes,
      ano,
      classificacao,
      temRegistro,
      pendenciaExigivel: isExigivel && (classificacao === 'ausente' || classificacao === 'vazia'),
      comissao: comissaoCentavos / 100,
      dsr: dsrCentavos / 100,
      avisos: avisosMes,
      notas: notasMes,
    })
  }

  return {
    ok: true,
    erro: null,
    classificacao: {
      ano,
      dataReferenciaYmd: refStr,
      mesReferencia: refMes,
      admissaoYmd: admissaoStr || null,
      competencias,
      totais: {
        comissao: totalComissaoCentavos / 100,
        dsr: totalDsrCentavos / 100,
        comissaoCentavos: totalComissaoCentavos,
        dsrCentavos: totalDsrCentavos,
      },
      resumo,
      avisos,
      notas,
    },
  }
}
