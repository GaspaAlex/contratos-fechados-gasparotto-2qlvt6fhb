/** F4C: preparação de simulação, sem persistência. Fontes de leitura injetáveis. */
import { diasCorridos, dataValida } from './ccFeriasDireitos'
import {
  calcularFeriasFinanceiro,
  janelaMedias,
  type EntradaFeriasFinanceiro,
  type HistoricoVariavel,
  type VigenciaFerias,
} from './ccFeriasFinanceiro'
import { projetarFerias, type IdentidadeFerias, type RevisaoFerias } from './ccFeriasVisao'
import type { TabelaTributos13o } from './ccTributosDecimo'

interface SalarioFonte {
  id: string
  funcionario: string
  origem?: string
  valor: number
  vigencia_inicio: string
  vigencia_fim: string
}
interface FolhaFonte {
  id: string
  funcionario_id: string
  tipo: string
  competencia_ano: number
  competencia_mes: number
  status: string
}
interface GradeFonte {
  id: string
  contracheque: string
  natureza_tipo: string
  natureza: string
  valor: number
}
export interface FontesFeriasCalculo {
  salarios: () => Promise<SalarioFonte[]>
  folhas: (id: string) => Promise<FolhaFonte[]>
  grade: (id: string) => Promise<GradeFonte[]>
  tabelas: () => Promise<TabelaTributos13o[]>
}
export interface LinhaMediaUI {
  competencia: string
  comissao: string
  dsr: string
  outras: string
  fonte: string
  confirmada: boolean
  alterada: boolean
}
export function centavosDigitados(s: string): number {
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(s.trim()))
    throw new Error('Informe valor não negativo com até duas casas decimais.')
  const [a, b = ''] = s.trim().replace(',', '.').split('.')
  const v = Number(a) * 100 + Number(b.padEnd(2, '0'))
  if (!Number.isSafeInteger(v) || v > 100000000000)
    throw new Error('Valor fora do intervalo permitido.')
  return v
}
function centavosFonte(v: number) {
  if (
    typeof v !== 'number' ||
    !Number.isFinite(v) ||
    v < 0 ||
    !Number.isSafeInteger(Math.round(v * 100)) ||
    Math.abs(v * 100 - Math.round(v * 100)) > 0.000001
  )
    throw new Error('Valor de origem inválido; confira a folha.')
  return Math.round(v * 100)
}
const moeda = (v: number) => (v / 100).toFixed(2)
const normal = (s: string) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
export function extrairVariaveisFerias(f: FolhaFonte, grade: GradeFonte[]) {
  const ids = new Set<string>()
  let comissao = 0,
    dsr = 0
  for (const l of grade) {
    if (!l.id || ids.has(l.id) || l.contracheque !== f.id)
      throw new Error('Grade inválida ou duplicada.')
    ids.add(l.id)
    if (normal(l.natureza_tipo) !== 'vencimento') continue
    const n = normal(l.natureza)
    if (n.startsWith('comissao')) comissao += centavosFonte(l.valor)
    else if (n.startsWith('dsr')) dsr += centavosFonte(l.valor)
  }
  if (!Number.isSafeInteger(comissao) || !Number.isSafeInteger(dsr))
    throw new Error('Soma fora do intervalo permitido.')
  return { comissao, dsr }
}
export async function carregarFontesFerias(
  i: IdentidadeFerias,
  admissao: string,
  concessao: string,
  fontes: FontesFeriasCalculo,
) {
  if (!/^[a-zA-Z0-9]{1,30}$/.test(i.pessoa_id)) throw new Error('Identidade inválida.')
  const janela = janelaMedias(admissao, concessao)
  const [ss, fs, tabelas] = await Promise.all([
    fontes.salarios(),
    fontes.folhas(i.pessoa_id),
    fontes.tabelas(),
  ])
  const vigencias: VigenciaFerias[] = ss
    .filter((s) => s.funcionario === i.pessoa_id && s.origem === i.origem)
    .map((s) => ({
      id: s.id,
      inicio: s.vigencia_inicio.slice(0, 10),
      fim: s.vigencia_fim ? s.vigencia_fim.slice(0, 10) : null,
      valorCentavos: centavosFonte(s.valor),
    }))
  const mapa = new Map<string, FolhaFonte>(),
    ids = new Set<string>()
  for (const f of fs) {
    if (
      f.funcionario_id !== i.pessoa_id ||
      f.tipo !== 'folha' ||
      !f.id ||
      ids.has(f.id) ||
      !Number.isInteger(f.competencia_ano) ||
      f.competencia_ano < 1900 ||
      f.competencia_ano > 2999 ||
      !Number.isInteger(f.competencia_mes) ||
      f.competencia_mes < 1 ||
      f.competencia_mes > 12
    )
      throw new Error('Histórico mensal inválido.')
    ids.add(f.id)
    const m = `${f.competencia_ano}-${String(f.competencia_mes).padStart(2, '0')}`
    if (mapa.has(m)) throw new Error('Folhas duplicadas na competência ' + m)
    mapa.set(m, f)
  }
  const linhas: LinhaMediaUI[] = []
  for (const competencia of janela) {
    const f = mapa.get(competencia)
    const g = f ? await fontes.grade(f.id) : null
    const v = f && g ? extrairVariaveisFerias(f, g) : null
    // Ausência de rubricas não prova ausência de variáveis. Confirmação sempre explícita.
    linhas.push({
      competencia,
      comissao: v ? moeda(v.comissao) : '',
      dsr: v ? moeda(v.dsr) : '',
      outras: '0.00',
      fonte: f
        ? `Folha ${f.id} (${f.status})${g?.length ? '' : ' — sem lançamentos'}`
        : 'Sem folha localizada',
      confirmada: false,
      alterada: !f,
    })
  }
  return { vigencias, tabelas, linhas }
}

/** Confirmação coletiva explícita: nunca apaga valores não zero ou inválidos. */
export function confirmarVariaveisZero(linhas: readonly LinhaMediaUI[]): LinhaMediaUI[] {
  if (!linhas.length) throw new Error('Nenhuma competência para confirmar.')
  return linhas.map((l) => {
    const campos = [l.comissao, l.dsr, l.outras]
    if (campos.some((v) => v.trim() !== '' && centavosDigitados(v) !== 0))
      throw new Error('Existem valores diferentes de zero. Confira mês a mês.')
    return {
      ...l,
      comissao: '0.00',
      dsr: '0.00',
      outras: '0.00',
      confirmada: true,
      alterada: l.alterada || campos.some((v) => v.trim() === ''),
    }
  })
}
export function historicoConferido(linhas: readonly LinhaMediaUI[]): HistoricoVariavel[] {
  return linhas
    .filter((l) => l.confirmada)
    .map((l) => ({
      competencia: l.competencia,
      origem: l.alterada ? 'manual' : 'folha',
      comissaoCentavos: centavosDigitados(l.comissao),
      dsrCentavos: centavosDigitados(l.dsr),
      outrasCentavos: centavosDigitados(l.outras),
      referencia: l.alterada ? 'Informado e conferido manualmente; ' + l.fonte : l.fonte,
    }))
}
export function prepararSimulacaoFerias(
  i: IdentidadeFerias,
  admissao: string,
  revisao: RevisaoFerias,
  hoje: string,
  gozoId: string,
  abonoId: string,
  dados: Omit<
    EntradaFeriasFinanceiro,
    | 'admissao'
    | 'gozo'
    | 'direitoDias'
    | 'saldoDisponivelDias'
    | 'abonoDias'
    | 'abonoJaUtilizadoDias'
  >,
) {
  const p = projetarFerias(i, admissao, revisao, hoje)
  const g = p.estado?.historico.gozos.find(
    (x) => x.id === gozoId && x.estado !== 'cancelado' && x.modalidade !== 'coletiva',
  )
  if (!g) throw new Error('Selecione uma concessão individual ou histórica ativa.')
  const s = p.saldos[g.periodo]
  if (!s) throw new Error('Direito não confirmado.')
  const a = abonoId
    ? p.estado?.historico.abonos.find(
        (x) => x.id === abonoId && x.periodo === g.periodo && x.estado !== 'cancelado',
      )
    : null
  if (abonoId && !a) throw new Error('Abono inválido para esta concessão.')
  if (!dataValida(dados.concessao) || dados.concessao > g.inicio)
    throw new Error('Data de concessão inválida.')
  const entrada: EntradaFeriasFinanceiro = {
    ...dados,
    admissao,
    gozo: { inicio: g.inicio, fim: g.fim },
    direitoDias: s.direito,
    saldoDisponivelDias: s.disponivelProgramar + diasCorridos(g.inicio, g.fim) + (a?.dias ?? 0),
    abonoDias: a?.dias ?? 0,
    abonoJaUtilizadoDias: s.abonados + s.reservadosAbono - (a?.dias ?? 0),
  }
  return { entrada, memoria: calcularFeriasFinanceiro(entrada) }
}
