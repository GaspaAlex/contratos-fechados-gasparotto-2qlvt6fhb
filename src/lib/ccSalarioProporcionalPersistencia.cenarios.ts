/**
 * CENÁRIOS — CONTRACHEQUES D2b2: PERSISTÊNCIA DO SALÁRIO PROPORCIONAL
 * ========================================================================
 * Função PURA executada de verdade no prebuild (scripts/run-cenarios.mjs).
 * Nada toca o banco — a regra de leitura/salvamento do snapshot salarial é
 * exercitada em memória, no MESMO formato que o serviço
 * (src/services/ccContracheques.ts) grava/consome:
 *
 *   SP-A  registro ANTIGO (campos ausentes) lê como modalidade 'integral'
 *   SP-B  registro com campos vazios também lê como integral
 *   SP-C  registro proporcional preserva dias, divisor e valor aplicado
 *   SP-D  leitura NUNCA recalcula: valor/dias gravados voltam como estão
 *   SP-E  salvamento integral: grava modalidade e LIMPA resíduos do proporcional
 *   SP-F  salvamento proporcional válido: payload completo, valor em salario_base
 *   SP-G  salvamento proporcional recusa dias fora de 1..31
 *   SP-H  salvamento proporcional recusa divisor ≠ 30
 *   SP-I  salvamento proporcional recusa valor aplicado ausente/zero
 *   SP-J  valor do motor preservado em salario_base, sem recálculo/duplicação
 *   SP-K  ida e volta salvar→ler preserva modalidade/dias/divisor/valor
 */
import type { ResultadoCenario } from '@/lib/comissoes.cenarios'
import {
  normalizarSalarioSnapshot,
  prepararSnapshotSalario,
  type CamposSalarioSnapshot,
} from '@/lib/ccSalarioProporcionalPersistencia'
import { calcularSalarioProporcional } from '@/lib/ccSalarioProporcional'

export function runCenariosPersistenciaProporcional(): ResultadoCenario[] {
  const cenarios: ResultadoCenario[] = []
  const push = (cenario: string, detalhe: string, ok: boolean) =>
    cenarios.push({ cenario, detalhe, ok })

  // SP-A — registro ANTIGO (sem os campos da 0119) lê como integral.
  {
    const antigo = {
      salario_base: 2350.5,
    } as CamposSalarioSnapshot // simula registro pré-0119 (campos ausentes)
    const s = normalizarSalarioSnapshot(antigo)
    push(
      'SP-A registro antigo sem campos novos lê como integral',
      `modalidade=${s.modalidade}; valor aplicado=${s.valorAplicadoCentavos} centavos; dias=${s.diasRemunerados}`,
      s.modalidade === 'integral' &&
        s.diasRemunerados === null &&
        s.divisor === null &&
        s.valorAplicadoCentavos === 235050,
    )
  }

  // SP-B — registro com campos vazios/nulos também lê como integral.
  {
    const s = normalizarSalarioSnapshot({
      sal_modalidade: null,
      sal_dias_remunerados: null,
      sal_divisor: null,
      salario_base: 1800,
    })
    push(
      'SP-B campos vazios/nulos leem como integral',
      `modalidade=${s.modalidade}; dias=${s.diasRemunerados}`,
      s.modalidade === 'integral' && s.diasRemunerados === null && s.divisor === null,
    )
  }

  // SP-C — registro proporcional preserva dias, divisor e valor aplicado.
  {
    const s = normalizarSalarioSnapshot({
      sal_modalidade: 'proporcional',
      sal_dias_remunerados: 15,
      sal_divisor: 30,
      salario_base: 587.5, // 1175,00 ÷ 30 × 15 — valor validado no C4-D2b1
    })
    push(
      'SP-C proporcional salvo preserva dias/divisor/valor aplicado',
      `dias=${s.diasRemunerados}; divisor=${s.divisor}; valor=${s.valorAplicadoCentavos} centavos`,
      s.modalidade === 'proporcional' &&
        s.diasRemunerados === 15 &&
        s.divisor === 30 &&
        s.valorAplicadoCentavos === 58750,
    )
  }

  // SP-D — leitura nunca recalcula: dias fora de faixa volta null, valor intacto.
  {
    const s = normalizarSalarioSnapshot({
      sal_modalidade: 'proporcional',
      sal_dias_remunerados: 99, // impossível pelo motor — nunca gravado pela UI
      sal_divisor: 30,
      salario_base: 587.5,
    })
    push(
      'SP-D leitura não recalcula nem corrige: dias inválidos → null, valor gravado preservado',
      `dias=${s.diasRemunerados}; valor=${s.valorAplicadoCentavos} centavos (intacto)`,
      s.diasRemunerados === null && s.valorAplicadoCentavos === 58750,
    )
  }

  // SP-E — salvamento integral: limpa resíduos do proporcional.
  {
    const r = prepararSnapshotSalario({ modalidade: 'integral', valorAplicadoCentavos: 235050 })
    push(
      'SP-E salvamento integral grava modalidade e limpa resíduos (dias/divisor)',
      `payload=${JSON.stringify(r.payload)}`,
      r.ok &&
        r.payload.sal_modalidade === 'integral' &&
        r.payload.sal_dias_remunerados === null &&
        r.payload.sal_divisor === null &&
        r.payload.salario_base === 2350.5,
    )
  }

  // SP-F — salvamento proporcional válido: payload completo.
  {
    const r = prepararSnapshotSalario({
      modalidade: 'proporcional',
      diasRemunerados: 15,
      divisor: 30,
      valorAplicadoCentavos: 58750,
    })
    push(
      'SP-F salvamento proporcional válido gera payload completo',
      `payload=${JSON.stringify(r.payload)}`,
      r.ok &&
        r.payload.sal_modalidade === 'proporcional' &&
        r.payload.sal_dias_remunerados === 15 &&
        r.payload.sal_divisor === 30 &&
        r.payload.salario_base === 587.5,
    )
  }

  // SP-G — salvamento proporcional recusa dias fora de 1..31.
  {
    const r0 = prepararSnapshotSalario({
      modalidade: 'proporcional',
      diasRemunerados: 0,
      divisor: 30,
      valorAplicadoCentavos: 58750,
    })
    const r32 = prepararSnapshotSalario({
      modalidade: 'proporcional',
      diasRemunerados: 32,
      divisor: 30,
      valorAplicadoCentavos: 58750,
    })
    push(
      'SP-G salvamento proporcional recusa dias 0 e 32',
      `dias=0 → ${r0.erro?.slice(0, 40)}…; dias=32 → ${r32.erro?.slice(0, 40)}…`,
      !r0.ok && !r32.ok && r0.erro !== null && r32.erro !== null,
    )
  }

  // SP-H — salvamento proporcional recusa divisor ≠ 30.
  {
    const r = prepararSnapshotSalario({
      modalidade: 'proporcional',
      diasRemunerados: 15,
      divisor: 31,
      valorAplicadoCentavos: 58750,
    })
    push(
      'SP-H salvamento proporcional recusa divisor ≠ 30',
      r.erro ?? 'ACEITO (não deveria!)',
      !r.ok && r.erro !== null,
    )
  }

  // SP-I — salvamento proporcional recusa valor aplicado ausente/zero.
  {
    const rNulo = prepararSnapshotSalario({
      modalidade: 'proporcional',
      diasRemunerados: 15,
      divisor: 30,
      valorAplicadoCentavos: null,
    })
    const rZero = prepararSnapshotSalario({
      modalidade: 'proporcional',
      diasRemunerados: 15,
      divisor: 30,
      valorAplicadoCentavos: 0,
    })
    push(
      'SP-I salvamento proporcional recusa valor aplicado ausente/zero',
      `null → ${rNulo.erro?.slice(0, 40)}…; zero → ${rZero.erro?.slice(0, 40)}…`,
      !rNulo.ok && !rZero.ok,
    )
  }

  // SP-J — valor aplicado NÃO é recalculado no salvamento: o que chega do
  // motor é o que sai em salario_base (preserva o cálculo; sem duplicidade).
  {
    const motor = calcularSalarioProporcional({
      salario: 1175,
      dias: 15,
      divisor: 30,
    })
    if (!motor.ok) {
      push('SP-J motor não calculou — cenário malformado', 'erro no motor', false)
    } else {
      const r = prepararSnapshotSalario({
        modalidade: 'proporcional',
        diasRemunerados: 15,
        divisor: 30,
        valorAplicadoCentavos: motor.valorCentavos,
      })
      push(
        'SP-J valor do motor preservado em salario_base sem recálculo/duplicação',
        `motor=${motor.valorCentavos} centavos → salario_base=${r.payload.salario_base} reais`,
        r.ok && r.payload.salario_base === motor.valorCentavos / 100,
      )
    }
  }

  // SP-K — ida e volta: salvar proporcional → normalizar leitura → MESMOS dados.
  {
    const motor = calcularSalarioProporcional({ salario: 2350.5, dias: 20, divisor: 30 })
    if (!motor.ok) {
      push('SP-K motor não calculou — cenário malformado', 'erro no motor', false)
    } else {
      const r = prepararSnapshotSalario({
        modalidade: 'proporcional',
        diasRemunerados: 20,
        divisor: 30,
        valorAplicadoCentavos: motor.valorCentavos,
      })
      const s = normalizarSalarioSnapshot(r.ok ? (r.payload as CamposSalarioSnapshot) : null)
      push(
        'SP-K ida e volta (salvar→ler) preserva modalidade/dias/divisor/valor',
        `motor=${motor.valorCentavos}; lido=${s.valorAplicadoCentavos}; dias=${s.diasRemunerados}`,
        s.modalidade === 'proporcional' &&
          s.diasRemunerados === 20 &&
          s.divisor === 30 &&
          s.valorAplicadoCentavos === motor.valorCentavos,
      )
    }
  }

  return cenarios
}
