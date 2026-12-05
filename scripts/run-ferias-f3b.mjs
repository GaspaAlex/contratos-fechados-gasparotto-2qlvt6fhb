// F3B — tests of the actual hook bundle in Node VM (BigInt disabled), SDK simulated.
// No real database, no writes to production.
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import vm from 'node:vm'
const root = fileURLToPath(new URL('../', import.meta.url)),
  temp = mkdtempSync(join(tmpdir(), 'f3b-hook-')),
  require = createRequire(import.meta.url)
let n = 0,
  fail = 0
const test = (name, fn) => {
  n++
  try {
    fn()
    console.log('PASS ' + name)
  } catch (e) {
    fail++
    console.error('FAIL ' + name + ' ' + e.stack)
  }
}
try {
  let tsc
  try {
    tsc = require.resolve('typescript/bin/tsc')
  } catch {}
  for (const strict of ['true', 'false'])
    execFileSync(
      process.env.TSC_PATH || (tsc ? process.execPath : 'tsc'),
      [
        ...(!process.env.TSC_PATH && tsc ? [tsc] : []),
        '--strict',
        strict,
        '--target',
        'ES2020',
        '--module',
        'commonjs',
        '--outDir',
        temp,
        join(root, 'src/lib/ccFeriasVinculoFinanceiro.ts'),
      ],
      { cwd: temp, stdio: 'inherit' },
    )
  const { prepararMemoriaFerias: prep } = require(join(temp, 'ccFeriasTrilhaFinanceira.js'))
  const { TABELA_TRIBUTOS_13O_2026: t } = require(join(temp, 'ccTributosDecimo.js'))
  const { validarLancamentoFinanceiroFerias: validar } = require(
    join(temp, 'ccFeriasVinculoFinanceiro.js'),
  )
  const hoje = '2026-12-05',
    adm = '2024-01-01',
    periodo = '2025-01-01',
    revId = 'rev1'
  const gozo = {
    id: 'g1',
    periodo,
    inicio: '2026-12-10',
    fim: '2026-12-29',
    estado: 'programado',
    modalidade: 'individual',
  }
  const abono = { id: 'a1', periodo, dias: 10, estado: 'programado' }
  const base = {
    estado: 'confirmado',
    direito: 30,
    gozoAnterior: 0,
    abonoAnterior: 0,
    justificativa: 'Conferido',
  }
  const state = {
    versao: 1,
    admissao: adm,
    regime: 'clt',
    bases: { [periodo]: base },
    reinicios: [],
    historico: { gozos: [gozo], abonos: [abono], recessos: [], ajustes: [] },
  }
  const entrada = {
    admissao: adm,
    concessao: '2026-12-01',
    gozo: { inicio: gozo.inicio, fim: gozo.fim },
    pagamentoPrevisto: '2026-12-05',
    vigencias: [{ id: 's1', inicio: adm, valorCentavos: 235000 }],
    historico: [],
    semVariaveisConfirmado: 'Conferido',
    direitoDias: 30,
    saldoDisponivelDias: 30,
    abonoDias: 10,
    tabelas: [t],
  }
  const event = (tipo, numero, anterior, extra = {}) => ({
    tipo,
    id: 'e' + numero,
    numero,
    anterior,
    data: hoje,
    motivo: 'Teste sintético',
    ...extra,
  })
  const calc = (e = entrada) =>
    event('calculo', 1, 'base', { revisaoDireitosId: revId, abonoId: 'a1', ...prep(e) })
  const c = calc(),
    q = event('quitacao', 2, 'e1', {
      calculoId: 'e1',
      valorCentavos: c.memoria.liquidoEstimadoCentavos,
    }),
    ant = event('antecipacao', 2, 'e1', { valorCentavos: 10000 })
  const rec = (id, fields) => ({
    id,
    getString: (k) => String(fields[k] ?? ''),
    getInt: (k) => Math.trunc(fields[k]),
    getFloat: (k) => Number(fields[k]),
  })
  const row = (e, i, gozoId = 'g1') =>
    rec('row' + i, { vinculo_id: 'v1', gozo_id: gozoId, dados: JSON.stringify(e) })
  const handlers = {}
  class FrozenDate extends Date {
    static now() {
      return Date.parse(hoje + 'T15:00:00Z')
    }
  }
  vm.runInNewContext(readFileSync(join(root, 'pocketbase/hooks/cc_eventos_ferias.js'), 'utf8'), {
    Date: FrozenDate,
    BigInt: undefined,
    BadRequestError: Error,
    onRecordCreateExecute: (f) => (handlers.create = f),
    onRecordUpdateExecute: (f) => (handlers.update = f),
    onRecordDeleteExecute: (f) => (handlers.delete = f),
  })
  function call(e = c, hist = [], st = state, opts = {}) {
    let next = 0
    const fields = {
      vinculo_id: 'v1',
      origem: 'funcionario',
      pessoa_id: 'p1',
      gozo_id: 'g1',
      evento_id: e.id,
      numero: hist.length + 1,
      anterior: hist.length ? 'row' + hist.length : 'base',
      revisao_id: revId,
      operacao: 'operacao-00000001',
      referencia: hoje,
      dados: JSON.stringify(e),
      ...opts.fields,
    }
    handlers.create({
      record: rec('new', fields),
      app: {
        findRecordById: () => rec('v1', opts.part || { funcionario: 'p1', admissao: adm }),
        findRecordsByFilter: (name) => {
          if (name === 'cc_revisoes_ferias')
            return [rec(opts.rev || revId, { vinculo_id: 'v1', dados: JSON.stringify(st) })]
          if (name === 'cc_eventos_ferias')
            return hist.map((x, i) => row(x.evento || x, i + 1, x.gozoId || 'g1'))
          if (name === 'cc_revisoes_tributos_13o')
            return [rec('tab', { dados: JSON.stringify(opts.tabs ?? [t]) })]
          throw Error('Coleção inesperada ' + name)
        },
      },
      next: () => next++,
    })
    assert.equal(next, 1)
  }
  test('memória válida via hook sem BigInt', () => call())
  test('quitação válida via hook', () => call(q, [c]))
  test('antecipação válida', () => call(ant, [c]))
  test('memória adulterada', () =>
    assert.throws(() => call({ ...c, memoria: { ...c.memoria, brutoCentavos: 1 } })))
  test('valor líquido adulterado', () => assert.throws(() => call({ ...q, valorCentavos: 1 }, [c])))
  test('tabela ativa divergente', () => assert.throws(() => call(c, [], state, { tabs: [] })))
  test('tabela alterada após cálculo', () => assert.throws(() => call(q, [c], state, { tabs: [] })))
  test('revisão desatualizada', () => assert.throws(() => call(c, [], state, { rev: 'rev2' })))
  test('identidade financeira divergente', () =>
    assert.throws(() => call(c, [], state, { part: { funcionario: 'outro', admissao: adm } })))
  test('independente doméstico', () =>
    call(
      c,
      [],
      { ...state, regime: 'domestico' },
      { fields: { origem: 'colaborador' }, part: { colaborador: 'p1', admissao: adm } },
    ))
  test('sequência global saltada', () =>
    assert.throws(() => call(c, [], state, { fields: { numero: 2 } })))
  test('antecessor global divergente', () =>
    assert.throws(() => call(q, [c], state, { fields: { anterior: 'base' } })))
  test('ID de registro divergente', () =>
    assert.throws(() => call(c, [], state, { fields: { evento_id: 'outro' } })))
  test('gozo inexistente', () =>
    assert.throws(() => call(c, [], state, { fields: { gozo_id: 'outro' } })))
  test('campo estranho recusado', () => assert.throws(() => call({ ...c, pagou: true })))
  test('abono ausente', () => assert.throws(() => call({ ...c, abonoId: undefined })))
  test('saldo divergente dos direitos', () =>
    assert.throws(() =>
      call(calc({ ...entrada, saldoDisponivelDias: 30, direitoDias: 30 }), [], {
        ...state,
        bases: { [periodo]: { ...base, direito: 24 } },
      }),
    ))
  test('gozo cancelado bloqueado', () =>
    assert.throws(() =>
      call(c, [], {
        ...state,
        historico: { ...state.historico, gozos: [{ ...gozo, estado: 'cancelado' }] },
      }),
    ))
  test('anulação de gozo cancelado preserva trilha', () =>
    call(event('anulacao', 2, 'e1', { alvo: 'e1' }), [c], {
      ...state,
      historico: { ...state.historico, gozos: [{ ...gozo, estado: 'cancelado' }] },
    }))
  test('histórico quitado sem valor conhecido', () =>
    call(event('historico_quitado', 1, 'base', { valorCentavos: null, abonoId: 'a1' })))
  test('duplicidade de evento recusada', () => assert.throws(() => call(c, [c])))
  test('update bloqueado', () => assert.throws(() => handlers.update({})))
  test('delete bloqueado', () => assert.throws(() => handlers.delete({})))
  const st2 = {
    ...state,
    historico: {
      ...state.historico,
      gozos: [
        { ...gozo, inicio: '2026-12-10', fim: '2026-12-19' },
        { ...gozo, id: 'g2', inicio: '2026-12-20', fim: '2026-12-29' },
      ],
    },
  }
  const e2 = {
    ...entrada,
    gozo: { inicio: '2026-12-10', fim: '2026-12-19' },
    saldoDisponivelDias: 20,
  }
  const c2 = calc(e2)
  test('abono não duplicado entre concessões', () =>
    assert.throws(() =>
      call(
        { ...c2, id: 'e3', ...prep({ ...e2, gozo: { inicio: '2026-12-20', fim: '2026-12-29' } }) },
        [c2],
        st2,
        { fields: { gozo_id: 'g2' } },
      ),
    ))
  test('contrato TS integrado', () =>
    assert.equal(validar(state, revId, adm, hoje, [], 'g1', c, [t]).calculo.id, 'e1'))
  for (const salario of [
    162100, 235000, 330000, 499999, 500000, 500001, 550000, 650000, 735000, 735001, 800000, 1000000,
    10000000,
  ]) {
    test('paridade aritmética salário ' + salario, () =>
      call(calc({ ...entrada, vigencias: [{ ...entrada.vigencias[0], valorCentavos: salario }] })),
    )
  }
  // Regressão do transporte 1218: o servidor deve preservar false e 0, sem aceitar
  // tipos inválidos como se fossem ausentes. Cada memória válida vem do motor TS.
  test('paridade: base mensal ausente mantém false explícito', () => {
    assert.equal(c.memoria.competencias[0].conciliacaoConfirmada, false)
    call(c)
  })
  for (const origem of ['estimada', 'confirmada']) {
    for (const valorCentavos of [0, 100000]) {
      test('paridade: base ' + origem + ' ' + valorCentavos, () => {
        const evento = calc({
          ...entrada,
          outrasBasesMensais: [{ competencia: '2026-12', origem, valorCentavos }],
        })
        assert.equal(evento.memoria.competencias[0].conciliacaoConfirmada, origem === 'confirmada')
        call(evento)
      })
    }
  }
  test('paridade: mudança de ano com tabela futura ausente', () => {
    const intervalo = { inicio: '2026-12-20', fim: '2027-01-08' }
    const evento = calc({ ...entrada, gozo: intervalo })
    assert.equal(evento.memoria.competencias.length, 2)
    assert.equal(evento.memoria.competencias[1].conciliacaoConfirmada, false)
    assert.equal(evento.memoria.competencias[1].tabela, null)
    call(evento, [], {
      ...state,
      historico: { ...state.historico, gozos: [{ ...gozo, ...intervalo }] },
    })
  })
  test('paridade: parâmetros opcionais zero explícito', () =>
    call(
      calc({
        ...entrada,
        dependentes: 0,
        outrasDeducoesIrrfCentavos: 0,
        outrosFixosCentavos: 0,
        abonoJaUtilizadoDias: 0,
      }),
    ))
  for (const [campo, valor, erro] of [
    ['dependentes', false, /Dependentes inválido/],
    ['outrosFixosCentavos', '', /Outros fixos/],
    ['outrasDeducoesIrrfCentavos', false, /Deduções/],
    ['abonoJaUtilizadoDias', false, /Abono anterior inválido/],
    ['outrasBasesMensais', false, /iterable|iterável/],
  ]) {
    test('rejeição de tipo inválido em ' + campo, () => {
      const adulterado = { ...c, entrada: { ...c.entrada, [campo]: valor } }
      assert.throws(() => prep(adulterado.entrada), erro)
      assert.throws(() => call(adulterado), erro)
    })
  }
  test('memória sem booleano explícito é rejeitada', () => {
    const memoria = JSON.parse(JSON.stringify(c.memoria))
    delete memoria.competencias[0].conciliacaoConfirmada
    assert.throws(() => call({ ...c, memoria }), /Memória divergente do cálculo/)
  })
  console.log(`F3B hook/contrato: ${n - fail}/${n} aprovados; ${fail} falhas.`)
  if (fail) process.exitCode = 1
} finally {
  rmSync(temp, { recursive: true, force: true })
}
