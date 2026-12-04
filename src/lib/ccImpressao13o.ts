/** B4/B6: emissão de fatos ativos ou cálculos completos para conferência. Sem banco ou recálculo. */
import { formatarCentavos } from '@/lib/ccContracheque'
import type { HistoricoEventos13o } from '@/services/ccEventos13o'
import type {
  Composicao13o,
  ComposicaoSegundaComTributos13o,
  ComposicaoAjuste13o,
} from '@/lib/ccDecimoTerceiroComposicao'
import type { Base13o } from '@/lib/ccDecimoTerceiroBase'
import { semDescontoInssValido13o, type TabelaTributos13o } from '@/lib/ccTributosDecimo'
import {
  podeQuitar13o,
  podeRegistrarAjuste13o,
  type ModoAdiantamentos13o,
} from '@/lib/ccInterfacePagamentos13o'

type Linha = { rotulo: string; descricao: string; valor: number }
type Documento = {
  titulo: string
  ano: number
  nome: string
  data: string
  numero: number
  id: string
  admissao: string
  avos: string
  tabela: string
  vencimentos: Linha[]
  descontos: Linha[]
  totais: Linha[]
  destaque: Linha
  notas: string[]
  declaracao: string
  antesPagamento?: true
}
const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
const civil = (v: unknown): v is string =>
  typeof v === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(v + 'T00:00:00Z')) &&
  new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v
const dataBR = (v: unknown) => (civil(v) ? v.split('-').reverse().join('/') : '—')
function cents(v: unknown, negativo = false): number {
  if (
    typeof v !== 'number' ||
    !Number.isSafeInteger(v) ||
    Math.abs(v) > 100000000000 ||
    (!negativo && v < 0)
  )
    throw new Error('Memória financeira inválida. Impressão bloqueada.')
  return v
}
function exigir(
  ok: unknown,
  msg = 'Memória financeira inconsistente. Impressão bloqueada.',
): asserts ok {
  if (!ok) throw new Error(msg)
}
const linha = (rotulo: string, valor: unknown, descricao = '', negativo = false): Linha => ({
  rotulo,
  descricao,
  valor: cents(valor, negativo),
})
const avos = (v: unknown) =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 12 ? `${v}/12` : '—'
function tabela(t: any, ref: any): string {
  exigir(
    t &&
      ref &&
      typeof t.id === 'string' &&
      typeof t.versao === 'string' &&
      ['id', 'versao', 'competenciaInicio', 'competenciaFim'].every((k) => t[k] === ref[k]),
  )
  return `${t.versao} (${t.competenciaInicio} a ${t.competenciaFim})`
}
/** Usa APENAS o histórico validado e o ID do evento ativo. Não aceita valores da tela. */
export function prepararDocumento13o(h: HistoricoEventos13o, id: string): Documento {
  const e = h.eventos.find((x) => x.id === id)
  exigir(
    e &&
      h.ativos.some((x) => x.id === id) &&
      !h.eventos.some((x) => x.tipo === 'anulacao' && x.alvo === id) &&
      e.tipo !== 'anulacao',
    'Selecione um pagamento ou ajuste ativo. Simulações e registros anulados não geram recibo.',
  )
  exigir(
    e.ano === h.identidade.ano &&
      e.funcionario_id === h.identidade.funcionarioId &&
      e.vinculo_id === h.identidade.vinculoId &&
      e.dados?.confirmado === true &&
      typeof e.dados.nome === 'string' &&
      e.dados.nome.trim() &&
      civil(e.data_efetiva),
  )
  const v = cents(e.valor_centavos, e.tipo === 'ajuste'),
    m = e.dados.memoria
  const d: Documento = {
    titulo: '',
    ano: e.ano,
    nome: e.dados.nome,
    data: dataBR(e.data_efetiva),
    numero: e.numero,
    id: e.id,
    admissao: '—',
    avos: '—',
    tabela: '—',
    vencimentos: [],
    descontos: [],
    totais: [],
    destaque: linha('Valor registrado', v, '', true),
    notas: [],
    declaracao: '',
  }
  if (e.tipo === 'adiantamento') {
    exigir(v > 0)
    d.titulo = '13º SALÁRIO — ADIANTAMENTO'
    d.destaque = linha('Valor efetivamente pago', v)
    d.declaracao = 'Declaro ter recebido o adiantamento acima discriminado.'
    if (m === null) {
      exigir(
        typeof e.dados.justificativaDivergencia === 'string' &&
          e.dados.justificativaDivergencia.trim().length >= 5,
      )
      d.vencimentos = [linha('Adiantamento efetivamente pago', v)]
      d.notas.push(
        'Registro histórico sem memória remuneratória vinculada. Rubricas não reconstruídas.',
        'Justificativa registrada: ' + e.dados.justificativaDivergencia,
      )
    } else {
      exigir(m?.ano === e.ano && m.naoDefinitivo === false && m.memoria?.anoReferencia === e.ano)
      const r = m.memoria.rubricas
      const calculado = cents(m.totalPrimeiraParcelaCentavos)
      d.admissao = dataBR(m.memoria.admissaoUtilizada)
      d.avos = avos(m.memoria.avosUtilizados)
      const rub = [
        linha('Parcela fixa do 13º', r?.fixaCentavos),
        linha('Reflexo das comissões', r?.comissaoCentavos),
        linha('Reflexo do DSR', r?.dsrCentavos),
      ]
      exigir(
        rub.reduce((s, x) => s + x.valor, 0) === calculado &&
          m.memoria.totalPrimeiraParcelaCentavos === calculado,
      )
      if (calculado === v) d.vencimentos = rub
      else {
        exigir(
          typeof e.dados.justificativaDivergencia === 'string' &&
            e.dados.justificativaDivergencia.trim().length >= 5,
        )
        d.vencimentos = [linha('Adiantamento efetivamente pago', v)]
        d.totais = [
          ...rub.map((x) => ({ ...x, rotulo: 'Cálculo de referência: ' + x.rotulo })),
          linha('Total do cálculo de referência', calculado),
        ]
        d.notas.push(
          'O pagamento registrado diverge do cálculo de referência preservado. As rubricas de referência não representam a composição do pagamento.',
          'Justificativa registrada: ' + e.dados.justificativaDivergencia,
        )
      }
    }
    return d
  }
  if (e.tipo === 'quitacao') {
    const r = m?.remuneracao?.memoria,
      t = m?.memoriaTributaria
    exigir(
      h.quitacao?.id === id &&
        m?.matematicamenteCompleto === true &&
        m.remuneracao?.ano === e.ano &&
        r?.anoReferencia === e.ano &&
        t?.definitivo === true,
    )
    d.titulo = '13º SALÁRIO — SEGUNDA PARCELA'
    d.admissao = dataBR(r.admissaoUtilizada)
    d.avos = avos(r.avosDevidos)
    d.tabela = tabela(e.dados.tabela, t.tabelaAplicavel)
    d.vencimentos = [
      linha('Parcela fixa integral do 13º', r.rubricas?.fixaCentavos),
      linha('Reflexo das comissões', r.rubricas?.comissaoCentavos),
      linha('Reflexo do DSR', r.rubricas?.dsrCentavos),
    ]
    const bruto = cents(m.brutoCentavos),
      inss = cents(m.inssCentavos),
      irrf = cents(m.irrfCentavos),
      ad = cents(m.totalAdiantamentosSimuladosCentavos)
    exigir(
      d.vencimentos.reduce((s, x) => s + x.valor, 0) === bruto &&
        r.decimoTerceiroBrutoCentavos === bruto &&
        t.baseIntegralCentavos === bruto &&
        (t.semDescontoInss === undefined
          ? t.inss?.totalInssCentavos === inss
          : semDescontoInssValido13o(t.semDescontoInss) &&
            inss === 0 &&
            Number.isSafeInteger(t.inss?.totalInssCentavos) &&
            t.irrf?.deducoesLegais.inssCentavos === 0) &&
        t.irrf?.irrfFinalCentavos === irrf &&
        t.totalAdiantamentosCentavos === ad &&
        bruto - inss - irrf - ad === v &&
        m.saldoLiquidoSimuladoCentavos === v &&
        t.saldoLiquidoCentavos === v &&
        m.liquidoSemAdiantamentosCentavos === bruto - inss - irrf,
    )
    exigir(
      Array.isArray(e.dados.adiantamentosIds) &&
        Array.isArray(t.adiantamentos) &&
        t.adiantamentos.length === e.dados.adiantamentosIds.length &&
        e.dados.adiantamentosIds.length === h.adiantamentos.length &&
        e.dados.semAdiantamentosConfirmado === (h.adiantamentos.length === 0),
    )
    const anteriores: Linha[] = h.adiantamentos.map((a, i) => {
      exigir(
        a.id === e.dados.adiantamentosIds[i] &&
          a.tipo === 'adiantamento' &&
          h.ativos.some((x) => x.id === a.id) &&
          t.adiantamentos[i]?.valorCentavos === a.valor_centavos,
      )
      return linha(
        'Adiantamento do 13º',
        a.valor_centavos,
        `Evento #${a.numero} · ${dataBR(a.data_efetiva)}`,
      )
    })
    exigir(anteriores.reduce((s, x) => s + x.valor, 0) === ad)
    d.descontos = [
      linha('INSS sobre o 13º', inss, t.semDescontoInss ? 'Não retido' : ''),
      linha('IRRF sobre o 13º', irrf),
      ...anteriores,
    ]
    if (t.semDescontoInss)
      d.notas.push(
        `INSS calculado: ${formatarCentavos(cents(t.inss?.totalInssCentavos))}; não retido no pagamento. Não constitui isenção.`,
      )
    d.totais = [
      linha('13º bruto integral', bruto),
      linha('Total de descontos e adiantamentos', inss + irrf + ad),
    ]
    d.destaque = linha(v === 0 ? 'Quitação sem saldo' : 'Valor líquido efetivamente pago', v)
    d.declaracao =
      v === 0
        ? 'Ciência da quitação sem movimentação financeira.'
        : 'Declaro ter recebido a importância líquida discriminada neste recibo.'
    return d
  }
  exigir(
    e.tipo === 'ajuste' &&
      h.ajuste?.id === id &&
      h.quitacao?.id === e.dados.quitacaoId &&
      h.quitacao &&
      m?.ano === e.ano &&
      m.matematicamenteCompleto === true &&
      m.memoriaRemuneratoria?.definitivo === true &&
      m.memoriaRemuneratoria.dezembroInformado === true &&
      m.memoriaTributaria?.definitivo === true,
  )
  const r = m.memoriaRemuneratoria,
    t = m.memoriaTributaria
  d.titulo = '13º SALÁRIO — AJUSTE POSTERIOR'
  d.admissao = dataBR(m.admissaoYmd)
  d.tabela = tabela(e.dados.tabela, t.tabelaAplicavel)
  const com = cents(r.diferencas?.comissaoCentavos, true),
    dsr = cents(r.diferencas?.dsrCentavos, true),
    bruto = cents(m.ajusteBrutoCentavos, true),
    inss = cents(m.diferencaInssCentavos, true),
    irrf = cents(m.diferencaIrrfCentavos, true)
  exigir(
    com + dsr === bruto &&
      r.ajusteBrutoCentavos === bruto &&
      bruto - inss - irrf === v &&
      t.ajusteLiquidoCentavos === v &&
      m.ajusteLiquidoSimuladoCentavos === v &&
      m.brutoOriginalCentavos === h.quitacao.dados.memoria?.brutoCentavos &&
      cents(m.brutoOriginalCentavos) + bruto === cents(m.brutoRevisadoCentavos) &&
      e.dados.natureza ===
        (v > 0 ? 'pagamento_confirmado' : v < 0 ? 'compensacao_confirmada' : 'sem_movimento'),
  )
  d.vencimentos = [
    linha('Diferença de reflexo das comissões', com, '', true),
    linha('Diferença de reflexo do DSR', dsr, '', true),
  ]
  d.descontos = [
    linha('Diferença de INSS', inss, t.semDescontoInss ? 'Não retido' : '', true),
    linha('Diferença de IRRF', irrf, '', true),
  ]
  if (t.semDescontoInss !== undefined) {
    exigir(
      semDescontoInssValido13o(t.semDescontoInss) &&
        m.inssRevisadoCentavos === 0 &&
        inss === 0 &&
        t.inssAnteriorCentavos === 0 &&
        t.irrfRevisado?.deducoesLegais.inssCentavos === 0,
    )
    d.notas.push(
      `INSS revisado calculado: ${formatarCentavos(cents(t.inssRevisado?.totalInssCentavos))}; não retido. Não constitui isenção.`,
    )
  }
  d.totais = [
    linha('13º bruto original', m.brutoOriginalCentavos),
    linha('Ajuste bruto', bruto, '', true),
    linha('13º bruto revisado', m.brutoRevisadoCentavos),
    linha(t.semDescontoInss ? 'INSS revisado descontado' : 'INSS revisado', m.inssRevisadoCentavos),
    linha('IRRF revisado', m.irrfRevisadoCentavos),
  ]
  d.destaque = linha(
    v > 0
      ? 'Ajuste líquido efetivamente pago'
      : v < 0
        ? 'Ajuste líquido negativo registrado'
        : 'Encerramento sem movimentação',
    v,
    '',
    true,
  )
  d.notas.push(
    `Quitação de origem: evento #${h.quitacao.numero}. Valores negativos representam diferenças com sinal, não uma ordem de desconto.`,
  )
  if (v < 0) d.notas.push('Acerto registrado: ' + e.motivo)
  d.declaracao =
    v > 0
      ? 'Declaro ter recebido a importância líquida discriminada neste recibo.'
      : v < 0
        ? 'Ciência do acerto registrado acima.'
        : 'Ciência do encerramento sem movimentação financeira.'
  return d
}
/** Entrada não persistida: não cria evento, ID, data de pagamento ou recibo de quitação. */
export type EmissaoAntesPagamento13o =
  | { tipo: 'adiantamento'; nome: string; ano: number; p: Composicao13o | null | undefined }
  | {
      tipo: 'quitacao'
      nome: string
      ano: number
      s: ComposicaoSegundaComTributos13o | null | undefined
      tabela: TabelaTributos13o | null | undefined
      modo: ModoAdiantamentos13o
    }
  | { tipo: 'ajuste'; base: Base13o; a: ComposicaoAjuste13o | null | undefined }

/** Usa apenas os resultados existentes. Checagens aritméticas não recalculam tributos ou médias. */
export function prepararDocumentoAntesPagamento13o(
  h: HistoricoEventos13o,
  e: EmissaoAntesPagamento13o,
): Documento {
  const nome = e.tipo === 'ajuste' ? e.base.nome : e.nome
  const ano = e.tipo === 'ajuste' ? e.base.ano : e.ano
  exigir(h && h.identidade.ano === ano && nome.trim(), 'Identidade ou histórico indisponível.')
  const d: Documento = {
    titulo: '',
    ano,
    nome,
    data: '',
    numero: 0,
    id: '',
    admissao: '—',
    avos: '—',
    tabela: '—',
    vencimentos: [],
    descontos: [],
    totais: [],
    destaque: linha('Valor líquido', 0),
    notas: [],
    declaracao: 'Declaro ciência dos valores discriminados neste contracheque.',
    antesPagamento: true,
  }
  if (e.tipo === 'adiantamento') {
    const p = e.p,
      m = p?.memoria
    exigir(
      !h.quitacao &&
        !h.adiantamentos.length &&
        p &&
        m &&
        p.ano === ano &&
        m.anoReferencia === ano &&
        !p.naoDefinitivo &&
        !p.erroCalculo &&
        !p.pendencias.length,
      'Primeira parcela indisponível: confira o cálculo e o histórico.',
    )
    const v = cents(p.totalPrimeiraParcelaCentavos)
    exigir(v > 0 && m.totalPrimeiraParcelaCentavos === v)
    d.titulo = '13º SALÁRIO — ADIANTAMENTO'
    d.admissao = dataBR(m.admissaoUtilizada)
    d.avos = avos(m.avosUtilizados)
    d.vencimentos = [
      linha('Parcela fixa do 13º', m.rubricas.fixaCentavos),
      linha('Reflexo das comissões', m.rubricas.comissaoCentavos),
      linha('Reflexo do DSR', m.rubricas.dsrCentavos),
    ]
    exigir(d.vencimentos.reduce((s, x) => s + x.valor, 0) === v)
    d.destaque = linha('Valor líquido a pagar', v)
    return d
  }
  if (e.tipo === 'quitacao') {
    const s = e.s,
      r = s?.remuneracao.memoria,
      t = s?.memoriaTributaria
    exigir(
      !h.quitacao &&
        !h.ajuste &&
        s &&
        r &&
        t &&
        e.tabela &&
        s.matematicamenteCompleto &&
        !s.remuneracao.naoDefinitivo &&
        !s.erroTributos &&
        !s.pendencias.length &&
        s.adiantamentosInformados &&
        t.definitivo &&
        s.remuneracao.ano === ano &&
        r.anoReferencia === ano,
      'Segunda parcela indisponível: confira cálculo, tributos e adiantamentos.',
    )
    d.tabela = tabela(e.tabela, t.tabelaAplicavel)
    const bruto = cents(s.brutoCentavos),
      inss = cents(s.inssCentavos),
      irrf = cents(s.irrfCentavos),
      ad = cents(s.totalAdiantamentosSimuladosCentavos),
      v = cents(s.saldoLiquidoSimuladoCentavos)
    d.titulo = '13º SALÁRIO — SEGUNDA PARCELA'
    d.admissao = dataBR(r.admissaoUtilizada)
    d.avos = avos(r.avosDevidos)
    d.vencimentos = [
      linha('Parcela fixa integral do 13º', r.rubricas.fixaCentavos),
      linha('Reflexo das comissões', r.rubricas.comissaoCentavos),
      linha('Reflexo do DSR', r.rubricas.dsrCentavos),
    ]
    exigir(
      d.vencimentos.reduce((sum, x) => sum + x.valor, 0) === bruto &&
        r.decimoTerceiroBrutoCentavos === bruto &&
        t.baseIntegralCentavos === bruto &&
        (t.semDescontoInss === undefined
          ? t.inss?.totalInssCentavos === inss
          : semDescontoInssValido13o(t.semDescontoInss) &&
            inss === 0 &&
            Number.isSafeInteger(t.inss?.totalInssCentavos) &&
            t.irrf?.deducoesLegais.inssCentavos === 0) &&
        t.irrf?.irrfFinalCentavos === irrf &&
        t.totalAdiantamentosCentavos === ad &&
        s.liquidoSemAdiantamentosCentavos === bruto - inss - irrf &&
        bruto - inss - irrf - ad === v &&
        t.saldoLiquidoCentavos === v,
    )
    let anteriores: Linha[] = []
    if (e.modo === 'simulacao') {
      exigir(
        !h.adiantamentos.length &&
          t.adiantamentos.length === 1 &&
          t.adiantamentos[0].valorCentavos === ad,
        'Informe e confira os adiantamentos antes da emissão.',
      )
      anteriores = [linha('Adiantamento informado', ad)]
      d.notas.push(
        'Adiantamento informado para o cálculo, ainda não conciliado com o histórico de pagamentos.',
      )
    } else {
      exigir(podeQuitar13o(h, e.modo, s, e.tabela))
      anteriores = h.adiantamentos.map((a) =>
        linha(
          'Adiantamento do 13º',
          a.valor_centavos,
          `Evento #${a.numero} · ${dataBR(a.data_efetiva)}`,
        ),
      )
    }
    exigir(anteriores.reduce((sum, x) => sum + x.valor, 0) === ad)
    d.descontos = [
      linha('INSS sobre o 13º', inss, t.semDescontoInss ? 'Não retido' : ''),
      linha('IRRF sobre o 13º', irrf),
      ...anteriores,
    ]
    if (t.semDescontoInss)
      d.notas.push(
        `INSS calculado: ${formatarCentavos(cents(t.inss?.totalInssCentavos))}; não retido no pagamento. Não constitui isenção.`,
      )
    d.totais = [
      linha('13º bruto integral', bruto),
      linha('Total de descontos e adiantamentos', inss + irrf + ad),
    ]
    d.destaque = linha(v === 0 ? 'Saldo líquido sem valor a pagar' : 'Valor líquido a pagar', v)
    return d
  }
  const a = e.a,
    q = h.quitacao
  exigir(
    a && q && podeRegistrarAjuste13o(h, a, e.base),
    'Ajuste indisponível: confira o fechamento anterior e dezembro.',
  )
  const r = a.memoriaRemuneratoria!,
    t = a.memoriaTributaria!
  const com = cents(r.diferencas.comissaoCentavos, true),
    dsr = cents(r.diferencas.dsrCentavos, true),
    bruto = cents(a.ajusteBrutoCentavos, true),
    inss = cents(a.diferencaInssCentavos, true),
    irrf = cents(a.diferencaIrrfCentavos, true),
    v = cents(a.ajusteLiquidoSimuladoCentavos, true)
  exigir(
    com + dsr === bruto &&
      r.ajusteBrutoCentavos === bruto &&
      bruto - inss - irrf === v &&
      t.ajusteLiquidoCentavos === v &&
      cents(a.brutoOriginalCentavos) + bruto === cents(a.brutoRevisadoCentavos),
  )
  d.titulo = '13º SALÁRIO — AJUSTE POSTERIOR'
  d.admissao = dataBR(a.admissaoYmd)
  d.tabela = tabela(q.dados.tabela, t.tabelaAplicavel)
  d.vencimentos = [
    linha('Diferença de reflexo das comissões', com, '', true),
    linha('Diferença de reflexo do DSR', dsr, '', true),
  ]
  d.descontos = [
    linha('Diferença de INSS', inss, t.semDescontoInss ? 'Não retido' : '', true),
    linha('Diferença de IRRF', irrf, '', true),
  ]
  if (t.semDescontoInss !== undefined) {
    exigir(
      semDescontoInssValido13o(t.semDescontoInss) &&
        a.inssRevisadoCentavos === 0 &&
        inss === 0 &&
        t.inssAnteriorCentavos === 0 &&
        t.irrfRevisado?.deducoesLegais.inssCentavos === 0,
    )
    d.notas.push(
      `INSS revisado calculado: ${formatarCentavos(cents(t.inssRevisado?.totalInssCentavos))}; não retido. Não constitui isenção.`,
    )
  }
  d.totais = [
    linha('13º bruto original', a.brutoOriginalCentavos),
    linha('Ajuste bruto', bruto, '', true),
    linha('13º bruto revisado', a.brutoRevisadoCentavos),
    linha(t.semDescontoInss ? 'INSS revisado descontado' : 'INSS revisado', a.inssRevisadoCentavos),
    linha('IRRF revisado', a.irrfRevisadoCentavos),
  ]
  d.destaque = linha(
    v > 0 ? 'Ajuste líquido a pagar' : v < 0 ? 'Diferença líquida a conciliar' : 'Ajuste sem saldo',
    v,
    '',
    true,
  )
  d.notas.push(
    `Fechamento de origem: evento #${q.numero}. Valores negativos representam diferenças com sinal, não uma ordem de desconto.`,
  )
  return d
}

export function montarDocumentoAntesPagamento13oHtml(
  h: HistoricoEventos13o,
  e: EmissaoAntesPagamento13o,
): string {
  return renderizarDocumento13o(prepararDocumentoAntesPagamento13o(h, e))
}
export function imprimirDocumentoAntesPagamento13o(
  h: HistoricoEventos13o,
  e: EmissaoAntesPagamento13o,
): void {
  abrirImpressao13o(montarDocumentoAntesPagamento13oHtml(h, e))
}
const tabelaLinhas = (titulo: string, ls: Linha[]) =>
  `<div class="section-title">${esc(titulo)}</div><table><thead><tr><th>Natureza</th><th>Descrição</th><th style="text-align:right;width:130px">Valor</th></tr></thead><tbody>${ls.length ? ls.map((l) => `<tr><td>${esc(l.rotulo)}</td><td>${esc(l.descricao)}</td><td class="valor">${esc(formatarCentavos(l.valor))}</td></tr>`).join('') : '<tr><td colspan="3" class="vazio">Nenhum lançamento.</td></tr>'}</tbody></table>`
/** Montador puro, sem estado da tela. Toda informação externa é escapada. */
export function montarDocumento13oHtml(h: HistoricoEventos13o, id: string): string {
  return renderizarDocumento13o(prepararDocumento13o(h, id))
}
function renderizarDocumento13o(d: Documento): string {
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>${esc(d.titulo)} - ${d.ano}${d.antesPagamento ? '' : ` - evento ${d.numero}`}</title><style>

    @page {
      size: A4 portrait;
      margin: 1.6cm 1.4cm 1.4cm 1.4cm;
    }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      color-adjust: exact !important;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      margin: 0;
      padding: 16px;
      color: #1f2937;
      background-color: #ffffff;
      font-size: 11px;
      line-height: 1.45;
    }

    .header-container {
      border-bottom: 2px solid #C9922A;
      padding-bottom: 12px;
      margin-bottom: 14px;
    }

    .brand-title {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #78716c;
      margin: 0 0 2px 0;
    }

    .main-title {
      font-size: 20px;
      font-weight: 800;
      color: #C9922A;
      margin: 0;
      letter-spacing: -0.01em;
      text-transform: uppercase;
    }

    .subtitulo {
      font-size: 9.5px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: #6b7280;
      margin-top: 3px;
    }

    .identificacao {
      background-color: #FAF8F2;
      border: 1px solid #E8DFCE;
      border-radius: 6px;
      padding: 8px 12px;
      margin-bottom: 14px;
      font-size: 11px;
      color: #4b5563;
      display: flex;
      justify-content: space-between;
      gap: 12px;
    }

    .identificacao strong {
      color: #1f2937;
    }

    .section-title {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #374151;
      margin: 14px 0 6px 0;
      padding-bottom: 3px;
      border-bottom: 1px solid #E5E1D8;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10.5px;
      margin-top: 2px;
    }

    th {
      background-color: #F6F3EB !important;
      color: #374151;
      font-weight: 700;
      text-transform: uppercase;
      font-size: 9.5px;
      letter-spacing: 0.03em;
      border: 1px solid #E5E1D8;
      padding: 6px 8px;
      text-align: left;
    }

    td {
      border: 1px solid #E5E7EB;
      padding: 5px 8px;
      vertical-align: middle;
    }

    td.valor { text-align: right; font-variant-numeric: tabular-nums; }
    td.vazio { text-align: center; padding: 12px; color: #666; font-style: italic; }

    tr:nth-child(even) td { background-color: #FAFAFA !important; }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }

    .resumo {
      margin-top: 16px;
      border: 1px solid #E5E1D8;
      border-radius: 6px;
      overflow: hidden;
    }

    .resumo table { margin-top: 0; }

    .resumo td {
      border: none;
      border-bottom: 1px solid #EFEAE0;
      padding: 7px 10px;
    }

    .resumo tr:last-child td { border-bottom: none; }

    .resumo .rotulo {
      text-transform: uppercase;
      font-size: 9.5px;
      letter-spacing: 0.04em;
      color: #4b5563;
      font-weight: 700;
    }

    .resumo .valor-cell {
      text-align: right;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }

    .resumo .liquido td {
      background-color: #F6F3EB !important;
      border-top: 2px solid #C9922A;
      font-size: 12.5px;
      padding: 10px;
    }

    .resumo .liquido .rotulo { color: #1f2937; font-size: 10.5px; }
    .resumo .liquido .valor-cell { color: #1f2937; font-weight: 800; }

    .declaracao-recebimento {
      margin-top: 24px;
      font-size: 10.5px;
      color: #1f2937;
      line-height: 1.6;
      text-align: center;
    }

    .linha-assinatura {
      margin-top: 36px;
      text-align: center;
    }

    .linha-assinatura .traco {
      border-top: 1px solid #374151;
      width: 340px;
      margin: 0 auto;
    }

    .linha-assinatura .nome-linha {
      margin-top: 5px;
      font-size: 11px;
      font-weight: 700;
      color: #1f2937;
      text-align: center;
      letter-spacing: 0.02em;
    }

    .linha-assinatura .assinatura-data {
      margin-top: 2px;
      font-size: 9.5px;
      color: #6b7280;
      text-align: center;
    }

    @media print {
      body { margin: 0; padding: 0; }
    }
  .identificacao { display: block; } .identificacao div { margin: 2px 0; }
.notas { margin-top: 12px; font-size: 10px; overflow-wrap: anywhere; }
.resumo, .linha-assinatura { break-inside: avoid; }
</style></head><body>
<div class="header-container"><div class="brand-title">ADVOCACIA GASPAROTTO</div><h1 class="main-title">${esc(d.titulo)}</h1><div class="subtitulo">${d.antesPagamento ? 'CONTRACHEQUE' : 'DEMONSTRATIVO INTERNO — REGISTRO CONFIRMADO'}</div></div>
<div class="identificacao"><div><strong>Colaborador:</strong> ${esc(d.nome)}</div><div><strong>Ano de referência:</strong> ${esc(d.ano)}${d.antesPagamento ? '' : ` · <strong>Data efetiva:</strong> ${esc(d.data)} · <strong>Evento:</strong> #${esc(d.numero)} (${esc(d.id)})`}</div><div><strong>Admissão:</strong> ${esc(d.admissao)} · <strong>Avos:</strong> ${esc(d.avos)} · <strong>Tabela tributária:</strong> ${esc(d.tabela)}</div></div>
${tabelaLinhas(d.titulo.includes('AJUSTE') ? 'Diferenças remuneratórias' : 'Vencimentos', d.vencimentos)}
${tabelaLinhas(d.titulo.includes('AJUSTE') ? 'Diferenças tributárias' : 'Descontos', d.descontos)}
<div class="resumo"><table><tbody>${d.totais.map((l) => `<tr><td class="rotulo">${esc(l.rotulo)}</td><td class="valor-cell">${esc(formatarCentavos(l.valor))}</td></tr>`).join('')}<tr class="liquido"><td class="rotulo">${esc(d.destaque.rotulo)}</td><td class="valor-cell">${esc(formatarCentavos(d.destaque.valor))}</td></tr></tbody></table></div>
<div class="notas">${d.notas.map((n) => `<p>${esc(n)}</p>`).join('')}<p>${d.antesPagamento ? 'Documento para conferência e assinatura. A emissão não confirma pagamento nem efetua movimentação bancária.' : 'Documento emitido a partir do histórico registrado. O sistema não efetua movimentações bancárias. Sujeito à conferência e assinatura.'}</p></div>
<div class="declaracao-recebimento">${esc(d.declaracao)}</div><div class="linha-assinatura"><div class="traco"></div><div class="nome-linha">${esc(d.nome)}</div><div class="assinatura-data">Assinatura · Data: ____/____/________</div></div>
<script>window.onload=function(){setTimeout(function(){window.print()},250)}</script></body></html>`
}
/** Acionar diretamente no clique; erro deve ser apresentado pelo toast da interface. */
export function imprimirDocumento13o(h: HistoricoEventos13o, id: string): void {
  abrirImpressao13o(montarDocumento13oHtml(h, id))
}
function abrirImpressao13o(html: string): void {
  const w = window.open('', '_blank')
  if (!w)
    throw new Error(
      'Não foi possível abrir a janela de impressão. Verifique se os pop-ups estão bloqueados.',
    )
  try {
    w.opener = null
    w.document.open()
    w.document.write(html)
    w.document.close()
  } catch (e) {
    w.close()
    throw e
  }
}
