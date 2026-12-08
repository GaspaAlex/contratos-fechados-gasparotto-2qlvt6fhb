import { documentoFerias, resumoImpressaoFerias } from './ccFeriasImpressao'
/** F5B: registro declaratório de pagamentos já realizados. Não efetua transferências. */
import { projetarFerias, type IdentidadeFerias, type RevisaoFerias } from './ccFeriasVisao'
import {
  consultarMemoriasFerias,
  lerTrilhaFerias,
  type RegistroMemoriaFerias,
} from './ccFeriasMemorias'
import {
  validarLancamentoFinanceiroFerias,
  type EventoFinanceiroV1,
} from './ccFeriasVinculoFinanceiro'
import type { TabelaTributos13o } from './ccTributosDecimo'

export type AcaoPagamentoFerias =
  | { tipo: 'antecipacao'; data: string; valorCentavos: number }
  | { tipo: 'quitacao'; data: string; valorCentavos: number; conciliacaoAntecipacoes?: string }
  | { tipo: 'historico_quitado'; data: string; valorCentavos: number | null; abonoId?: string }
  | { tipo: 'anulacao'; alvo: string }
function exigir(ok: unknown, msg: string): asserts ok {
  if (!ok) throw new Error(msg)
}
export function eventosAtivosFerias(i: IdentidadeFerias, rs: readonly RegistroMemoriaFerias[]) {
  const linhas = lerTrilhaFerias(i, rs)
  const ativos: typeof linhas = []
  const cabecas = new Map<string, EventoFinanceiroV1>()
  for (const l of linhas) {
    const anterior = cabecas.get(l.gozoId)
    exigir(
      l.evento.numero === (anterior ? anterior.numero + 1 : 1) &&
        l.evento.anterior === (anterior ? anterior.id : 'base'),
      'Sequência por concessão inconsistente.',
    )
    cabecas.set(l.gozoId, l.evento)
    if (l.evento.tipo === 'anulacao') {
      const alvo = l.evento.alvo
      const locais = ativos.filter((x) => x.gozoId === l.gozoId)
      const ult = locais[locais.length - 1]
      exigir(ult?.evento.id === alvo, 'Anulação inconsistente no histórico financeiro.')
      ativos.splice(ativos.indexOf(ult!), 1)
    } else ativos.push(l)
  }
  return ativos
}
export function conferirCancelamentoFerias(
  i: IdentidadeFerias,
  rs: readonly RegistroMemoriaFerias[],
  lista: 'gozos' | 'abonos',
  id: string,
) {
  exigir(
    !eventosAtivosFerias(i, rs).some((x) =>
      lista === 'gozos' ? x.gozoId === id : x.evento.abonoId === id,
    ),
    'Anule os registros financeiros ativos vinculados antes de cancelar este movimento.',
  )
}
export function prepararPagamentoFerias(
  i: IdentidadeFerias,
  admissao: string,
  r: RevisaoFerias,
  hoje: string,
  rs: readonly RegistroMemoriaFerias[],
  gozoId: string,
  acao: AcaoPagamentoFerias,
  tabelas: readonly TabelaTributos13o[],
  motivo: string,
  op: string,
): Omit<RegistroMemoriaFerias, 'id'> {
  exigir(
    /^[A-Za-z0-9-]{16,80}$/.test(op) && rs.length < 2000,
    'Operação inválida ou limite atingido.',
  )
  const p = projetarFerias(i, admissao, r, hoje)
  const g = p.estado?.historico.gozos.find((x) => x.id === gozoId)
  exigir(p.estado && g, 'Concessão não localizada.')
  exigir(
    g!.modalidade !== 'coletiva' || acao.tipo === 'anulacao',
    'Férias coletivas não disponíveis neste fluxo.',
  )
  const anteriores = lerTrilhaFerias(i, rs),
    local = anteriores.filter((x) => x.gozoId === gozoId)
  const resumo = consultarMemoriasFerias(i, admissao, r, hoje, rs, gozoId)
  const base = {
    id: op,
    numero: local.length + 1,
    anterior: local.length ? local[local.length - 1].evento.id : 'base',
    motivo: motivo.trim(),
  }
  let ev: EventoFinanceiroV1
  if (acao.tipo === 'quitacao') {
    exigir(resumo.calculo, 'Registre uma memória vigente antes da quitação.')
    ev = {
      ...base,
      tipo: 'quitacao',
      data: acao.data,
      calculoId: resumo.calculo!.id,
      valorCentavos: acao.valorCentavos,
      ...(acao.conciliacaoAntecipacoes?.trim()
        ? { conciliacaoAntecipacoes: acao.conciliacaoAntecipacoes.trim() }
        : {}),
    }
  } else if (acao.tipo === 'historico_quitado') {
    exigir(
      g!.estado === 'efetivado',
      'Registro histórico exige gozo efetivado com datas conhecidas.',
    )
    ev = {
      ...base,
      tipo: 'historico_quitado',
      data: acao.data,
      valorCentavos: acao.valorCentavos,
      ...(acao.abonoId ? { abonoId: acao.abonoId } : {}),
    }
  } else if (acao.tipo === 'antecipacao') {
    exigir(
      resumo.calculo && resumo.calculo.revisaoDireitosId === r.id,
      'Registre uma memória vigente antes de antecipar.',
    )
    ev = { ...base, tipo: 'antecipacao', data: acao.data, valorCentavos: acao.valorCentavos }
  } else if (acao.tipo === 'anulacao')
    ev = { ...base, tipo: 'anulacao', data: hoje, alvo: acao.alvo }
  else throw new Error('Operação financeira desconhecida.')
  validarLancamentoFinanceiroFerias(
    p.estado!,
    r.id,
    admissao,
    hoje,
    anteriores,
    gozoId,
    ev,
    tabelas,
  )
  const dados = JSON.stringify(ev)
  exigir(dados.length <= 1048576, 'Evento excede o tamanho permitido.')
  return {
    ...i,
    gozo_id: gozoId,
    evento_id: ev.id,
    numero: rs.length + 1,
    anterior: rs.length ? rs[rs.length - 1].id : 'base',
    revisao_id: r.id,
    operacao: op,
    referencia: hoje,
    dados,
  }
}
const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
const br = (v: number | null) =>
  v === null
    ? 'Não informado'
    : (v / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export function montarRegistroPagamentoHtml(
  i: IdentidadeFerias,
  admissao: string,
  r: RevisaoFerias,
  hoje: string,
  rs: readonly RegistroMemoriaFerias[],
  gozoId: string,
  nome: string,
) {
  const resumo = consultarMemoriasFerias(i, admissao, r, hoje, rs, gozoId)
  const ativos = eventosAtivosFerias(i, rs)
    .filter((x) => x.gozoId === gozoId)
    .map((x) => x.evento)
  const q = ativos.find((x) => x.tipo === 'quitacao')
  exigir(
    q?.tipo === 'quitacao' &&
      resumo.situacao === 'quitacao_registrada' &&
      resumo.calculo?.id === q.calculoId &&
      !resumo.gozoCancelado,
    'Não há quitação ativa vinculada à memória.',
  )
  const c = resumo.calculo!,
    m = c.memoria
  const linhas = ativos
    .filter((x) => x.tipo === 'antecipacao' || x.tipo === 'quitacao')
    .map((x) =>
      x.tipo === 'antecipacao' || x.tipo === 'quitacao'
        ? `<tr><td>${esc(x.tipo === 'quitacao' ? 'Quitação' : 'Antecipação')}</td><td>${esc(x.data.split('-').reverse().join('/'))}</td><td class="valor">${esc(br(x.valorCentavos))}</td><td>${esc(x.id)}</td></tr>`
        : '',
    )
    .join('')
  const dataBR = (v: string) => v.split('-').reverse().join('/')
  const corpo =
    `<p>Pagamento informado pelo gestor. Este documento não substitui comprovante de transferência. INSS definitivo sujeito à conciliação mensal.</p><div class="identificacao"><strong>Colaborador (cadastro atual):</strong> ${esc(nome)}<br>Gozo: ${esc(dataBR(c.entrada.gozo.inicio))} a ${esc(dataBR(c.entrada.gozo.fim))}</div>` +
    resumoImpressaoFerias([
      ['Bruto', br(m.brutoCentavos)],
      ['Provisão INSS', br(m.provisaoInss!.totalInssCentavos)],
      ['IRRF estimado', br(m.irrf!.irrfFinalCentavos)],
      ['Líquido da memória', br(m.liquidoEstimadoCentavos)],
    ]) +
    `<h2 class="section-title">Pagamentos registrados</h2><table><thead><tr><th>Evento</th><th>Data informada</th><th>Valor</th><th>Identificador</th></tr></thead><tbody>${linhas}</tbody></table>` +
    resumoImpressaoFerias([['Total registrado', br(resumo.pagoCentavos)]]) +
    `<p class="notas">Memória: ${esc(c.id)} · Tabela do pagamento: ${esc(m.tabelaPagamento?.id)} · ${esc(m.tabelaPagamento?.versao)}</p>`
  return documentoFerias(
    'Registro de pagamento de férias',
    'Demonstrativo interno — registro confirmado',
    corpo,
    nome,
    'Declaro ter recebido os valores acima discriminados, caso efetivamente creditados. A assinatura não implica renúncia a diferenças legais.',
  )
}
