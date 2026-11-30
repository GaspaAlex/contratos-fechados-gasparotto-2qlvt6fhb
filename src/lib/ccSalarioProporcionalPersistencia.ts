/**
 * PERSISTÊNCIA DO SALÁRIO PROPORCIONAL — Build C4-D2b2 (camada PURA)
 * ========================================================================
 * Regras de normalização/validação do snapshot salarial do contracheque,
 * isoladas do I/O (que vive no serviço ccContracheques.ts) e da interface
 * (ContrachequeMensal.tsx, que NÃO muda nesta rodada — o bloqueio de
 * salvamento proporcional permanece até o C4-D2b3).
 *
 * Campos (migration 0119, em cc_contracheques):
 *   • sal_modalidade          — 'integral' | 'proporcional' (null/'' = integral)
 *   • sal_dias_remunerados    — inteiro 1..31 (null = não se aplica)
 *   • sal_divisor             — inteiro, 30 quando aplicado (null = não aplicado)
 *   • salario_base (0114)     — REUTILIZADO: valor salarial APLICADO (reais)
 *
 * GARANTIAS (espelham a task):
 *   • contracheque SEM os campos (ou vazios) lê como modalidade 'integral';
 *   • contracheque INTEGRAL nunca grava os campos do proporcional (nenhum
 *     dado residual de dias/divisor/modalidade em lançamento integral);
 *   • o valor salarial APLICADO continua indo em `salario_base` — que no
 *     proporcional carrega o VALOR PROPORCIONAL (a interface substitui o
 *     salário-base; não é soma). O salário contratual permanece no
 *     cc_salarios (nunca alterado).
 */

/** Modalidades reconhecidas no snapshot salarial do contracheque. */
export type ModalidadeSalario = 'integral' | 'proporcional'

/** Divisor do proporcional — reexportado do motor (fonte única). */
import { DIVISOR_PROPORCIONAL, DIAS_MAXIMOS } from '@/lib/ccSalarioProporcional'
export { DIVISOR_PROPORCIONAL, DIAS_MAXIMOS }

/** Campos do snapshot salarial EXATAMENTE como gravados no banco (migration 0119). */
export interface CamposSalarioSnapshot {
  /** 'integral' | 'proporcional'; null/'' nunca sai daqui — normalize abaixo. */
  sal_modalidade?: string | null
  /** Inteiro 1..31; null quando a modalidade não é proporcional. */
  sal_dias_remunerados?: number | null
  /** 30 quando o divisor foi aplicado; null caso contrário. */
  sal_divisor?: number | null
  /** Valor salarial APLICADO (reais) — campo salario_base (migration 0114). */
  salario_base?: number | null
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
}

/** Converte o valor bruto do campo para a modalidade reconhecida. */
function normalizarModalidade(bruto: string | null | undefined): ModalidadeSalario {
  return bruto === 'proporcional' ? 'proporcional' : 'integral'
}

/**
 * LEITURA — normaliza o snapshot salarial de um registro do banco.
 * Registro ANTIGO (sem os campos da 0119, ou vazios) = modalidade 'integral',
 * dias null, divisor null — NUNCA recalcula nada (o valor aplicado é o que
 * está gravado em salario_base; se ausente, volta null e a interface usa a
 * vigência da competência).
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
    }
  }
  const modalidade = normalizarModalidade(campos.sal_modalidade)
  const valorBruto = campos.salario_base
  const valorAplicadoCentavos =
    typeof valorBruto === 'number' && Number.isFinite(valorBruto) && valorBruto > 0
      ? Math.round(valorBruto * 100)
      : null
  if (modalidade !== 'proporcional') {
    return { modalidade: 'integral', diasRemunerados: null, divisor: null, valorAplicadoCentavos }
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
 * calcularSalarioProporcional antes de persistir).
 */
export function prepararSnapshotSalario(entrada: EntradaSalvarSnapshotSalario): {
  ok: boolean
  payload: Record<string, unknown>
  erro: string | null
} {
  if (!entrada || typeof entrada !== 'object') {
    return { ok: false, payload: {}, erro: 'Entrada ausente ou inválida.' }
  }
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
    },
    erro: null,
  }
}
