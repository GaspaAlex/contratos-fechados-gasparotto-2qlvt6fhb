/**
 * CENÁRIOS — BUILD B2a.2A: COMPOSIÇÃO DA PRIMEIRA PARCELA DO 13º (integração)
 * ========================================================================
 * Função PURA executada de verdade no prebuild (scripts/run-cenarios.mjs,
 * suíte CONTRACHEQUES_B2A2A). Nada toca o banco: admissão, ano, data de
 * referência (now parametrizado → reproduzível), vigências de salário,
 * contracheques com grades, mês de pagamento e critério dos avos entram por
 * PARÂMETRO.
 *
 * A composição reutiliza SEM duplicar fórmulas:
 *   - classificarCompetencias (B2a.1) — classificação + extração da grade;
 *   - salarioVigenteNaCompetencia (ccContracheque) — salário de referência na
 *     competência de corte (mês ANTERIOR ao pagamento; NUNCA dezembro);
 *   - calcularPrimeiraParcela13o (B1a) — TODA a matemática (avos, médias,
 *     rubricas; reais na entrada, centavos na saída).
 *
 * Fixtures AUTORITATIVAS (referência; a composição é genérica — nenhum
 * nome/id influencia):
 *   KAIQUE  (adm. 15/06/2026, salário 2.350): jun 120/0 · jul 300/28,83 ·
 *           ago 150/14,42 · set registro SEM lançamentos (vazia) OU com ZERO
 *           real · out 400/0 · nov 550/167,39
 *   BEATRIZ (adm. 26/08/2026, salário 2.350): ago 45/4,32 · set 360/36 ·
 *           out 880/169,23 · nov 1.100/334,78 (ago integra as médias mas não
 *           gera avo: dia 26 → 6 dias de vínculo < 15)
 *   NAYARA  (adm. 25/09/2026, salário 1.900): set vencimento fixo SEM
 *           comissão/DSR · out 260/50 · nov 1.100/334,78 (set integra as
 *           médias mas não gera avo: dia 25 → 6 dias de vínculo)
 *
 * Cobertura:
 *   B2A2A-A  Kaique set VAZIO → 759,30 PROVISÓRIO (set insuficiente, pendência;
 *            dez exigível ausente também pende)
 *   B2A2A-B  Kaique set com ZERO REAL → 744,52; NÃO definitivo (dez/2026
 *            exigível na ref. 01/12 e ainda sem registro)
 *   B2A2A-C  Kaique avos ADQUIRIDOS (set zero real) → 6/12 = 638,16
 *   B2A2A-D  Beatriz 4/12 projetados → 474,70
 *   B2A2A-E  Beatriz 3/12 adquiridos → 356,02
 *   B2A2A-F  Nayara 3/12 projetados → 256,88
 *   B2A2A-G  Nayara 2/12 adquiridos → 171,24
 *   B2A2A-H  mês de pagamento OUTUBRO: corte das médias acompanha (set/2026) e
 *            salário de referência sai da vigência aplicável a set/2026
 *   B2A2A-I  seleção do salário pela vigência aplicável (reajuste em julho)
 *   B2A2A-J  ausência de salário de referência → pendência exigível, erro,
 *            total null (nunca um valor errado)
 *   B2A2A-K  competências futuras (ref. out/2026, pagamento out/2026): nunca
 *            remuneração zero confirmada; pendência futura; avos adquiridos =
 *            min(mês do pagamento, mês da referência) = out → 5 avos (jun
 *            parcial com 16 dias de vínculo computa como avo)
 *   B2A2A-L  propagação de pendências: exigível (set ausente sem registro) vs
 *            futura; zero real não gera pendência; pendenciaExigivel corretos
 *   B2A2A-M  colaborador admitido em ano posterior (2027): funcionamento
 *            genérico (nenhum ano fixado no código)
 *   B2A2A-N  recusas de validação: critério de avos inválido, mês de pagamento
 *            fora de fev–nov (jan, dez, 13), funcionárioId vazio
 *   B2A2A-O  mês de pagamento default (omissor) = novembro
 */
import type { ResultadoCenario } from './comissoes.cenarios'
import { comporPrimeiraParcela13o } from './ccDecimoTerceiroComposicao'
import type { ContrachequeEntrada, LancamentoEntrada } from './ccDecimoTerceiroIntegracao'
import type { SalarioVigencia } from './ccContracheque'

/** Alias curto usado pelos cenários. */
const compor = comporPrimeiraParcela13o

const cent = (reais: number) => Math.round(reais * 100)

/** Lançamento da grade (cc_lancamentos) — só o que a extração usa. */
const lanc = (
  natureza: string,
  valor: number,
  naturezaTipo = 'vencimento',
  origem: string | null = null,
): LancamentoEntrada => ({ natureza, natureza_tipo: naturezaTipo, valor, origem })

/** Contracheque de fixture (cc_contracheques + grade). */
const cc = (mes: number, lancamentos: LancamentoEntrada[]): ContrachequeEntrada => ({
  competencia_mes: mes,
  competencia_ano: 2026,
  status: 'rascunho',
  lancamentos,
})

/** Contracheque para outro ano de fixture (B2A2A-M, ano 2027). */
const ccAno = (
  mes: number,
  lancamentos: LancamentoEntrada[],
  ano: number,
): ContrachequeEntrada => ({
  ...cc(mes, lancamentos),
  competencia_ano: ano,
})

export function runCenariosDecimoTerceiroComposicao(): ResultadoCenario[] {
  const out: ResultadoCenario[] = []
  const push = (cenario: string, detalhe: string, ok: boolean) => out.push({ cenario, detalhe, ok })

  // ---- KAIQUE — admissão 15/06/2026, salário 2.350 ------------------------
  // Médias corte out/2026 (jun parcial incluído): set vazio → insuficiente.
  const kaiqueCCs = (set: LancamentoEntrada[] | null): ContrachequeEntrada[] => [
    cc(6, [lanc('Comissão', 120)]),
    cc(7, [lanc('Comissão', 300), lanc('DSR sobre comissões', 28.83)]),
    cc(8, [lanc('Comissão', 150), lanc('DSR sobre comissões', 14.42)]),
    cc(9, set === null ? [] : set), // null → registro EXISTE, zero lançamentos
    cc(10, [lanc('Comissão', 400)]),
    // Nov preenchido: fora do corte das médias (out) — entra na classificação.
    cc(11, [lanc('Comissão', 550), lanc('DSR sobre comissões', 167.39)]),
  ]
  const kaiqueSalarios = (): SalarioVigencia[] => [
    {
      id: 'sal-kaique',
      funcionario: 'fix-kaique',
      valor: 2350,
      vigencia_inicio: '2026-06-01',
      vigencia_fim: '',
    },
  ]
  const kaiqueEntrada = (set: LancamentoEntrada[] | null) => ({
    admissaoYmd: '2026-06-15',
    ano: 2026,
    dataReferenciaYmd: '2026-12-01' as string | null,
    salarios: kaiqueSalarios(),
    funcionarioId: 'fix-kaique',
    contracheques: kaiqueCCs(set),
    mesPagamento: 11,
    criterioAvos: 'projetados' as const,
  })

  // ---- B2A2A-A — Kaique set VAZIO → 759,30 PROVISÓRIO ----------------------
  {
    const r = compor(kaiqueEntrada(null))
    const c = r.composicao
    push(
      'B2A2A-A Kaique set VAZIO → 759,30 PROVISÓRIO (set insuficiente: pendência, sem avo, fora do divisor)',
      `ok=${r.ok} total=${c?.totalPrimeiraParcelaCentavos ?? null} avos=${c?.memoria?.avosUtilizados} ` +
        `divisorComissao=${c?.memoria?.medias.comissao.divisor} pendenciaExigivel=${c?.pendenciaExigivel} ` +
        `naoDefinitivo=${c?.naoDefinitivo}`,
      r.ok &&
        !!c &&
        c.totalPrimeiraParcelaCentavos === cent(759.3) &&
        c.memoria?.avosUtilizados === 7 &&
        c.memoria.medias.comissao.divisor === 4 &&
        c.pendenciaExigivel === true &&
        c.naoDefinitivo === true &&
        c.erroCalculo === null &&
        c.salarioReferencia === 2350 &&
        c.competenciaSalarioReferencia === '2026-10' &&
        c.pendencias.some((p) => p.competencia === '2026-09' && p.exigivel && !p.futura) &&
        c.classificacao.competencias.find((x) => x.mes === 9)?.classificacao === 'vazia',
    )
  }

  // ---- B2A2A-B — Kaique set com ZERO REAL → 744,52 (não definitivo) --------
  {
    // O zero real NÃO pende por si. Mas com ref. 01/12/2026 o dez/2026 é
    // exigível e ainda não tem registro → pendência exigível de competência
    // DISTINTA → ok, porém naoDefinitivo=true.
    const r = compor(kaiqueEntrada([lanc('Comissão', 0)]))
    const c = r.composicao
    push(
      'B2A2A-B Kaique set com ZERO REAL (lançamento Comissão 0) → 744,52 (7/12 avos; não definitivo: dez exigível ainda sem registro)',
      `ok=${r.ok} total=${c?.totalPrimeiraParcelaCentavos ?? null} avos=${c?.memoria?.avosUtilizados} ` +
        `divisorComissao=${c?.memoria?.medias.comissao.divisor} pendenciaExigivel=${c?.pendenciaExigivel} ` +
        `naoDefinitivo=${c?.naoDefinitivo}`,
      r.ok &&
        !!c &&
        c.totalPrimeiraParcelaCentavos === cent(744.52) &&
        c.memoria?.avosUtilizados === 7 &&
        c.memoria.medias.comissao.divisor === 5 &&
        c.pendenciaExigivel === true &&
        c.naoDefinitivo === true &&
        c.erroCalculo === null &&
        c.pendencias.some((p) => p.competencia === '2026-12' && p.exigivel && !p.futura),
    )
  }

  // ---- B2A2A-C — Kaique avos ADQUIRIDOS com set zero real → 638,16 ---------
  {
    // Idem B quanto à pendência de dez/2026 (exigível ausente).
    const r = compor({ ...kaiqueEntrada([lanc('Comissão', 0)]), criterioAvos: 'adquiridos' })
    const c = r.composicao
    push(
      'B2A2A-C Kaique avos ADQUIRIDOS (ref. nov/2026, set zero real) → 6/12 = 638,16',
      `ok=${r.ok} total=${c?.totalPrimeiraParcelaCentavos ?? null} avos=${c?.memoria?.avosUtilizados} ` +
        `competenciaAvos=${JSON.stringify(c?.competenciaAvos)}`,
      r.ok &&
        !!c &&
        c.totalPrimeiraParcelaCentavos === cent(638.16) &&
        c.memoria?.avosUtilizados === 6 &&
        c.competenciaAvos.competencia === '2026-11' &&
        c.pendenciaExigivel === true &&
        c.naoDefinitivo === true,
    )
  }

  // ---- B2A2A-D/E — Beatriz: 4/12 → 474,70 | 3/12 → 356,02 ------------------
  {
    const entrada = {
      ano: 2026,
      admissaoYmd: '2026-08-26',
      dataReferenciaYmd: '2026-12-01' as string | null,
      salarios: [
        {
          id: 'sal-beatriz',
          funcionario: 'fix-beatriz',
          valor: 2350,
          vigencia_inicio: '2026-08-01',
          vigencia_fim: '',
        },
      ] as SalarioVigencia[],
      funcionarioId: 'fix-beatriz',
      contracheques: [
        cc(8, [lanc('Comissão', 45), lanc('DSR sobre comissões', 4.32)]),
        cc(9, [lanc('Comissão', 360), lanc('DSR sobre comissões', 36)]),
        cc(10, [lanc('Comissão', 880), lanc('DSR sobre comissões', 169.23)]),
        cc(11, [lanc('Comissão', 1100), lanc('DSR sobre comissões', 334.78)]),
      ],
      mesPagamento: 11,
    }
    const rProj = compor({ ...entrada, criterioAvos: 'projetados' })
    const rAdq = compor({ ...entrada, criterioAvos: 'adquiridos' })
    const cProj = rProj.composicao
    const cAdq = rAdq.composicao
    // Com ref. 01/12/2026, dez/2026 é exigível e não tem registro → pendência
    // exigível (ok=true, porém naoDefinitivo=true) nos dois critérios.
    push(
      'B2A2A-D Beatriz 4/12 projetados → 474,70 (ago na média, sem avo: dia 26 → 6 dias de vínculo)',
      `ok=${rProj.ok} total=${cProj?.totalPrimeiraParcelaCentavos ?? null} avos=${cProj?.memoria?.avosUtilizados}`,
      rProj.ok &&
        !!cProj &&
        cProj.totalPrimeiraParcelaCentavos === cent(474.7) &&
        cProj.memoria?.avosUtilizados === 4 &&
        cProj.pendenciaExigivel === true &&
        cProj.naoDefinitivo === true &&
        cProj.pendencias.some((p) => p.competencia === '2026-12' && p.exigivel && !p.futura),
    )
    push(
      'B2A2A-E Beatriz 3/12 adquiridos (ref. nov/2026) → 356,02',
      `ok=${rAdq.ok} total=${cAdq?.totalPrimeiraParcelaCentavos ?? null} avos=${cAdq?.memoria?.avosUtilizados}`,
      rAdq.ok &&
        !!cAdq &&
        cAdq.totalPrimeiraParcelaCentavos === cent(356.02) &&
        cAdq.memoria?.avosUtilizados === 3 &&
        cAdq.competenciaAvos.competencia === '2026-11' &&
        cAdq.pendenciaExigivel === true &&
        cAdq.naoDefinitivo === true,
    )
  }

  // ---- B2A2A-F/G — Nayara: 3/12 → 256,88 | 2/12 → 171,24 -------------------
  {
    const entrada = {
      ano: 2026,
      admissaoYmd: '2026-09-25',
      dataReferenciaYmd: '2026-12-01' as string | null,
      salarios: [
        {
          id: 'sal-nayara',
          funcionario: 'fix-nayara',
          valor: 1900,
          vigencia_inicio: '2026-09-25',
          vigencia_fim: '',
        },
      ] as SalarioVigencia[],
      funcionarioId: 'fix-nayara',
      contracheques: [
        // Set com vencimento fixo (sem comissão/DSR): caracteriza contracheque
        // preenchido; o reconhecimento de "variável" da B2a.1 não o conta →
        // preenchida_sem_variaveis (zero real, sem avo: dia 25 → 6 dias).
        cc(9, [lanc('Salário Contratual', 1900)]),
        cc(10, [lanc('Comissão', 260), lanc('DSR sobre comissões', 50)]),
        cc(11, [lanc('Comissão', 1100), lanc('DSR sobre comissões', 334.78)]),
      ],
      mesPagamento: 11,
    }
    const rProj = compor({ ...entrada, criterioAvos: 'projetados' })
    const rAdq = compor({ ...entrada, criterioAvos: 'adquiridos' })
    const cProj = rProj.composicao
    const cAdq = rAdq.composicao
    // Com ref. 01/12/2026, dez/2026 é exigível e não tem registro → pendência
    // exigível (ok=true, porém naoDefinitivo=true) nos dois critérios.
    push(
      'B2A2A-F Nayara 3/12 projetados → 256,88 (set preenchida sem comissão/DSR; dia 25 → sem avo)',
      `ok=${rProj.ok} total=${cProj?.totalPrimeiraParcelaCentavos ?? null} avos=${cProj?.memoria?.avosUtilizados} ` +
        `pendExigivel=${cProj?.pendenciaExigivel}`,
      rProj.ok &&
        !!cProj &&
        cProj.totalPrimeiraParcelaCentavos === cent(256.88) &&
        cProj.memoria?.avosUtilizados === 3 &&
        cProj.pendenciaExigivel === true &&
        cProj.naoDefinitivo === true &&
        cProj.pendencias.some((p) => p.competencia === '2026-12' && p.exigivel && !p.futura),
    )
    push(
      'B2A2A-G Nayara 2/12 adquiridos (ref. nov/2026) → 171,24',
      `ok=${rAdq.ok} total=${cAdq?.totalPrimeiraParcelaCentavos ?? null} avos=${cAdq?.memoria?.avosUtilizados}`,
      rAdq.ok &&
        !!cAdq &&
        cAdq.totalPrimeiraParcelaCentavos === cent(171.24) &&
        cAdq.memoria?.avosUtilizados === 2 &&
        cAdq.competenciaAvos.competencia === '2026-11' &&
        cAdq.pendenciaExigivel === true &&
        cAdq.naoDefinitivo === true,
    )
  }

  // ---- B2A2A-H — mês de pagamento OUTUBRO: corte acompanha -----------------
  {
    // Pagamento em OUT/2026 → corte = SET/2026 (vazio) e salário ref. de set.
    const r = compor({ ...kaiqueEntrada(null), mesPagamento: 10 })
    const c = r.composicao
    push(
      'B2A2A-H pagamento OUT/2026 → corte das médias e salário ref. = SET/2026 (mês anterior)',
      `ok=${r.ok} corte=${JSON.stringify(c?.corteMedias)} salarioRef=${c?.salarioReferencia} ` +
        `competenciaRef=${c?.competenciaSalarioReferencia} avos=${c?.memoria?.avosUtilizados}`,
      r.ok &&
        !!c &&
        c.mesPagamento === 10 &&
        c.corteMedias.mes === 9 &&
        c.corteMedias.ano === 2026 &&
        c.competenciaSalarioReferencia === '2026-09' &&
        c.salarioReferencia === 2350 &&
        c.memoria !== null,
    )
  }

  // ---- B2A2A-I — salário conforme a vigência aplicável (reajuste) ----------
  {
    const r = compor({
      ...kaiqueEntrada([lanc('Comissão', 0)]),
      salarios: [
        {
          id: 'sal-kaique-1',
          funcionario: 'fix-kaique',
          valor: 2000,
          vigencia_inicio: '2026-01-01',
          vigencia_fim: '',
        },
        {
          id: 'sal-kaique-2',
          funcionario: 'fix-kaique',
          valor: 2350,
          vigencia_inicio: '2026-07-01',
          vigencia_fim: '',
        },
      ] as SalarioVigencia[],
    })
    const c = r.composicao
    push(
      'B2A2A-I reajuste no ano: salário de referência = vigência do corte out/2026 (2.350,00, não a inicial 2.000,00)',
      `ok=${r.ok} salarioRef=${c?.salarioReferencia} corte=${c?.competenciaSalarioReferencia}`,
      r.ok &&
        !!c &&
        c.salarioReferencia === 2350 &&
        c.competenciaSalarioReferencia === '2026-10' &&
        c.memoria !== null &&
        c.memoria.rubricas.fixaCentavos === cent(685.42),
    )
  }

  // ---- B2A2A-J — salário de referência ausente ------------------------------
  {
    const r = compor({ ...kaiqueEntrada([lanc('Comissão', 0)]), salarios: [] })
    const c = r.composicao
    push(
      'B2A2A-J ausência de salário de referência → pendência EXIGÍVEL, erroCalculo e total null',
      `ok=${r.ok} salarioRef=${c?.salarioReferencia} erro=${c?.erroCalculo ?? '—'} ` +
        `pendExigivel=${c?.pendenciaExigivel} total=${c?.totalPrimeiraParcelaCentavos}`,
      r.ok &&
        !!c &&
        c.salarioReferencia === null &&
        c.erroCalculo !== null &&
        c.pendenciaExigivel === true &&
        c.naoDefinitivo === true &&
        c.totalPrimeiraParcelaCentavos === null &&
        c.memoria === null,
    )
  }

  // ---- B2A2A-K — competências futuras: nunca remuneração zero --------------
  {
    // Referência OUT/2026 (now parametrizado): nov/2026 e dez/2026 são futuras
    // e NÃO entram como zero (médias corte set/2026 pelo pagamento em out).
    // Avos adquiridos: limite = min(mês do pagamento, mês da referência
    // disponível) = min(10, 10) = out/2026 → janela jun–out/2026; a fração
    // parcial de junho (adm. 15/06 → 16 dias ≥ 15) COMPUTA como avo, logo
    // 5 avos (jun, jul, ago, set, out). Corte das médias = set (pagamento
    // out); set vazia → insuficiente, fora do divisor (3: jun, jul, ago).
    // Total: fixa ARRED(2.350 × 5 ÷ 24) = 489,58; comissão (120+300+150=570,
    // ÷3=190 ×5÷24) = 39,58; DSR (43,25 ÷3 ×5÷24) = 3,00 → 532,16.
    // A classificação mostra nov com os valores da grade VISÍVEIS (550/167,39),
    // porém como competência futura NÃO utilizada no cálculo.
    const r = compor({
      ...kaiqueEntrada(null),
      mesPagamento: 10,
      dataReferenciaYmd: '2026-10-15',
      criterioAvos: 'adquiridos',
    })
    const c = r.composicao
    const nov = c.classificacao.competencias.find((x) => x.mes === 11)
    const dez = c.classificacao.competencias.find((x) => x.mes === 12)
    const novUtilizada = c.competenciasUtilizadas.find((x) => x.mes === 11)
    push(
      'B2A2A-K competências futuras (nov/dez com ref. out/2026): nunca zero confirmado, pendência futura, avos adquiridos = min(pagamento, referência) = 5 (jun parcial computa)',
      `ok=${r.ok} nov=${nov?.classificacao} dez=${dez?.classificacao} ` +
        `avos=${c.memoria?.avosUtilizados} futuras=${c.pendencias.filter((p) => p.futura).length}`,
      r.ok &&
        !!c &&
        nov?.classificacao === 'futura' &&
        dez?.classificacao === 'futura' &&
        // Valores da grade de novembro VISÍVEIS na classificação (futura):
        nov.comissao === 550 &&
        nov.dsr === 167.39 &&
        // ...mas a competência futura NÃO é utilizada no cálculo:
        novUtilizada?.classificacao === 'futura' &&
        novUtilizada.usadaNoCalculo === false &&
        novUtilizada.fonte === 'nao_utilizada' &&
        c.pendencias.some((p) => p.competencia === '2026-11' && p.futura && !p.exigivel) &&
        c.memoria !== null &&
        c.memoria.avosUtilizados === 5 &&
        c.memoria.medias.comissao.divisor === 3 &&
        c.totalPrimeiraParcelaCentavos === cent(532.16),
    )
  }

  // ---- B2A2A-L — propagação de pendências: exigível vs futura --------------
  {
    // set vazio (exigível) + nov/dez futuras (ref. out/2026) + out preenchido.
    const r = compor({
      ...kaiqueEntrada(null),
      mesPagamento: 10,
      dataReferenciaYmd: '2026-10-15',
    })
    const c = r.composicao
    const exigiveis = c.pendencias.filter((p) => p.exigivel).map((p) => p.competencia)
    const futuras = c.pendencias.filter((p) => p.futura).map((p) => p.competencia)
    push(
      'B2A2A-L propagação: set vazia exigível, nov/dez futuras, zero real NÃO gera pendência',
      `ok=${r.ok} exigiveis=${JSON.stringify(exigiveis)} futuras=${JSON.stringify(futuras)} ` +
        `pendenciaExigivel=${c.pendenciaExigivel} naoDefinitivo=${c.naoDefinitivo}`,
      r.ok &&
        !!c &&
        exigiveis.includes('2026-09') &&
        !exigiveis.some((k) => k === '2026-11' || k === '2026-12') &&
        futuras.includes('2026-11') &&
        futuras.includes('2026-12') &&
        c.pendenciaExigivel === true &&
        c.naoDefinitivo === true &&
        // zero real (B2A2A-B) não gerou pendência alguma de competência:
        c.classificacao.competencias.find((x) => x.mes === 9)?.classificacao === 'vazia',
    )
  }

  // ---- B2A2A-M — admitido em ano posterior (genérico) ----------------------
  {
    // Mesma estrutura de Kaique deslocada para 2027: set vazia → provisório.
    const r = compor({
      ano: 2027,
      admissaoYmd: '2027-06-15',
      dataReferenciaYmd: '2027-12-01',
      salarios: [
        {
          id: 'sal-outro',
          funcionario: 'fix-outro',
          valor: 2350,
          vigencia_inicio: '2027-06-01',
          vigencia_fim: '',
        },
      ] as SalarioVigencia[],
      funcionarioId: 'fix-outro',
      contracheques: [
        ccAno(6, [lanc('Comissão', 120)], 2027),
        ccAno(7, [lanc('Comissão', 300), lanc('DSR sobre comissões', 28.83)], 2027),
        ccAno(8, [lanc('Comissão', 150), lanc('DSR sobre comissões', 14.42)], 2027),
        ccAno(9, [], 2027), // vazia → exigível
        ccAno(10, [lanc('Comissão', 400)], 2027),
      ],
      mesPagamento: 11,
      criterioAvos: 'projetados',
    })
    const c = r.composicao
    push(
      'B2A2A-M admissão/ano 2027 (funcionamento genérico): set vazia → 759,30 provisório, mesma aritmética',
      `ok=${r.ok} total=${c?.totalPrimeiraParcelaCentavos ?? null} avos=${c?.memoria?.avosUtilizados} ` +
        `pendExigivel=${c?.pendenciaExigivel}`,
      r.ok &&
        !!c &&
        c.totalPrimeiraParcelaCentavos === cent(759.3) &&
        c.memoria?.avosUtilizados === 7 &&
        c.pendenciaExigivel === true &&
        c.naoDefinitivo === true &&
        c.classificacao.ano === 2027 &&
        c.competenciaSalarioReferencia === '2027-10',
    )
  }

  // ---- B2A2A-N — recusas de validação ---------------------------------------
  {
    const r1 = compor({ ...kaiqueEntrada(null), criterioAvos: 'x' as 'projetados' })
    const r2 = compor({ ...kaiqueEntrada(null), mesPagamento: 1 })
    const r3 = compor({ ...kaiqueEntrada(null), mesPagamento: 12 })
    const r4 = compor({ ...kaiqueEntrada(null), mesPagamento: 13 })
    const r5 = compor({ ...kaiqueEntrada(null), funcionarioId: ' ' })
    push(
      'B2A2A-N recusas: critério inválido, pagamento jan/dez/13, funcionárioId vazio (nunca valor errado)',
      `r1=${r1.erro ?? '—'} r2=${r2.erro ?? '—'} r3=${r3.erro ?? '—'} r4=${r4.erro ?? '—'} r5=${r5.erro ?? '—'}`,
      !r1.ok && !r2.ok && !r3.ok && !r4.ok && !r5.ok,
    )
  }

  // ---- B2A2A-O — default do mês de pagamento = novembro ---------------------
  {
    const comDefault = compor({ ...kaiqueEntrada(null), mesPagamento: null })
    const semCampo = compor({ ...kaiqueEntrada(null), mesPagamento: undefined })
    push(
      'B2A2A-O mês de pagamento default (null/omissor) = novembro (mesmo resultado do explícito)',
      `null total=${comDefault.composicao?.totalPrimeiraParcelaCentavos} corte=${JSON.stringify(comDefault.composicao?.corteMedias)} ` +
        `undefined total=${semCampo.composicao?.totalPrimeiraParcelaCentavos}`,
      comDefault.ok &&
        semCampo.ok &&
        !!comDefault.composicao &&
        !!semCampo.composicao &&
        comDefault.composicao.mesPagamento === 11 &&
        semCampo.composicao.mesPagamento === 11 &&
        comDefault.composicao.totalPrimeiraParcelaCentavos ===
          semCampo.composicao.totalPrimeiraParcelaCentavos &&
        comDefault.composicao.totalPrimeiraParcelaCentavos === cent(759.3),
    )
  }

  return out
}
