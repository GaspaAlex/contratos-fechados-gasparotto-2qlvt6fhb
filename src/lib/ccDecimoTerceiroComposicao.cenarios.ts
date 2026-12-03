/* eslint-disable @typescript-eslint/no-unused-vars */
/**
 * CENÁRIOS — BUILD B2a.2B.1: COMPOSIÇÃO DA SEGUNDA PARCELA DO 13º (integração)
 * ========================================================================
 * Suíte NOVA e ADITIVA (run-cenarios.mjs: CONTRACHEQUES_B2A2B1). Função PURA
 * `comporSegundaParcela13o` executada de verdade no prebuild; nada toca o
 * banco. Reutiliza SEM duplicar fórmulas: classificarCompetencias (B2a.1),
 * salarioVigenteNaCompetencia (ccContracheque) e calcularSegundaParcela13o
 * (B1b — fixa ÷12; reflexo das variáveis ÷11, divisor FIXO por lei).
 *
 * Fixtures AUTORITATIVAS (as mesmas da B2a.2A; a composição é genérica):
 *   KAIQUE  (adm. 15/06/2026, salário 2.350): jun 120/0 · jul 300/28,83 ·
 *           ago 150/14,42 · set 0 real OU VAZIO · out 400/0 · nov 550/167,39
 *   BEATRIZ (adm. 26/08/2026, salário 2.350): ago 45/4,32 · set 360/36 ·
 *           out 880/169,23 · nov 1.100/334,78 (ago integra variáveis, sem avo)
 *   NAYARA  (adm. 25/09/2026, salário 1.900): set vencimento fixo SEM
 *           comissão/DSR (zero real, sem avo) · out 260/50 · nov 1.100/334,78
 *
 * Cobertura (9 resultados obrigatórios + adicionais):
 *   B2A2B1-A Kaique dez ausente, set ZERO REAL → bruto 1.528,16 COMPLETO
 *   B2A2B1-B Kaique dez ausente, set VAZIO  → MESMO bruto 1.528,16, PROVISÓRIO
 *            com pendência IMPEDITIVA de setembro
 *   B2A2B1-C Beatriz (dez ausente) → avos 4, fixa 783,33, reflexo com. 216,82,
 *            reflexo DSR 49,48, bruto 1.049,63
 *   B2A2B1-D Nayara (dez ausente) → avos 3, fixa 475,00, reflexo com. 123,64,
 *            reflexo DSR 34,98, bruto 633,62
 *   B2A2B1-E salário de dezembro DIFERENTE do de novembro (vigência de dez)
 *   B2A2B1-F ausência de salário contratual aplicável a DEZEMBRO → pendência
 *            exigível, não definitivo, bruto null (padrão ok/erroCalculo)
 *   B2A2B1-G ausência do contracheque de DEZEMBRO com jan–nov preenchidos →
 *            COMPLETO (dez não impede a 2ª parcela regular)
 *   B2A2B1-H novembro FUTURO em relação à referência temporal → dados ainda
 *            indisponíveis, NÃO atrasado, NÃO completo
 *   B2A2B1-I novembro exigível com contracheque AUSENTE → pendência IMPEDITIVA
 *   B2A2B1-J variáveis presentes em DEZEMBRO → NÃO integram o bruto (corte nov)
 *   B2A2B1-K recusas de validação (entrada ausente, admissão inválida, ano
 *            posterior à admissão) — ok:false, nunca valor errado
 *
 * Valores esperados conferidos à mão (ARRED estilo Excel, half-up):
 *   Kaique: fixa ARRED(2350×7÷12)=1.370,83; com. ARRED(1520÷11)=138,18;
 *           DSR ARRED(210,64÷11)=19,15 → bruto 1.528,16 (avos: jun parcial 16
 *           dias ≥15 computa; jul–dez → 7 de jun a dez).
 *   Beatriz: fixa ARRED(2350×4÷12)=783,33; com. ARRED(2385÷11)=216,82;
 *           DSR ARRED(544,33÷11)=49,48 → bruto 1.049,63.
 *   Nayara: fixa ARRED(1900×3÷12)=475,00; com. ARRED(1360÷11)=123,64;
 *           DSR ARRED(384,78÷11)=34,98 → bruto 633,62.
 */
import type { ResultadoCenario } from './comissoes.cenarios'
import { comporSegundaParcela13o } from './ccDecimoTerceiroComposicao'
import type { ContrachequeEntrada, LancamentoEntrada } from './ccDecimoTerceiroIntegracao'
import type { SalarioVigencia } from './ccContracheque'

const cent = (reais: number) => Math.round(reais * 100)

/** Lançamento da grade (cc_lancamentos) — só o que a extração usa. */
const lanc = (natureza: string, valor: number, naturezaTipo = 'vencimento'): LancamentoEntrada => ({
  natureza,
  natureza_tipo: naturezaTipo,
  valor,
  origem: null,
})

/** Contracheque de fixture (cc_contracheques + grade). */
const cc = (mes: number, lancamentos: LancamentoEntrada[]): ContrachequeEntrada => ({
  competencia_mes: mes,
  competencia_ano: 2026,
  status: 'rascunho',
  lancamentos,
})

const vig = (
  id: string,
  funcionario: string,
  valor: number,
  vigencia_inicio: string,
): SalarioVigencia => ({ id, funcionario, valor, vigencia_inicio, vigencia_fim: '' })

/* ------------------------------------------------------------------ KAIQUE */
const kaiqueCCs = (set: LancamentoEntrada[] | null, comDez: LancamentoEntrada[] | null = null) => {
  const lista = [
    cc(6, [lanc('Comissão', 120)]),
    cc(7, [lanc('Comissão', 300), lanc('DSR sobre comissões', 28.83)]),
    cc(8, [lanc('Comissão', 150), lanc('DSR sobre comissões', 14.42)]),
    cc(9, set === null ? [] : set), // null → registro EXISTE, zero lançamentos
    cc(10, [lanc('Comissão', 400)]),
    cc(11, [lanc('Comissão', 550), lanc('DSR sobre comissões', 167.39)]),
  ]
  if (comDez !== null) lista.push(cc(12, comDez))
  return lista
}
const kaiqueSalarios = (dezValor = 2350) =>
  dezValor === 2350
    ? [vig('sal-kaique', 'fix-kaique', 2350, '2026-06-01')]
    : [
        vig('sal-kaique-1', 'fix-kaique', 2350, '2026-06-01'),
        vig('sal-kaique-2', 'fix-kaique', dezValor, '2026-12-01'),
      ]
const kaiqueEntrada = (
  set: LancamentoEntrada[] | null,
  comDez: LancamentoEntrada[] | null = null,
) => ({
  admissaoYmd: '2026-06-15',
  ano: 2026,
  dataReferenciaYmd: '2026-12-01' as string | null,
  salarios: kaiqueSalarios(),
  funcionarioId: 'fix-kaique',
  contracheques: kaiqueCCs(set, comDez),
})

/* ----------------------------------------------------------------- BEATRIZ */
const beatrizEntrada = {
  admissaoYmd: '2026-08-26',
  ano: 2026,
  dataReferenciaYmd: '2026-12-01' as string | null,
  salarios: [vig('sal-beatriz', 'fix-beatriz', 2350, '2026-08-01')],
  funcionarioId: 'fix-beatriz',
  contracheques: [
    cc(8, [lanc('Comissão', 45), lanc('DSR sobre comissões', 4.32)]),
    cc(9, [lanc('Comissão', 360), lanc('DSR sobre comissões', 36)]),
    cc(10, [lanc('Comissão', 880), lanc('DSR sobre comissões', 169.23)]),
    cc(11, [lanc('Comissão', 1100), lanc('DSR sobre comissões', 334.78)]),
  ],
}

/* ------------------------------------------------------------------ NAYARA */
const nayaraEntrada = {
  admissaoYmd: '2026-09-25',
  ano: 2026,
  dataReferenciaYmd: '2026-12-01' as string | null,
  salarios: [vig('sal-nayara', 'fix-nayara', 1900, '2026-09-25')],
  funcionarioId: 'fix-nayara',
  contracheques: [
    // Set preenchido com lançamento remuneratório SEM comissão/DSR → zero real.
    cc(9, [lanc('Salário Contratual', 1900)]),
    cc(10, [lanc('Comissão', 260), lanc('DSR sobre comissões', 50)]),
    cc(11, [lanc('Comissão', 1100), lanc('DSR sobre comissões', 334.78)]),
  ],
}

/* ------------------------------------------------- asserts de valores fixos */
const kaiqueEsperado = {
  avos: 7,
  fixa: cent(1370.83),
  comissao: cent(138.18),
  dsr: cent(19.15),
  bruto: cent(1528.16),
}
const beatrizEsperado = {
  avos: 4,
  fixa: cent(783.33),
  comissao: cent(216.82),
  dsr: cent(49.48),
  bruto: cent(1049.63),
}
const nayaraEsperado = {
  avos: 3,
  fixa: cent(475.0),
  comissao: cent(123.64),
  dsr: cent(34.98),
  bruto: cent(633.62),
}

export function runCenariosDecimoTerceiroComposicaoSegunda(): ResultadoCenario[] {
  const out: ResultadoCenario[] = []
  const push = (cenario: string, detalhe: string, ok: boolean) => out.push({ cenario, detalhe, ok })

  // ---- B2A2B1-A — Kaique set zero real + dez ausente → COMPLETO 1.528,16 --
  {
    const r = comporSegundaParcela13o(kaiqueEntrada([lanc('Comissão', 0)]))
    const c = r.ok ? r.composicao : null
    const m = c?.memoria ?? null
    push(
      'B2A2B1-A Kaique (set zero real, dez ausente) → avos 7, fixa 1.370,83, reflexo com. 138,18, DSR 19,15, bruto 1.528,16, matematicamente COMPLETO',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} avos=${c?.avos} fixa=${m?.rubricas.fixaCentavos} ` +
        `com=${m?.rubricas.comissaoCentavos} dsr=${m?.rubricas.dsrCentavos} bruto=${m?.decimoTerceiroBrutoCentavos} ` +
        `conclusao=${c?.conclusaoRemuneratoria}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        c.avos === kaiqueEsperado.avos &&
        c.salarioDezembro === 2350 &&
        c.memoria !== null &&
        c.memoria.rubricas.fixaCentavos === kaiqueEsperado.fixa &&
        c.memoria.rubricas.comissaoCentavos === kaiqueEsperado.comissao &&
        c.memoria.rubricas.dsrCentavos === kaiqueEsperado.dsr &&
        c.memoria.decimoTerceiroBrutoCentavos === kaiqueEsperado.bruto &&
        c.memoria.divisores.fixa === 12 &&
        c.memoria.divisores.reflexoVariaveis === 11 &&
        c.memoria.definitivo === true &&
        c.pendenciasImpeditivas.length === 0 &&
        c.conclusaoRemuneratoria === 'completo',
    )
  }

  // ---- B2A2B1-B — Kaique set VAZIO + dez ausente → MESMO bruto, PROVISÓRIO
  {
    const r = comporSegundaParcela13o(kaiqueEntrada(null))
    const c = r.ok ? r.composicao : null
    const m = c?.memoria ?? null
    push(
      'B2A2B1-B Kaique (set VAZIO, dez ausente) → MESMO bruto 1.528,16, PROVISÓRIO com pendência IMPEDITIVA de setembro',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} bruto=${m?.decimoTerceiroBrutoCentavos} ` +
        `conclusao=${c?.conclusaoRemuneratoria} impeditivas=${JSON.stringify(c?.pendenciasImpeditivas.map((p) => p.competencia))}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        c.memoria !== null &&
        c.memoria.decimoTerceiroBrutoCentavos === kaiqueEsperado.bruto &&
        c.memoria.definitivo === false &&
        c.pendenciasImpeditivas.some((p) => p.competencia === '2026-09') &&
        c.pendenciasInformativas.every((p) => p.competencia !== '2026-09') &&
        c.conclusaoRemuneratoria === 'provisorio',
    )
  }

  // ---- B2A2B1-C — Beatriz → 1.049,63 --------------------------------------
  {
    const r = comporSegundaParcela13o(beatrizEntrada)
    const c = r.ok ? r.composicao : null
    const m = c?.memoria ?? null
    const ago = c?.competenciasUtilizadas.find((x) => x.mes === 8)
    push(
      'B2A2B1-C Beatriz (dez ausente) → avos 4 (ago integra variáveis SEM avo), fixa 783,33, reflexo com. 216,82, DSR 49,48, bruto 1.049,63, COMPLETO',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} avos=${c?.avos} fixa=${m?.rubricas.fixaCentavos} ` +
        `com=${m?.rubricas.comissaoCentavos} dsr=${m?.rubricas.dsrCentavos} bruto=${m?.decimoTerceiroBrutoCentavos} ` +
        `conclusao=${c?.conclusaoRemuneratoria}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        c.avos === beatrizEsperado.avos &&
        c.salarioDezembro === 2350 &&
        c.memoria !== null &&
        c.memoria.rubricas.fixaCentavos === beatrizEsperado.fixa &&
        c.memoria.rubricas.comissaoCentavos === beatrizEsperado.comissao &&
        c.memoria.rubricas.dsrCentavos === beatrizEsperado.dsr &&
        c.memoria.decimoTerceiroBrutoCentavos === beatrizEsperado.bruto &&
        // ago integra as VARIÁVEIS (zero real da admissão parcial) sem gerar avo:
        ago?.usadaNoCalculo === true &&
        c.memoria.totais.comissaoCentavos === cent(45 + 360 + 880 + 1100) &&
        c.memoria.totais.dsrCentavos === cent(4.32 + 36 + 169.23 + 334.78) &&
        c.pendenciasImpeditivas.length === 0 &&
        c.conclusaoRemuneratoria === 'completo',
    )
  }

  // ---- B2A2B1-D — Nayara → 633,62 ------------------------------------------
  {
    const r = comporSegundaParcela13o(nayaraEntrada)
    const c = r.ok ? r.composicao : null
    const m = c?.memoria ?? null
    const set = c?.competenciasUtilizadas.find((x) => x.mes === 9)
    push(
      'B2A2B1-D Nayara (dez ausente) → avos 3 (set preenchido zero real, SEM avo), fixa 475,00, reflexo com. 123,64, DSR 34,98, bruto 633,62, COMPLETO',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} avos=${c?.avos} fixa=${m?.rubricas.fixaCentavos} ` +
        `com=${m?.rubricas.comissaoCentavos} dsr=${m?.rubricas.dsrCentavos} bruto=${m?.decimoTerceiroBrutoCentavos} ` +
        `conclusao=${c?.conclusaoRemuneratoria}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        c.avos === nayaraEsperado.avos &&
        c.salarioDezembro === 1900 &&
        c.memoria !== null &&
        c.memoria.rubricas.fixaCentavos === nayaraEsperado.fixa &&
        c.memoria.rubricas.comissaoCentavos === nayaraEsperado.comissao &&
        c.memoria.rubricas.dsrCentavos === nayaraEsperado.dsr &&
        c.memoria.decimoTerceiroBrutoCentavos === nayaraEsperado.bruto &&
        // set preenchido (zero real) integra as VARIÁVEIS, sem avo:
        set?.usadaNoCalculo === true &&
        set?.fonte === 'zero_real' &&
        c.pendenciasImpeditivas.length === 0 &&
        c.conclusaoRemuneratoria === 'completo',
    )
  }

  // ---- B2A2B1-E — salário de dezembro DIFERENTE do de novembro -------------
  {
    // Reajuste em dez/2026 (2.600,00): a fixa da 2ª parcela usa 2.600, NÃO o
    // salário de referência da 1ª (nov/2026 = 2.350) e NÃO o do contracheque.
    const r = comporSegundaParcela13o(kaiqueEntrada([lanc('Comissão', 0)], []))
    const c = r.ok ? r.composicao : null
    const comReajuste = comporSegundaParcela13o({
      ...kaiqueEntrada([lanc('Comissão', 0)], []),
      salarios: kaiqueSalarios(2600),
    })
    const cReaj = comReajuste.ok ? comReajuste.composicao : null
    push(
      'B2A2B1-E salário de DEZEMBRO diferente do de novembro: fixa usa a vigência de dez (2.600,00 → 1.516,67), não a de nov',
      `ok=${comReajuste.ok} erro=${cReaj?.erroCalculo ?? '—'} salarioDez=${cReaj?.salarioDezembro} ` +
        `fixa=${cReaj?.memoria?.rubricas.fixaCentavos} (base sem reajuste: ${c?.memoria?.rubricas.fixaCentavos})`,
      comReajuste.ok &&
        !!cReaj &&
        cReaj.salarioDezembro === 2600 &&
        cReaj.memoria !== null &&
        cReaj.memoria.rubricas.fixaCentavos === cent(1516.67) &&
        cReaj.memoria.decimoTerceiroBrutoCentavos ===
          cReaj.memoria.rubricas.fixaCentavos + cent(138.18) + cent(19.15) &&
        !!c &&
        c.salarioDezembro === 2350,
    )
  }

  // ---- B2A2B1-F — ausência de salário contratual aplicável a DEZEMBRO ------
  {
    const r = comporSegundaParcela13o({ ...kaiqueEntrada([lanc('Comissão', 0)]), salarios: [] })
    const c = r.ok ? r.composicao : null
    push(
      'B2A2B1-F ausência de salário contratual aplicável a DEZEMBRO → pendência exigível, não definitivo, bruto null (padrão ok/erroCalculo, nunca valor errado)',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} pendExigivel=${c?.pendenciaExigivel} ` +
        `naoDefinitivo=${c?.naoDefinitivo} bruto=${c?.memoria?.decimoTerceiroBrutoCentavos} conclusao=${c?.conclusaoRemuneratoria}`,
      r.ok &&
        !!c &&
        c.salarioDezembro === null &&
        c.erroCalculo !== null &&
        c.pendenciaExigivel === true &&
        c.naoDefinitivo === true &&
        c.memoria === null &&
        c.pendenciasImpeditivas.some((p) => p.competencia === '2026-12') &&
        c.conclusaoRemuneratoria === 'erro_que_impossibilita',
    )
  }

  // ---- B2A2B1-G — dez AUSENTE com jan–nov preenchidos → COMPLETO ----------
  {
    // Kaique sem o registro de setembro (só jun/out/nov preenchidos, set zero
    // real) e dez sem registro: a ausência de dez NÃO impede a 2ª parcela.
    const r = comporSegundaParcela13o({
      admissaoYmd: '2026-06-15',
      ano: 2026,
      dataReferenciaYmd: '2026-12-01',
      salarios: [vig('sal-kaique-g', 'fix-kaique', 2350, '2026-06-01')],
      funcionarioId: 'fix-kaique',
      contracheques: [
        cc(6, [lanc('Comissão', 120)]),
        cc(7, [lanc('Comissão', 300), lanc('DSR sobre comissões', 28.83)]),
        cc(8, [lanc('Comissão', 150), lanc('DSR sobre comissões', 14.42)]),
        cc(9, [lanc('Comissão', 0)]),
        cc(10, [lanc('Comissão', 400)]),
        cc(11, [lanc('Comissão', 550), lanc('DSR sobre comissões', 167.39)]),
        // dez: SEM registro (ausente) — não impede.
      ],
    })
    const c = r.ok ? r.composicao : null
    const dezClass = c?.classificacao.competencias.find((x) => x.mes === 12)
    const dezPend = c?.pendenciasInformativas.find((p) => p.competencia === '2026-12')
    push(
      'B2A2B1-G ausência do contracheque de DEZEMBRO com jan–nov preenchidos → COMPLETO (dez não impede a 2ª parcela regular; pendência apenas informativa)',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} dezClass=${dezClass?.classificacao} ` +
        `dezInfo=${dezPend ? 'sim' : 'não'} bruto=${c?.memoria?.decimoTerceiroBrutoCentavos} conclusao=${c?.conclusaoRemuneratoria}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        dezClass?.classificacao === 'ausente' &&
        dezPend !== undefined &&
        dezPend.impeditiva === false &&
        c.memoria !== null &&
        c.memoria.decimoTerceiroBrutoCentavos === kaiqueEsperado.bruto &&
        c.pendenciasImpeditivas.length === 0 &&
        c.conclusaoRemuneratoria === 'completo',
    )
  }

  // ---- B2A2B1-H — novembro FUTURO em relação à referência temporal ---------
  {
    // Ref. 15/10/2026: nov e dez são FUTURAS (ainda indisponíveis) — NÃO são
    // atrasadas (exigíveis), NÃO completam o cálculo; bruto sai sem elas.
    const r = comporSegundaParcela13o({
      ...kaiqueEntrada([lanc('Comissão', 0)]),
      dataReferenciaYmd: '2026-10-15',
    })
    const c = r.ok ? r.composicao : null
    const nov = c?.classificacao.competencias.find((x) => x.mes === 11)
    const dez = c?.classificacao.competencias.find((x) => x.mes === 12)
    const novInfo = c?.pendenciasInformativas.find((p) => p.competencia === '2026-11')
    push(
      'B2A2B1-H novembro FUTURO (ref. 15/10/2026) → ainda indisponível: NÃO atrasado, NÃO completo, bruto provisório sem nov/dez',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} nov=${nov?.classificacao} dez=${dez?.classificacao} ` +
        `impeditivas=${JSON.stringify(c?.pendenciasImpeditivas.map((p) => p.competencia))} ` +
        `conclusao=${c?.conclusaoRemuneratoria} bruto=${c?.memoria?.decimoTerceiroBrutoCentavos}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        nov?.classificacao === 'futura' &&
        dez?.classificacao === 'futura' &&
        // FUTURA não é pendência exigível (não atrasada):
        c.pendenciasImpeditivas.every((p) => p.futura) &&
        c.pendenciasImpeditivas.length === 0 &&
        novInfo !== undefined &&
        novInfo.futura === true &&
        novInfo.exigivel === false &&
        c.memoria !== null &&
        // Variáveis só até out/2026; avos ainda projetados (dez futuro)…
        c.memoria.totais.comissaoCentavos === cent(120 + 300 + 150 + 400) &&
        c.conclusaoRemuneratoria === 'provisorio' &&
        c.naoDefinitivo === true,
    )
  }

  // ---- B2A2B1-I — novembro exigível com contracheque AUSENTE --------------
  {
    // Ref. 01/12/2026: nov/2026 exigível e SEM registro → impeditiva.
    const r = comporSegundaParcela13o({
      admissaoYmd: '2026-06-15',
      ano: 2026,
      dataReferenciaYmd: '2026-12-01',
      salarios: [vig('sal-kaique-i', 'fix-kaique', 2350, '2026-06-01')],
      funcionarioId: 'fix-kaique',
      contracheques: [
        cc(6, [lanc('Comissão', 120)]),
        cc(7, [lanc('Comissão', 300), lanc('DSR sobre comissões', 28.83)]),
        cc(8, [lanc('Comissão', 150), lanc('DSR sobre comissões', 14.42)]),
        cc(9, [lanc('Comissão', 0)]),
        cc(10, [lanc('Comissão', 400)]),
        // nov: SEM registro — exigível ausente → IMPEDITIVA.
      ],
    })
    const c = r.ok ? r.composicao : null
    const nov = c?.classificacao.competencias.find((x) => x.mes === 11)
    const novPend = c?.pendenciasImpeditivas.find((p) => p.competencia === '2026-11')
    push(
      'B2A2B1-I novembro EXIGÍVEL com contracheque AUSENTE → pendência IMPEDITIVA, cálculo PROVISÓRIO (não completo)',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} novClass=${nov?.classificacao} ` +
        `novPend=${novPend ? `exigivel=${novPend.exigivel} futura=${novPend.futura}` : 'ausente'} ` +
        `conclusao=${c?.conclusaoRemuneratoria} bruto=${c?.memoria?.decimoTerceiroBrutoCentavos}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        nov?.classificacao === 'ausente' &&
        novPend !== undefined &&
        novPend.exigivel === true &&
        novPend.futura === false &&
        novPend.impeditiva === true &&
        c.memoria !== null &&
        c.memoria.definitivo === false &&
        c.conclusaoRemuneratoria === 'provisorio' &&
        c.naoDefinitivo === true,
    )
  }

  // ---- B2A2B1-J — variáveis em DEZEMBRO NÃO integram o bruto ---------------
  {
    const r = comporSegundaParcela13o(
      kaiqueEntrada(
        [lanc('Comissão', 0)],
        [lanc('Comissão', 999.99), lanc('DSR sobre comissões', 250)],
      ),
    )
    const c = r.ok ? r.composicao : null
    const m = c?.memoria ?? null
    const dez = c?.competenciasUtilizadas.find((x) => x.mes === 12)
    // Dez está FORA da janela do motor (corte nov): não aparece na memória.
    const dezNaJanelaMotor = m?.competencias.some((x) => x.competencia === '2026-12') ?? false
    push(
      'B2A2B1-J variáveis presentes em DEZEMBRO → NÃO integram o bruto da 2ª parcela (corte nov; mesmos 1.528,16 do cenário A)',
      `ok=${r.ok} erro=${c?.erroCalculo ?? '—'} bruto=${m?.decimoTerceiroBrutoCentavos} ` +
        `dezUtilizada=${dez?.usadaNoCalculo} dezNaJanelaMotor=${dezNaJanelaMotor} conclusao=${c?.conclusaoRemuneratoria}`,
      r.ok &&
        !!c &&
        c.erroCalculo === null &&
        c.memoria !== null &&
        c.memoria.decimoTerceiroBrutoCentavos === kaiqueEsperado.bruto &&
        c.memoria.totais.comissaoCentavos === cent(120 + 300 + 150 + 400 + 550) &&
        c.memoria.totais.dsrCentavos === cent(28.83 + 14.42 + 167.39) &&
        // dez (com 999,99/250) não entra na janela, na soma nem no bruto:
        dez?.usadaNoCalculo === false &&
        dez?.fonte === 'nao_utilizada' &&
        dezNaJanelaMotor === false &&
        c.conclusaoRemuneratoria === 'completo',
    )
  }

  // ---- B2A2B1-K — recusas de validação --------------------------------------
  {
    const r1 = comporSegundaParcela13o(
      null as unknown as Parameters<typeof comporSegundaParcela13o>[0],
    )
    const r2 = comporSegundaParcela13o({
      ...kaiqueEntrada([lanc('Comissão', 0)]),
      admissaoYmd: '15/06/2026',
    })
    const r3 = comporSegundaParcela13o({ ...kaiqueEntrada([lanc('Comissão', 0)]), ano: 2025 })
    push(
      'B2A2B1-K recusas: entrada nula, admissão inválida, ano anterior à admissão (ok:false, nunca valor errado)',
      `r1=${r1.ok ? 'ACEITOU' : r1.erro} r2=${r2.ok ? 'ACEITOU' : r2.erro} r3=${r3.ok ? 'ACEITOU' : r3.erro}`,
      !r1.ok && !r2.ok && !r3.ok,
    )
  }

  return out
}
