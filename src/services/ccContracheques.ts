/**
 * SERVIÇO — CONTRACHEQUES (Build C2)
 * ========================================================================
 * I/O do módulo Contracheque mensal via SDK PocketBase, coleções privadas
 * cc_contracheques e cc_lancamentos (mesmas regras restritas de
 * cc_salarios/cc_participantes — só o proprietário autorizado).
 *
 * GARANTIA DE NÃO-DUPLICIDADE: obterOuCriarContracheque consulta antes de
 * criar (mesmo padrão C1). O índice único no banco é a última defesa.
 *
 * Build C3-B: ContrachequeRecord carrega os campos do snapshot de comissão/DSR
 * criados pela migration 0117 (comissao_* / dsr_*, em REAIS no banco) e
 * LancamentoRecord expõe a `origem` ('manual' | 'comissao' | 'dsr_comissao').
 *
 * Build C4-D2b2: ContrachequeRecord carrega os campos do snapshot do SALÁRIO
 * PROPORCIONAL da migration 0119 (sal_modalidade / sal_dias_remunerados /
 * sal_divisor); a leitura normalizada usa normalizarSalarioSnapshot
 * (src/lib/ccSalarioProporcionalPersistencia.ts) — registro antigo sem os
 * campos lê como modalidade 'integral', SEM recalcular nada.
 *
 * Build C4-E1: campo sal_referencia_manual da migration 0121 — salário de
 * REFERÊNCIA informado manualmente para a competência (reais, mesmo formato
 * de salario_base). Preservado na leitura e gravado pelo salvamento validado;
 * NUNCA substitui o valor aplicado (salario_base) nem toca em cc_salarios.
 * Registro antigo sem o campo = SEM ajuste manual (comportamento idêntico ao
 * atual).
 *
 * Build C4-F2: campo `ordem` da migration 0122 — posição manual do
 * lançamento DENTRO da sua seção (1..N). getLancamentos devolve os
 * lançamentos ORDENADOS (vencimentos antes dos descontos; dentro da seção,
 * ordem gravada e depois os sem-ordem na ordem de criação — registros
 * antigos sem o campo se comportam exatamente como antes); criar/atualizar
 * aceitam e gravam `ordem`. Nenhuma regra de API é alterada.
 *
 * Nenhuma operação de fechamento/pagamento é implementada neste build.
 */
import pb from '@/lib/pocketbase/client'
import {
  prepararSnapshotSalario,
  normalizarSalarioSnapshot,
  type EntradaSalvarSnapshotSalario,
  type SalarioSnapshotNormalizado,
} from '@/lib/ccSalarioProporcionalPersistencia'
import { ordenarLancamentos } from '@/lib/ccOrdemLancamentos'

export interface ContrachequeRecord {
  id: string
  funcionario_id: string
  funcionario_nome: string
  competencia_mes: number
  competencia_ano: number
  tipo: 'folha'
  status: 'rascunho' | 'fechado' | 'pago'
  salario_base: number
  salario_nao_cadastrado: boolean
  observacoes: string
  created: string
  updated: string
  /** Campos do snapshot do SALÁRIO (migrations 0119 e 0121) — ver lib pura. */
  sal_modalidade?: string | null
  sal_dias_remunerados?: number | null
  sal_divisor?: number | null
  /** Salário de REFERÊNCIA manual (reais; vazio/0 = sem ajuste) — migration 0121. */
  sal_referencia_manual?: number | null
  /** Campos do snapshot de comissão/DSR (migration 0117) — reais no banco. */
  comissao_ativa?: boolean
  comissao_modalidade?: string
  comissao_qtd_casos?: number
  comissao_valor_caso?: number
  comissao_valor_direto?: number
  comissao_total?: number
  dsr_dias_uteis?: number
  dsr_dias_repouso?: number
  dsr_ajustado?: boolean
  dsr_motivo_ajuste?: string
  dsr_calendario_dias_uteis?: number
  dsr_calendario_dias_repouso?: number
  dsr_total?: number
  expand?: Record<string, unknown>
}

export interface LancamentoRecord {
  id: string
  contracheque: string
  natureza_tipo: 'vencimento' | 'desconto'
  natureza: string
  descricao: string
  valor: number
  /** 'manual' (padrão), 'comissao' ou 'dsr_comissao' (rubricas calculadas). */
  origem?: string
  /** Posição manual dentro da seção (1..N) — migration 0122 (C4-F2). Vazio =
   * sem posição (registro antigo) — fica no fim da seção, ordem de criação. */
  ordem?: number
  created: string
  updated: string
}

export interface NovoContrachequeInput {
  funcionarioId: string
  funcionarioNome: string
  mes: number
  ano: number
  salarioBase: number
  salarioNaoCadastrado: boolean
}

/** Consulta o demonstrativo 'folha' do colaborador na competência (ou null). */
export async function buscarContracheque(
  funcionarioId: string,
  mes: number,
  ano: number,
): Promise<ContrachequeRecord | null> {
  try {
    return (await pb
      .collection('cc_contracheques')
      .getFirstListItem(
        `funcionario_id = '${funcionarioId}' && competencia_mes = ${mes} && competencia_ano = ${ano} && tipo = 'folha'`,
      )) as unknown as ContrachequeRecord
  } catch (e) {
    if (
      typeof e === 'object' &&
      e !== null &&
      'status' in e &&
      (e as { status: number }).status === 404
    ) {
      return null
    }
    throw e
  }
}

/** Todos os demonstrativos 'folha' do colaborador (histórico de competências). */
export async function getContrachequesDoColaborador(
  funcionarioId: string,
): Promise<ContrachequeRecord[]> {
  return (await pb.collection('cc_contracheques').getFullList({
    filter: `funcionario_id = '${funcionarioId}' && tipo = 'folha'`,
    sort: '-competencia_ano,-competencia_mes',
  })) as unknown as ContrachequeRecord[]
}

/**
 * Consulta antes de criar: se já existe demonstrativo 'folha' do colaborador
 * na competência, devolve o MESMO registro (nunca duplica); senão, cria em
 * status 'rascunho' com o snapshot do salário-base gravado.
 */
export async function obterOuCriarContracheque(
  input: NovoContrachequeInput,
): Promise<ContrachequeRecord> {
  const existente = await buscarContracheque(input.funcionarioId, input.mes, input.ano)
  if (existente) return existente
  return (await pb.collection('cc_contracheques').create({
    funcionario_id: input.funcionarioId,
    funcionario_nome: input.funcionarioNome,
    competencia_mes: input.mes,
    competencia_ano: input.ano,
    tipo: 'folha',
    status: 'rascunho',
    salario_base: input.salarioBase,
    salario_nao_cadastrado: input.salarioNaoCadastrado,
  })) as unknown as ContrachequeRecord
}

/** Atualiza o snapshot salarial do demonstrativo (nunca automático — só quando a UI decide). */
export async function atualizarSnapshotSalario(
  contrachequeId: string,
  dados: { salarioBaseCentavos?: number; salarioNaoCadastrado?: boolean },
): Promise<void> {
  const dados_: Record<string, unknown> = {}
  if (dados.salarioBaseCentavos !== undefined) dados_.salario_base = dados.salarioBaseCentavos / 100
  if (dados.salarioNaoCadastrado !== undefined)
    dados_.salario_nao_cadastrado = dados.salarioNaoCadastrado
  await pb.collection('cc_contracheques').update(contrachequeId, dados_)
}

/**
 * SALÁRIO PROPORCIONAL (C4-D2b2) — LEITURA NORMALIZADA do snapshot salarial do
 * demonstrativo. Contracheque antigo sem os campos da 0119/0121 (ou vazios) =
 * modalidade 'integral' e SEM ajuste manual; o valor aplicado é o que está
 * gravado em `salario_base` — NUNCA é recalculado na leitura. A referência
 * manual (0121), quando gravada, volta preservada em
 * `referenciaManualCentavos` — disponível para o motor/futura interface usarem
 * como base ALTERNATIVA de cálculo.
 */
export function lerSnapshotSalario(
  registro:
    | Pick<
        ContrachequeRecord,
        | 'sal_modalidade'
        | 'sal_dias_remunerados'
        | 'sal_divisor'
        | 'salario_base'
        | 'sal_referencia_manual'
      >
    | null
    | undefined,
): SalarioSnapshotNormalizado {
  return normalizarSalarioSnapshot(registro)
}
/**
 * SALÁRIO PROPORCIONAL (C4-D2b2) — SALVAMENTO VALIDADO do snapshot salarial.
 * Valida modalidade/dias/divisor (1..31, coerentes com o motor) e preserva o
 * valor salarial APLICADO calculado pelo motor em `salario_base` (não duplica
 * o campo; cc_salarios e o histórico salarial NUNCA são tocados). Na
 * modalidade integral limpa resíduos do proporcional. A referência manual
 * (0121), quando informada na entrada, é validada (positiva) e gravada no
 * campo próprio — preservada, nunca fundida ao valor aplicado. Lança erro e
 * não grava nada quando a validação falha.
 *
 * Build C4-F2: campo `ordem` da migration 0122 — posição manual do
 * lançamento DENTRO da sua seção (1..N). getLancamentos devolve os
 * lançamentos ORDENADOS (vencimentos antes dos descontos; dentro da seção,
 * ordem gravada e depois os sem-ordem na ordem de criação — registros
 * antigos sem o campo se comportam exatamente como antes); criar/atualizar
 * aceitam e gravam `ordem`. Nenhuma regra de API é alterada.
 */
export async function salvarSnapshotSalario(
  contrachequeId: string,
  entrada: EntradaSalvarSnapshotSalario,
): Promise<void> {
  const { ok, payload, erro } = prepararSnapshotSalario(entrada)
  if (!ok) throw new Error(erro || 'Snapshot salarial inválido.')
  await pb.collection('cc_contracheques').update(contrachequeId, payload)
}

/** Lançamentos do demonstrativo (vencimentos + descontos), ORDENADOS na ordem
 * de exibição (C4-F2): vencimentos primeiro, depois descontos; dentro de cada
 * seção, `ordem` gravada e por último os sem-ordem (registros antigos) na
 * ordem de criação.
 */
export async function getLancamentos(contrachequeId: string): Promise<LancamentoRecord[]> {
  const lancs = (await pb.collection('cc_lancamentos').getFullList({
    filter: `contracheque = '${contrachequeId}'`,
    sort: 'created',
  })) as unknown as LancamentoRecord[]
  return ordenarLancamentos(lancs)
}

export async function adicionarLancamento(
  contrachequeId: string,
  dados: {
    natureza_tipo: 'vencimento' | 'desconto'
    natureza: string
    descricao: string
    valor: number
    /** Posição manual dentro da seção (1..N) — migration 0122 (C4-F2). */
    ordem?: number
    origem?: string
  },
): Promise<LancamentoRecord> {
  return (await pb.collection('cc_lancamentos').create({
    contracheque: contrachequeId,
    natureza_tipo: dados.natureza_tipo,
    natureza: dados.natureza,
    descricao: dados.descricao,
    valor: dados.valor,
    ...(dados.ordem !== undefined ? { ordem: dados.ordem } : {}),
    origem: dados.origem || 'manual',
  })) as unknown as LancamentoRecord
}

export async function atualizarLancamento(
  lancamentoId: string,
  dados: {
    natureza_tipo?: 'vencimento' | 'desconto'
    natureza?: string
    descricao?: string
    valor?: number
    /** Posição manual dentro da seção (1..N) — migration 0122 (C4-F2). */
    ordem?: number
  },
): Promise<void> {
  await pb.collection('cc_lancamentos').update(lancamentoId, dados)
}

export async function excluirLancamento(lancamentoId: string): Promise<void> {
  await pb.collection('cc_lancamentos').delete(lancamentoId)
}

/**
 * Grava o snapshot de comissão/DSR (campos da migration 0117) no
 * demonstrativo. Chamado somente pela sincronização da seção Comissões e DSR —
 * nunca sobrescreve nada silenciosamente em outro fluxo.
 */
export async function atualizarSnapshotComissao(
  contrachequeId: string,
  campos: {
    comissao_ativa: boolean
    comissao_modalidade: string
    comissao_qtd_casos: number
    comissao_valor_caso: number
    comissao_valor_direto: number
    comissao_total: number
    dsr_dias_uteis: number
    dsr_dias_repouso: number
    dsr_ajustado: boolean
    dsr_motivo_ajuste: string
    dsr_calendario_dias_uteis: number
    dsr_calendario_dias_repouso: number
    dsr_total: number
  },
): Promise<void> {
  await pb.collection('cc_contracheques').update(contrachequeId, { ...campos })
}

/**
 * B2b — CONTROLE DE SITUAÇÃO do contracheque mensal (reutiliza o campo
 * `status` existente): rascunho → fechado ("Conferido — aguardando
 * pagamento") → pago, com as transições de retorno (fechado → rascunho e
 * pago → fechado). Confirmação de pagamento é registro operacional APENAS —
 * nenhuma movimentação financeira é gerada. Valida a transição, reconfere o
 * status ATUAL no banco (proteção contra edição concorrente) e exige salário
 * válido gravado ao confirmar a competência (exceto no retorno pago →
 * fechado, que não revalida o salário). Falha nunca é apresentada como
 * sucesso: a situação gravada é conferida contra o destino.
 */
export async function atualizarSituacaoContracheque(
  contrachequeId: string,
  origem: ContrachequeRecord['status'],
  destino: ContrachequeRecord['status'],
): Promise<void> {
  const permitida =
    (origem === 'rascunho' && destino === 'fechado') ||
    (origem === 'fechado' && (destino === 'pago' || destino === 'rascunho')) ||
    (origem === 'pago' && destino === 'fechado')

  if (!permitida) throw new Error('Transição de situação inválida.')

  const atual = (await pb
    .collection('cc_contracheques')
    .getOne(contrachequeId)) as unknown as ContrachequeRecord

  if (atual.status !== origem) throw new Error('A situação mudou. Reabra a competência.')

  if (
    destino !== 'rascunho' &&
    !(origem === 'pago' && destino === 'fechado') &&
    (!Number.isFinite(atual.salario_base) ||
      atual.salario_base <= 0 ||
      atual.salario_nao_cadastrado)
  ) {
    throw new Error('Confira e salve um salário válido antes de confirmar a competência.')
  }

  const gravado = (await pb
    .collection('cc_contracheques')
    .update(contrachequeId, { status: destino })) as unknown as ContrachequeRecord

  if (gravado.status !== destino) {
    throw new Error('A situação gravada não corresponde à solicitada.')
  }
}
