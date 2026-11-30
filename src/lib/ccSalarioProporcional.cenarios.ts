/**
 * CENÁRIOS — BUILD C4-D1: MOTOR DE SALÁRIO PROPORCIONAL
 * ========================================================================
 * Funções PURAS executadas de verdade no prebuild (scripts/run-cenarios.mjs,
 * suíte CONTRACHEQUES_D1). Nada toca o banco: os registros de cc_salarios aqui
 * são criados em memória, no MESMO formato devolvido por
 * src/services/ccSalarios.ts / src/lib/ccContracheque.ts (SalarioVigencia), e a
 * resolução de vigência usa salarioVigenteNaCompetencia() de ccContracheque.ts.
 *
 * Cobertura:
 *   D1-A  exemplo Kaique: 2.350,00 × 15/30 = 1.175,00 (CASO DE TESTE — o
 *         exemplo NÃO está fixado no código do motor)
 *   D1-B  salário integral: 30 dias → valor intacto
 *   D1-C  salário integral: 31 dias → valor intacto (divisor não se aplica)
 *   D1-D  divisor não aplicável (divisor ausente) → integral mesmo com 12 dias
 *   D1-E  dias diferentes (5, 20, 29) com divisor 30
 *   D1-F  centavos: 2.333,33 × 10/30 → 777,78 (half-up em centavos)
 *   D1-G  centavos: 2.333,33 × 5/30 → 388,89 (arredondamento p/ cima)
 *   D1-H  vigência correta no histórico: aumento no MEIO da competência vale o
 *         salário mais recente (regra de salarioVigenteNaCompetencia)
 *   D1-I  dias inválidos (0, negativo, > 31, não inteiro, NaN) → erro
 *   D1-J  salário ausente/negativo/zero → erro (nunca um valor errado)
 *   D1-K  preservação: o cálculo NÃO muta o registro de salário recebido
 *   D1-L  precisão: sem vírgula flutuante crua (caso 0,30 × 15/30 fica exato)
 *   D1-M  competência sem vigência cobrindo → erro explícito
 *   D1-N  resolverVigenciaDaCompetencia encontra a vigência aberta
 */
import type { ResultadoCenario } from '@/lib/comissoes.cenarios'
import {
  calcularSalarioProporcional,
  calcularProporcionalDaCompetencia,
  resolverVigenciaDaCompetencia,
} from '@/lib/ccSalarioProporcional'
import { salarioVigenteNaCompetencia } from '@/lib/ccContracheque'
import type { SalarioVigencia } from '@/lib/ccContracheque'

const cent = (reais: number) => Math.round(reais * 100)

const vig = (valor: number, inicio: string, fim = '', funcionario = 'f1'): SalarioVigencia => ({
  id: 's-' + inicio,
  funcionario,
  valor,
  vigencia_inicio: inicio,
  vigencia_fim: fim,
})

export function runCenariosSalarioProporcional(): ResultadoCenario[] {
  const cenarios: ResultadoCenario[] = []
  const push = (cenario: string, detalhe: string, ok: boolean) =>
    cenarios.push({ cenario, detalhe, ok })

  // D1-A — exemplo Kaique (caso de teste; não fixado no motor).
  {
    const r = calcularSalarioProporcional({ salario: 2350, dias: 15, divisor: 30 })
    push(
      'D1-A Kaique: 2.350,00 × 15/30 → 1.175,00',
      r.ok ? 'calculado ' + r.valorCentavos / 100 : 'recusado (não deveria!)',
      r.ok && r.valorCentavos === cent(1175),
    )
  }

  // D1-B — salário integral: 30 dias → valor intacto (não divide por 30/30).
  {
    const r = calcularSalarioProporcional({ salario: 2350, dias: 30, divisor: 30 })
    push(
      'D1-B integral: 2.350,00 com 30 dias → 2.350,00',
      r.ok ? 'calculado ' + r.valorCentavos / 100 : 'recusado (não deveria!)',
      r.ok && r.valorCentavos === cent(2350) && r.integral,
    )
  }

  // D1-C — salário integral: 31 dias → valor intacto.
  {
    const r = calcularSalarioProporcional({ salario: 1980.5, dias: 31, divisor: 30 })
    push(
      'D1-C integral: 1.980,50 com 31 dias → 1.980,50',
      r.ok ? 'calculado ' + r.valorCentavos / 100 : 'recusado (não deveria!)',
      r.ok && r.valorCentavos === cent(1980.5) && r.integral,
    )
  }

  // D1-D — divisor não aplicável (ausente) → integral, mesmo com 12 dias.
  {
    const r = calcularSalarioProporcional({ salario: 3000, dias: 12 })
    push(
      'D1-D divisor não aplicável (ausente): 3.000,00 com 12 dias → 3.000,00',
      r.ok ? 'calculado ' + r.valorCentavos / 100 : 'recusado (não deveria!)',
      r.ok && r.valorCentavos === cent(3000) && r.integral,
    )
  }

  // D1-E — dias diferentes (5, 20, 29) com divisor 30.
  {
    const esperados = [
      { dias: 5, centavos: cent(391.67) }, // 2350*5/30 = 391,666… → 391,67
      { dias: 20, centavos: cent(1566.67) }, // 2350*20/30 = 1566,666… → 1566,67
      { dias: 29, centavos: cent(2271.67) }, // 2350*29/30 = 2271,666… → 2271,67
    ]
    const resultados = esperados.map((e) =>
      calcularSalarioProporcional({ salario: 2350, dias: e.dias, divisor: 30 }),
    )
    const ok = resultados.every((r, i) => r.ok && r.valorCentavos === esperados[i].centavos)
    push(
      'D1-E dias 5/20/29 com divisor 30 (2350 → 391,67 / 1.566,67 / 2.271,67)',
      ok ? 'todos corretos (half-up em centavos)' : 'algum divergiu',
      ok,
    )
  }

  // D1-F — centavos: 2.333,33 × 10/30 (exato 777,7766…) → 777,78.
  {
    const r = calcularSalarioProporcional({ salario: 2333.33, dias: 10, divisor: 30 })
    push(
      'D1-F centavos: 2.333,33 × 10/30 → 777,78',
      r.ok ? 'calculado ' + r.valorCentavos / 100 : 'recusado (não deveria!)',
      r.ok && r.valorCentavos === cent(777.78) && !r.integral,
    )
  }

  // D1-G — centavos: 2.333,33 × 5/30 (exato 388,888…) → 388,89 (sobe).
  {
    const r = calcularSalarioProporcional({ salario: 2333.33, dias: 5, divisor: 30 })
    push(
      'D1-G centavos: 2.333,33 × 5/30 → 388,89',
      r.ok ? 'calculado ' + r.valorCentavos / 100 : 'recusado (não deveria!)',
      r.ok && r.valorCentavos === cent(388.89),
    )
  }

  // D1-H — vigência correta no histórico: aumento no meio da competência vale
  // o salário de início mais recente (regra de salarioVigenteNaCompetencia).
  {
    const salarios = [vig(2000, '2026-01-01', '2026-06-15'), vig(2350, '2026-06-16', '')]
    const resolvida = salarioVigenteNaCompetencia(salarios, 'f1', 6, 2026)
    const r = calcularProporcionalDaCompetencia({
      salarios,
      funcionarioId: 'f1',
      mes: 6,
      ano: 2026,
      dias: 15,
      divisor: 30,
    })
    const okResolvida = !!resolvida && resolvida.valor === 2350
    push(
      'D1-H competência jun/2026 com aumento em 16/06 usa o salário novo (2.350,00)',
      (okResolvida ? 'vigência nova selecionada; ' : 'VIGÊNCIA ERRADA; ') +
        'proporcional 15 dias: ' +
        (r.ok ? r.valorCentavos / 100 : 'null'),
      okResolvida && r.ok && r.valorCentavos === cent(1175),
    )
  }

  // D1-I — dias inválidos → erro (nunca valor errado).
  {
    const invalidos = [0, -1, -15, 32, 100, 15.5, NaN]
    const resultados = invalidos.map((d) =>
      calcularSalarioProporcional({ salario: 2350, dias: d, divisor: 30 }),
    )
    const ok = resultados.every((r) => !r.ok && r.valorCentavos === null && r.erro !== null)
    push(
      'D1-I dias inválidos (0, negativos, 32, 100, 15.5, NaN) → erro/null',
      ok ? 'todos recusados' : 'ALGUM ACEITO (não deveria!)',
      ok,
    )
  }

  // D1-J — salário ausente/negativo/zero/NaN → erro.
  {
    const casos = [NaN, -1, 0, undefined] as (number | undefined)[]
    const resultados = casos.map((s) =>
      calcularSalarioProporcional({ salario: s as number, dias: 15, divisor: 30 }),
    )
    const ok = resultados.every((r) => !r.ok && r.valorCentavos === null && r.erro !== null)
    push(
      'D1-J salário ausente (undefined), negativo, zero e NaN → erro/null',
      ok ? 'todos recusados' : 'ALGUM ACEITO (não deveria!)',
      ok,
    )
  }

  // D1-K — preservação: o cálculo não muta o objeto de salário recebido.
  {
    const salario: SalarioVigencia = vig(2350, '2026-01-01')
    const snapshot = JSON.stringify(salario)
    const r1 = calcularSalarioProporcional({ salario: salario.valor, dias: 15, divisor: 30 })
    const r2 = calcularSalarioProporcional({ salario: salario.valor, dias: 15, divisor: 30 })
    const preservado =
      JSON.stringify(salario) === snapshot &&
      r1.ok &&
      r2.ok &&
      r1.valorCentavos === r2.valorCentavos &&
      r1.valorCentavos === cent(1175)
    push(
      'D1-K objeto do salário preservado (sem mutação entre chamadas)',
      preservado ? 'valor intacto após 2 cálculos' : 'MUTADO (não deveria!)',
      preservado,
    )
  }

  // D1-L — precisão: caso que expõe float cru (0,30 × 15/30) fica exato.
  {
    const r = calcularSalarioProporcional({ salario: 0.3, dias: 15, divisor: 30 })
    push(
      'D1-L precisão: 0,30 × 15/30 → 0,15 (sem ruído de float)',
      r.ok ? 'calculado ' + r.valorCentavos : 'recusado (não deveria!)',
      r.ok && r.valorCentavos === 15,
    )
  }

  // D1-M — competência sem vigência cobrindo → erro explícito (nada presumido).
  {
    const salarios = [vig(2000, '2026-01-01', '2026-05-31')]
    const r = calcularProporcionalDaCompetencia({
      salarios,
      funcionarioId: 'f1',
      mes: 6,
      ano: 2026,
      dias: 15,
      divisor: 30,
    })
    const recusado = !r.ok && r.valorCentavos === null && r.erro !== null
    push(
      'D1-M competência sem vigência cobrindo (jun/2026) → erro explícito',
      recusado ? 'erro devolvido: ' + (r.erro || '') : 'ACEITO (não deveria!)',
      recusado,
    )
  }

  // D1-N — resolverVigenciaDaCompetencia encontra a vigência aberta.
  {
    const salarios = [vig(2000, '2026-01-01', '')]
    const r = resolverVigenciaDaCompetencia(salarios, 'f1', 11, 2026)
    push(
      'D1-N resolverVigenciaDaCompetencia encontra vigência aberta de nov/2026',
      r !== undefined && r.valor === 2000 ? 'vigência resolvida' : 'NÃO RESOLVIDA (não deveria!)',
      r !== undefined && r.valor === 2000,
    )
  }

  return cenarios
}
