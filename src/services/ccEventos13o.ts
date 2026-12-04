/** B3.1 — serviço de eventos efetivos. Sem gravação durante leituras/simulações. */
import pb from '@/lib/pocketbase/client'
import type {
  Composicao13o,
  ComposicaoSegundaComTributos13o,
  ComposicaoAjuste13o,
  FechamentoAnteriorAjuste13o,
} from '@/lib/ccDecimoTerceiroComposicao'
import type { TabelaTributos13o, AdiantamentoTributos13o } from '@/lib/ccTributosDecimo'
import { validarTabelaTributos13o } from '@/lib/ccTabelasTributos13o'

const COLECAO = 'cc_eventos_13o'
export interface IdentidadeEventos13o {
  vinculoId: string
  funcionarioId: string
  ano: number
}
type Comum = { versao: 1; nome: string; confirmado: true }
export type DadosEvento13o = Comum &
  (
    | { memoria: Composicao13o | null; justificativaDivergencia: string }
    | {
        memoria: ComposicaoSegundaComTributos13o
        tabela: TabelaTributos13o
        adiantamentosIds: string[]
        semAdiantamentosConfirmado: boolean
      }
    | {
        memoria: ComposicaoAjuste13o
        tabela: TabelaTributos13o
        quitacaoId: string
        natureza: 'pagamento_confirmado' | 'sem_movimento' | 'compensacao_confirmada'
      }
    | { memoria: null }
  )
type TipoEvento = 'adiantamento' | 'quitacao' | 'ajuste' | 'anulacao'
interface CamposEvento {
  vinculo_id: string
  funcionario_id: string
  ano: number
  numero: number
  anterior: string
  operacao: string
  tipo: TipoEvento
  alvo: string
  data_efetiva: string
  valor_centavos: number
  motivo: string
}
// A validação interna lida com JSON não confiável; a API pública é tipada.
type EntradaEventoInterna = CamposEvento & { dados: any }
export type Evento13o = EntradaEventoInterna & { id: string; created: string }
interface RegistroEvento extends CamposEvento {
  id: string
  created: string
  dados: string
}
export interface HistoricoEventos13o {
  identidade: IdentidadeEventos13o
  eventos: Evento13o[]
  ativos: Evento13o[]
  adiantamentos: Evento13o[]
  totalAdiantamentosCentavos: number
  quitacao: Evento13o | null
  ajuste: Evento13o | null
  cabeca: string
  numero: number
}
export type SolicitacaoEvento13o = {
  operacao: string
  dataEfetiva: string
  valorCentavos: number
  motivo: string
} & (
  | {
      tipo: 'adiantamento'
      dados: Comum & { memoria: Composicao13o | null; justificativaDivergencia: string }
    }
  | {
      tipo: 'quitacao'
      dados: Comum & {
        memoria: ComposicaoSegundaComTributos13o
        tabela: TabelaTributos13o
        adiantamentosIds: string[]
        semAdiantamentosConfirmado: boolean
      }
    }
  | {
      tipo: 'ajuste'
      dados: Comum & {
        memoria: ComposicaoAjuste13o
        tabela: TabelaTributos13o
        quitacaoId: string
        natureza: 'pagamento_confirmado' | 'sem_movimento' | 'compensacao_confirmada'
      }
    }
  | { tipo: 'anulacao'; alvo: string; dados: Comum & { memoria: null } }
)
// Validação pura do registro financeiro. Não calcula folha nem realiza pagamentos.
const idOk = (v: any) => typeof v === 'string' && /^[A-Za-z0-9]{1,30}$/.test(v)
const dinheiro = (v: any) => Number.isSafeInteger(v) && Math.abs(v) <= 100000000000
const naoNeg = (v: any) => dinheiro(v) && v >= 0
const obj = (v: any) => v !== null && typeof v === 'object' && !Array.isArray(v)
const civil = (v: any) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const [a, m, d] = v.split('-').map(Number)
  return (
    a >= 1900 &&
    a <= 2999 &&
    m >= 1 &&
    m <= 12 &&
    d >= 1 &&
    d <= new Date(Date.UTC(a, m, 0)).getUTCDate()
  )
}
const hojeBR = () => new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10)
const exigir = (cond: unknown, msg: string) => {
  if (!cond) throw new Error(msg)
}
const texto = (v: any, min: number, max: number) =>
  typeof v === 'string' && v === v.trim() && v.length >= min && v.length <= max
const canon = (v: any): string =>
  Array.isArray(v)
    ? '[' + v.map(canon).join(',') + ']'
    : obj(v)
      ? '{' +
        Object.keys(v)
          .sort()
          .map((k) => JSON.stringify(k) + ':' + canon(v[k]))
          .join(',') +
        '}'
      : (JSON.stringify(v) ?? 'null')
const descontoInssValido = (politica: any, calculado: any, descontado: any, deducaoIrrf: any) =>
  naoNeg(calculado) &&
  naoNeg(descontado) &&
  deducaoIrrf === descontado &&
  (politica === undefined
    ? calculado === descontado
    : obj(politica) &&
      Object.keys(politica).length === 1 &&
      texto(politica.justificativa, 5, 500) &&
      descontado === 0)
const ativos = (hist: Evento13o[]) => {
  const anulados = new Set(hist.filter((e) => e.tipo === 'anulacao').map((e) => e.alvo))
  return hist.filter((e) => e.tipo !== 'anulacao' && !anulados.has(e.id))
}
function validarEvento(e: EntradaEventoInterna, hist: Evento13o[]) {
  exigir(
    idOk(e.vinculo_id) &&
      idOk(e.funcionario_id) &&
      Number.isInteger(e.ano) &&
      e.ano >= 1900 &&
      e.ano <= 2999,
    'Identidade ou ano inválido.',
  )
  exigir(
    texto(e.operacao, 16, 80) && /^[a-zA-Z0-9-]+$/.test(e.operacao),
    'Identificador de operação inválido.',
  )
  exigir(
    e.numero === hist.length + 1 &&
      e.anterior === (hist.length ? hist[hist.length - 1].id : 'base'),
    'Histórico mudou. Atualize e confira novamente.',
  )
  exigir(
    hist.every(
      (x) =>
        x.vinculo_id === e.vinculo_id &&
        x.funcionario_id === e.funcionario_id &&
        x.ano === e.ano &&
        x.operacao !== e.operacao,
    ),
    'Histórico ou operação duplicada.',
  )
  exigir(
    civil(e.data_efetiva) &&
      e.data_efetiva <= hojeBR() &&
      Number(e.data_efetiva.slice(0, 4)) >= e.ano,
    'Data efetiva inválida ou futura.',
  )
  exigir(
    dinheiro(e.valor_centavos) &&
      texto(e.motivo, 5, 2000) &&
      obj(e.dados) &&
      e.dados.versao === 1 &&
      e.dados.confirmado === true &&
      texto(e.dados.nome, 1, 150),
    'Valor, motivo ou dados inválidos.',
  )
  const a = ativos(hist),
    ad = a.filter((x) => x.tipo === 'adiantamento'),
    q = a.find((x) => x.tipo === 'quitacao'),
    aj = a.find((x) => x.tipo === 'ajuste')
  const total = ad.reduce((s, x) => s + x.valor_centavos, 0)
  exigir(naoNeg(total), 'Total de adiantamentos fora do limite.')
  if (e.tipo === 'anulacao') {
    const alvo = a.find((x) => x.id === e.alvo)
    exigir(
      alvo &&
        e.valor_centavos === 0 &&
        e.dados.memoria === null &&
        e.data_efetiva >= alvo!.data_efetiva,
      'Registro a anular inválido.',
    )
    exigir(
      !(alvo!.tipo === 'adiantamento' && q) && !(alvo!.tipo === 'quitacao' && aj),
      'Anule primeiro o registro dependente.',
    )
    return
  }
  exigir(e.alvo === '', 'Alvo permitido apenas na anulação administrativa.')
  if (e.tipo === 'adiantamento') {
    exigir(
      !q &&
        e.valor_centavos > 0 &&
        naoNeg(total + e.valor_centavos) &&
        e.data_efetiva.slice(0, 4) === String(e.ano),
      'Adiantamento inválido ou quitação já registrada.',
    )
    exigir(
      !ad.some((x) => x.valor_centavos === e.valor_centavos && x.data_efetiva === e.data_efetiva),
      'Já existe adiantamento ativo de mesmo valor e data. Confira o histórico.',
    )
    const m = e.dados.memoria as any
    if (m !== null) {
      exigir(
        obj(m) &&
          m.ano === e.ano &&
          m.naoDefinitivo === false &&
          obj(m.memoria) &&
          m.memoria.anoReferencia === e.ano,
        'Memória da primeira parcela incompleta.',
      )
      const r = m.memoria.rubricas
      exigir(
        obj(r) &&
          [r.fixaCentavos, r.comissaoCentavos, r.dsrCentavos].every(naoNeg) &&
          naoNeg(m.totalPrimeiraParcelaCentavos) &&
          m.totalPrimeiraParcelaCentavos === r.fixaCentavos + r.comissaoCentavos + r.dsrCentavos &&
          m.memoria.totalPrimeiraParcelaCentavos === m.totalPrimeiraParcelaCentavos,
        'Memória da primeira parcela inconsistente.',
      )
    }
    if (m === null || m.totalPrimeiraParcelaCentavos !== e.valor_centavos)
      exigir(
        texto(e.dados.justificativaDivergencia, 5, 2000),
        'Justifique o valor histórico sem memória ou divergente do cálculo.',
      )
    return
  }
  if (e.tipo === 'quitacao') {
    exigir(
      !q && !aj && e.valor_centavos >= 0 && ad.every((x) => x.data_efetiva <= e.data_efetiva),
      'Quitação já registrada ou data anterior a adiantamento.',
    )
    const d = e.dados as any,
      m = d.memoria,
      r = m && m.remuneracao,
      t = m && m.memoriaTributaria,
      rm = r && r.memoria
    exigir(
      obj(m) &&
        m.matematicamenteCompleto === true &&
        obj(r) &&
        r.ano === e.ano &&
        r.naoDefinitivo === false &&
        obj(rm) &&
        rm.anoReferencia === e.ano &&
        obj(t) &&
        t.definitivo === true,
      'Quitação exige memória integral completa.',
    )
    exigir(
      [
        m.brutoCentavos,
        m.inssCentavos,
        m.irrfCentavos,
        m.saldoLiquidoSimuladoCentavos,
        m.liquidoSemAdiantamentosCentavos,
        m.totalAdiantamentosSimuladosCentavos,
      ].every(naoNeg),
      'Valores de quitação inválidos.',
    )
    const rub = rm.rubricas,
      som = rm.totais
    exigir(
      obj(rub) &&
        obj(som) &&
        [
          rub.fixaCentavos,
          rub.comissaoCentavos,
          rub.dsrCentavos,
          som.comissaoCentavos,
          som.dsrCentavos,
        ].every(naoNeg) &&
        rm.divisores.reflexoVariaveis === 11 &&
        rm.decimoTerceiroBrutoCentavos === m.brutoCentavos &&
        rub.fixaCentavos + rub.comissaoCentavos + rub.dsrCentavos === m.brutoCentavos,
      'Memória remuneratória inconsistente.',
    )
    exigir(
      t.baseIntegralCentavos === m.brutoCentavos &&
        t.competenciaTributaria === String(e.ano) + '-12' &&
        t.inss &&
        descontoInssValido(
          t.semDescontoInss,
          t.inss.totalInssCentavos,
          m.inssCentavos,
          t.irrf?.deducoesLegais?.inssCentavos,
        ) &&
        t.irrf &&
        t.irrf.irrfFinalCentavos === m.irrfCentavos &&
        obj(t.irrf.deducoesLegais) &&
        naoNeg(t.irrf.deducoesLegais.dependentesQuantidade) &&
        naoNeg(t.irrf.deducoesLegais.outrasCentavos),
      'Memória tributária inconsistente.',
    )
    exigir(
      Array.isArray(d.adiantamentosIds) &&
        canon(d.adiantamentosIds) === canon(ad.map((x) => x.id)) &&
        d.semAdiantamentosConfirmado === (ad.length === 0),
      'Confirme expressamente os adiantamentos reais, inclusive ausência.',
    )
    exigir(
      Array.isArray(t.adiantamentos) &&
        t.adiantamentos.length === ad.length &&
        t.adiantamentos.every((v: any, i: number) => v.valorCentavos === ad[i].valor_centavos) &&
        t.totalAdiantamentosCentavos === total &&
        m.totalAdiantamentosSimuladosCentavos === total,
      'Adiantamentos não correspondem aos registros ativos.',
    )
    exigir(
      m.liquidoSemAdiantamentosCentavos === m.brutoCentavos - m.inssCentavos - m.irrfCentavos &&
        m.saldoLiquidoSimuladoCentavos === m.liquidoSemAdiantamentosCentavos - total &&
        t.saldoLiquidoCentavos === m.saldoLiquidoSimuladoCentavos &&
        e.valor_centavos === m.saldoLiquidoSimuladoCentavos,
      'Valor efetivo deve corresponder ao saldo da quitação.',
    )
    const tabela = d.tabela,
      ref = t.tabelaAplicavel
    exigir(
      obj(tabela) &&
        obj(ref) &&
        ['id', 'versao', 'competenciaInicio', 'competenciaFim'].every(
          (k) => tabela[k] === ref[k],
        ) &&
        tabela.competenciaInicio <= t.competenciaTributaria &&
        tabela.competenciaFim >= t.competenciaTributaria &&
        obj(tabela.inss) &&
        obj(tabela.irrf),
      'Tabela tributária integral obrigatória.',
    )
    return
  }
  if (e.tipo === 'ajuste') {
    exigir(
      q && !aj && e.data_efetiva >= q.data_efetiva && e.dados.quitacaoId === q!.id,
      'Ajuste exige quitação ativa e não pode ser duplicado.',
    )
    const d = e.dados as any,
      m = d.memoria,
      t = m && m.memoriaTributaria,
      r = m && m.memoriaRemuneratoria,
      qm = q!.dados.memoria as any
    exigir(
      obj(m) &&
        m.ano === e.ano &&
        m.matematicamenteCompleto === true &&
        obj(t) &&
        t.definitivo === true &&
        obj(r) &&
        r.definitivo === true &&
        r.dezembroInformado === true &&
        civil(m.dataReferenciaYmd) &&
        m.dataReferenciaYmd >= String(e.ano) + '-12-31' &&
        m.dataReferenciaYmd <= hojeBR() &&
        e.data_efetiva >= String(e.ano) + '-12-31',
      'Ajuste exige memória completa de dezembro.',
    )
    exigir(
      [
        m.ajusteBrutoCentavos,
        m.diferencaInssCentavos,
        m.diferencaIrrfCentavos,
        m.ajusteLiquidoSimuladoCentavos,
      ].every(dinheiro) &&
        [
          m.brutoOriginalCentavos,
          m.brutoRevisadoCentavos,
          m.inssRevisadoCentavos,
          m.irrfRevisadoCentavos,
        ].every(naoNeg),
      'Valores de ajuste inválidos.',
    )
    exigir(
      m.brutoOriginalCentavos === qm.brutoCentavos &&
        t.inssAnteriorCentavos === qm.inssCentavos &&
        t.irrfAnteriorCentavos === qm.irrfCentavos &&
        m.brutoRevisadoCentavos === m.brutoOriginalCentavos + m.ajusteBrutoCentavos &&
        m.diferencaInssCentavos === m.inssRevisadoCentavos - qm.inssCentavos &&
        m.diferencaIrrfCentavos === m.irrfRevisadoCentavos - qm.irrfCentavos &&
        r.ajusteBrutoCentavos === m.ajusteBrutoCentavos &&
        t.ajusteLiquidoCentavos === m.ajusteLiquidoSimuladoCentavos &&
        m.ajusteLiquidoSimuladoCentavos ===
          m.ajusteBrutoCentavos - m.diferencaInssCentavos - m.diferencaIrrfCentavos &&
        e.valor_centavos === m.ajusteLiquidoSimuladoCentavos,
      'Ajuste não corresponde ao fechamento original.',
    )
    const rm = qm.remuneracao.memoria,
      ra = r.reflexosAnteriores
    exigir(
      ra.comissao.somaCentavos === rm.totais.comissaoCentavos &&
        ra.comissao.reflexoCentavos === rm.rubricas.comissaoCentavos &&
        ra.comissao.divisor === 11 &&
        ra.dsr.somaCentavos === rm.totais.dsrCentavos &&
        ra.dsr.reflexoCentavos === rm.rubricas.dsrCentavos &&
        ra.dsr.divisor === 11,
      'Reflexos anteriores não correspondem à quitação.',
    )
    exigir(
      t.inssRevisado &&
        descontoInssValido(
          t.semDescontoInss,
          t.inssRevisado.totalInssCentavos,
          m.inssRevisadoCentavos,
          t.irrfRevisado?.deducoesLegais?.inssCentavos,
        ) &&
        canon(t.semDescontoInss ?? null) === canon(qm.memoriaTributaria.semDescontoInss ?? null) &&
        t.irrfRevisado &&
        t.irrfRevisado.irrfFinalCentavos === m.irrfRevisadoCentavos &&
        obj(t.irrfRevisado.deducoesLegais) &&
        t.irrfRevisado.deducoesLegais.dependentesQuantidade ===
          qm.memoriaTributaria.irrf.deducoesLegais.dependentesQuantidade &&
        t.irrfRevisado.deducoesLegais.outrasCentavos ===
          qm.memoriaTributaria.irrf.deducoesLegais.outrasCentavos,
      'Premissas do ajuste devem corresponder à quitação.',
    )
    exigir(
      canon(d.tabela) === canon(q!.dados.tabela) &&
        t.tabelaAplicavel &&
        t.tabelaAplicavel.id === d.tabela.id &&
        t.tabelaAplicavel.versao === d.tabela.versao,
      'Ajuste regular utiliza a tabela congelada na quitação.',
    )
    exigir(
      d.natureza ===
        (e.valor_centavos < 0
          ? 'compensacao_confirmada'
          : e.valor_centavos === 0
            ? 'sem_movimento'
            : 'pagamento_confirmado'),
      'Natureza do ajuste deve refletir o evento efetivamente realizado.',
    )
    return
  }
  throw new Error('Tipo de evento inválido.')
}
function exigirAcesso() {
  const u = pb.authStore.record
  if (
    !pb.authStore.isValid ||
    !u ||
    (u.id !== 'yxubawrt8aser8k' && u.email !== 'escritorio@advocaciagasparotto.com.br')
  )
    throw new Error('Acesso não autorizado ao histórico do 13º.')
}
function validarIdentidade(i: IdentidadeEventos13o) {
  exigir(
    idOk(i.vinculoId) &&
      idOk(i.funcionarioId) &&
      Number.isInteger(i.ano) &&
      i.ano >= 1900 &&
      i.ano <= 2999,
    'Identidade ou ano inválido.',
  )
}
function validarTabelaEvento(e: EntradaEventoInterna) {
  if (e.tipo === 'quitacao' || e.tipo === 'ajuste') {
    const v = validarTabelaTributos13o(e.dados.tabela)
    if (v.ok === false) throw new Error(v.erros.join(' '))
  }
}
function decodificar(r: RegistroEvento): Evento13o {
  exigir(idOk(r.id), 'Identificador do evento inválido.')
  return { ...r, dados: JSON.parse(r.dados) }
}
function projetar(i: IdentidadeEventos13o, eventos: Evento13o[]): HistoricoEventos13o {
  validarIdentidade(i)
  const ids = new Set<string>()
  eventos.forEach((e, k) => {
    exigir(
      !ids.has(e.id) &&
        e.vinculo_id === i.vinculoId &&
        e.funcionario_id === i.funcionarioId &&
        e.ano === i.ano,
      'Identidade do histórico inconsistente.',
    )
    ids.add(e.id)
    validarEvento(e, eventos.slice(0, k))
    validarTabelaEvento(e)
  })
  const a = ativos(eventos),
    adiantamentos = a.filter((e) => e.tipo === 'adiantamento')
  return {
    identidade: { ...i },
    eventos,
    ativos: a,
    adiantamentos,
    totalAdiantamentosCentavos: adiantamentos.reduce((s, x) => s + x.valor_centavos, 0),
    quitacao: a.find((e) => e.tipo === 'quitacao') ?? null,
    ajuste: a.find((e) => e.tipo === 'ajuste') ?? null,
    cabeca: eventos[eventos.length - 1]?.id ?? 'base',
    numero: eventos.length,
  }
}
export async function listarEventos13o(i: IdentidadeEventos13o): Promise<HistoricoEventos13o> {
  exigirAcesso()
  validarIdentidade(i)
  const rs = await pb.collection(COLECAO).getFullList<RegistroEvento>({
    filter: pb.filter('funcionario_id = {:f} && ano = {:a}', { f: i.funcionarioId, a: i.ano }),
    sort: 'numero',
  })
  return projetar(i, rs.map(decodificar))
}
/** Uma chamada explícita. Nunca reenvia após erro de rede; reler histórico. */
export async function registrarEvento13o(
  base: HistoricoEventos13o,
  pedido: SolicitacaoEvento13o,
): Promise<HistoricoEventos13o> {
  exigirAcesso()
  const i = base.identidade,
    atual = await listarEventos13o(i)
  exigir(
    atual.cabeca === base.cabeca && atual.numero === base.numero,
    'Histórico mudou. Atualize e confira novamente.',
  )
  const novo: EntradaEventoInterna = {
    vinculo_id: i.vinculoId,
    funcionario_id: i.funcionarioId,
    ano: i.ano,
    numero: atual.numero + 1,
    anterior: atual.cabeca,
    operacao: pedido.operacao,
    tipo: pedido.tipo,
    alvo: pedido.tipo === 'anulacao' ? pedido.alvo : '',
    data_efetiva: pedido.dataEfetiva,
    valor_centavos: pedido.valorCentavos,
    motivo: pedido.motivo.trim(),
    dados: pedido.dados,
  }
  validarEvento(novo, atual.eventos)
  validarTabelaEvento(novo)
  const dados = JSON.stringify(novo.dados)
  exigir(dados.length <= 1048576, 'Memória excede o limite de armazenamento.')
  try {
    const r = decodificar(await pb.collection(COLECAO).create<RegistroEvento>({ ...novo, dados }))
    exigir(
      r.operacao === novo.operacao &&
        r.anterior === novo.anterior &&
        r.numero === novo.numero &&
        canon(r.dados) === canon(novo.dados) &&
        r.tipo === novo.tipo &&
        r.alvo === novo.alvo &&
        r.data_efetiva === novo.data_efetiva &&
        r.valor_centavos === novo.valor_centavos &&
        r.motivo === novo.motivo,
      'Retorno de gravação inconsistente.',
    )
    return projetar(i, [...atual.eventos, r])
  } catch {
    throw new Error(
      'Não foi possível confirmar o registro. Atualize o histórico e confira a operação antes de qualquer nova tentativa. Nenhum pagamento bancário é realizado pelo sistema.',
    )
  }
}
/** Adaptadores para a composição existente; não presumem ausência de adiantamento. */
export function adiantamentosRegistrados13o(
  h: HistoricoEventos13o,
  ausenciaConfirmada = false,
): AdiantamentoTributos13o[] | null {
  const v = projetar(h.identidade, h.eventos)
  if (!v.adiantamentos.length && !ausenciaConfirmada) return null
  return v.adiantamentos.map((e) => ({
    descricao: `Adiantamento ${e.data_efetiva} (${e.id})`,
    valor: e.valor_centavos / 100,
  }))
}
export function fechamentoRegistrado13o(h: HistoricoEventos13o): {
  fechamento: FechamentoAnteriorAjuste13o
  tabela: TabelaTributos13o
  dependentes: number
  outrasDeducoesIrrf: number
  quitacaoId: string
  semDescontoInss?: import('@/lib/ccTributosDecimo').SemDescontoInss13o
} | null {
  const q = projetar(h.identidade, h.eventos).quitacao
  if (!q) return null
  const m = q.dados.memoria as ComposicaoSegundaComTributos13o
  const r = m.remuneracao.memoria!,
    t = m.memoriaTributaria!.irrf!
  return {
    quitacaoId: q.id,
    ...(m.memoriaTributaria?.semDescontoInss
      ? { semDescontoInss: m.memoriaTributaria.semDescontoInss }
      : {}),
    tabela: q.dados.tabela,
    dependentes: t.deducoesLegais.dependentesQuantidade,
    outrasDeducoesIrrf: t.deducoesLegais.outrasCentavos / 100,
    fechamento: {
      comissoesAnteriores: {
        somaAteNovembro: r.totais.comissaoCentavos / 100,
        divisor: 11,
        reflexoApurado: r.rubricas.comissaoCentavos / 100,
      },
      dsrAnteriores: {
        somaAteNovembro: r.totais.dsrCentavos / 100,
        divisor: 11,
        reflexoApurado: r.rubricas.dsrCentavos / 100,
      },
      decimoBrutoOriginal: m.brutoCentavos! / 100,
      inssAnteriormenteRetido: m.inssCentavos! / 100,
      irrfAnteriormenteRetido: m.irrfCentavos! / 100,
    },
  }
}
