/**
 * CENÁRIOS — BUILD B2a.1: CLASSIFICAÇÃO DE COMPETÊNCIAS DO 13º (integração)
 * ========================================================================
 * Função PURA executada de verdade no prebuild (scripts/run-cenarios.mjs,
 * suíte CONTRACHEQUES_B2A1). Nada toca o banco: contracheques (com as grades
 * de lançamentos), salários, admissão e data de referência entram por
 * PARÂMETRO, como a tela/loder consumirá (B2a.2 fará a leitura do banco).
 *
 * Fixtures Kaique/Beatriz/Nayara recriam os dados JÁ CONFERIDOS nos registros
 * (nenhum nome/id influencia a função — genérica por desenho):
 *   KAIQUE  (adm. 15/06/2026, salário 2.350): jun 120/0 · jul 300/28,83 ·
 *           ago 150/14,42 · set registro SEM lançamentos (vazia) ·
 *           out 400/0 · nov 550/167,39 → comissão 1.520,00 · DSR 210,64
 *   BEATRIZ (adm. 10/08/2026): ago 45/4,32 · set 360/36 · out 880/169,23 ·
 *           nov 1.100/334,78 → comissão 2.385,00 · DSR 544,33 (soma exata
 *           das fixtures — o esperado é a soma, provando a extração)
 *   NAYARA  (adm. 25/09/2026): nov 1.100/334,78 → comissão 1.100,00 ·
 *           DSR 334,78 (jan–ago anteriores à admissão; set/out ausentes)
 *
 * Cobertura:
 *   B2A1-A   Kaique: classificação ano inteiro + extração dos totais exatos
 *   B2A1-B   Kaique set: registro sem lançamentos → vazia, sem valor, sem
 *            alerta de snapshot (registro nem tem snapshot ativo)
 *   B2A1-C   Beatriz: extração dos totais (2.385,00/544,33) + jun/jul = anterior_admissao
 *   B2A1-D   Nayara: nov preenchida; jan–ago anterior_admissao; set/out ausentes
 *   B2A1-E   lançamentos de outras naturezas, sem comissão/DSR →
 *            preenchida_sem_variaveis (não soma)
 *   B2A1-F   registro vazio com salário definido (vigência) → vazia (não
 *            preenchida); e sem salário → vazia também
 *   B2A1-G   competência futura (registro com lançamentos e tudo) → futura e
 *            NÃO soma; mesma entrada com referência depois → exigível/ausente
 *   B2A1-H   snapshot comissao_ativa=false → nota "fonte: grade", SEM aviso
 *   B2A1-I   snapshot ativo DIVERGENTE → aviso informativo, grade intacta
 *   B2A1-J   snapshot ativo CONFORME → nenhum aviso
 *   B2A1-K   status rascunho/fechado/pago NÃO interfere na classificação
 *   B2A1-L   variações de caixa/acento na natureza são extraídas
 *   B2A1-M   campo origem NÃO filtra (valores extraídos de qualquer origem)
 *   B2A1-N   data de referência omitida → aceita (default: agora)
 *   B2A1-O   recusas: ano inválido, contracheque com competência inválida
 */
import type { ResultadoCenario } from './comissoes.cenarios'
import {
  classificarCompetencias,
  type ContrachequeEntrada,
  type EntradaClassificacao,
  type LancamentoEntrada,
  type SalarioVigenciaEntrada,
} from './ccDecimoTerceiroIntegracao'

const cent = (reais: number) => Math.round(reais * 100)

/** Lançamento da grade (cc_lancamentos) — só o que a extração usa. */
const lanc = (
  natureza: string,
  valor: number,
  naturezaTipo = 'vencimento',
  origem: string | null = null,
): LancamentoEntrada => ({ natureza, natureza_tipo: naturezaTipo, valor, origem })

/** Contracheque de fixture (cc_contracheques + grade). */
const cc = (
  mes: number,
  lancamentos: LancamentoEntrada[],
  extra: Partial<ContrachequeEntrada> = {},
): ContrachequeEntrada => ({
  competencia_mes: mes,
  competencia_ano: 2026,
  status: 'rascunho',
  lancamentos,
  ...extra,
})

/** Executa a classificação e devolve o resultado ok (falha o cenário se erro). */
function exec(entrada: EntradaClassificacao) {
  const r = classificarCompetencias(entrada)
  if (!r.ok) throw new Error('Cenário recusado inesperadamente: ' + r.erro)
  return r.classificacao
}

const REF_DEZ = '2026-12-15' // tudo do ano exigível (nenhuma competência futura)

/** Fixtures conferidas — contracheques de cada colaborador. */
const kaiqueCCs = (): ContrachequeEntrada[] => [
  cc(6, [lanc('Comissão', 120)], { salario_base: 2350 }),
  cc(7, [lanc('Comissão', 300), lanc('DSR sobre comissões', 28.83)], { salario_base: 2350 }),
  cc(8, [lanc('Comissão', 150), lanc('DSR sobre comissões', 14.42)], { salario_base: 2350 }),
  cc(9, [], { salario_base: 2350 }), // registro EXISTE, ZERO lançamentos
  cc(10, [lanc('Comissão', 400)], { salario_base: 2350 }),
  cc(11, [lanc('Comissão', 550), lanc('DSR sobre comissões', 167.39)], { salario_base: 2350 }),
]
const kaiqueSalarios = (): SalarioVigenciaEntrada[] => [
  { valor: 2350, vigencia_inicio: '2026-06-01' },
]

const beatrizCCs = (): ContrachequeEntrada[] => [
  cc(8, [lanc('Comissão', 45), lanc('DSR sobre comissões', 4.32)]),
  cc(9, [lanc('Comissão', 360), lanc('DSR sobre comissões', 36)]),
  cc(10, [lanc('Comissão', 880), lanc('DSR sobre comissões', 169.23)]),
  cc(11, [lanc('Comissão', 1100), lanc('DSR sobre comissões', 334.78)]),
]

const nayaraCCs = (): ContrachequeEntrada[] => [
  cc(11, [lanc('Comissão', 1100), lanc('DSR sobre comissões', 334.78)]),
]

export function runCenariosDecimoTerceiroIntegracao(): ResultadoCenario[] {
  const out: ResultadoCenario[] = []
  const push = (cenario: string, detalhe: string, ok: boolean) => out.push({ cenario, detalhe, ok })
  const cls = (entrada: EntradaClassificacao) => exec(entrada)
  const porMes = (c: ReturnType<typeof cls>, mes: number) =>
    c.competencias.find((x) => x.mes === mes)!

  // ---- B2A1-A — Kaique: classificação do ano inteiro + totais exatos ------
  {
    const c = cls({
      ano: 2026,
      admissaoYmd: '2026-06-15',
      dataReferenciaYmd: REF_DEZ,
      contracheques: kaiqueCCs(),
      salarios: kaiqueSalarios(),
    })
    const jun = porMes(c, 6)
    const set = porMes(c, 9)
    push(
      'B2A1-A Kaique jun–nov: totais comissão 1.520,00 e DSR 210,64 (só grade)',
      `comissao=${c.totais.comissao} dsr=${c.totais.dsr} jun=${jun.classificacao} ` +
        `set=${set.classificacao} resumo=${JSON.stringify(c.resumo)}`,
      c.totais.comissaoCentavos === cent(1520) &&
        c.totais.dsrCentavos === cent(210.64) &&
        jun.classificacao === 'preenchida_com_variaveis' &&
        porMes(c, 7).classificacao === 'preenchida_com_variaveis' &&
        porMes(c, 8).classificacao === 'preenchida_com_variaveis' &&
        porMes(c, 10).classificacao === 'preenchida_com_variaveis' &&
        porMes(c, 11).classificacao === 'preenchida_com_variaveis' &&
        jun.comissao === 120 &&
        jun.dsr === 0 &&
        porMes(c, 7).dsr === 28.83 &&
        porMes(c, 11).dsr === 167.39 &&
        c.resumo.preenchida_com_variaveis === 5 &&
        c.resumo.vazia === 1 &&
        c.resumo.ausente === 1 && // só dez/2026 (nov preenchido, jan–mai pré-vínculo)
        c.resumo.futura === 0 &&
        c.resumo.anterior_admissao === 5 && // jan–mai/2026 (admissão 15/06)
        c.resumo.preenchida_sem_variaveis === 0,
    )
  }

  // ---- B2A1-B — Kaique set: registro sem lançamentos → vazia --------------
  {
    const c = cls({
      ano: 2026,
      admissaoYmd: '2026-06-15',
      dataReferenciaYmd: REF_DEZ,
      contracheques: kaiqueCCs(),
      salarios: kaiqueSalarios(),
    })
    const set = porMes(c, 9)
    push(
      'B2A1-B Kaique set: registro existente, zero lançamentos → vazia (pendente exigível, sem valor, sem alerta de snapshot)',
      `classificacao=${set.classificacao} comissao=${set.comissao} dsr=${set.dsr} ` +
        `pendenciaExigivel=${set.pendenciaExigivel} avisos=${JSON.stringify(set.avisos)} notas=${set.notas.length}`,
      set.classificacao === 'vazia' &&
        set.comissao === 0 &&
        set.dsr === 0 &&
        set.temRegistro === true &&
        set.pendenciaExigivel === true &&
        set.avisos.length === 0 &&
        c.avisos.length === 0 &&
        set.notas.length > 0,
    )
  }

  // ---- B2A1-C — Beatriz: totais + jun/jul anteriores à admissão -----------
  {
    const c = cls({
      ano: 2026,
      admissaoYmd: '2026-08-10',
      dataReferenciaYmd: REF_DEZ,
      contracheques: beatrizCCs(),
      salarios: [{ valor: 950, vigencia_inicio: '2026-08-01' }],
    })
    push(
      'B2A1-C Beatriz: comissão 2.385,00 e DSR 544,33 (soma exata das fixtures); jun/jul anterior_admissao',
      `comissao=${c.totais.comissao} dsr=${c.totais.dsr} jun=${porMes(c, 6).classificacao} ` +
        `jul=${porMes(c, 7).classificacao} ago=${porMes(c, 8).classificacao}`,
      c.totais.comissaoCentavos === cent(2385) &&
        c.totais.dsrCentavos === cent(544.33) &&
        porMes(c, 6).classificacao === 'anterior_admissao' &&
        porMes(c, 7).classificacao === 'anterior_admissao' &&
        porMes(c, 8).classificacao === 'preenchida_com_variaveis' &&
        porMes(c, 9).classificacao === 'preenchida_com_variaveis' &&
        porMes(c, 10).classificacao === 'preenchida_com_variaveis' &&
        porMes(c, 11).classificacao === 'preenchida_com_variaveis' &&
        porMes(c, 6).pendenciaExigivel === false &&
        c.resumo.anterior_admissao === 7 &&
        c.resumo.ausente === 1 &&
        c.resumo.preenchida_com_variaveis === 4,
    )
  }

  // ---- B2A1-D — Nayara: só nov preenchida ---------------------------------
  {
    const c = cls({
      ano: 2026,
      admissaoYmd: '2026-09-25',
      dataReferenciaYmd: REF_DEZ,
      contracheques: nayaraCCs(),
      salarios: [{ valor: 950, vigencia_inicio: '2026-09-25' }],
    })
    push(
      'B2A1-D Nayara: nov 1.100,00/334,78; jan–ago anterior_admissao; set/out ausentes (exigíveis)',
      `comissao=${c.totais.comissao} dsr=${c.totais.dsr} nov=${porMes(c, 11).classificacao} ` +
        `set=${porMes(c, 9).classificacao}`,
      c.totais.comissaoCentavos === cent(1100) &&
        c.totais.dsrCentavos === cent(334.78) &&
        porMes(c, 9).classificacao === 'ausente' &&
        porMes(c, 9).pendenciaExigivel === true &&
        porMes(c, 10).classificacao === 'ausente' &&
        porMes(c, 11).classificacao === 'preenchida_com_variaveis' &&
        porMes(c, 5).classificacao === 'anterior_admissao' &&
        c.resumo.anterior_admissao === 8 &&
        c.resumo.ausente === 3,
    )
  }

  // ---- B2A1-E — outras naturezas, zero comissão/DSR ------------------------
  {
    const c = cls({
      ano: 2026,
      admissaoYmd: '2026-01-01',
      dataReferenciaYmd: REF_DEZ,
      contracheques: [
        cc(3, [
          lanc('Salário', 2350),
          lanc('Vale transporte', 120, 'desconto'),
          lanc('INSS', 180, 'desconto'),
        ]),
        cc(4, [lanc('Salário', 2350)]),
      ],
    })
    push(
      'B2A1-E lançamentos de outras naturezas sem comissão/DSR → preenchida_sem_variaveis (não soma)',
      `mar=${porMes(c, 3).classificacao} abr=${porMes(c, 4).classificacao} ` +
        `totais=${c.totais.comissao}/${c.totais.dsr}`,
      porMes(c, 3).classificacao === 'preenchida_sem_variaveis' &&
        porMes(c, 4).classificacao === 'preenchida_sem_variaveis' &&
        c.totais.comissaoCentavos === 0 &&
        c.totais.dsrCentavos === 0 &&
        c.resumo.preenchida_sem_variaveis === 2,
    )
  }

  // ---- B2A1-F — vazia mesmo com salário definido --------------------------
  {
    const c = cls({
      ano: 2026,
      admissaoYmd: '2026-01-01',
      dataReferenciaYmd: REF_DEZ,
      contracheques: [
        cc(2, [], { salario_base: 2350 }), // vazio com salário no contracheque
        cc(3, []), // vazio, salário só na vigência
        cc(4, [], { salario_nao_cadastrado: true }), // vazio sem salário
      ],
      salarios: [{ valor: 2350, vigencia_inicio: '2026-03-01' }],
    })
    push(
      'B2A1-F registro sem NENHUM lançamento → vazia, com ou sem salário definido',
      `fev=${porMes(c, 2).classificacao} mar=${porMes(c, 3).classificacao} abr=${porMes(c, 4).classificacao}`,
      porMes(c, 2).classificacao === 'vazia' &&
        porMes(c, 3).classificacao === 'vazia' &&
        porMes(c, 4).classificacao === 'vazia' &&
        c.resumo.vazia === 3 &&
        c.resumo.ausente === 9,
    )
  }

  // ---- B2A1-G — futura não soma; depois da referência vira exigível -------
  {
    const entradaBase = {
      ano: 2026 as const,
      admissaoYmd: '2026-01-01',
      contracheques: [
        cc(11, [lanc('Comissão', 900), lanc('DSR sobre comissões', 100)]),
        cc(12, [lanc('Comissão', 500)]),
      ],
    }
    const antes = cls({ ...entradaBase, dataReferenciaYmd: '2026-10-10' })
    const depois = cls({ ...entradaBase, dataReferenciaYmd: '2026-12-20' })
    push(
      'B2A1-G ref. out/2026: nov e dez futuras (com lançamentos!) e NÃO somam; ref. dez/2026: exigíveis e somam',
      `antes nov=${porMes(antes, 11).classificacao} dez=${porMes(antes, 12).classificacao} ` +
        `total=${antes.totais.comissao} | depois nov=${porMes(depois, 11).classificacao} total=${depois.totais.comissao}`,
      porMes(antes, 11).classificacao === 'futura' &&
        porMes(antes, 12).classificacao === 'futura' &&
        antes.totais.comissaoCentavos === 0 &&
        antes.totais.dsrCentavos === 0 &&
        antes.resumo.futura === 2 &&
        porMes(depois, 11).classificacao === 'preenchida_com_variaveis' &&
        depois.totais.comissaoCentavos === cent(1400) &&
        depois.totais.dsrCentavos === cent(100) &&
        porMes(depois, 12).pendenciaExigivel === false,
    )
  }

  // ---- B2A1-H — snapshot inativo: nota "fonte: grade", sem aviso ----------
  {
    const c = cls({
      ano: 2026,
      admissaoYmd: '2026-01-01',
      dataReferenciaYmd: REF_DEZ,
      contracheques: [
        cc(5, [lanc('Comissão', 200), lanc('DSR sobre comissões', 20)], {
          comissao_ativa: false,
          comissao_total: 0,
          dsr_total: 0,
        }),
      ],
    })
    const mai = porMes(c, 5)
    push(
      'B2A1-H comissao_ativa=false (snapshot zerado) → valores da grade intactos e só nota "fonte: grade", sem aviso',
      `comissao=${mai.comissao} dsr=${mai.dsr} notas=${JSON.stringify(mai.notas)} avisos=${JSON.stringify(mai.avisos)}`,
      mai.comissao === 200 &&
        mai.dsr === 20 &&
        mai.notas.some((n) => n.includes('fonte: grade')) &&
        mai.avisos.length === 0 &&
        c.avisos.length === 0 &&
        c.totais.comissaoCentavos === cent(200),
    )
  }

  // ---- B2A1-I — snapshot ativo divergente: aviso, grade intacta -----------
  {
    const c = cls({
      ano: 2026,
      admissaoYmd: '2026-01-01',
      dataReferenciaYmd: REF_DEZ,
      contracheques: [
        cc(6, [lanc('Comissão', 250), lanc('DSR sobre comissões', 25)], {
          comissao_ativa: true,
          comissao_total: 999,
          dsr_total: 25,
        }),
      ],
    })
    const jun = porMes(c, 6)
    push(
      'B2A1-I snapshot ativo divergente → aviso informativo; comissão/DSR extraídos da grade SEM alteração',
      `comissao=${jun.comissao} dsr=${jun.dsr} avisos=${JSON.stringify(jun.avisos)}`,
      jun.comissao === 250 &&
        jun.dsr === 25 &&
        jun.avisos.length === 1 &&
        jun.avisos[0].includes('comissao_total') &&
        c.totais.comissaoCentavos === cent(250) &&
        c.totais.dsrCentavos === cent(25),
    )
  }

  // ---- B2A1-J — snapshot ativo conforme: nenhum aviso ---------------------
  {
    const c = cls({
      ano: 2026,
      admissaoYmd: '2026-01-01',
      dataReferenciaYmd: REF_DEZ,
      contracheques: [
        cc(7, [lanc('Comissão', 300), lanc('DSR sobre comissões', 28.83)], {
          comissao_ativa: true,
          comissao_total: 300,
          dsr_total: 28.83,
        }),
      ],
    })
    const jul = porMes(c, 7)
    push(
      'B2A1-J snapshot ativo conforme a grade → nenhum aviso, valores da grade',
      `comissao=${jul.comissao} dsr=${jul.dsr} avisos=${JSON.stringify(jul.avisos)}`,
      jul.comissao === 300 && jul.dsr === 28.83 && jul.avisos.length === 0 && c.avisos.length === 0,
    )
  }

  // ---- B2A1-K — status rascunho/fechado/pago não interfere ----------------
  {
    const c = cls({
      ano: 2026,
      admissaoYmd: '2026-01-01',
      dataReferenciaYmd: REF_DEZ,
      contracheques: [
        cc(2, [lanc('Comissão', 100)], { status: 'rascunho' }),
        cc(3, [lanc('Comissão', 100)], { status: 'fechado' }),
        cc(4, [lanc('Comissão', 100)], { status: 'pago' }),
        cc(5, [], { status: 'pago' }),
      ],
    })
    push(
      'B2A1-K status rascunho/fechado/pago NÃO classifica e NÃO exclui registro',
      `fev=${porMes(c, 2).classificacao} mar=${porMes(c, 3).classificacao} ` +
        `abr=${porMes(c, 4).classificacao} mai=${porMes(c, 5).classificacao} total=${c.totais.comissao}`,
      porMes(c, 2).classificacao === 'preenchida_com_variaveis' &&
        porMes(c, 3).classificacao === 'preenchida_com_variaveis' &&
        porMes(c, 4).classificacao === 'preenchida_com_variaveis' &&
        porMes(c, 5).classificacao === 'vazia' &&
        c.totais.comissaoCentavos === cent(300),
    )
  }

  // ---- B2A1-L — caixa/acento na natureza ----------------------------------
  {
    const c = cls({
      ano: 2026,
      admissaoYmd: '2026-01-01',
      dataReferenciaYmd: REF_DEZ,
      contracheques: [
        cc(8, [
          lanc('COMISSÃO', 100),
          lanc('Comissão informada manualmente', 50),
          lanc('comissão', 30),
          lanc('Dsr Sobre Comissões', 12.5),
          lanc('  DSR   sobre comissões  ', 7.5),
        ]),
      ],
    })
    const ago = porMes(c, 8)
    push(
      'B2A1-L variações de caixa/acento/espaço: comissão 180,00 (3 lançamentos) e DSR 20,00',
      `comissao=${ago.comissao} dsr=${ago.dsr}`,
      ago.comissao === 180 && ago.dsr === 20,
    )
  }

  // ---- B2A1-M — campo origem NÃO filtra -----------------------------------
  {
    const c = cls({
      ano: 2026,
      admissaoYmd: '2026-01-01',
      dataReferenciaYmd: REF_DEZ,
      contracheques: [
        cc(9, [
          lanc('Comissão', 120, 'vencimento', 'dsr-automatico'),
          lanc('Comissão', 80, 'vencimento', 'manual'),
          lanc('DSR sobre comissões', 20, 'vencimento', 'grade-manual'),
        ]),
      ],
    })
    const set = porMes(c, 9)
    push(
      'B2A1-M origem diversa (dsr-automatico/manual/grade-manual) NÃO filtra: comissão 200,00 e DSR 20,00',
      `comissao=${set.comissao} dsr=${set.dsr}`,
      set.comissao === 200 && set.dsr === 20,
    )
  }

  // ---- B2A1-N — data de referência omitida (default: agora) ---------------
  {
    const c = cls({
      ano: 2026,
      admissaoYmd: '2026-01-01',
      contracheques: [cc(1, [lanc('Comissão', 10)])],
    })
    push(
      'B2A1-N data de referência omitida → aceita (default: agora), formato AAAA-MM-DD',
      `ok dataReferenciaYmd=${c.dataReferenciaYmd}`,
      /^\d{4}-\d{2}-\d{2}$/.test(c.dataReferenciaYmd) && c.competencias.length === 12,
    )
  }

  // ---- B2A1-O — recusas (nunca um valor errado) ----------------------------
  {
    const r1 = classificarCompetencias({
      ano: 1899,
      dataReferenciaYmd: '2026-12-15',
      contracheques: [],
    })
    const r2 = classificarCompetencias({
      ano: 2026,
      dataReferenciaYmd: '2026-12-15',
      contracheques: [{ competencia_mes: 13, competencia_ano: 2026, lancamentos: [] }],
    })
    const r3 = classificarCompetencias({
      ano: 2026,
      dataReferenciaYmd: '15/12/2026',
      contracheques: [],
    })
    push(
      'B2A1-O recusas: ano inválido, competência 13 e data de referência fora do formato',
      `r1=${r1.erro} r2=${r2.erro} r3=${r3.erro}`,
      !r1.ok && !r2.ok && !r3.ok && r1.erro !== null && r2.erro !== null && r3.erro !== null,
    )
  }

  // Confirmação explícita de folha contendo somente salário (sem inferir pagamento).
  for (const status of ['fechado', 'pago', 'rascunho'] as const) {
    const c = cls({
      ano: 2026,
      admissaoYmd: '2026-06-15',
      dataReferenciaYmd: REF_DEZ,
      contracheques: [cc(9, [], { status, salario_base: 2350, salario_nao_cadastrado: false })],
    })
    const set = porMes(c, 9)
    const confirmado = status !== 'rascunho'
    push(
      `B2A1-P-${status} somente salário gravado`,
      `classificacao=${set.classificacao} pendencia=${set.pendenciaExigivel}`,
      set.classificacao === (confirmado ? 'preenchida_sem_variaveis' : 'vazia') &&
        set.pendenciaExigivel === !confirmado &&
        set.comissao === 0 &&
        set.dsr === 0,
    )
  }
  {
    const c = cls({
      ano: 2026,
      dataReferenciaYmd: REF_DEZ,
      contracheques: [
        cc(9, [], { status: 'fechado', salario_base: 2350, salario_nao_cadastrado: true }),
      ],
    })
    const set = porMes(c, 9)
    push(
      'B2A1-Q confirmação não substitui salário válido',
      `classificacao=${set.classificacao}`,
      set.classificacao === 'vazia' && set.pendenciaExigivel,
    )
  }
  return out
}
