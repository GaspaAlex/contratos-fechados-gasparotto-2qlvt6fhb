/**
 * PERSISTÊNCIA DO SALÁRIO PROPORCIONAL — Builds C4-D2b2 e C4-E1 (camada PURA)
 * ========================================================================
 * Regras de normalização/validação do snapshot salarial do contracheque,
 * isoladas do I/O (que vive no serviço ccContracheques.ts). A interface
 * (ContrachequeMensal.tsx) NÃO muda nesta rodada.
 *
 * Campos (migrations 0119 e 0121, em cc_contracheques):
 *   • sal_modalidade          — 'integral' | 'proporcional' (null/'' = integral)
 *   • sal_dias_remunerados    — inteiro 1..31 (null = não se aplica)
 *   • sal_divisor             — inteiro, 30 quando aplicado (null = não aplicado)
 *   • salario_base (0114)     — REUTILIZADO: valor salarial APLICADO (reais)
 *   • sal_referencia_manual (0121) — salário de REFERÊNCIA informado
 *     manualmente para a competência (reais); null/vazio/0 = SEM ajuste
 *     manual. NUNCA substitui o valor aplicado em salario_base — é base
 *     ALTERNATIVA que a futura interface pode usar como salário de entrada do
 *     motor proporcional. Registros antigos (sem o campo) = sem ajuste manual.
 *
 * GARANTIAS (espelham a task):
 *   • contracheque SEM os campos (ou vazios) lê como modalidade 'integral';
 *   • contracheque INTEGRAL nunca grava os campos do proporcional (nenhum
 *     dado residual de dias/divisor/modalidade em lançamento integral);
 *   • o valor salarial APLICADO continua indo em `salario_base` — que no
 *     proporcional carrega o VALOR PROPORCIONAL (a interface substitui o
 *     salário-base; não é soma). O salário contratual permanece no
 *     cc_salarios (nunca alterado);
 *   • a referência MANUAL (0121) é PRESERVADA como foi informada: a leitura
 *     nunca corrige nem recalcula o valor gravado (vazio/0 = sem ajuste,
 *     mesma convenção dos numéricos da 0119); o salvamento só a aceita
 *     positiva quando ativa — ausente/zero/negativo com ajuste ativo = erro,
 *     nada é gravado.
 */

/** Modalidades reconhecidas no snapshot salarial do contracheque. */
export type ModalidadeSalario = 'integral' | 'proporcional'

/** Divisor do proporcional — reexportado do motor (fonte única). */
import { DIVISOR_PROPORCIONAL, DIAS_MAXIMOS } from '@/lib/ccSalarioProporcional'
export { DIVISOR_PROPORCIONAL, DIAS_MAXIMOS }

/** Campos do snapshot salarial EXATAMENTE como gravados no banco (migrations 0119/0121). */
export interface CamposSalarioSnapshot {
  /** 'integral' | 'proporcional'; null/'' nunca sai daqui — normalize abaixo. */
  sal_modalidade?: string | null
  /** Inteiro 1..31; null quando a modalidade não é proporcional. */
  sal_dias_remunerados?: number | null
  /** 30 quando o divisor foi aplicado; null caso contrário. */
  sal_divisor?: number | null
  /** Valor salarial APLICADO (reais) — campo salario_base (migration 0114). */
  salario_base?: number | null
  /** Salário de REFERÊNCIA manual (reais) — campo sal_referencia_manual (0121); vazio/0 = sem ajuste. */
  sal_referencia_manual?: number | null
}

/** Parâmetros normalizados de leitura — o formato que a interface consome. */
export interface SalarioSnapshotNormalizado {
  modalidade: ModalidadeSalario
  /** null na modalidade integral (não se aplica). */
  diasRemunerados: number | null
  /** null quando o divisor não foi aplicado. */
  divisor: number | null
  /** Valor salarial APLICADO, em CENTAVOS (null = não gravado). */
  valorAplicadoCentavos: number | null
  /**
   * Salário de REFERÊNCIA MANUAL informado, em CENTAVOS (null = sem ajuste
   * manual). Base ALTERNATIVA para o motor do proporcional — NUNCA é o valor
   * aplicado (esse vive em valorAplicadoCentavos/salario_base).
   */
  referenciaManualCentavos: number | null
}

/** Converte o valor bruto do campo para a modalidade reconhecida. */
function normalizarModalidade(bruto: string | null | undefined): ModalidadeSalario {
  return bruto === 'proporcional' ? 'proporcional' : 'integral'
}

/** Centavos a partir de um número bruto do banco; vazio/0/inválido = null. */
function centavosDeBruto(bruto: number | null | undefined): number | null {
  return typeof bruto === 'number' && Number.isFinite(bruto) && bruto > 0
    ? Math.round(bruto * 100)
    : null
}

/**
 * LEITURA — normaliza o snapshot salarial de um registro do banco.
 * Registro ANTIGO (sem os campos da 0119/0121, ou vazios) = modalidade
 * 'integral' e SEM ajuste manual — NUNCA recalcula nada (o valor aplicado é o
 * que está gravado em salario_base; se ausente, volta null e a interface usa a
 * vigência da competência). A referência manual gravada volta como está.
 */
export function normalizarSalarioSnapshot(
  campos: CamposSalarioSnapshot | null | undefined,
): SalarioSnapshotNormalizado {
  if (!campos) {
    return {
      modalidade: 'integral',
      diasRemunerados: null,
      divisor: null,
      valorAplicadoCentavos: null,
      referenciaManualCentavos: null,
    }
  }
  const modalidade = normalizarModalidade(campos.sal_modalidade)
  const valorAplicadoCentavos = centavosDeBruto(campos.salario_base)
  const referenciaManualCentavos = centavosDeBruto(campos.sal_referencia_manual)
  if (modalidade !== 'proporcional') {
    return {
      modalidade: 'integral',
      diasRemunerados: null,
      divisor: null,
      valorAplicadoCentavos,
      referenciaManualCentavos,
    }
  }
  // Proporcional gravado: dias e divisor preservados como foram salvos
  // (dias nulo/fora de faixa NUNCA é corrigido na leitura — a validação é
  // no salvamento, abaixo; a leitura nunca inventa nem recalcula).
  const dias = campos.sal_dias_remunerados
  const divisor = campos.sal_divisor
  return {
    modalidade: 'proporcional',
    diasRemunerados:
      typeof dias === 'number' && Number.isInteger(dias) && dias >= 1 && dias <= 31 ? dias : null,
    divisor:
      typeof divisor === 'number' && Number.isInteger(divisor) && divisor > 0 ? divisor : null,
    valorAplicadoCentavos,
    referenciaManualCentavos,
  }
}

/** Entrada de salvamento do snapshot salarial (vinda da futura chamada da UI). */
export interface EntradaSalvarSnapshotSalario {
  modalidade: ModalidadeSalario
  /** Obrigatório na modalidade proporcional (inteiro 1..31); ignorado na integral. */
  diasRemunerados?: number | null
  /** Divisor efetivamente usado (30 na prática); ignorado na integral. */
  divisor?: number | null
  /**
   * Valor salarial APLICADO (centavos): o próprio salário contratual na
   * integral; o valor proporcional calculado pelo MOTOR na proporcional.
   */
  valorAplicadoCentavos: number | null
  /**
   * Salário de REFERÊNCIA MANUAL (centavos) — opcional (C4-E1). undefined =
   * não informado (o campo não entra no payload: o que já está gravado
   * permanece); null = pedido explícito de REMOVER o ajuste manual. Quando
   * informado (mesmo na modalidade integral), DEVE ser positivo — zero ou
   * negativo com ajuste ativo é recusado.
   */
  referenciaManualCentavos?: number | null
}

/**
 * SALVAMENTO — monta o payload e valida a entrada. Devolve:
 *   • ok=false → payload vazio + erro descritivo (nada é gravado);
 *   • ok=true  → payload pronto para o update no SDK (campos AUSENTES no
 *     payload na integral limpam resíduos — ex. trocar proporcional →
 *     integral zera dias/divisor/modalidade).
 *
 * A validação de dias/divisor espelha o MOTOR (ccSalarioProporcional.ts):
 * dias inteiro 1..31; divisor 30 quando modalidade proporcional com menos
 * de 30 dias. Nenhuma fórmula é duplicada — o VALOR aplicado não é
 * recalculado aqui: quem calcula é o motor (a interface chama
 * calcularSalarioProporcional antes de persistir). A referência MANUAL
 * (0121) não é recalculada e NUNCA substitui o valor aplicado: quando ativa
 * é gravada como veio (positiva); quando ausente não entra no payload.
 */
export function prepararSnapshotSalario(entrada: EntradaSalvarSnapshotSalario): {
  ok: boolean
  payload: Record<string, unknown>
  erro: string | null
} {
  if (!entrada || typeof entrada !== 'object') {
    return { ok: false, payload: {}, erro: 'Entrada ausente ou inválida.' }
  }

  // ——— Referência manual (0121): opcional, mas positiva quando ativa ———
  const referencia = entrada.referenciaManualCentavos
  const referenciaInformada = referencia !== undefined && referencia !== null
  if (referenciaInformada && (!Number.isInteger(referencia) || (referencia as number) <= 0)) {
    return {
      ok: false,
      payload: {},
      erro: 'Salário de referência manual ausente ou inválido: informe um valor maior que zero.',
    }
  }
  const camposReferencia: Record<string, unknown> = referenciaInformada
    ? { sal_referencia_manual: (referencia as number) / 100 }
    : referencia === null
      ? { sal_referencia_manual: null }
      : {}

  const modalidade = normalizarModalidade(entrada.modalidade)

  if (modalidade === 'integral') {
    // Integral: limpam-se resíduos do proporcional e grava o valor aplicado.
    return {
      ok: true,
      erro: null,
      payload: {
        sal_modalidade: 'integral',
        sal_dias_remunerados: null,
        sal_divisor: null,
        ...(entrada.valorAplicadoCentavos !== null && entrada.valorAplicadoCentavos !== undefined
          ? { salario_base: entrada.valorAplicadoCentavos / 100 }
          : {}),
        ...camposReferencia,
      },
    }
  }

  // ——— Proporcional: validação nos moldes do motor ———————————————————
  const dias = entrada.diasRemunerados
  if (typeof dias !== 'number' || !Number.isInteger(dias) || dias < 1 || dias > 31) {
    return {
      ok: false,
      payload: {},
      erro: 'Dias remunerados inválidos: informe um número inteiro de 1 a 31 dias.',
    }
  }
  const divisor = entrada.divisor ?? null
  if (divisor !== null && divisor !== DIVISOR_PROPORCIONAL) {
    return {
      ok: false,
      payload: {},
      erro: `Divisor inválido: o único critério aceito é ${DIVISOR_PROPORCIONAL}.`,
    }
  }
  if (
    entrada.valorAplicadoCentavos === null ||
    entrada.valorAplicadoCentavos === undefined ||
    !Number.isInteger(entrada.valorAplicadoCentavos) ||
    entrada.valorAplicadoCentavos <= 0
  ) {
    return {
      ok: false,
      payload: {},
      erro: 'Valor proporcional ausente ou inválido: calcule pelo motor antes de salvar.',
    }
  }
  return {
    ok: true,
    payload: {
      sal_modalidade: 'proporcional',
      sal_dias_remunerados: dias,
      sal_divisor: divisor,
      salario_base: entrada.valorAplicadoCentavos / 100,
      ...camposReferencia,
    },
    erro: null,
  }
}
