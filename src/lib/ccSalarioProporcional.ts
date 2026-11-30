/**
 * MOTOR — SALÁRIO PROPORCIONAL (Build C4-D1)
 * ========================================================================
 * Biblioteca PURA, sem acesso a banco e sem interface: calcula o vencimento
 * salarial proporcional a partir do salário JÁ RESOLVIDO (a resolução da
 * vigência da competência fica nas funções de apoio, que consultam o histórico
 * em memória — quem busca os registros do cc_salarios é o serviço
 * src/services/ccSalarios.ts, chamado pela interface numa rodada futura).
 *
 * Regras (e em nenhum outro lugar):
 *  - proporcional = salário × dias ÷ 30, quando o critério divisor 30 for
 *    aplicável; com divisor não aplicável (não informado/≠ 30) o valor
 *    INTEGRAL volta intacto.
 *  - 30 ou 31 dias remunerados = mês completo → valor integral (não aplica
 *    30/30 nem deixa 31/30 estourar o salário).
 *  - Dias remunerados é SEMPRE parâmetro: nada de presumir dias pela admissão.
 *  - Toda a matemática é em CENTAVOS inteiros (mesma moeda de
 *    ccContracheque.ts); a divisão usa quociente + resto inteiros com
 *    arredondamento HALF-UP no centavo (padrão pt-BR) — nunca floats crus.
 *  - Entrada inválida (dias 0, negativo, fracionário, > 31; salário ausente,
 *    NaN, zero ou negativo) devolve ERRO — nunca um número errado.
 *  - Só lê/calcula: não altera salários cadastrados, histórico salarial nem
 *    contracheques já salvos (e não muta nenhum objeto recebido).
 */

import { paraCentavos } from '@/lib/ccContracheque'
import { salarioVigenteNaCompetencia, type SalarioVigencia } from '@/lib/ccContracheque'

/** Divisor do proporcional reconhecido pelo motor (dias de referência). */
export const DIVISOR_PROPORCIONAL = 30

/** Limite civil de dias remunerados informáveis (mês completo = 30/31). */
export const DIAS_MAXIMOS = 31

export interface EntradaProporcional {
  /** Salário contratual (reais) vigente na competência — já resolvido. */
  salario: number
  /** Dias remunerados informados pelo usuário (1..31; inteiro). */
  dias: number
  /**
   * Divisor aplicado: 30 quando o critério for selecionado; omitido, null ou
   * qualquer outro valor = critério NÃO aplicável → valor integral.
   */
  divisor?: number | null
}

export type ResultadoProporcional =
  | { ok: true; valorCentavos: number; integral: boolean; erro: null }
  | { ok: false; valorCentavos: null; integral: false; erro: string }

/**
 * Núcleo do motor. Recebe o salário já resolvido (reais) e os dias remunerados;
 * devolve o valor em CENTAVOS. Não muta nada e não toca no banco.
 */
export function calcularSalarioProporcional(entrada: EntradaProporcional): ResultadoProporcional {
  if (entrada === null || typeof entrada !== 'object') {
    return { ok: false, valorCentavos: null, integral: false, erro: 'Entrada ausente ou inválida.' }
  }

  // Dias remunerados: SEMPRE parâmetro — inteiro, 1..31. Nada é presumido.
  const dias = entrada.dias
  if (typeof dias !== 'number' || !Number.isFinite(dias) || !Number.isInteger(dias)) {
    return {
      ok: false,
      valorCentavos: null,
      integral: false,
      erro: 'Dias remunerados inválidos: informe um número inteiro de dias.',
    }
  }
  if (dias < 1) {
    return {
      ok: false,
      valorCentavos: null,
      integral: false,
      erro: 'Dias remunerados inválidos: informe pelo menos 1 dia.',
    }
  }
  if (dias > DIAS_MAXIMOS) {
    return {
      ok: false,
      valorCentavos: null,
      integral: false,
      erro: `Dias remunerados inválidos: o máximo aceito é ${DIAS_MAXIMOS} dias.`,
    }
  }

  // Salário: ausente/NaN/não-número/zero/negativo é sempre erro.
  const salarioBruto = entrada.salario
  if (typeof salarioBruto !== 'number' || !Number.isFinite(salarioBruto) || salarioBruto <= 0) {
    return {
      ok: false,
      valorCentavos: null,
      integral: false,
      erro: 'Salário ausente ou inválido: informe o salário contratual vigente (maior que zero).',
    }
  }
  const salarioCentavos = paraCentavos(salarioBruto)
  if (salarioCentavos === null || salarioCentavos <= 0) {
    return {
      ok: false,
      valorCentavos: null,
      integral: false,
      erro: 'Salário inválido: não foi possível converter o valor para centavos.',
    }
  }

  // Divisor 30 selecionado E mês incompleto → proporcional; caso contrário
  // (divisor não aplicável ou 30/31 dias = mês completo) → integral intacto.
  const divisorAplicavel = entrada.divisor === DIVISOR_PROPORCIONAL && dias < DIVISOR_PROPORCIONAL
  if (!divisorAplicavel) {
    return { ok: true, valorCentavos: salarioCentavos, integral: true, erro: null }
  }

  // (salário_em_centavos × dias) ÷ 30 em ARITMÉTICA INTEIRA com half-up:
  // quociente + resto; se 2×resto ≥ divisor, sobe um centavo.
  const dividendo = salarioCentavos * dias
  const quociente = Math.floor(dividendo / DIVISOR_PROPORCIONAL)
  const resto = dividendo % DIVISOR_PROPORCIONAL
  const centavos = resto * 2 >= DIVISOR_PROPORCIONAL ? quociente + 1 : quociente
  return { ok: true, valorCentavos: centavos, integral: false, erro: null }
}

/**
 * APOIO — resolve a vigência salarial vigente NA COMPETÊNCIA a partir do
 * histórico de cc_salarios (em memória, como o serviço devolve). Wrapper
 * fino sobre salarioVigenteNaCompetencia (ccContracheque.ts), que cobre a
 * competência com datas inclusivas e prefere a vigência mais recente.
 */
export function resolverVigenciaDaCompetencia(
  salarios: SalarioVigencia[],
  funcionarioId: string,
  mes: number,
  ano: number,
): SalarioVigencia | undefined {
  return salarioVigenteNaCompetencia(salarios ?? [], funcionarioId, mes, ano)
}

/**
 * APOIO — motor completo para uma competência: resolve a vigência do histórico
 * (parâmetro `salarios`, buscado pelo serviço ccSalarios.ts pela interface) e
 * calcula o proporcional. Sem vigência na competência → erro explícito
 * (salário ausente), nunca valor presumido.
 */
export function calcularProporcionalDaCompetencia(params: {
  salarios: SalarioVigencia[]
  funcionarioId: string
  mes: number
  ano: number
  dias: number
  divisor?: number | null
}): ResultadoProporcional {
  const vigencia = resolverVigenciaDaCompetencia(
    params.salarios,
    params.funcionarioId,
    params.mes,
    params.ano,
  )
  if (!vigencia) {
    return {
      ok: false,
      valorCentavos: null,
      integral: false,
      erro: `Salário não cadastrado para a competência ${String(params.mes).padStart(2, '0')}/${params.ano}.`,
    }
  }
  return calcularSalarioProporcional({
    salario: vigencia.valor,
    dias: params.dias,
    divisor: params.divisor,
  })
}
