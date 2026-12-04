/** Isolado. Compila apenas os quatro módulos envolvidos, em diretório temporário. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
const dir = mkdtempSync(join(tmpdir(), 'cc-ferias-f2-'))
const require = createRequire(import.meta.url)
const root = fileURLToPath(new URL('../', import.meta.url))
let total = 0,
  fail = 0
function test(n, f) {
  total++
  try {
    f()
    console.log('PASS ' + n)
  } catch (e) {
    fail++
    console.error('FAIL ' + n + ' ' + e.stack)
  }
}
const eq = assert.deepEqual,
  throws = assert.throws
try {
  let localTsc
  try {
    localTsc = require.resolve('typescript/bin/tsc')
  } catch {}
  const compiler = process.env.TSC_PATH || (localTsc ? process.execPath : 'tsc')
  const prefix = !process.env.TSC_PATH && localTsc ? [localTsc] : []
  execFileSync(
    compiler,
    [
      ...prefix,
      '--strict',
      '--target',
      'ES2020',
      '--module',
      'commonjs',
      '--outDir',
      dir,
      ...['ccFeriasDireitos', 'ccFeriasFinanceiro', 'ccTributosDecimo', 'ccTabelasTributos13o'].map(
        (n) => join(root, 'src/lib', n + '.ts'),
      ),
    ],
    { stdio: 'inherit', cwd: dir },
  )
  const m = require(join(dir, 'ccFeriasFinanceiro.js')),
    { TABELA_TRIBUTOS_13O_2026: t } = require(join(dir, 'ccTributosDecimo.js'))
  const vig = [{ id: 'a', inicio: '2024-01-01', valorCentavos: 235000 }]
  const base = {
    admissao: '2024-01-01',
    concessao: '2026-12-01',
    gozo: { inicio: '2026-12-01', fim: '2026-12-30' },
    pagamentoPrevisto: '2026-11-27',
    vigencias: vig,
    historico: [],
    semVariaveisConfirmado: 'Confirmado',
    direitoDias: 30,
    saldoDisponivelDias: 30,
    tabelas: [t],
  }
  const calc = (e = {}) => m.calcularFeriasFinanceiro({ ...base, ...e })
  const hist = m.janelaMedias(base.admissao, base.concessao).map((competencia, i) =>
    i < 7
      ? { competencia, origem: 'zero_confirmado', referencia: 'Confirmado' }
      : {
          competencia,
          origem: 'folha',
          comissaoCentavos: [60000, 80000, 90000, 100000, 108000][i - 7],
          dsrCentavos: [12000, 16000, 18000, 20000, 21600][i - 7],
          referencia: 'folha ' + i,
        },
  )
  test('janela 12 meses', () =>
    eq(m.janelaMedias('2024-01-01', '2026-12-01'), [
      '2025-12',
      ...Array.from({ length: 11 }, (_, i) => '2026-' + String(i + 1).padStart(2, '0')),
    ]))
  test('admissão recente', () =>
    eq(m.janelaMedias('2026-09-25', '2026-12-22'), ['2026-09', '2026-10', '2026-11']))
  test('admissão no mês', () => eq(m.janelaMedias('2026-12-01', '2026-12-22'), []))
  test('admissão futura', () => throws(() => m.janelaMedias('2027-01-01', '2026-12-01')))
  test('data inválida', () => throws(() => m.janelaMedias('2026-02-30', '2026-12-01')))
  test('vigência início', () => eq(m.salarioNaData(vig, '2024-01-01').valorCentavos, 235000))
  test('vigência ausente', () => eq(m.salarioNaData(vig, '2023-12-31'), null))
  test('aumento no meio do mês', () => {
    const v = [
      { ...vig[0], fim: '2026-12-14' },
      { id: 'b', inicio: '2026-12-15', valorCentavos: 260000 },
    ]
    eq(
      [
        m.salarioNaData(v, '2026-12-05').valorCentavos,
        m.salarioNaData(v, '2026-12-15').valorCentavos,
      ],
      [235000, 260000],
    )
  })
  test('sobreposição salarial', () =>
    throws(() => m.salarioNaData([...vig, { ...vig[0], id: 'b' }], '2026-12-01')))
  test('salário fracionário rejeitado', () =>
    throws(() => m.salarioNaData([{ ...vig[0], valorCentavos: 1.1 }], '2026-12-01')))
  test('médias 365 e 73', () =>
    eq(calc({ historico: hist, semVariaveisConfirmado: undefined }).medias.medias, {
      comissao: 36500,
      dsr: 7300,
      outras: 0,
    }))
  test('bruto 3717,33', () =>
    eq(calc({ historico: hist, semVariaveisConfirmado: undefined }).brutoCentavos, 371733))
  test('histórico ausente não é zero', () =>
    eq(calc({ semVariaveisConfirmado: undefined }).pendencias.length, 12))
  test('zero confirmado é elegível', () => eq(calc().aptoConferencia, true))
  test('zero contraditório', () => throws(() => calc({ historico: hist })))
  test('competência duplicada', () => throws(() => calc({ historico: [hist[0], hist[0]] })))
  test('comissão negativa', () =>
    throws(() =>
      calc({
        historico: [{ ...hist[7], comissaoCentavos: -1 }],
        semVariaveisConfirmado: undefined,
      }),
    ))
  test('sem referência', () => throws(() => calc({ historico: [{ ...hist[0], referencia: '' }] })))
  test('divisor alternativo justificado', () =>
    eq(
      calc({
        historico: hist,
        semVariaveisConfirmado: undefined,
        divisorAlternativo: { valor: 5, justificativa: 'critério confirmado' },
      }).medias.medias.comissao,
      87600,
    ))
  test('divisor inválido', () =>
    throws(() => calc({ divisorAlternativo: { valor: 0, justificativa: 'x' } })))
  test('divisor sem justificativa', () =>
    throws(() => calc({ divisorAlternativo: { valor: 5, justificativa: '' } })))
  test('salário ausente impede conferência', () =>
    eq(calc({ vigencias: [] }).aptoConferencia, false))
  test('salário fixo 2350 bruto', () => eq(calc().brutoCentavos, 313333))
  test('terço 783,33', () => eq(calc().tercoGozoCentavos, 78333))
  test('INSS 2026 faixa a faixa', () => eq(calc().provisaoInss.totalInssCentavos, 26458))
  test('IRRF reduzido a zero', () => eq(calc().irrf.irrfFinalCentavos, 0))
  test('líquido 2868,75', () => eq(calc().liquidoEstimadoCentavos, 286875))
  test('15 dias bruto', () =>
    eq(calc({ gozo: { inicio: '2026-12-01', fim: '2026-12-15' } }).brutoCentavos, 156667))
  test('gozo com abono', () => {
    const r = calc({ gozo: { inicio: '2026-12-01', fim: '2026-12-20' }, abonoDias: 10 })
    eq(
      [
        r.valorGozoCentavos,
        r.valorAbonoCentavos,
        r.tercoGozoCentavos,
        r.tercoAbonoCentavos,
        r.brutoCentavos,
        r.baseInssCentavos,
        r.baseIrrfCentavos,
      ],
      [156667, 78333, 52222, 26111, 313333, 208889, 235000],
    )
  })
  test('abono acima de 1/3', () =>
    throws(() => calc({ gozo: { inicio: '2026-12-01', fim: '2026-12-15' }, abonoDias: 11 })))
  test('abono anterior já consumido', () =>
    throws(() =>
      calc({
        gozo: { inicio: '2026-12-01', fim: '2026-12-15' },
        abonoDias: 6,
        abonoJaUtilizadoDias: 5,
      }),
    ))
  test('gozo excede saldo', () => throws(() => calc({ saldoDisponivelDias: 29 })))
  test('abono não cabe no saldo', () =>
    throws(() =>
      calc({
        gozo: { inicio: '2026-12-01', fim: '2026-12-20' },
        abonoDias: 10,
        saldoDisponivelDias: 25,
      }),
    ))
  test('direito reduzido 24 dias', () =>
    eq(
      calc({
        direitoDias: 24,
        saldoDisponivelDias: 24,
        gozo: { inicio: '2026-12-01', fim: '2026-12-16' },
        abonoDias: 8,
      }).brutoCentavos,
      250667,
    ))
  test('rateio dezembro janeiro conserva valores', () => {
    const r = calc({ gozo: { inicio: '2026-12-20', fim: '2027-01-18' } })
    eq(
      r.competencias.map((c) => c.dias),
      [12, 18],
    )
    eq(
      r.competencias.reduce((a, c) => a + c.valorGozoCentavos, 0),
      r.valorGozoCentavos,
    )
    eq(
      r.competencias.reduce((a, c) => a + c.tercoCentavos, 0),
      r.tercoGozoCentavos,
    )
    eq(
      r.competencias.reduce((a, c) => a + c.provisaoRateadaCentavos, 0),
      r.provisaoInss.totalInssCentavos,
    )
    eq(r.competencias[1].tabela, null)
    eq(r.conciliacaoMensalCompleta, false)
  })
  test('pagamento sem tabela não usa ano anterior', () => {
    const r = calc({
      concessao: '2027-01-01',
      gozo: { inicio: '2027-01-04', fim: '2027-02-02' },
      pagamentoPrevisto: '2027-01-02',
    })
    eq([r.liquidoEstimadoCentavos, r.aptoConferencia], [null, false])
  })
  test('tabelas sobrepostas rejeitadas', () =>
    throws(() => calc({ tabelas: [t, { ...t, id: 'outro' }] })))
  test('tabela malformada rejeitada', () =>
    throws(() => calc({ tabelas: [{ ...t, inss: { ...t.inss, tetoCentavos: 0 } }] })))
  test('base mensal desconhecida', () => eq(calc().competencias[0].inssMensalTotalCentavos, null))
  test('base mensal confirmada zero', () => {
    const r = calc({
      outrasBasesMensais: [{ competencia: '2026-12', valorCentavos: 0, origem: 'confirmada' }],
    })
    eq(r.conciliacaoMensalCompleta, true)
    eq(r.competencias[0].inssMensalTotalCentavos, r.provisaoInss.totalInssCentavos)
  })
  test('base mensal estimada não confirma', () =>
    eq(
      calc({
        outrasBasesMensais: [{ competencia: '2026-12', valorCentavos: 200000, origem: 'estimada' }],
      }).conciliacaoMensalCompleta,
      false,
    ))
  test('base mensal usa teto', () => {
    const r = calc({
      outrasBasesMensais: [{ competencia: '2026-12', valorCentavos: 847555, origem: 'confirmada' }],
    })
    eq(r.competencias[0].inssIncrementalFeriasCentavos, 0)
  })
  test('base mensal duplicada', () => {
    const a = { competencia: '2026-12', valorCentavos: 0, origem: 'confirmada' }
    throws(() => calc({ outrasBasesMensais: [a, a] }))
  })
  test('IRRF faixa linear', () => {
    const r = calc({ vigencias: [{ ...vig[0], valorCentavos: 450000 }] })
    eq(r.baseIrrfCentavos, 600000)
    eq(r.irrf.reducao.faixa, 'linear')
    assert.ok(r.irrf.irrfFinalCentavos > 0)
  })
  test('IRRF acima do limite', () =>
    eq(calc({ vigencias: [{ ...vig[0], valorCentavos: 600000 }] }).irrf.reducao.faixa, 'sem'))
  test('dedução inválida', () => throws(() => calc({ dependentes: -1 })))
  test('saldo financeiro sem pagamento', () =>
    eq(m.saldoFinanceiroInformativo(100000, []).saldoCentavos, 100000))
  test('saldo financeiro parcial', () =>
    eq(
      m.saldoFinanceiroInformativo(100000, [
        { id: 'p', data: '2026-12-01', valorLiquidoCentavos: 40000 },
      ]).saldoCentavos,
      60000,
    ))
  test('saldo negativo informado', () =>
    eq(
      m.saldoFinanceiroInformativo(100000, [
        { id: 'p', data: '2026-12-01', valorLiquidoCentavos: 110000 },
      ]).saldoCentavos,
      -10000,
    ))
  test('pagamento duplicado', () => {
    const a = { id: 'p', data: '2026-12-01', valorLiquidoCentavos: 100 }
    throws(() => m.saldoFinanceiroInformativo(100000, [a, a]))
  })
  for (let d = 1; d <= 30; d++) {
    test('invariantes centavos ' + d + ' dias', () => {
      const r = calc({
        gozo: { inicio: '2026-12-01', fim: '2026-12-' + String(d).padStart(2, '0') },
        historico: hist,
        semVariaveisConfirmado: undefined,
      })
      eq(r.brutoCentavos, r.valorGozoCentavos + r.tercoGozoCentavos)
      eq(
        r.liquidoEstimadoCentavos,
        r.brutoCentavos - r.provisaoInss.totalInssCentavos - r.irrf.irrfFinalCentavos,
      )
      assert.ok(r.liquidoEstimadoCentavos >= 0)
    })
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
console.log(`TOTAL ${total} | PASS ${total - fail} | FAIL ${fail}`)
process.exitCode = fail ? 1 : 0
