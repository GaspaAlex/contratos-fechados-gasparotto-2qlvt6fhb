/** B2c.2 — catálogo persistente, sem ligação à UI ou ao motor nesta etapa. */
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

/** Falha fechada: indisponibilidade ou corrupção não significam catálogo vazio. */
export async function listarTabelasTributos13o(): Promise<TabelaTributos13o[]> {
  exigirAcesso()
  const registros = await pb
    .collection(COLECAO)
    .getFullList<RegistroTabela13o>({ sort: 'competencia_inicio' })
  const v = validarCatalogoTributos13o(registros.map(decodificar))
  if (v.ok === false) throw new Error(v.erros.join(' '))
  if (!v.tabelas.some((t) => t.id === 'tributos-13o-2026'))
    throw new Error('Tabela inicial de 2026 ausente. Verifique a configuração administrativa.')
  return v.tabelas
}

/** Operação explícita: nenhuma escrita automática na leitura ou na simulação. */
export async function cadastrarTabelaTributos13o(dado: unknown): Promise<TabelaTributos13o> {
  exigirAcesso()
  const v = validarTabelaTributos13o(dado)
  if (v.ok === false) throw new Error(v.erros.join(' '))
  const t = v.tabela
  if (t.id.length > 120 || t.versao.length > 120)
    throw new Error('Identificador ou versão excede 120 caracteres.')
  const dados = JSON.stringify(t)
  if (dados.length > 65536) throw new Error('Tabela tributária excede o limite de armazenamento.')
  const catalogo = validarCatalogoTributos13o([...(await listarTabelasTributos13o()), t])
  if (catalogo.ok === false) throw new Error(catalogo.erros.join(' '))
  // O banco também bloqueia conflitos de vigência e duplicidade; não há retry automático.
  const r = await pb.collection(COLECAO).create<RegistroTabela13o>({
    chave: t.id,
    versao: t.versao,
    competencia_inicio: t.competenciaInicio,
    competencia_fim: t.competenciaFim,
    dados,
  })
  const salvo = decodificar(r)
  if (JSON.stringify(salvo) !== dados)
    throw new Error(
      'Resposta divergente após gravação. Consulte o catálogo antes de tentar novamente.',
    )
  return salvo
}
// Não existe operação de atualização ou exclusão de tabelas gravadas.
