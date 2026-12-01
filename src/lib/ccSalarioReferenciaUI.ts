/**
 * SALÁRIO DE REFERÊNCIA MANUAL — REGRAS DE TELA (Build C4-E2, camada PURA)
 * ========================================================================
 * Réplica EXATA das regras que a interface do ContrachequeMensal usa para o
 * ajuste manual do salário de referência (migration 0121), extraída daqui
 * para poder ser exercitada de verdade no prebuild (run-cenarios.mjs) —
 * as suítes de cenários só rodam módulos puros, sem React.
 *
 * Unidade canônica: CENTAVOS inteiros (como em toda a tela). Convenções do
 * C4-E1 preservadas: 0/vazio = SEM ajuste manual; a referência manual é base
 * ALTERNATIVA (nunca substitui o valor aplicado, que segue no salario_base).
 *
 * Usar este arquivo como a fonte das regras da TELA:
 *   • resolverBaseIntegral / resolverBaseEfetiva — valor do vencimento
 *     salarial (a UI chama isto dentro dos useMemo);
 *   • parseValorMonetario / centavosParaTexto — máscara do campo;
 *   • montarEntradaSnapshot — monta a EntradaSalvarSnapshotSalario do
 *     salvamento (a UI chama isto no botão Salvar rascunho);
 *   • estadoInicialDoAjuste / desalinhamentoDoAjuste — restauração (reabrir
 *     exatamente o que foi salvo) e aviso de alterações não salvas.
 *
 * Fontes reutilizadas (nenhuma fórmula duplicada):
 *   • normalizarSalarioSnapshot / prepararSnapshotSalario (C4-E1) — leitura e
 *     salvamento do campo sal_referencia_manual e do snapshot;
 *   • calcularSalarioProporcional (motor C4-D1) — valor proporcional;
 *   • mascaraParaCentavos (ccContracheque.ts) — parse do texto mascarado.
 */
import {
  normalizarSalarioSnapshot,
  prepararSnapshotSalario,
  type CamposSalarioSnapshot,
  type SalarioSnapshotNormalizado,
} from '@/lib/ccSalarioProporcionalPersistencia'
import { DIVISOR_PROPORCIONAL, calcularSalarioProporcional } from '@/lib/ccSalarioProporcional'
import { mascaraParaCentavos } from '@/lib/ccContracheque'

export type ModoSalario = 'integral' | 'proporcional'

/** Texto do campo de dias → inteiro 1..31 (null = vazio/inválido). */
export function parseDias(texto: string): number | null {
  const v = (texto || '').trim()
  if (!/^\d{1,2}$/.test(v)) return null
  const n = Number(v)
  return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null
}

/** Texto mascarado ("1.621,00", "R$ 1.621,00") → centavos > 0 (mesma máscara
 * dígito-a-dígito do FormLancamento). null = vazio, zero ou inválido. */
export function parseValorMonetario(texto: string): number | null {
  if (!texto || !texto.trim()) return null
  const centavos = mascaraParaCentavos(texto)
  return centavos !== null && centavos > 0 ? centavos : null
}

/** Texto mascarado → centavos (0 quando vazio/zero — convenção da tela:
 * 0 = sem ajuste efetivo, mesmo com o checkbox ligado). */
export function textoParaCentavosOuZero(texto: string): number {
  return parseValorMonetario(texto) ?? 0
}

/** Centavos → texto do campo ("162100" → "1.621,00"; 0 → ""). */
export function centavosParaTexto(centavos: number): string {
  if (!Number.isFinite(centavos) || centavos <= 0) return ''
  return (centavos / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

/**
 * Estado dos CONTROLES do ajuste manual a partir do snapshot GRAVADO
 * (usado ao reabrir o contracheque e ao descartar alterações).
 */
export function estadoInicialDoAjuste(snapshot: SalarioSnapshotNormalizado | null): {
  usarReferenciaManual: boolean
  referenciaManualTexto: string
} {
  const ref = snapshot?.referenciaManualCentavos ?? null
  return {
    usarReferenciaManual: ref !== null,
    referenciaManualTexto: ref !== null ? centavosParaTexto(ref) : '',
  }
}

/** O ajuste manual da UI difere do gravado? (aviso de alterações não salvas) */
export function desalinhamentoDoAjuste(
  snapshot: SalarioSnapshotNormalizado | null,
  usarReferenciaManual: boolean,
  referenciaManualTexto: string,
): boolean {
  const gravada = snapshot?.referenciaManualCentavos ?? null
  if (!usarReferenciaManual) return gravada !== null // vai remover o ajuste
  const digitada = textoParaCentavosOuZero(referenciaManualTexto)
  if (digitada === 0) return gravada !== null // vai remover o ajuste ao salvar
  return digitada !== gravada
}

/** Entrada da resolução da BASE INTEGRAL (usada pelo useMemo baseIntegral). */
export interface EntradaBaseIntegral {
  usarReferenciaManual: boolean
  /** Centavos do campo (0 = vazio/zero = sem ajuste efetivo). */
  referenciaManualCentavos: number
  snapshot: SalarioSnapshotNormalizado | null
  /** Salário contratual vigente da competência, em centavos (null = sem). */
  salarioContratualCentavos: number | null
  /** Valor salarial GRAVADO no registro (salario_base), em centavos. */
  salarioCentavosGravado: number | null
}

/**
 * BASE INTEGRAL do demonstrativo — a MESMA regra do useMemo baseIntegral:
 *   • com ajuste manual ATIVO e valor > 0: a referência informada;
 *   • registro proporcional salvo: o salário contratual (o salario_base
 *     gravado carrega o valor proporcional, não é base integral);
 *   • registro integral: o valor GRAVADO (salario_base) quando exista —
 *     reabrir nunca recalcula; senão o salário contratual da competência.
 * Devolve centavos (null = sem salário → "sem salário" no demonstrativo).
 */
export function resolverBaseIntegral(entrada: EntradaBaseIntegral): number | null {
  if (entrada.usarReferenciaManual && entrada.referenciaManualCentavos > 0) {
    return entrada.referenciaManualCentavos
  }
  if (entrada.snapshot?.modalidade === 'proporcional') {
    return entrada.salarioContratualCentavos
  }
  return entrada.salarioCentavosGravado ?? entrada.salarioContratualCentavos
}

/** Entrada da resolução da BASE EFETIVA (usada pelo useMemo baseEfetiva). */
export interface EntradaBaseEfetiva {
  modo: ModoSalario
  usarReferenciaManual: boolean
  /** Centavos do campo (0 = vazio/zero = sem ajuste efetivo). */
  referenciaManualCentavos: number
  diasTexto: string
  snapshot: SalarioSnapshotNormalizado | null
  /** Base integral JÁ RESOLVIDA (resolverBaseIntegral), em centavos. */
  baseIntegralCentavos: number | null
  /** Salário contratual vigente da competência, em centavos (null = sem). */
  salarioContratualCentavos: number | null
}

/**
 * BASE EFETIVA do demonstrativo — a MESMA regra do useMemo baseEfetiva:
 *   • integral: a base integral (a referência manual entra por lá);
 *   • proporcional: o MOTOR calcula sobre a base CORRENTE da tela (referência
 *     manual quando ativa; salário contratual caso contrário) com os dias
 *     digitados. O valor GRAVADO no snapshot só prevalece quando CONFERE com
 *     esse cálculo (mesmos dias/divisor) — reabrir um registro consistente
 *     devolve exatamente o gravado (nenhuma mudança visível); um gravado
 *     DIVERGENTE (salvo por versão anterior sobre outra base, ex. o salário
 *     do cadastro) NUNCA prevalece sobre a referência/dias correntes.
 *     Sem dias válidos, ou sem base calculável e sem gravado → null
 *     (orientação na tela). Sem base calculável COM gravado e dias que
 *     conferem, o GRAVADO é preservado (reabrir nunca apaga o salvo).
 */
export function resolverBaseEfetiva(entrada: EntradaBaseEfetiva): number | null {
  if (entrada.modo !== 'proporcional') return entrada.baseIntegralCentavos
  const dias = parseDias(entrada.diasTexto)
  if (dias === null) return null
  const snap = entrada.snapshot
  const baseCorrenteCentavos =
    entrada.usarReferenciaManual && entrada.referenciaManualCentavos > 0
      ? entrada.referenciaManualCentavos
      : entrada.salarioContratualCentavos
  if (baseCorrenteCentavos !== null) {
    const res = calcularSalarioProporcional({
      salario: baseCorrenteCentavos / 100,
      dias,
      divisor: DIVISOR_PROPORCIONAL,
    })
    if (res.ok) {
      const gravadoConfere =
        snap?.modalidade === 'proporcional' &&
        snap.diasRemunerados === dias &&
        snap.valorAplicadoCentavos === res.valorCentavos
      // gravado confere → o GRAVADO (reabrir não altera nada); divergente →
      // o MOTOR sobre a base corrente (a referência/dias informados mandam).
      return gravadoConfere ? snap.valorAplicadoCentavos : res.valorCentavos
    }
  }
  // Motor não fecha (sem vigência e sem referência): preserva o GRAVADO
  // quando os dias conferem com o salvo — reabrir nunca apaga nem inventa.
  if (
    snap?.modalidade === 'proporcional' &&
    snap.diasRemunerados === dias &&
    snap.valorAplicadoCentavos !== null
  ) {
    return snap.valorAplicadoCentavos
  }
  return null
}

/**
 * DESCRIÇÃO do salário-base para o PDF (C4-E3) — gerada SOMENTE dos
 * parâmetros GRAVADOS no snapshot (modalidade, dias, divisor, referência),
 * nunca de estado digitado não salvo. A imprensa converte para CAIXA ALTA
 * (caixaAlta do módulo de impressão). null = sem descrição nova (salário
 * integral sem ajuste manual mantém a apresentação atual).
 */
export function descricaoSalarioBaseImpressao(
  snapshot: SalarioSnapshotNormalizado | null,
): string | null {
  if (!snapshot) return null
  if (snapshot.modalidade === 'proporcional') {
    if (snapshot.diasRemunerados === null) return null
    const divisor = snapshot.divisor ?? DIVISOR_PROPORCIONAL
    return snapshot.referenciaManualCentavos !== null
      ? `Proporcional sobre a referência informada (${snapshot.diasRemunerados} dias ÷ ${divisor})`
      : `Proporcional (${snapshot.diasRemunerados} dias ÷ ${divisor})`
  }
  return snapshot.referenciaManualCentavos !== null ? 'Salário de referência informado' : null
}
/**
 * Monta a entrada de salvamento do snapshot (chamada no botão Salvar):
 * modalidade/dias/divisor + valor aplicado + referência manual (C4-E1).
 * Checkbox desligado → referenciaManualCentavos: null (REMOVE o ajuste no
 * payload); ligado com campo vazio/zero → 0, recusado pela validação do
 * C4-E1 ("informe um valor maior que zero").
 */
export function montarEntradaSnapshot(args: {
  modo: ModoSalario
  diasTexto: string
  /** Base integral do demonstrativo (gravada no salario_base na integral). */
  baseIntegralCentavos: number | null
  /** Base EFETIVA (resolvida pela resolverBaseEfetiva) — usada no proporcional. */
  baseEfetivaCentavos: number | null
  usarReferenciaManual: boolean
  /** Centavos do campo (0 = vazio/zero). */
  referenciaManualCentavos: number
}): Parameters<typeof prepararSnapshotSalario>[0] {
  const {
    modo,
    diasTexto,
    baseIntegralCentavos,
    baseEfetivaCentavos,
    usarReferenciaManual,
    referenciaManualCentavos,
  } = args
  const camposRef: { referenciaManualCentavos: number | null } = usarReferenciaManual
    ? { referenciaManualCentavos }
    : { referenciaManualCentavos: null }
  if (modo === 'proporcional') {
    return {
      modalidade: 'proporcional',
      diasRemunerados: parseDias(diasTexto),
      divisor: DIVISOR_PROPORCIONAL,
      valorAplicadoCentavos: baseEfetivaCentavos,
      ...camposRef,
    }
  }
  return {
    modalidade: 'integral',
    diasRemunerados: null,
    divisor: null,
    valorAplicadoCentavos: baseIntegralCentavos ?? null,
    ...camposRef,
  }
}
