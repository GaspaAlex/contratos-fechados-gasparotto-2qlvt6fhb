/** F4B — revisão de movimentos, SDK simulado, transpilação TSX; sem banco real. */
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../', import.meta.url)),
  req = createRequire(import.meta.url)
const tmp = mkdtempSync(join(tmpdir(), 'ferias-f4b-'))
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
        tmp,
        join(root, 'src/lib/ccFeriasPagamentos.ts'),
      ],
      { stdio: 'pipe' },
    )
  const v = req(join(tmp, 'ccFeriasVisao.js')),
    d = req(join(tmp, 'ccFeriasDireitos.js')),
    pg = req(join(tmp, 'ccFeriasPagamentos.js'))
  const {
    prepararRevisaoCadastroFerias: cad,
    prepararRevisaoMovimentoFerias: mov,
    projetarFerias: proj,
  } = v
  const i = { vinculo_id: 'vinculo1', origem: 'funcionario', pessoa_id: 'pessoa1' },
    adm = '2025-01-01',
    hoje = '2026-12-05',
    motivo = 'Confirmação administrativa'
  let seq = 0
  const op = () => `operacao-000000000${++seq}`,
    rev = (x) => ({ ...x, id: `rev${seq}` })
  const inicial = rev(cad(i, adm, null, hoje, motivo, op(), { tipo: 'regime', regime: 'clt' }))
  const base = rev(
    cad(i, adm, inicial, hoje, motivo, op(), {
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
  const m = (r, a, t = hoje) => rev(mov(i, adm, r, t, motivo, op(), a)),
    view = (r, t = hoje) => proj(i, adm, r, t),
    state = (r) => JSON.parse(r.dados).historico
  const gozo = {
      tipo: 'gozo',
      periodo: adm,
      inicio: '2026-12-07',
      fim: '2026-12-21',
      historico: false,
    },
    recesso = { tipo: 'recesso', inicio: '2026-12-23', fim: '2027-01-03', efetivado: false }
  const g = m(base, gozo),
    gid = state(g).gozos[0].id,
    r = m(g, recesso),
    rid = state(r).recessos[0].id
  const ef = m(
    r,
    { tipo: 'transicao', lista: 'recessos', id: rid, estado: 'efetivado' },
    '2027-01-04',
  )
  const ajuste = { tipo: 'ajuste', periodo: adm, dias: -12, recessoId: rid },
    aj = m(ef, ajuste, '2027-01-04'),
    aid = state(aj).ajustes[0].id
  await test('programação reserva 15 sem efetivar ou pagar', () => {
    const s = view(g).saldos[adm]
    assert.equal(s.reservadosGozo, 15)
    assert.equal(s.gozados, 0)
    assert.equal(s.disponivelProgramar, 15)
  })
  await test('programação preserva revisão anterior', () => {
    assert.equal(state(base).gozos.length, 0)
    assert.equal(g.anterior, base.id)
    assert.equal(g.numero, base.numero + 1)
  })
  await test('período sem base não permite programar', () => assert.throws(() => m(inicial, gozo)))
  await test('programação antes de hoje recusada', () =>
    assert.throws(() => m(base, { ...gozo, inicio: '2026-12-04' })))
  await test('gozo maior que direito recusado', () =>
    assert.throws(() => m(base, { ...gozo, fim: '2027-01-20' })))
  await test('gozo sobreposto recusado', () =>
    assert.throws(() => m(g, { ...gozo, inicio: '2026-12-10' })))
  await test('gozo efetivado exige encerramento', () =>
    assert.throws(() => m(g, { tipo: 'transicao', lista: 'gozos', id: gid, estado: 'efetivado' })))
  await test('gozo encerrado efetivado', () => {
    const x = m(
      g,
      { tipo: 'transicao', lista: 'gozos', id: gid, estado: 'efetivado' },
      '2026-12-22',
    )
    assert.equal(view(x, '2026-12-22').saldos[adm].gozados, 15)
    assert.equal(view(x, '2026-12-22').saldos[adm].reservadosGozo, 0)
  })
  await test('cancelamento preserva evento e libera reserva', () => {
    const x = m(g, { tipo: 'transicao', lista: 'gozos', id: gid, estado: 'cancelado' })
    assert.equal(state(x).gozos[0].estado, 'cancelado')
    assert.equal(view(x).saldos[adm].disponivelProgramar, 30)
  })
  await test('evento inexistente recusado', () =>
    assert.throws(() =>
      m(g, { tipo: 'transicao', lista: 'gozos', id: 'outro', estado: 'cancelado' }),
    ))
  await test('repetição de estado recusada', () =>
    assert.throws(() =>
      m(ef, { tipo: 'transicao', lista: 'recessos', id: rid, estado: 'efetivado' }, '2027-01-04'),
    ))
  await test('gozo histórico efetivado sem pagamento', () => {
    const x = m(base, { ...gozo, inicio: '2026-10-01', fim: '2026-10-10', historico: true })
    assert.equal(view(x).saldos[adm].gozados, 10)
  })
  await test('gozo histórico futuro recusado', () =>
    assert.throws(() => m(base, { ...gozo, historico: true })))
  await test('gozo histórico anterior à aquisição recusado', () =>
    assert.throws(() =>
      m(base, { ...gozo, inicio: '2025-10-01', fim: '2025-10-10', historico: true }),
    ))
  await test('abono reserva saldo', () => {
    const x = m(g, { tipo: 'abono', periodo: adm, dias: 10, efetivado: false })
    assert.equal(view(x).saldos[adm].disponivelProgramar, 5)
  })
  await test('abono acima do limite recusado', () =>
    assert.throws(() => m(base, { tipo: 'abono', periodo: adm, dias: 11, efetivado: false })))
  await test('abono efetivado independente de pagamento', () => {
    const x = m(base, { tipo: 'abono', periodo: adm, dias: 10, efetivado: true })
    assert.equal(view(x).saldos[adm].abonados, 10)
  })
  await test('recesso 12 dias não consome saldo', () => {
    assert.deepEqual(view(r).saldos[adm], view(g).saldos[adm])
    assert.deepEqual(d.distribuirCompetencias(recesso), [
      { competencia: '2026-12', dias: 9 },
      { competencia: '2027-01', dias: 3 },
    ])
  })
  await test('recesso não exige base confirmada', () =>
    assert.equal(state(m(inicial, recesso)).recessos.length, 1))
  await test('recesso sobreposto com gozo recusado', () =>
    assert.throws(() => m(g, { ...recesso, inicio: '2026-12-20' })))
  await test('recesso futuro não pode ser efetivado', () =>
    assert.throws(() =>
      m(r, { tipo: 'transicao', lista: 'recessos', id: rid, estado: 'efetivado' }),
    ))
  await test('ajuste com recesso não encerrado recusado', () => assert.throws(() => m(r, ajuste)))
  await test('ajuste de 12 dias mantém saldo legal', () => {
    const s = view(aj, '2027-01-04').saldos[adm]
    assert.equal(s.saldoLegal, 30)
    assert.equal(s.saldoAdministrativo, 18)
    assert.equal(s.disponivelProgramar, 15)
  })
  await test('ajuste maior que recesso recusado', () =>
    assert.throws(() => m(ef, { ...ajuste, dias: -13 }, '2027-01-04')))
  await test('ajuste duplicado recusado', () => assert.throws(() => m(aj, ajuste, '2027-01-04')))
  await test('cancelar recesso vinculado exige cancelar ajuste antes', () =>
    assert.throws(() =>
      m(aj, { tipo: 'transicao', lista: 'recessos', id: rid, estado: 'cancelado' }, '2027-01-04'),
    ))
  await test('cancelar ajuste preserva registro e restaura saldo', () => {
    const x = m(aj, { tipo: 'cancelar_ajuste', id: aid }, '2027-01-04')
    assert.equal(state(x).ajustes[0].cancelado, true)
    assert.equal(view(x, '2027-01-04').saldos[adm].saldoAdministrativo, 30)
  })
  await test('ajuste em período em aquisição preserva saldo desconhecido', () => {
    const x = m(ef, { ...ajuste, periodo: '2027-01-01' }, '2027-01-04')
    assert.equal(view(x, '2027-01-04').saldos['2027-01-01'], null)
  })
  await test('ajuste em aquisição não bloqueia futura confirmação de base', () => {
    const x = m(ef, { ...ajuste, periodo: '2027-01-01' }, '2027-01-04')
    const y = rev(
      cad(i, adm, x, '2028-01-01', motivo, op(), {
        tipo: 'base',
        periodo: '2027-01-01',
        base: {
          estado: 'confirmado',
          direito: 30,
          gozoAnterior: 0,
          abonoAnterior: 0,
          justificativa: motivo,
        },
      }),
    )
    const s = view(y, '2028-01-01').saldos['2027-01-01']
    assert.equal(s.saldoLegal, 30)
    assert.equal(s.saldoAdministrativo, 18)
  })
  await test('justificativa curta recusada', () =>
    assert.throws(() => mov(i, adm, base, hoje, 'x', op(), gozo)))
  await test('identidade divergente recusada', () =>
    assert.throws(() => mov({ ...i, pessoa_id: 'outro' }, adm, base, hoje, motivo, op(), gozo)))
  // Revalida revisões efetivamente geradas pelo frontend no hook existente (SDK simulado).
  let clock = hoje,
    hook
  class Clock extends Date {
    static now() {
      return Date.parse(clock + 'T15:00:00Z')
    }
  }
  vm.runInNewContext(readFileSync(join(root, 'pocketbase/hooks/cc_revisoes_ferias.js'), 'utf8'), {
    Date: Clock,
    onRecordCreateExecute: (f) => {
      hook = f
    },
    onRecordUpdateExecute: () => {},
    onRecordDeleteExecute: () => {},
    BadRequestError: Error,
  })
  const record = (d) => ({
    id: d.id,
    getString: (k) => String(d[k] ?? ''),
    getInt: (k) => Math.trunc(d[k] || 0),
    getFloat: (k) => Number(d[k] || 0),
  })
  const checkHook = (prev, next) => {
    clock = next.referencia
    let called = 0
    hook({
      record: record(next),
      app: {
        findRecordById: () => record({ funcionario: i.pessoa_id, admissao: adm }),
        findRecordsByFilter: () => [record(prev)],
      },
      next: () => called++,
    })
    assert.equal(called, 1)
  }
  await test('hook real aceita programação gerada pelo serviço', () => checkHook(base, g))
  await test('hook real aceita recesso de virada de ano', () => checkHook(g, r))
  await test('hook real aceita efetivação do recesso', () => checkHook(r, ef))
  await test('hook real aceita ajuste vinculado ao recesso', () => checkHook(ef, aj))
  const ts = req(
    tsc
      ? join(tsc, '../../lib/typescript.js')
      : join(
          execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim(),
          'typescript/lib/typescript.js',
        ),
  )
  const out = ts.transpileModule(readFileSync(join(root, 'src/services/ccFerias.ts'), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
    reportDiagnostics: true,
  })
  let rows = [base],
    fin = [],
    writes = [],
    reads = [],
    authorized = true
  const pb = {
    authStore: { isValid: true, record: { id: 'mock' } },
    filter: () => 'f',
    collection: (n) => ({
      getList: async () => {
        reads.push(n)
        return { items: n === 'cc_eventos_ferias' ? fin : rows }
      },
      getFullList: async () => {
        reads.push(n)
        return fin
      },
      create: async (x) => {
        writes.push(x)
        return { ...x, id: 'nova' }
      },
    }),
  }
  const mod = { exports: {} }
  new Function('require', 'module', 'exports', out.outputText)(
    (n) =>
      n.endsWith('/client')
        ? { default: pb }
        : n.endsWith('contrachequesAuth')
          ? { verificarAcessoContracheques: () => (authorized ? 'autorizado' : 'nao_autorizado') }
          : n.endsWith('ccFeriasPagamentos')
            ? pg
            : { ...v, hojeFerias: () => hoje },
    mod,
    mod.exports,
  )
  const svc = mod.exports,
    save = (r, a) => svc.salvarMovimentoFerias(i, adm, r, motivo, a)
  await test('serviço de movimento não grava durante consulta', async () => {
    await svc.buscarRevisaoFerias(i)
    assert.equal(writes.length, 0)
  })
  await test('serviço rejeita revisão desatualizada', async () => {
    await assert.rejects(() => save(g, recesso))
    assert.equal(writes.length, 0)
  })
  await test('serviço rejeita sem autorização', async () => {
    authorized = false
    await assert.rejects(() => save(base, recesso))
    authorized = true
    assert.equal(writes.length, 0)
  })
  await test('serviço grava revisão explicitamente', async () => {
    const x = await save(base, recesso)
    assert.equal(writes.length, 1)
    assert.equal(x.numero, base.numero + 1)
  })
  await test('cancelamento com histórico financeiro bloqueado', async () => {
    rows = [g]
    fin = [
      {
        ...i,
        id: 'financeiro1',
        gozo_id: gid,
        evento_id: 'evento-fin',
        numero: 1,
        anterior: 'base',
        revisao_id: g.id,
        operacao: 'operacao-financeira-1',
        referencia: hoje,
        dados: JSON.stringify({
          id: 'evento-fin',
          numero: 1,
          anterior: 'base',
          tipo: 'antecipacao',
          data: hoje,
          motivo,
          valorCentavos: 100,
        }),
      },
    ]
    await assert.rejects(() =>
      save(g, { tipo: 'transicao', lista: 'gozos', id: gid, estado: 'cancelado' }),
    )
    assert.equal(writes.length, 1)
    assert.equal(reads.at(-1), 'cc_eventos_ferias')
  })
  await test('cancelamento sem financeiro permitido', async () => {
    fin = []
    await save(g, { tipo: 'transicao', lista: 'gozos', id: gid, estado: 'cancelado' })
    assert.equal(writes.length, 2)
  })
  for (const p of [
    'src/components/contracheques/FeriasMovimentos.tsx',
    'src/components/contracheques/Ferias.tsx',
  ])
    await test('transpilação TSX ' + p, () => {
      const x = ts.transpileModule(readFileSync(join(root, p), 'utf8'), {
        fileName: p,
        compilerOptions: {
          target: ts.ScriptTarget.ES2020,
          module: ts.ModuleKind.ESNext,
          jsx: ts.JsxEmit.ReactJSX,
        },
        reportDiagnostics: true,
      })
      assert.equal(
        x.diagnostics.filter((d) => d.category === ts.DiagnosticCategory.Error).length,
        0,
      )
    })
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
console.log(`F4B: ${total - fail}/${total} aprovados; ${fail} falhas.`)
if (fail) process.exitCode = 1
