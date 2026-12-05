/** F3A: testes isolados do contrato, hook e declaração de migration (sem PocketBase real). */
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import vm from 'node:vm'
const root = fileURLToPath(new URL('../', import.meta.url)),
  temp = mkdtempSync(join(tmpdir(), 'ferias-f3a-'))
const require = createRequire(import.meta.url)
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
try {
  let localTsc
  try {
    localTsc = require.resolve('typescript/bin/tsc')
  } catch {}
  const compiler = process.env.TSC_PATH || (localTsc ? process.execPath : 'tsc'),
    prefix = !process.env.TSC_PATH && localTsc ? [localTsc] : []
  for (const strict of ['true', 'false'])
    execFileSync(
      compiler,
      [
        ...prefix,
        '--strict',
        strict,
        '--target',
        'ES2018',
        '--module',
        'commonjs',
        '--outDir',
        temp,
        ...['ccFeriasDireitos', 'ccFeriasPersistencia'].map((n) =>
          join(root, 'src/lib', n + '.ts'),
        ),
      ],
      { cwd: temp, stdio: 'inherit' },
    )
  const m = require(join(temp, 'ccFeriasPersistencia.js')),
    today = '2026-12-05',
    adm = '2023-09-09',
    key = '2025-09-09'
  const base = {
    estado: 'confirmado',
    direito: 30,
    gozoAnterior: 0,
    abonoAnterior: 0,
    justificativa: 'Conferido',
  }
  const g = {
    id: 'gozo1',
    periodo: key,
    inicio: '2026-12-10',
    fim: '2026-12-24',
    estado: 'programado',
    modalidade: 'individual',
  }
  const a = { id: 'abono1', periodo: key, dias: 10, estado: 'programado' }
  const r = { id: 'recesso1', inicio: '2025-12-23', fim: '2026-01-03', estado: 'efetivado' }
  const adj = {
    id: 'ajuste1',
    periodo: key,
    dias: -12,
    justificativa: 'Controle interno',
    recessoId: r.id,
  }
  const s = (b = {}, h = {}, extra = {}) => ({
    versao: 1,
    admissao: adm,
    regime: 'clt',
    bases: b,
    historico: { gozos: [], abonos: [], recessos: [], ajustes: [], ...h },
    reinicios: [],
    ...extra,
  })
  const v = (x) => m.validarEstadoFerias(x, today, adm),
    ok = (x) => assert.doesNotThrow(() => v(x)),
    no = (x) => assert.throws(() => v(x))
  test('histórico desconhecido permanece nulo', () => assert.equal(v(s()).saldos[key], null))
  test('direito confirmado', () => assert.equal(v(s({ [key]: base })).saldos[key].saldoLegal, 30))
  test('regime doméstico', () => ok(s({}, {}, { regime: 'domestico' })))
  test('admissão divergente', () => no(s({}, {}, { admissao: '2024-01-01' })))
  test('regime inválido', () => no(s({}, {}, { regime: 'outro' })))
  test('versão inválida', () => no(s({}, {}, { versao: 2 })))
  test('dados financeiros fora do escopo', () => no(s({}, {}, { pagamentos: [] })))
  test('base impossível', () => no(s({ [key]: { ...base, gozoAnterior: 31 } })))
  test('base com abono excedido', () =>
    no(s({ [key]: { ...base, direito: 18, abonoAnterior: 7 } })))
  test('base em período inexistente', () => no(s({ '2020-01-01': base })))
  test('gozo com reserva', () =>
    assert.equal(v(s({ [key]: base }, { gozos: [g] })).saldos[key].disponivelProgramar, 15))
  test('gozo mais abono', () =>
    assert.equal(
      v(s({ [key]: base }, { gozos: [g], abonos: [a] })).saldos[key].disponivelProgramar,
      5,
    ))
  test('gozo sem base', () => no(s({}, { gozos: [g] })))
  test('abono sem base', () => no(s({}, { abonos: [a] })))
  test('gozo futuro efetivado', () =>
    no(s({ [key]: base }, { gozos: [{ ...g, estado: 'efetivado' }] })))
  test('data inválida', () => no(s({ [key]: base }, { gozos: [{ ...g, fim: '2026-02-30' }] })))
  test('sobreposição', () =>
    no(
      s(
        { [key]: base },
        { gozos: [g], recessos: [{ ...r, inicio: g.inicio, fim: g.fim, estado: 'programado' }] },
      ),
    ))
  test('excesso de saldo', () => no(s({ [key]: { ...base, gozoAnterior: 20 } }, { gozos: [g] })))
  test('coletivas ainda bloqueadas', () =>
    no(s({ [key]: base }, { gozos: [{ ...g, modalidade: 'coletiva' }] })))
  test('ajuste recesso não reduz direito legal', () => {
    const t = v(s({ [key]: base }, { recessos: [r], ajustes: [adj] })).saldos[key]
    assert.equal(t.saldoLegal, 30)
    assert.equal(t.saldoAdministrativo, 18)
  })
  test('ajuste recesso duplicado', () =>
    no(s({ [key]: base }, { recessos: [r], ajustes: [adj, { ...adj, id: 'a2' }] })))
  test('ajuste em aquisição registrável', () =>
    ok(s({}, { recessos: [r], ajustes: [{ ...adj, periodo: '2026-09-09' }] })))
  test('cancelamento inválido string', () =>
    no(s({ [key]: base }, { recessos: [r], ajustes: [{ ...adj, cancelado: 'true' }] })))
  test('evento duplicado', () => no(s({ [key]: base }, { gozos: [g, { ...g }] })))
  const old = s({ [key]: base }, { gozos: [g] })
  test('cancelamento de programação', () =>
    m.validarTransicaoFerias(old, s({ [key]: base }, { gozos: [{ ...g, estado: 'cancelado' }] })))
  test('evento não pode desaparecer', () =>
    assert.throws(() => m.validarTransicaoFerias(old, s({ [key]: base }))))
  test('evento não pode mudar datas', () =>
    assert.throws(() =>
      m.validarTransicaoFerias(old, s({ [key]: base }, { gozos: [{ ...g, fim: '2026-12-25' }] })),
    ))
  test('evento cancelado não reativa', () =>
    assert.throws(() =>
      m.validarTransicaoFerias(s({ [key]: base }, { gozos: [{ ...g, estado: 'cancelado' }] }), old),
    ))
  test('revisão idêntica rejeitada', () =>
    assert.throws(() => m.validarTransicaoFerias(old, structuredClone(old))))
  test('base corrigida preserva versão anterior', () =>
    m.validarTransicaoFerias(
      old,
      s({ [key]: { ...base, justificativa: 'Conferência nova' } }, { gozos: [g] }),
    ))
  test('ajuste cancelado não reativa', () =>
    assert.throws(() =>
      m.validarTransicaoFerias(
        s({ [key]: base }, { recessos: [r], ajustes: [{ ...adj, cancelado: true }] }),
        s({ [key]: base }, { recessos: [r], ajustes: [adj] }),
      ),
    ))
  // Hook real, com SDK simulado. Data fixa para testes reprodutíveis.
  class Clock extends Date {
    static now() {
      return Date.parse(today + 'T15:00:00Z')
    }
  }
  const hooks = {},
    source = readFileSync(join(root, 'pocketbase/hooks/cc_revisoes_ferias.js'), 'utf8')
  vm.runInNewContext(source, {
    Date: Clock,
    onRecordCreateExecute: (f) => (hooks.create = f),
    onRecordUpdateExecute: (f) => (hooks.update = f),
    onRecordDeleteExecute: (f) => (hooks.delete = f),
    BadRequestError: Error,
  })
  function record(d) {
    return {
      id: d.id,
      getString: (k) => String(d[k] ?? ''),
      getInt: (k) => Math.trunc(d[k] || 0),
      getFloat: (k) => Number(d[k] || 0),
    }
  }
  const row = {
    vinculo_id: 'v1',
    origem: 'funcionario',
    pessoa_id: 'p1',
    numero: 1,
    anterior: 'base',
    operacao: 'operacao-00000001',
    referencia: today,
    motivo: 'Conferência inicial',
    dados: JSON.stringify(old),
  }
  const run = (extra = {}, vinculo = { funcionario: 'p1', admissao: adm }, historico = []) => {
    let count = 0
    hooks.create({
      record: record({ ...row, ...extra }),
      app: {
        findRecordById: () => record(vinculo),
        findRecordsByFilter: () => historico.map(record),
      },
      next: () => count++,
    })
    assert.equal(count, 1)
  }
  test('hook primeira revisão funcionário', () => run())
  test('hook primeira revisão independente', () =>
    run({ origem: 'colaborador' }, { colaborador: 'p1', admissao: adm }))
  test('hook identidade divergente', () => assert.throws(() => run({ pessoa_id: 'p2' })))
  test('hook dupla relação', () =>
    assert.throws(() => run({}, { funcionario: 'p1', colaborador: 'p1', admissao: adm })))
  test('hook admissão divergente', () =>
    assert.throws(() => run({}, { funcionario: 'p1', admissao: '2024-01-01' })))
  test('hook referência vencida', () => assert.throws(() => run({ referencia: '2026-12-04' })))
  test('hook JSON inválido', () => assert.throws(() => run({ dados: '{' })))
  test('hook operação inválida', () => assert.throws(() => run({ operacao: 'a' })))
  test('hook falta motivo', () => assert.throws(() => run({ motivo: '' })))
  test('hook revisão concorrente', () =>
    assert.throws(() => run({}, undefined, [{ ...row, id: 'r1' }])))
  test('hook segunda revisão válida', () =>
    run(
      {
        numero: 2,
        anterior: 'r1',
        operacao: 'operacao-00000002',
        dados: JSON.stringify(s({ [key]: base }, { gozos: [{ ...g, estado: 'cancelado' }] })),
      },
      undefined,
      [{ ...row, id: 'r1' }],
    ))
  test('hook atualização bloqueada', () => assert.throws(() => hooks.update({})))
  test('hook exclusão bloqueada', () => assert.throws(() => hooks.delete({})))
  // Declaração da migration capturada sem banco. SQL real é testado separadamente.
  let migration, down, col
  const queries = []
  vm.runInNewContext(
    readFileSync(join(root, 'pocketbase/migrations/0127_create_cc_revisoes_ferias.js'), 'utf8'),
    {
      migrate: (up, d) => {
        migration = up
        down = d
      },
      Collection: class {
        constructor(d) {
          Object.assign(this, d)
        }
      },
    },
  )
  const regra =
    "@request.auth.id != '' && (@request.auth.id = 'yxubawrt8aser8k' || @request.auth.email = 'escritorio@advocaciagasparotto.com.br')"
  const app = {
    findCollectionByNameOrId: () => ({
      fields: { getByName: () => ({}) },
      listRule: regra,
      viewRule: regra,
      createRule: regra,
    }),
    save: (c) => {
      col = c
    },
    db: () => ({ newQuery: (q) => ({ execute: () => queries.push(q) }) }),
  }
  test('migration cria somente coleção nova e três triggers', () => {
    migration(app)
    assert.equal(col.name, 'cc_revisoes_ferias')
    assert.equal(queries.length, 3)
    assert.equal(col.updateRule, null)
    assert.equal(col.deleteRule, null)
    assert.equal(col.createRule, regra)
  })
  test('migration bloqueia acesso de origem divergente', () =>
    assert.throws(() =>
      migration({
        ...app,
        findCollectionByNameOrId: () => ({ fields: { getByName: () => ({}) }, listRule: '' }),
      }),
    ))
  test('migration bloqueia campo ausente', () =>
    assert.throws(() =>
      migration({
        ...app,
        findCollectionByNameOrId: () => ({ fields: { getByName: () => null } }),
      }),
    ))
  test('down destrutivo bloqueado', () => assert.throws(() => down()))
} finally {
  rmSync(temp, { recursive: true, force: true })
}
console.log(`F3A: ${total - fail}/${total} aprovados; ${fail} falhas.`)
process.exitCode = fail ? 1 : 0
