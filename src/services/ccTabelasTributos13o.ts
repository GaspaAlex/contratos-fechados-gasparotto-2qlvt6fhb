/** B2c.3B.1 — catálogo ativo e histórico de edições imutáveis. */
import pb from '@/lib/pocketbase/client'
import type { TabelaTributos13o } from '@/lib/ccTributosDecimo'
import { validarCatalogoTributos13o, validarTabelaTributos13o } from '@/lib/ccTabelasTributos13o'

const COLECAO = 'cc_tabelas_tributos_13o'
interface RegistroTabela13o {
  id: string
  chave: string
  versao: string
  competencia_inicio: string
  competencia_fim: string
  dados: string
  created: string
  updated: string
}

function exigirAcesso() {
  const u = pb.authStore.record
  if (
    !pb.authStore.isValid ||
    !u ||
    (u.id !== 'yxubawrt8aser8k' && u.email !== 'escritorio@advocaciagasparotto.com.br')
  )
    throw new Error('Acesso não autorizado ao catálogo tributário.')
}

function decodificar(r: RegistroTabela13o): TabelaTributos13o {
  let dado: unknown
  try {
    dado = JSON.parse(r.dados)
  } catch {
    throw new Error('Registro tributário ilegível.')
  }
  const v = validarTabelaTributos13o(dado)
  if (v.ok === false) throw new Error(v.erros.join(' '))
  const t = v.tabela
  if (
    t.id !== r.chave ||
    t.versao !== r.versao ||
    t.competenciaInicio !== r.competencia_inicio ||
    t.competenciaFim !== r.competencia_fim
  )
    throw new Error('Registro tributário com identificação ou vigência inconsistente.')
  return t
}

const REVISOES = 'cc_revisoes_tributos_13o'
interface RegistroRevisao13o {
  id: string
  numero: number
  anterior: string
  motivo: string
  dados: string
  created: string
}
export interface EdicaoCatalogo13o {
  id: string
  numero: number
  anterior: string | null
  motivo: string
  criadoEm: string | null
  tabelas: TabelaTributos13o[]
}
function validar(dados: unknown): TabelaTributos13o[] {
  if (!Array.isArray(dados) || dados.length < 1 || dados.length > 200)
    throw new Error('Catálogo deve conter de 1 a 200 tabelas.')
  const v = validarCatalogoTributos13o(dados)
  if (v.ok === false) throw new Error(v.erros.join(' '))
  for (const t of v.tabelas)
    if (t.id.length > 120 || t.versao.length > 120)
      throw new Error('Identificador ou versão excede 120 caracteres.')
  return v.tabelas
}
function canon(x: unknown): string {
  if (Array.isArray(x)) return '[' + x.map(canon).join(',') + ']'
  if (x !== null && typeof x === 'object') {
    const obj = x as Record<string, unknown>
    return (
      '{' +
      Object.keys(obj)
        .sort()
        .map((k) => JSON.stringify(k) + ':' + canon(obj[k]))
        .join(',') +
      '}'
    )
  }
  return JSON.stringify(x) ?? 'null'
}
const mes = (s: string) => Number(s.slice(0, 4)) * 12 + Number(s.slice(5, 7)) - 1
const ordenado = (ts: TabelaTributos13o[]) =>
  ts.slice().sort((a, b) => a.competenciaInicio.localeCompare(b.competenciaInicio))
function exigirCobertura(antes: TabelaTributos13o[], depois: TabelaTributos13o[]) {
  const novo = ordenado(depois)
  for (const t of antes) {
    let p = mes(t.competenciaInicio)
    const fim = mes(t.competenciaFim)
    for (const n of novo) {
      if (mes(n.competenciaFim) < p) continue
      if (mes(n.competenciaInicio) > p) break
      p = mes(n.competenciaFim) + 1
      if (p > fim) break
    }
    if (p <= fim)
      throw new Error('A revisão deve preservar a cobertura do catálogo inicial de 2026.')
  }
}
function verificarIdentidades(historico: EdicaoCatalogo13o[], novas: TabelaTributos13o[]) {
  const porId = new Map<string, string>(),
    porVersao = new Map<string, string>()
  for (const ts of [...historico.map((e) => e.tabelas), novas])
    for (const t of ts) {
      const assinatura = canon(t)
      if (
        (porId.has(t.id) && porId.get(t.id) !== assinatura) ||
        (porVersao.has(t.versao) && porVersao.get(t.versao) !== assinatura)
      )
        throw new Error('Tabela revisada exige novo identificador e nova versão.')
      porId.set(t.id, assinatura)
      porVersao.set(t.versao, assinatura)
    }
}
function decodificarRevisao(
  r: RegistroRevisao13o,
  anteriores: EdicaoCatalogo13o[],
): EdicaoCatalogo13o {
  const ultima = anteriores[anteriores.length - 1]
  if (
    !r.id ||
    r.id === 'base' ||
    !Number.isSafeInteger(r.numero) ||
    r.numero !== ultima.numero + 1 ||
    r.anterior !== ultima.id ||
    typeof r.motivo !== 'string' ||
    r.motivo.trim() !== r.motivo ||
    r.motivo.length < 5 ||
    r.motivo.length > 2000
  )
    throw new Error('Histórico de revisões inconsistente.')
  const tabelas = validar(JSON.parse(r.dados))
  exigirCobertura(anteriores[0].tabelas, tabelas)
  verificarIdentidades(anteriores, tabelas)
  if (canon(ordenado(ultima.tabelas)) === canon(ordenado(tabelas)))
    throw new Error('Revisão sem alterações.')
  return {
    id: r.id,
    numero: r.numero,
    anterior: r.anterior,
    motivo: r.motivo,
    criadoEm: r.created,
    tabelas,
  }
}
/** Edição zero é a base congelada; falha de leitura de revisões nunca é tratada como ausência. */
export async function listarHistoricoCatalogo13o(): Promise<EdicaoCatalogo13o[]> {
  exigirAcesso()
  const registros = await pb
    .collection(COLECAO)
    .getFullList<RegistroTabela13o>({ sort: 'competencia_inicio' })
  const base = validar(registros.map(decodificar))
  if (!base.some((t) => t.id === 'tributos-13o-2026'))
    throw new Error('Tabela inicial de 2026 ausente.')
  const historico: EdicaoCatalogo13o[] = [
    {
      id: 'base',
      numero: 0,
      anterior: null,
      motivo: 'Catálogo original preservado',
      criadoEm: null,
      tabelas: base,
    },
  ]
  const revisoes = await pb.collection(REVISOES).getFullList<RegistroRevisao13o>({ sort: 'numero' })
  for (const r of revisoes) historico.push(decodificarRevisao(r, historico))
  return historico
}
/** Contrato preservado para a interface de cálculo da B2c.3A. */
export async function listarTabelasTributos13o(): Promise<TabelaTributos13o[]> {
  const h = await listarHistoricoCatalogo13o()
  return h[h.length - 1].tabelas
}
/** Confirmação explícita, com cabeça esperada e motivo. Sem retry e sem edição/exclusão. */
export async function registrarRevisaoCatalogo13o(
  anterior: string,
  motivo: string,
  dado: unknown,
): Promise<EdicaoCatalogo13o> {
  exigirAcesso()
  if (
    typeof motivo !== 'string' ||
    motivo !== motivo.trim() ||
    motivo.length < 5 ||
    motivo.length > 2000
  )
    throw new Error('Informe o motivo da revisão (5 a 2000 caracteres).')
  const tabelas = validar(dado)
  const h = await listarHistoricoCatalogo13o()
  const ultima = h[h.length - 1]
  if (anterior !== ultima.id) throw new Error('O catálogo mudou. Atualize e revise novamente.')
  exigirCobertura(h[0].tabelas, tabelas)
  verificarIdentidades(h, tabelas)
  if (canon(ordenado(ultima.tabelas)) === canon(ordenado(tabelas)))
    throw new Error('Não há alterações no catálogo.')
  const dados = JSON.stringify(tabelas)
  if (dados.length > 1048576) throw new Error('Catálogo excede o limite de armazenamento.')
  const r = await pb.collection(REVISOES).create<RegistroRevisao13o>({
    numero: ultima.numero + 1,
    anterior,
    motivo,
    dados,
  })
  const salvo = decodificarRevisao(r, h)
  if (canon(salvo.tabelas) !== canon(tabelas) || salvo.motivo !== motivo)
    throw new Error(
      'Resposta divergente após gravação. Consulte o histórico antes de tentar novamente.',
    )
  return salvo
}
/** Inclusão de nova vigência passa pela mesma revisão auditável. */
export async function cadastrarTabelaTributos13o(
  dado: unknown,
  anterior: string,
  motivo: string,
): Promise<TabelaTributos13o> {
  const v = validarTabelaTributos13o(dado)
  if (v.ok === false) throw new Error(v.erros.join(' '))
  const h = await listarHistoricoCatalogo13o(),
    ultima = h[h.length - 1]
  if (ultima.id !== anterior) throw new Error('O catálogo mudou. Atualize e revise novamente.')
  await registrarRevisaoCatalogo13o(anterior, motivo, [...ultima.tabelas, v.tabela])
  return v.tabela
}
