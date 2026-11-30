/**
 * CENÁRIOS — CONTRACHEQUES E1: SALÁRIO DE REFERÊNCIA MANUAL (persistência)
 * ========================================================================
 * Função PURA executada de verdade no prebuild (scripts/run-cenarios.mjs).
 * Nada toca o banco — o ciclo de leitura/salvamento do salário de REFERÊNCIA
 * manual (migration 0121) é exercitado em memória, usando:
 *
 *   • o MOTOR REAL (calcularSalarioProporcional) para gerar o valor aplicado —
 *     nenhum valor é fixado à mão onde o motor se aplica;
 *   • as funções da camada de persistência (prepararSnapshotSalario /
 *     normalizarSalarioSnapshot), MESMAS chamadas do serviço
 *     src/services/ccContracheques.ts.
 *
 *   SE-A  registro antigo (sem campo novo) lê sem ajuste manual, como hoje
 *   SE-B  campos vazios/zero também = sem ajuste manual (convenção 0119)
 *   SE-C  salvamento proporcional COM referência manual: payload fiel
 *   SE-D  ida-e-volta proporcional c/ referência (salvar→ler idêntico)
 *   SE-E  Beatriz 08/2026: ref. 1621,00 + 6 dias ÷30 → aplicado 324,20 (motor real)
 *   SE-F  ida-e-volta Beatriz: 1621,00 / 6 dias / 30 / 324,20 recuperados
 *   SE-G  salvamento INTEGRAL com referência manual: dois valores distintos,
 *         salário não duplicado (salario_base = aplicado; ref. no campo próprio)
 *   SE-H  referência manual ativa recusa valor nulo/zero/negativo
 *   SE-I  referência ausente (undefined) não entra no payload — preserva gravado
 *   SE-J  ida-e-volta integral com referência manual preserva os dois valores
 *   SE-K  motor usado com a referência manual como base (fluxo da futura interface)
 */
import type { ResultadoCenario } from '@/lib/comissoes.cenarios'
import {
  normalizarSalarioSnapshot,
  prepararSnapshotSalario,
  type CamposSalarioSnapshot,
} from '@/lib/ccSalarioProporcionalPersistencia'
import { calcularSalarioProporcional } from '@/lib/ccSalarioProporcional'

export function runCenariosSalarioReferenciaManual(): ResultadoCenario[] {
  const cenarios: ResultadoCenario[] = []
  const push = (cenario: string, detalhe: string, ok: boolean) =>
    cenarios.push({ cenario, detalhe, ok })

  // SE-A — registro ANTIGO (pré-0121, campo ausente) = sem ajuste manual.
  {
    const antigo = {
      sal_modalidade: 'integral',
      salario_base: 2350.5,
    } as CamposSalarioSnapshot // simula registro pré-0121 (campo ausente)
    const s = normalizarSalarioSnapshot(antigo)
    push(
      'SE-A registro antigo sem campo novo lê como hoje (integral, sem ajuste manual)',
      `modalidade=${s.modalidade}; ref. manual=${s.referenciaManualCentavos}; aplicado=${s.valorAplicadoCentavos}`,
      s.modalidade === 'integral' &&
        s.referenciaManualCentavos === null &&
        s.diasRemunerados === null &&
        s.valorAplicadoCentavos === 235050,
    )
  }

  // SE-B — campo vazio/zero = sem ajuste manual (mesma convenção dos numéricos).
  {
    const sVazio = normalizarSalarioSnapshot({ sal_referencia_manual: 0 })
    const sNull = normalizarSalarioSnapshot({ sal_referencia_manual: null })
    push(
      'SE-B campo vazio/zero lê como SEM ajuste manual',
      `zero→${sVazio.referenciaManualCentavos}; null→${sNull.referenciaManualCentavos}`,
      sVazio.referenciaManualCentavos === null && sNull.referenciaManualCentavos === null,
    )
  }

  // SE-C — salvamento proporcional com referência manual: payload fiel.
  {
    const r = prepararSnapshotSalario({
      modalidade: 'proporcional',
      diasRemunerados: 6,
      divisor: 30,
      valorAplicadoCentavos: 32420,
      referenciaManualCentavos: 162100,
    })
    push(
      'SE-C salvamento proporcional com referência manual gera payload fiel',
      `payload=${JSON.stringify(r.payload)}`,
      r.ok &&
        r.payload.sal_referencia_manual === 1621 &&
        r.payload.salario_base === 324.2 &&
        r.payload.sal_modalidade === 'proporcional' &&
        r.payload.sal_dias_remunerados === 6 &&
        r.payload.sal_divisor === 30,
    )
  }

  // SE-D — ida-e-volta proporcional com referência manual.
  {
    const r = prepararSnapshotSalario({
      modalidade: 'proporcional',
      diasRemunerados: 9,
      divisor: 30,
      valorAplicadoCentavos: 48630,
      referenciaManualCentavos: 162100,
    })
    const s = normalizarSalarioSnapshot(r.ok ? (r.payload as CamposSalarioSnapshot) : null)
    push(
      'SE-D ida-e-volta proporcional c/ referência preserva os três valores',
      `ref=${s.referenciaManualCentavos}; aplicado=${s.valorAplicadoCentavos}; dias=${s.diasRemunerados}`,
      s.referenciaManualCentavos === 162100 &&
        s.valorAplicadoCentavos === 48630 &&
        s.diasRemunerados === 9 &&
        s.divisor === 30,
    )
  }

  // SE-E — Beatriz 08/2026 com motor REAL: 1621,00 + 6 dias ÷ 30 → 324,20.
  {
    const motor = calcularSalarioProporcional({ salario: 1621, dias: 6, divisor: 30 })
    if (!motor.ok) {
      push('SE-E motor não calculou — cenário malformado', 'erro no motor', false)
    } else {
      const r = prepararSnapshotSalario({
        modalidade: 'proporcional',
        diasRemunerados: 6,
        divisor: 30,
        valorAplicadoCentavos: motor.valorCentavos,
        referenciaManualCentavos: 162100,
      })
      push(
        'SE-E Beatriz 08/2026: ref. 1621,00 + 6 dias ÷30 → aplicado 324,20 gravado em salario_base',
        `motor=${motor.valorCentavos} centavos; payload=${JSON.stringify(r.payload)}`,
        motor.valorCentavos === 32420 &&
          r.ok &&
          r.payload.salario_base === 324.2 &&
          r.payload.sal_referencia_manual === 1621,
      )
    }
  }

  // SE-F — ida-e-volta do cenário Beatriz (salvar→ler idêntico).
  {
    const motor = calcularSalarioProporcional({ salario: 1621, dias: 6, divisor: 30 })
    if (!motor.ok) {
      push('SE-F motor não calculou — cenário malformado', 'erro no motor', false)
    } else {
      const r = prepararSnapshotSalario({
        modalidade: 'proporcional',
        diasRemunerados: 6,
        divisor: 30,
        valorAplicadoCentavos: motor.valorCentavos,
        referenciaManualCentavos: 162100,
      })
      const s = normalizarSalarioSnapshot(r.ok ? (r.payload as CamposSalarioSnapshot) : null)
      push(
        'SE-F Beatriz ida-e-volta: 1621,00 / 6 dias / 30 / 324,20 recuperados idênticos',
        `ref=${s.referenciaManualCentavos}; dias=${s.diasRemunerados}; divisor=${s.divisor}; aplicado=${s.valorAplicadoCentavos}`,
        s.referenciaManualCentavos === 162100 &&
          s.diasRemunerados === 6 &&
          s.divisor === 30 &&
          s.valorAplicadoCentavos === 32420,
      )
    }
  }

  // SE-G — INTEGRAL com referência manual: dois valores, sem duplicar salário.
  {
    const r = prepararSnapshotSalario({
      modalidade: 'integral',
      valorAplicadoCentavos: 235050,
      referenciaManualCentavos: 162100,
    })
    push(
      'SE-G salvamento integral com referência manual: salario_base=aplicado, ref. no campo próprio',
      `payload=${JSON.stringify(r.payload)}`,
      r.ok &&
        r.payload.salario_base === 2350.5 &&
        r.payload.sal_referencia_manual === 1621 &&
        r.payload.sal_modalidade === 'integral' &&
        r.payload.sal_dias_remunerados === null,
    )
  }

  // SE-H — referência manual ativa recusa nulo/zero/negativo.
  {
    const rZero = prepararSnapshotSalario({
      modalidade: 'proporcional',
      diasRemunerados: 6,
      divisor: 30,
      valorAplicadoCentavos: 32420,
      referenciaManualCentavos: 0,
    })
    const rNeg = prepararSnapshotSalario({
      modalidade: 'integral',
      valorAplicadoCentavos: 235050,
      referenciaManualCentavos: -100,
    })
    push(
      'SE-H referência manual ativa recusa zero e negativo (nada é gravado)',
      `zero→${rZero.erro?.slice(0, 40)}…; neg→${rNeg.erro?.slice(0, 40)}…`,
      !rZero.ok && !rNeg.ok && rZero.payload && Object.keys(rZero.payload).length === 0,
    )
  }

  // SE-I — referência ausente (undefined) não entra no payload: preserva gravado.
  {
    const r = prepararSnapshotSalario({
      modalidade: 'proporcional',
      diasRemunerados: 6,
      divisor: 30,
      valorAplicadoCentavos: 32420,
    })
    push(
      'SE-I referência ausente não entra no payload (valor gravado permanece)',
      `payload=${JSON.stringify(r.payload)}`,
      r.ok && !('sal_referencia_manual' in r.payload),
    )
  }

  // SE-J — ida-e-volta integral com referência manual preserva os dois valores.
  {
    const r = prepararSnapshotSalario({
      modalidade: 'integral',
      valorAplicadoCentavos: 235050,
      referenciaManualCentavos: 162100,
    })
    const s = normalizarSalarioSnapshot(r.ok ? (r.payload as CamposSalarioSnapshot) : null)
    push(
      'SE-J ida-e-volta integral c/ referência preserva aplicado e referência',
      `aplicado=${s.valorAplicadoCentavos}; ref=${s.referenciaManualCentavos}; modalidade=${s.modalidade}`,
      s.modalidade === 'integral' &&
        s.valorAplicadoCentavos === 235050 &&
        s.referenciaManualCentavos === 162100,
    )
  }

  // SE-K — fluxo da futura interface: motor recebe a REFERÊNCIA como base.
  {
    const lido = normalizarSalarioSnapshot({
      sal_modalidade: 'proporcional',
      sal_dias_remunerados: 6,
      sal_divisor: 30,
      salario_base: 324.2,
      sal_referencia_manual: 1621,
    })
    const motor = calcularSalarioProporcional({
      salario: (lido.referenciaManualCentavos ?? 0) / 100,
      dias: lido.diasRemunerados ?? 0,
      divisor: lido.divisor,
    })
    push(
      'SE-K motor recalcula a partir da referência manual (base alternativa, mesmo resultado)',
      `motor=${motor.ok ? motor.valorCentavos : motor.erro} centavos`,
      motor.ok && motor.valorCentavos === 32420 && lido.referenciaManualCentavos === 162100,
    )
  }

  return cenarios
}
