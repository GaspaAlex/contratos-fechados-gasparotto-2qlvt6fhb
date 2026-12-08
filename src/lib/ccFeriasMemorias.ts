import { documentoFerias, tabelaFerias, resumoImpressaoFerias } from './ccFeriasImpressao'
/** F5A: memória congelada, sem pagamento ou movimentação bancária. */
import { projetarFerias, type IdentidadeFerias, type RevisaoFerias } from './ccFeriasVisao'
import {
  apurarTrilhaFinanceira,
  conferirMemoriaFerias,
  type MemoriaFerias,
} from './ccFeriasTrilhaFinanceira'
import {
  validarLancamentoFinanceiroFerias,
  type EventoFinanceiroV1,
} from './ccFeriasVinculoFinanceiro'
import type { EntradaFeriasFinanceiro } from './ccFeriasFinanceiro'
import type { TabelaTributos13o } from './ccTributosDecimo'

export interface RegistroMemoriaFerias extends IdentidadeFerias {
  id: string
  gozo_id: string
  evento_id: string
  numero: number
  anterior: string
  revisao_id: string
  operacao: string
  referencia: string
  dados: string
}
export type SimulacaoFerias = { entrada: EntradaFeriasFinanceiro; memoria: MemoriaFerias }
type Calculo = Extract<EventoFinanceiroV1, { tipo: 'calculo' }>
function exigir(ok: unknown, msg: string): asserts ok {
  if (!ok) throw new Error(msg)
}
export function lerTrilhaFerias(i: IdentidadeFerias, registros: readonly RegistroMemoriaFerias[]) {
  exigir(registros.length <= 2000, 'Histórico extenso; revisão técnica necessária.')
  const ids = new Set<string>(),
    eventos = new Set<string>(),
    ops = new Set<string>()
  return registros.map((r, j) => {
    exigir(
      r.vinculo_id === i.vinculo_id &&
        r.origem === i.origem &&
        r.pessoa_id === i.pessoa_id &&
        /^[A-Za-z0-9]{1,30}$/.test(r.id) &&
        !ids.has(r.id) &&
        r.numero === j + 1 &&
        r.anterior === (j ? registros[j - 1].id : 'base') &&
        !ops.has(r.operacao),
      'Trilha financeira inconsistente.',
    )
    const e = JSON.parse(r.dados) as EventoFinanceiroV1
    exigir(
      e &&
        e.id === r.evento_id &&
        !eventos.has(e.id) &&
        ['calculo', 'antecipacao', 'quitacao', 'historico_quitado', 'anulacao'].includes(e.tipo) &&
        (e.tipo !== 'calculo' || e.revisaoDireitosId === r.revisao_id),
      'Evento financeiro inconsistente.',
    )
    ids.add(r.id)
    eventos.add(e.id)
    ops.add(r.operacao)
    return { gozoId: r.gozo_id, evento: e }
  })
}
export function consultarMemoriasFerias(
  i: IdentidadeFerias,
  admissao: string,
  r: RevisaoFerias,
  hoje: string,
  registros: readonly RegistroMemoriaFerias[],
  gozoId: string,
) {
  const p = projetarFerias(i, admissao, r, hoje)
  const g = p.estado?.historico.gozos.find((x) => x.id === gozoId)
  exigir(g, 'Concessão não localizada.')
  const trilha = lerTrilhaFerias(i, registros)
    .filter((x) => x.gozoId === gozoId)
    .map((x) => x.evento)
  return apurarTrilhaFinanceira({ admissao, revisaoDireitosId: r.id, gozo: g! }, trilha, hoje)
}
export function prepararRegistroMemoriaFerias(
  i: IdentidadeFerias,
  admissao: string,
  r: RevisaoFerias,
  hoje: string,
  registros: readonly RegistroMemoriaFerias[],
  gozoId: string,
  abonoId: string,
  simulacao: SimulacaoFerias,
  tabelas: readonly TabelaTributos13o[],
  motivo: string,
  op: string,
  permitirAposAntecipacao = false,
): Omit<RegistroMemoriaFerias, 'id'> {
  exigir(/^[A-Za-z0-9-]{16,80}$/.test(op), 'Operação inválida.')
  exigir(registros.length < 2000, 'Limite da trilha atingido.')
  const p = projetarFerias(i, admissao, r, hoje)
  exigir(p.estado, 'Direitos não configurados.')
  const anteriores = lerTrilhaFerias(i, registros)
  const local = anteriores.filter((x) => x.gozoId === gozoId)
  const resumo = consultarMemoriasFerias(i, admissao, r, hoje, registros, gozoId)
  exigir(
    !resumo.gozoCancelado &&
      !resumo.historicoQuitado &&
      (resumo.pagoCentavos === null ||
        (permitirAposAntecipacao &&
          ['pagamento_registrado', 'excedente_a_conferir'].includes(resumo.situacao) &&
          !local.some((x) => x.evento.tipo === 'quitacao' && resumo.ativos.includes(x.evento.id)))),
    'Há pagamento registrado ou gozo cancelado; conferência financeira específica necessária.',
  )
  const evento: Calculo = {
    id: op,
    numero: local.length + 1,
    anterior: local.length ? local[local.length - 1].evento.id : 'base',
    tipo: 'calculo',
    data: hoje,
    motivo: motivo.trim(),
    revisaoDireitosId: r.id,
    entrada: simulacao.entrada,
    memoria: simulacao.memoria,
    ...(abonoId ? { abonoId } : {}),
  }
  // O contrato original revalida a memória, direitos, abono, sequência e tabela ativa.
  validarLancamentoFinanceiroFerias(
    p.estado!,
    r.id,
    admissao,
    hoje,
    anteriores,
    gozoId,
    evento,
    tabelas,
  )
  const dados = JSON.stringify(evento)
  exigir(dados.length <= 1048576, 'Memória excede o tamanho permitido.')
  return {
    ...i,
    gozo_id: gozoId,
    evento_id: evento.id,
    numero: registros.length + 1,
    anterior: registros.length ? registros[registros.length - 1].id : 'base',
    revisao_id: r.id,
    operacao: op,
    referencia: hoje,
    dados,
  }
}
export function prepararDemonstrativoFerias(
  i: IdentidadeFerias,
  admissao: string,
  r: RevisaoFerias,
  hoje: string,
  registros: readonly RegistroMemoriaFerias[],
  gozoId: string,
  nome: string,
) {
  const s = consultarMemoriasFerias(i, admissao, r, hoje, registros, gozoId)
  const c = s.calculo
  exigir(
    c &&
      c.revisaoDireitosId === r.id &&
      !s.gozoCancelado &&
      !s.historicoQuitado &&
      s.pagoCentavos === null,
    'Selecione uma memória ativa na revisão atual, sem pagamento registrado.',
  )
  const calc = c!
  conferirMemoriaFerias(calc.entrada, calc.memoria)
  exigir(typeof nome === 'string' && nome.trim().length > 0, 'Nome não localizado.')
  return { nome, calculo: calc }
}
const esc = (x: unknown) =>
  String(x ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
const br = (x: number) => (x / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dataBR = (x: string) => x.split('-').reverse().join('/')
export function montarDemonstrativoFeriasHtml(d: ReturnType<typeof prepararDemonstrativoFerias>) {
  const c = d.calculo,
    m = c.memoria,
    e = c.entrada
  conferirMemoriaFerias(e, m)
  const linhas: [string, number][] = [
    ['Salário proporcional', m.gozo.salario],
    ['Comissões proporcionais', m.gozo.comissoes],
    ['DSR proporcional', m.gozo.dsr],
    ['Outras variáveis e fixos', m.gozo.outrasVariaveis + m.gozo.outrosFixos],
    ['Abono pecuniário', m.valorAbonoCentavos],
    ['Terço constitucional do gozo', m.tercoGozoCentavos],
    ['Terço constitucional do abono', m.tercoAbonoCentavos],
    ['Total bruto', m.brutoCentavos],
    ['(-) Provisão de INSS', m.provisaoInss!.totalInssCentavos],
    ['(-) IRRF estimado', m.irrf!.irrfFinalCentavos],
    ['Líquido estimado', m.liquidoEstimadoCentavos!],
  ]
  const vencimentos = linhas.slice(0, 7).filter(([k, v]) => v !== 0 || k === 'Abono pecuniário')
  const descontos = linhas.slice(8, 10)
  const corpo =
    `<p class="aviso">NÃO COMPROVA PAGAMENTO. Documento para ciência dos valores estimados.</p><div class="identificacao"><strong>Colaborador (cadastro atual):</strong> ${esc(d.nome)}<br>Admissão: ${esc(dataBR(e.admissao))}<br>Gozo: ${esc(dataBR(e.gozo.inicio))} a ${esc(dataBR(e.gozo.fim))} · ${m.dias} dias · Abono: ${m.abonoDias} dias<br>Referência da concessão: ${esc(dataBR(e.concessao))} · Pagamento previsto: ${esc(dataBR(e.pagamentoPrevisto))}</div>` +
    tabelaFerias(
      'Vencimentos',
      vencimentos.map(([k, v]) => [k, br(v)]),
    ) +
    tabelaFerias(
      'Descontos estimados',
      descontos.map(([k, v]) => [k, br(v)]),
    ) +
    resumoImpressaoFerias([
      ['Total bruto', br(m.brutoCentavos)],
      [
        'Total de descontos estimados',
        br(m.provisaoInss!.totalInssCentavos + m.irrf!.irrfFinalCentavos),
      ],
      ['Líquido estimado', br(m.liquidoEstimadoCentavos!)],
    ]) +
    tabelaFerias(
      'Rateio por competência',
      m.competencias.map((x) => [
        x.competencia.slice(5) + '/' + x.competencia.slice(0, 4) + ' · ' + x.dias + ' dias',
        'Base INSS férias ' + br(x.baseInssFeriasCentavos),
      ]),
    ) +
    `<div class="notas"><p>INSS definitivo depende da conciliação mensal. ${esc(m.avisos.join(' '))}</p><p>Memória: ${esc(c.id)} · registrada em ${esc(dataBR(c.data))}<br>Tabela do pagamento: ${esc(m.tabelaPagamento?.id)} · ${esc(m.tabelaPagamento?.versao)}</p></div>`
  return documentoFerias(
    'Demonstrativo de férias',
    'Demonstrativo interno — conferência',
    corpo,
    d.nome,
    'Declaro ciência dos valores apresentados para conferência. Esta assinatura não constitui recibo, quitação ou confirmação de recebimento de valores.',
  )
}
