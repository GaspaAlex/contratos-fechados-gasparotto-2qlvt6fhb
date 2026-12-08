/** F4C: testes isolados, fontes injetadas; nenhuma conexão com PocketBase. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../', import.meta.url)),
  req = createRequire(import.meta.url),
  dir = mkdtempSync(join(tmpdir(), 'ferias-f4c-'))
let total = 0,
  fail = 0
async function test(n, f) {
  total++
  try {
    await f()
    console.log('PASS ' + n)
  } catch (e) {
    fail++
    console.error('FAIL ' + n + ' ' + e.stack)
  }
}
try {
  let tsc
  try {
    tsc = req.resolve('typescript/bin/tsc')
  } catch {}
  for (const strict of ['true', 'false'])
    execFileSync(
      tsc ? process.execPath : 'tsc',
      [
        ...(tsc ? [tsc] : []),
        '--target',
        'ES2020',
        '--module',
        'commonjs',
        '--strict',
        strict,
        '--skipLibCheck',
        '--outDir',
        dir,
        join(root, 'src/lib/ccFeriasCalculoUI.ts'),
      ],
      { stdio: 'inherit' },
    )
  const m = req(join(dir, 'ccFeriasCalculoUI.js')),
    v = req(join(dir, 'ccFeriasVisao.js')),
    t = req(join(dir, 'ccTributosDecimo.js')).TABELA_TRIBUTOS_13O_2026
  const i = { vinculo_id: 'vinculo1', origem: 'funcionario', pessoa_id: 'pessoa1' },
    adm = '2025-01-01',
    hoje = '2026-12-05',
    motivo = 'Conferência de teste'
  const linhaZero = {
    competencia: '2026-01',
    comissao: '0',
    dsr: '',
    outras: '0.00',
    fonte: 'Sem folha localizada',
    confirmada: false,
    alterada: false,
  }
  await test('lote confirma zeros e marca campos ausentes como manuais', () => {
    const r = m.confirmarVariaveisZero([linhaZero])[0]
    assert.deepEqual(
      [r.comissao, r.dsr, r.outras, r.confirmada, r.alterada],
      ['0.00', '0.00', '0.00', true, true],
    )
    assert.equal(m.historicoConferido([r])[0].origem, 'manual')
    assert.equal(linhaZero.dsr, '')
  })
  await test('lote preserva origem de folha com zeros completos', () => {
    const r = m.confirmarVariaveisZero([{ ...linhaZero, dsr: '0,00', fonte: 'Folha existente' }])[0]
    assert.equal(m.historicoConferido([r])[0].origem, 'folha')
  })
  await test('lote recusa valor não zero em cada rubrica', () => {
    for (const campo of ['comissao', 'dsr', 'outras'])
      assert.throws(() => m.confirmarVariaveisZero([linhaZero, { ...linhaZero, [campo]: '10,01' }]))
  })
  await test('lote recusa valores inválidos e janela vazia', () => {
    assert.throws(() => m.confirmarVariaveisZero([{ ...linhaZero, outras: '-1' }]))
    assert.throws(() => m.confirmarVariaveisZero([]))
  })
  let seq = 0
  const op = () => `operacao-000000000${++seq}`,
    rev = (x) => ({ ...x, id: `rev${seq}` })
  const r0 = rev(
    v.prepararRevisaoCadastroFerias(i, adm, null, hoje, motivo, op(), {
      tipo: 'regime',
      regime: 'clt',
    }),
  )
  const r1 = rev(
    v.prepararRevisaoCadastroFerias(i, adm, r0, hoje, motivo, op(), {
      tipo: 'base',
      periodo: adm,
      base: {
        estado: 'confirmado',
        direito: 30,
        gozoAnterior: 0,
        abonoAnterior: 0,
        justificativa: motivo,
      },
    }),
  )
  const r2 = rev(
    v.prepararRevisaoMovimentoFerias(i, adm, r1, hoje, motivo, op(), {
      tipo: 'gozo',
      periodo: adm,
      inicio: '2026-12-07',
      fim: '2026-12-26',
      historico: false,
    }),
  )
  const gid = JSON.parse(r2.dados).historico.gozos[0].id
  const f = {
    id: 'f1',
    funcionario_id: i.pessoa_id,
    tipo: 'folha',
    competencia_ano: 2026,
    competencia_mes: 11,
    status: 'rascunho',
    comissao_total: 99999,
  }
  const grade = [
    {
      id: 'l1',
      contracheque: 'f1',
      natureza_tipo: 'vencimento',
      natureza: 'Comissão',
      valor: 1080,
    },
    {
      id: 'l2',
      contracheque: 'f1',
      natureza_tipo: 'vencimento',
      natureza: 'DSR sobre comissões',
      valor: 216,
    },
    { id: 'l3', contracheque: 'f1', natureza_tipo: 'desconto', natureza: 'Comissão', valor: 100 },
  ]
  const s = {
    id: 's1',
    funcionario: i.pessoa_id,
    origem: i.origem,
    valor: 2350,
    vigencia_inicio: '2025-01-01',
    vigencia_fim: '',
  }
  let reads = []
  const sources = {
    salarios: async () => [s, { ...s, id: 'outro', origem: 'colaborador', valor: 10000 }],
    folhas: async (id) => {
      assert.equal(id, i.pessoa_id)
      return [f]
    },
    grade: async (id) => {
      reads.push(id)
      return grade
    },
    tabelas: async () => [t],
  }
  const load = (override = {}) =>
    m.carregarFontesFerias(i, adm, '2026-12-07', { ...sources, ...override })
  for (const [input, expected] of [
    ['0', 0],
    ['2350,01', 235001],
    ['1.2', 120],
    ['0.00', 0],
  ])
    await test('valor ' + input, () => assert.equal(m.centavosDigitados(input), expected))
  for (const input of ['', '-1', '1.234', '1e3', 'NaN', 'Infinity', '1.000,00'])
    await test('valor inválido ' + input, () => assert.throws(() => m.centavosDigitados(input)))
  await test('grade real sem desconto nem snapshot', () =>
    assert.deepEqual(m.extrairVariaveisFerias(f, grade), { comissao: 108000, dsr: 21600 }))
  await test('grade duplicada', () =>
    assert.throws(() => m.extrairVariaveisFerias(f, [...grade, grade[0]])))
  await test('grade de outra identidade', () =>
    assert.throws(() => m.extrairVariaveisFerias(f, [{ ...grade[0], contracheque: 'outro' }])))
  await test('grade negativa', () =>
    assert.throws(() => m.extrairVariaveisFerias(f, [{ ...grade[0], valor: -1 }])))
  const b = await load()
  await test('janela de 12 meses incluindo ano anterior', () => {
    assert.equal(b.linhas.length, 12)
    assert.equal(b.linhas[0].competencia, '2025-12')
  })
  await test('só leitura da grade existente', () => assert.deepEqual(reads, ['f1']))
  await test('vigência pela identidade e origem', () =>
    assert.deepEqual(b.vigencias, [
      { id: 's1', inicio: '2025-01-01', fim: null, valorCentavos: 235000 },
    ]))
  await test('ausente não vira zero', () => {
    assert.equal(b.linhas[0].comissao, '')
    assert.equal(b.linhas[0].confirmada, false)
  })
  await test('rascunho não confirmado automaticamente', () => {
    assert.equal(b.linhas.at(-1).comissao, '1080.00')
    assert.equal(b.linhas.at(-1).confirmada, false)
  })
  await test('nenhuma linha não conferida compõe histórico', () =>
    assert.deepEqual(m.historicoConferido(b.linhas), []))
  await test('confirmação da folha preserva fonte', () =>
    assert.equal(
      m.historicoConferido([{ ...b.linhas.at(-1), confirmada: true }])[0].origem,
      'folha',
    ))
  await test('valor manual marcado como manual', () =>
    assert.equal(
      m.historicoConferido([{ ...b.linhas[0], comissao: '0', dsr: '0', confirmada: true }])[0]
        .origem,
      'manual',
    ))
  await test('confirmação vazia rejeitada', () =>
    assert.throws(() => m.historicoConferido([{ ...b.linhas[0], confirmada: true }])))
  await test('falha de leitura não vira zero', () =>
    assert.rejects(
      load({
        grade: async () => {
          throw Error('offline')
        },
      }),
    ))
  await test('folha de outra pessoa rejeitada', () =>
    assert.rejects(load({ folhas: async () => [{ ...f, funcionario_id: 'outro' }] })))
  await test('folha duplicada rejeitada', () =>
    assert.rejects(load({ folhas: async () => [f, { ...f, id: 'f2' }] })))
  const historico = m.historicoConferido(
    b.linhas.map((l) => ({ ...l, comissao: '0', dsr: '0', confirmada: true, alterada: true })),
  )
  const dados = {
    concessao: '2026-12-07',
    pagamentoPrevisto: '2026-12-05',
    vigencias: b.vigencias,
    historico,
    tabelas: b.tabelas,
  }
  const calc = (over = {}, abono = '', r = r2, id = gid) =>
    m.prepararSimulacaoFerias(i, adm, r, hoje, id, abono, { ...dados, ...over })
  await test('reserva reposta no saldo para calcular próprio gozo', () =>
    assert.equal(calc().entrada.saldoDisponivelDias, 30))
  await test('simulação completa 20 dias', () => {
    const x = calc().memoria
    assert.equal(x.aptoConferencia, true)
    assert.equal(x.dias, 20)
    assert.equal(x.valorGozoCentavos, 156667)
  })
  await test('sem médias impede estimativa utilizável', () =>
    assert.equal(calc({ historico: [] }).memoria.aptoConferencia, false))
  await test('sem tabela do pagamento impede estimativa utilizável', () =>
    assert.equal(calc({ tabelas: [] }).memoria.aptoConferencia, false))
  await test('sem salário impede estimativa utilizável', () =>
    assert.equal(calc({ vigencias: [] }).memoria.aptoConferencia, false))
  await test('data concessão posterior ao gozo', () =>
    assert.throws(() => calc({ concessao: '2026-12-08' })))
  await test('abono de outro período rejeitado', () => assert.throws(() => calc({}, 'ausente')))
  await test('gozo inexistente rejeitado', () => assert.throws(() => calc({}, '', r2, 'ausente')))
  const r3 = rev(
    v.prepararRevisaoMovimentoFerias(i, adm, r2, hoje, motivo, op(), {
      tipo: 'abono',
      periodo: adm,
      dias: 10,
      historico: false,
    }),
  )
  const aid = JSON.parse(r3.dados).historico.abonos[0].id
  await test('gozo com abono reservado', () => {
    const x = calc({}, aid, r3)
    assert.equal(x.entrada.saldoDisponivelDias, 30)
    assert.equal(x.memoria.abonoDias, 10)
    assert.equal(x.memoria.brutoCentavos, 313333)
  })
  await test('abono não selecionado não soma pagamento', () =>
    assert.equal(calc({}, '', r3).memoria.abonoDias, 0))
  let ts
  try {
    ts = req('typescript')
  } catch {
    ts = req(join(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim(), 'typescript'))
  }
  for (const path of [
    'src/components/contracheques/FeriasCalculo.tsx',
    'src/components/contracheques/Ferias.tsx',
    'src/services/ccFeriasCalculo.ts',
  ])
    await test('transpilação ' + path, () => {
      const r = ts.transpileModule(readFileSync(join(root, path), 'utf8'), {
        fileName: path,
        compilerOptions: {
          target: ts.ScriptTarget.ES2020,
          module: ts.ModuleKind.ESNext,
          jsx: ts.JsxEmit.ReactJSX,
        },
        reportDiagnostics: true,
      })
      assert.deepEqual(
        r.diagnostics.filter((x) => x.category === ts.DiagnosticCategory.Error),
        [],
      )
    })
} finally {
  rmSync(dir, { recursive: true, force: true })
}
console.log(`F4C: ${total - fail}/${total} aprovados; ${fail} falhas.`)
if (fail) process.exitCode = 1
