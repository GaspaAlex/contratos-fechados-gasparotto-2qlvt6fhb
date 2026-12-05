/** F6B — contrato e SQL reais em SQLite descartável. Sem rede. */
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { DatabaseSync } from 'node:sqlite'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../', import.meta.url)),
  req = createRequire(import.meta.url),
  tmp = mkdtempSync(join(tmpdir(), 'ferias-f6b-'))
let n = 0,
  fail = 0
async function test(name, fn) {
  n++
  try {
    await fn()
    console.log('PASS ' + name)
  } catch (e) {
    fail++
    console.error('FAIL ' + name + ' ' + e.stack)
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
        join(root, 'src/lib/ccFeriasDeclaracoes.ts'),
      ],
      { stdio: 'inherit' },
    )
  const lib = req(join(tmp, 'ccFeriasDeclaracoes.js')),
    vis = req(join(tmp, 'ccFeriasVisao.js'))
  const i = { vinculo_id: 'v1', origem: 'funcionario', pessoa_id: 'p1' },
    adm = '2024-01-01',
    hoje = '2026-12-05',
    periodo = '2025-01-01',
    motivo = 'Conferência documental',
    op = 'operacao-000000001'
  const estado = vis.estadoInicialFerias(adm, 'clt')
  estado.bases[periodo] = {
    estado: 'confirmado',
    direito: 30,
    gozoAnterior: 20,
    abonoAnterior: 0,
    justificativa: motivo,
  }
  const rev = (s = estado, id = 'rev1') => ({
    ...i,
    id,
    numero: 1,
    anterior: 'base',
    operacao: op,
    referencia: hoje,
    motivo,
    dados: JSON.stringify(s),
  })
  const preparar = (linhas = [], situacao = 'quitado', s = estado) =>
    lib.prepararDeclaracao(
      i,
      adm,
      rev(s),
      hoje,
      periodo,
      linhas,
      situacao,
      motivo,
      linhas.length ? 'operacao-000000002' : op,
    )
  const entrada = preparar(),
    d1 = { ...entrada, id: 'd1', created: hoje },
    d2 = { ...preparar([d1], 'revogado'), id: 'd2', created: hoje }
  await test('base histórica real sem datas', () =>
    assert.deepEqual(lib.baseDeclaravel(i, adm, rev(), hoje, periodo), {
      direito: 30,
      gozo_anterior: 20,
      abono_anterior: 0,
    }))
  await test('declaração não cria gozo, valor ou data de pagamento', () => {
    assert.equal(entrada.situacao, 'quitado')
    assert.equal(entrada.numero, 1)
    assert.equal(entrada.anterior, 'base')
    for (const k of ['valorCentavos', 'data', 'gozo_id', 'pagamento']) assert.ok(!(k in entrada))
    assert.deepEqual(estado.historico.gozos, [])
  })
  await test('saldo permanece inalterado', () =>
    assert.equal(vis.projetarFerias(i, adm, rev(), hoje).saldos[periodo].saldoLegal, 10))
  await test('ausência de declaração não implica inadimplência', () =>
    assert.equal(lib.lerDeclaracoes(i, periodo, []), null))
  await test('revogação preserva cadeia', () => {
    assert.equal(d2.anterior, d1.id)
    assert.equal(lib.lerDeclaracoes(i, periodo, [d1, d2]).situacao, 'revogado')
  })
  await test('não aceita quitação duplicada', () => assert.throws(() => preparar([d1])))
  await test('não revoga inexistente', () => assert.throws(() => preparar([], 'revogado')))
  await test('não aceita base sem dias históricos', () => {
    const s = structuredClone(estado)
    s.bases[periodo].gozoAnterior = 0
    assert.throws(() => preparar([], 'quitado', s))
  })
  await test('base desconhecida recusada', () => {
    const s = structuredClone(estado)
    s.bases[periodo] = { estado: 'desconhecido' }
    assert.throws(() => preparar([], 'quitado', s))
  })
  await test('identidade divergente recusada', () =>
    assert.throws(() => lib.lerDeclaracoes(i, periodo, [{ ...d1, pessoa_id: 'p2' }])))
  await test('lacuna sequencial recusada', () =>
    assert.throws(() => lib.lerDeclaracoes(i, periodo, [{ ...d1, numero: 2 }])))
  await test('anterior divergente recusado', () =>
    assert.throws(() => lib.lerDeclaracoes(i, periodo, [d1, { ...d2, anterior: 'x' }])))
  await test('justificativa insuficiente recusada', () =>
    assert.throws(() =>
      lib.prepararDeclaracao(i, adm, rev(), hoje, periodo, [], 'quitado', 'x', op),
    ))
  await test('operações repetidas recusadas', () =>
    assert.throws(() =>
      lib.prepararDeclaracao(i, adm, rev(), hoje, periodo, [d1], 'revogado', motivo, op),
    ))
  let up,
    col,
    queries = [],
    bloqueada,
    antiga = {
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: null,
      deleteRule: null,
    }
  vm.runInNewContext(
    readFileSync(join(root, 'pocketbase/migrations/0131_ferias_corrigir_declaracoes.js'), 'utf8'),
    {
      migrate: (f) => (up = f),
      Collection: class {
        constructor(d) {
          Object.assign(this, d)
        }
      },
    },
  )
  const appMock = {
    findCollectionByNameOrId: (n) =>
      n === 'cc_declaracoes_ferias' ? antiga : { fields: { getByName: () => ({}) } },
    findRecordsByFilter: () => [],
    save: (c) => {
      if (c === antiga) bloqueada = { ...c }
      else col = c
    },
    db: () => ({ newQuery: (q) => ({ execute: () => queries.push(q) }) }),
  }
  up(appMock)
  const setup = () => {
    const db = new DatabaseSync(':memory:')
    db.exec(
      'CREATE TABLE cc_participantes(id TEXT PRIMARY KEY,funcionario TEXT,colaborador TEXT,admissao TEXT);CREATE TABLE cc_revisoes_ferias(id TEXT PRIMARY KEY,vinculo_id TEXT,origem TEXT,pessoa_id TEXT,numero INTEGER,dados TEXT)',
    )
    db.exec(
      'CREATE TABLE cc_declaracoes_ferias_v2(id TEXT PRIMARY KEY,' +
        col.fields
          .map((f) => f.name + ' ' + (f.type === 'number' ? 'INTEGER' : 'TEXT') + ' NOT NULL')
          .join(',') +
        ')',
    )
    for (const q of [...col.indexes, ...queries]) db.exec(q)
    db.exec(
      "INSERT INTO cc_participantes VALUES('v1','p1','','2024-01-01'),('v2','','p2','2024-01-01')",
    )
    const inserirRevisao = (r = rev()) =>
      db
        .prepare('INSERT INTO cc_revisoes_ferias VALUES(?,?,?,?,?,?)')
        .run(r.id, r.vinculo_id, r.origem, r.pessoa_id, r.numero, r.dados)
    inserirRevisao()
    const inserir = (d = d1) => {
      const v = { ...d, updated: hoje }
      db.prepare(
        'INSERT INTO cc_declaracoes_ferias_v2(' +
          Object.keys(v).join(',') +
          ') VALUES(' +
          Object.keys(v)
            .map(() => '?')
            .join(',') +
          ')',
      ).run(...Object.values(v))
    }
    return { db, inserir, inserirRevisao }
  }
  const sql = async (name, fn) =>
    test('SQL ' + name, () => {
      const s = setup()
      try {
        fn(s)
      } finally {
        s.db.close()
      }
    })
  await sql('declaração válida', (s) => {
    s.inserir()
    assert.equal(s.db.prepare('SELECT count(*) n FROM cc_declaracoes_ferias_v2').get().n, 1)
  })
  await sql('revogação válida', (s) => {
    s.inserir()
    s.inserir(d2)
  })
  await sql('sequência concorrente bloqueada', (s) => {
    s.inserir()
    assert.throws(() => s.inserir({ ...d1, id: 'outra', operacao: 'outra-operacao-1234' }))
  })
  await sql('quitado duplicado bloqueado', (s) => {
    s.inserir()
    assert.throws(() => s.inserir({ ...d2, situacao: 'quitado' }))
  })
  await sql('revogação sem declaração bloqueada', (s) =>
    assert.throws(() => s.inserir({ ...d1, situacao: 'revogado' })),
  )
  await sql('snapshot adulterado bloqueado', (s) =>
    assert.throws(() => s.inserir({ ...d1, gozo_anterior: 21 })),
  )
  await sql('identidade divergente bloqueada', (s) =>
    assert.throws(() => s.inserir({ ...d1, vinculo_id: 'v2' })),
  )
  await sql('período sem base bloqueado', (s) =>
    assert.throws(() => s.inserir({ ...d1, periodo: '2024-01-01' })),
  )
  await sql('revisão antiga bloqueada', (s) => {
    s.inserirRevisao({ ...rev(estado, 'rev2'), numero: 2 })
    assert.throws(() => s.inserir())
  })
  await sql('base alterada após declaração bloqueada', (s) => {
    s.inserir()
    const e = structuredClone(estado)
    e.bases[periodo].gozoAnterior = 15
    assert.throws(() => s.inserirRevisao({ ...rev(e, 'rev2'), numero: 2 }))
  })
  await sql('base alterada antes da declaração bloqueia declaração antiga', (s) => {
    const e = structuredClone(estado)
    e.bases[periodo].gozoAnterior = 15
    s.inserirRevisao({ ...rev(e, 'rev2'), numero: 2 })
    assert.throws(() => s.inserir())
  })
  await sql('revisão sem alteração de dias permitida', (s) => {
    s.inserir()
    s.inserirRevisao({ ...rev(estado, 'rev2'), numero: 2 })
  })
  await sql('revogação libera correção de base', (s) => {
    s.inserir()
    s.inserir(d2)
    const e = structuredClone(estado)
    e.bases[periodo].gozoAnterior = 15
    s.inserirRevisao({ ...rev(e, 'rev2'), numero: 2 })
  })
  await sql('update bloqueado', (s) => {
    s.inserir()
    assert.throws(() => s.db.exec("UPDATE cc_declaracoes_ferias_v2 SET motivo='alterado'"))
  })
  await sql('delete bloqueado', (s) => {
    s.inserir()
    assert.throws(() => s.db.exec('DELETE FROM cc_declaracoes_ferias_v2'))
  })
  await test('regras de acesso e quatro triggers', () => {
    assert.equal(col.updateRule, null)
    assert.equal(col.deleteRule, null)
    assert.equal(col.listRule, col.createRule)
    assert.equal(queries.length, 4)
    assert.equal(col.indexes.length, 2)
  })
  await test('colecao antiga isolada por todas as regras', () => {
    for (const k of ['listRule', 'viewRule', 'createRule', 'updateRule', 'deleteRule'])
      assert.equal(bloqueada[k], null)
  })
  await test('colecao antiga com registros impede criacao da nova', () => {
    let novas = 0
    assert.throws(
      () =>
        up({
          ...appMock,
          findRecordsByFilter: () => [{ id: 'preservar' }],
          save: (c) => {
            if (c !== antiga) novas++
          },
        }),
      /contem registros/,
    )
    assert.equal(novas, 0)
  })
  await test('permissao da nova colecao restrita ao gestor e escritorio', () => {
    assert.equal(col.listRule, col.viewRule)
    assert.equal(col.listRule, col.createRule)
    assert.match(col.listRule, /auth.id =/)
    assert.match(col.listRule, /auth.email =/)
    assert.notEqual(col.listRule, "@request.auth.id != ''")
  })
  let ts
  try {
    ts = req('typescript')
  } catch {
    ts = req(join(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim(), 'typescript'))
  }
  const transpilar = (arquivo) =>
    ts.transpileModule(readFileSync(join(root, arquivo), 'utf8'), {
      fileName: arquivo,
      reportDiagnostics: true,
      compilerOptions: {
        jsx: ts.JsxEmit.ReactJSX,
        target: ts.ScriptTarget.ES2020,
        module: ts.ModuleKind.CommonJS,
      },
    })
  for (const arquivo of [
    'src/components/contracheques/Ferias.tsx',
    'src/components/contracheques/FeriasDeclaracao.tsx',
    'src/components/contracheques/FeriasResumo.tsx',
    'src/services/ccFeriasDeclaracoes.ts',
  ])
    await test('transpilação ' + arquivo, () =>
      assert.equal(
        transpilar(arquivo).diagnostics.filter((d) => d.category === ts.DiagnosticCategory.Error)
          .length,
        0,
      ),
    )
  const service = { exports: {} },
    chamadas = []
  let linhas = [],
    atual = rev(),
    autorizado = true
  const mockpb = {
    authStore: { isValid: true, record: {} },
    filter: () => '',
    collection: () => ({
      getFullList: async () => {
        chamadas.push('list')
        return linhas
      },
      create: async (e) => {
        chamadas.push('create')
        return e
      },
    }),
  }
  vm.runInNewContext(
    '(function(require,module,exports){' +
      transpilar('src/services/ccFeriasDeclaracoes.ts').outputText +
      '\n})',
    { crypto: { randomUUID: () => op } },
  )(
    (name) =>
      ({
        '@/lib/pocketbase/client': { default: mockpb },
        '@/lib/contrachequesAuth': {
          verificarAcessoContracheques: () => (autorizado ? 'autorizado' : 'nao_autorizado'),
        },
        '@/lib/ccFeriasVisao': { ...vis, hojeFerias: () => hoje },
        '@/lib/ccFeriasDeclaracoes': lib,
        '@/services/ccFerias': {
          buscarRevisaoFerias: async () => {
            chamadas.push('rev')
            return atual
          },
        },
      })[name],
    service,
    service.exports,
  )
  const svc = service.exports
  await test('serviço consulta sem gravação', async () => {
    chamadas.length = 0
    await svc.listarDeclaracoesFerias(i, periodo)
    assert.deepEqual(chamadas, ['list'])
  })
  await test('serviço grava só por ação explícita', async () => {
    chamadas.length = 0
    await svc.registrarDeclaracaoFerias(i, adm, rev(), periodo, [], 'quitado', motivo)
    assert.deepEqual(chamadas, ['rev', 'list', 'create'])
  })
  await test('serviço recusa revisão desatualizada', async () => {
    chamadas.length = 0
    atual = rev(estado, 'rev2')
    await assert.rejects(
      svc.registrarDeclaracaoFerias(i, adm, rev(), periodo, [], 'quitado', motivo),
    )
    assert.deepEqual(chamadas, ['rev'])
    atual = rev()
  })
  await test('serviço recusa trilha concorrente', async () => {
    chamadas.length = 0
    linhas = [d1]
    await assert.rejects(
      svc.registrarDeclaracaoFerias(i, adm, rev(), periodo, [], 'quitado', motivo),
    )
    assert.deepEqual(chamadas, ['rev', 'list'])
    linhas = []
  })
  await test('serviço recusa acesso não autorizado', async () => {
    chamadas.length = 0
    autorizado = false
    await assert.rejects(svc.listarDeclaracoesFerias(i, periodo))
    assert.deepEqual(chamadas, [])
  })
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
console.log(`F6B: ${n - fail}/${n} aprovados; ${fail} falhas.`)
if (fail) process.exitCode = 1
