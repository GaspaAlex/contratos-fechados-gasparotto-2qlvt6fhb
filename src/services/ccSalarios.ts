/**
 * SERVIÇO — CONTRACHEQUES C1 (vigências salariais)
 * ============================================================
 * Acesso à collection cc_salarios. TODAS as regras de API (list/view/
 * create/update/delete) exigem o usuário autorizado (ID yxubawrt8aser8k /
 * e-mail escritorio@advocaciagasparotto.com.br) — qualquer OUTRO usuário
 * autenticado leva 403/404 do próprio backend, então este serviço falha
 * fechado para quem não é autorizado.
 *
 * NÃO cria, altera ou remove salários por conta própria — só executa o que a
 * tela pede (a validação de vigências é server-side, no hook
 * cc_salarios_vigencias; este arquivo apenas repassa o erro).
 */
import pb from '@/lib/pocketbase/client'

/** Vigência normalizada para os consumidores existentes: funcionario contém
 * o ID financeiro original (funcionarios OU cc_colaboradores), não o vínculo. */
export interface SalarioRecord {
  id: string
  funcionario: string
  origem?: 'funcionario' | 'colaborador'
  valor: number
  vigencia_inicio: string
  vigencia_fim: string
  created: string
  updated: string
  collectionId?: string
  collectionName?: string
  expand?: {
    funcionario?: { id: string; nome: string; ativo: boolean; perfil?: string }
  }
}

/** Funcionário do Cartão de Ponto (reuso — a collection não é alterada). */
export interface FuncionarioCC {
  id: string
  nome: string
  ativo: boolean
  perfil?: string
  user_id?: string
}

/** Formato real do banco. Exatamente uma das duas relations é preenchida. */
type SalarioPersistido = Omit<SalarioRecord, 'origem' | 'funcionario'> & {
  funcionario?: string
  colaborador?: string
}

function normalizarSalario(r: SalarioPersistido): SalarioRecord {
  const f = r.funcionario || ''
  const c = r.colaborador || ''
  if (Boolean(f) === Boolean(c) || !/^[a-zA-Z0-9]+$/.test(f || c)) {
    throw new Error('Histórico salarial com identidade ausente ou ambígua. Confira o cadastro.')
  }
  return { ...r, funcionario: f || c, origem: f ? 'funcionario' : 'colaborador' }
}

/** Lista todas as vigências, preservando o contrato de leitura dos motores. */
export async function getSalarios(): Promise<SalarioRecord[]> {
  const registros = await pb.collection('cc_salarios').getFullList<SalarioPersistido>({
    sort: 'funcionario,colaborador,vigencia_inicio',
    expand: 'funcionario',
  })
  const origens = new Map<string, string>()
  return registros.map((r) => {
    const s = normalizarSalario(r)
    const origem = s.origem!
    if (origens.has(s.funcionario) && origens.get(s.funcionario) !== origem) {
      throw new Error('Identidade salarial duplicada entre as coleções. Confira o cadastro.')
    }
    origens.set(s.funcionario, origem)
    return s
  })
}

/** Envia a relation correta; nunca cria funcionário no Cartão de Ponto. */
export async function criarSalario(input: {
  funcionario?: string
  colaborador?: string
  valor: number
  vigencia_inicio: string
  vigencia_fim?: string
}): Promise<SalarioRecord> {
  const f = input.funcionario || ''
  const c = input.colaborador || ''
  if (Boolean(f) === Boolean(c) || !/^[a-zA-Z0-9]+$/.test(f || c)) {
    throw new Error('Selecione exatamente um participante válido.')
  }
  if (!Number.isFinite(input.valor) || input.valor <= 0) {
    throw new Error('Informe um salário maior que zero.')
  }
  const registro = await pb.collection('cc_salarios').create<SalarioPersistido>({
    funcionario: f,
    colaborador: c,
    valor: input.valor,
    vigencia_inicio: input.vigencia_inicio,
    vigencia_fim: input.vigencia_fim || '',
  })
  return normalizarSalario(registro)
}

/** Encerra (ou adianta o fim de) uma vigência — histórico não é reescrito. */
export async function encerrarSalario(id: string, vigencia_fim: string): Promise<SalarioRecord> {
  return normalizarSalario(
    await pb.collection('cc_salarios').update<SalarioPersistido>(id, { vigencia_fim }),
  )
}

/** Mensagens do servidor e de campos, sem inventar a causa quando genérica. */
export function mensagemErroSalario(erro: unknown): string {
  const e = erro as {
    status?: number
    response?: { message?: string; data?: Record<string, { message?: string }> }
    message?: string
  } | null
  if (e?.status === 401 || e?.status === 403) return 'Acesso não autorizado ao cadastro salarial.'
  const dados = e?.response?.data
  const rotulos: Record<string, string> = {
    funcionario: 'Funcionário',
    colaborador: 'Colaborador',
    valor: 'Salário',
    vigencia_inicio: 'Início',
    vigencia_fim: 'Fim',
  }
  const detalhes =
    dados &&
    Object.entries(dados).flatMap(([campo, v]) =>
      v?.message ? [`${rotulos[campo] || campo}: ${v.message}`] : [],
    )
  if (detalhes?.length) return detalhes.join(' · ')
  const msg = e?.response?.message || e?.message || ''
  if (msg && !/^Failed to (create|update|delete) record\.?$/i.test(msg)) return msg
  return 'O servidor não confirmou a gravação. Atualize os dados e confira o histórico salarial antes de tentar novamente.'
}

/** Remove uma vigência salarial inteira (nunca é feito automaticamente). */
export async function excluirSalario(id: string): Promise<void> {
  await pb.collection('cc_salarios').delete(id)
}

/**
 * Lista os funcionários do Cartão de Ponto (reuso, sem duplicar cadastro).
 * Consulta direta à collection funcionarios (sem filtro de perfil) porque o
 * serviço do Cartão de Ponto exclui 'admin' — aqui o Dr. Alex também precisa
 * aparecer. A collection NÃO é alterada por este build.
 */
export async function getFuncionariosCC(): Promise<FuncionarioCC[]> {
  const todos = await pb.collection('funcionarios').getFullList({
    sort: 'nome',
  })
  return todos.map((f: Record<string, unknown>) => ({
    id: String(f.id ?? ''),
    nome: String(f.nome ?? ''),
    ativo: Boolean(f.ativo),
    perfil: f.perfil ? String(f.perfil) : undefined,
    user_id: f.user_id ? String(f.user_id) : undefined,
  }))
}

/** Formata o salário como moeda (pt-BR, 2 casas — precisão monetária). */
export function formatarSalario(valor: number | undefined | null): string {
  if (typeof valor !== 'number' || isNaN(valor)) return '—'
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

/** Data civil (YYYY-MM-DD) em formato BR — para exibição de vigências. */
export function dataBR(valor: string | undefined | null): string {
  if (!valor) return '—'
  const ymd = String(valor).slice(0, 10)
  const [a, m, d] = ymd.split('-')
  if (!a || !m || !d) return valor
  return `${d}/${m}/${a}`
}

/** Vigência em vigor HOJE para um funcionário (datas inclusivas). */
export function vigenciaEmVigor(
  salarios: SalarioRecord[],
  funcionarioId: string,
  hoje = new Date(),
): SalarioRecord | undefined {
  const ymd =
    hoje.getFullYear() +
    '-' +
    String(hoje.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(hoje.getDate()).padStart(2, '0')
  return salarios.find((s) => {
    if (s.funcionario !== funcionarioId) return false
    const ini = String(s.vigencia_inicio).slice(0, 10)
    const fim = s.vigencia_fim ? String(s.vigencia_fim).slice(0, 10) : ''
    return ini <= ymd && (fim === '' || fim >= ymd)
  })
}
