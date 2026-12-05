/** F6B: testes de regularização de quitações históricas sem datas (runner local).
 * Usa node:sqlite (Node 22) para executar a migration 0130 e validações da lib. */
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'

const root = fileURLToPath(new URL('../', import.meta.url))
const req = createRequire(import.meta.url)
const tmp = join(root, '.tmp-ferias-f6b')

let n = 0
let fail = 0
async function test(nome, fn) {
  n++
  try {
    await fn()
    console.log('PASS ' + nome)
  } catch (e) {
    fail++
    console.error('FAIL ' + nome + ' ' + e.stack)
  }
}

// Compila a lib ccFeriasDeclaracoes.ts (com ccFeriasDireitos.ts e ccFeriasPersistencia.ts de apoio).
try {
  let tsc
  try {
    tsc = req.resolve('typescript/bin/tsc')
  } catch {}
  for (const strict of ['true', 'false']) {
    execFileSync(
      tsc ? process.execPath : 'tsc',
      [
        ...(tsc ? [tsc] : []),
        '--strict',
        strict,
        '--target',
        'ES2020',
        '--module',
        'commonjs',
        '--skipLibCheck',
        '--outDir',
        tmp,
        join(root, 'src/lib/ccFeriasDeclaracoes.ts'),
      ],
      { stdio: 'inherit' },
    )
  }
} catch (e) {
  console.error('Falha na compilação da lib F6B')
  process.exit(1)
}

const d = req(join(tmp, 'ccFeriasDeclaracoes.js'))

// ---------- Setup do SQLite com a migration 0130 ----------
const db = new DatabaseSync(':memory:')
const ctx = { app: null }
try {
  const app = {
    db: () => ({
      newQuery: (sql) => ({ execute: () => db.exec(sql) }),
    }),
    findCollectionByNameOrId: (name) => {
      if (name === 'cc_revisoes_ferias') return { id: 'rv' }
      throw new Error('no rows in result set')
    },
    save: (c) => {
      const cols = [
        'id TEXT PRIMARY KEY',
        'vinculo_id TEXT',
        'origem TEXT',
        'pessoa_id TEXT',
        'periodo TEXT',
        'tipo TEXT',
        'estado TEXT',
        'revogada_por TEXT',
        'justificativa TEXT',
        'dados TEXT',
        'numero REAL',
        'revisao_id TEXT',
        'created TEXT',
        'updated TEXT',
      ]
      db.exec(`CREATE TABLE IF NOT EXISTS ${c.name} (${cols.join(', ')})`)
    },
    delete: () => db.exec('DROP TABLE IF EXISTS cc_declaracoes_ferias'),
  }
  ctx.app = app
  const src = readFileSync(
    join(root, 'pocketbase/migrations/0130_ferias_historico_sem_datas.js'),
    'utf8',
  )
  const migrate = (up, down) => {
    ctx.up = up
    ctx.down = down
  }
  // O bundle Goja do deployer exige indentação +2 no callback; aqui é vm com globals.
  const sandbox = {
    migrate,
    Collection: class {
      constructor(cfg) {
        Object.assign(this, cfg)
      }
    },
    TextField: class {},
    NumberField: class {},
    SelectField: class {},
    JSONField: class {},
    DateField: class {},
    AutodateField: class {},
    $app: app,
    console,
  }
  vm.createContext(sandbox)
  vm.runInContext(src, sandbox)
  ctx.up(app)
} catch (e) {
  console.error('Falha na aplicação da migration 0130 no runner: ' + e.stack)
  process.exit(1)
}
const linha = (o) =>
  db
    .prepare(`SELECT * FROM cc_declaracoes_ferias WHERE origem=? AND pessoa_id=? AND numero=?`)
    .get(o.origem, o.pessoa_id, o.numero)
const inserir = (o) =>
  db
    .prepare(
      `INSERT INTO cc_declaracoes_ferias (id, vinculo_id, origem, pessoa_id, periodo, tipo, estado, revogada_por, justificativa, dados, numero, revisao_id, created, updated)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      o.id,
      o.vinculo_id,
      o.origem,
      o.pessoa_id,
      o.periodo,
      o.tipo,
      o.estado,
      o.revogada_por ?? null,
      o.justificativa,
      JSON.stringify(o.dados ?? {}),
      o.numero,
      o.revisao_id ?? null,
      o.created ?? '2026-12-05 10:00:00.000Z',
      o.updated ?? '2026-12-05 10:00:00.000Z',
    )
const base = {
  vinculo_id: 'v1',
  origem: 'funcionario',
  pessoa_id: 'p1',
  tipo: 'quitacao_total',
  estado: 'ativa',
  justificativa: 'Regularização de quitação histórica sem datas',
}
const nova = (suf, campos = {}) => ({
  ...base,
  id: 'd' + suf,
  periodo: '2024-01-01',
  numero: 1,
  dados: { tipo: 'quitacao_total', periodo: '2024-01-01', justificativa: base.justificativa },
  ...campos,
})

// ---------- Testes ----------
await test('migration cria coleção cc_declaracoes_ferias', () => {
  const row = db
    .prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name='cc_declaracoes_ferias'`)
    .get()
  assert.ok(row)
})

await test('migration cria os 2 índices únicos (idx_cc_df_seq, idx_cc_df_op)', () => {
  const ns = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type='index' AND name IN ('idx_cc_df_seq','idx_cc_df_op')`,
    )
    .all()
  assert.equal(ns.length, 2)
})

await test('migration cria os 4 triggers F6B', () => {
  const ts = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type='trigger' AND name IN ('cc_df_insert_guard','cc_df_update_guard','cc_df_delete_guard','cc_rf_declaracao_guard')`,
    )
    .all()
  assert.equal(ts.length, 4)
})

await test('permissões restritivas: updateRule e deleteRule null', () => {
  const src = readFileSync(
    join(root, 'pocketbase/migrations/0130_ferias_historico_sem_datas.js'),
    'utf8',
  )
  assert.match(src, /updateRule:\s*null/)
  assert.match(src, /deleteRule:\s*null/)
  assert.match(src, /listRule:\s*"@request\.auth\.id != ''"/)
})

await test('declaração ativa única por período (idx_cc_df_op bloqueia duplicada)', () => {
  inserir(nova('1'))
  assert.throws(() => inserir(nova('2')))
})

await test('declarações em períodos distintos coexistem', () => {
  inserir(nova('3', { periodo: '2025-01-01', numero: 2, id: 'd3' }))
  assert.ok(linha(nova('3', { numero: 2 })))
})

await test('mesma origem+pessoa_id+numero é rejeitado (idx_cc_df_seq)', () => {
  assert.throws(() => inserir(nova('4', { periodo: '2023-01-01' })))
  const r = db
    .prepare(
      `SELECT COUNT(*) AS c FROM cc_declaracoes_ferias WHERE origem='funcionario' AND pessoa_id='p1'`,
    )
    .get()
  assert.equal(r.c, 2)
})

await test('mesma sequência em pessoa distinta é aceito', () => {
  inserir(nova('5', { pessoa_id: 'p2', numero: 1, id: 'd5' }))
  assert.ok(linha(nova('5', { numero: 1 })))
})

await test('cc_df_insert_guard: numero <= 0 é rejeitado', () => {
  assert.throws(() => inserir(nova('6', { numero: 0, periodo: '2022-01-01', id: 'd6' })))
})

await test('cc_df_insert_guard: numero não subsequente é rejeitado', () => {
  assert.throws(() => inserir(nova('7', { numero: 5, periodo: '2022-01-01', id: 'd7' })))
})

await test('cc_df_update_guard: alterar conteúdo é rejeitado (imutável)', () => {
  const r = linha(nova('1'))
  assert.throws(() =>
    db.prepare(`UPDATE cc_declaracoes_ferias SET justificativa = 'outra' WHERE id = ?`).run(r.id),
  )
})

await test('cc_df_update_guard: alterar período/tipo é rejeitado', () => {
  const r = linha(nova('1'))
  assert.throws(() =>
    db.prepare(`UPDATE cc_declaracoes_ferias SET periodo = '2030-01-01' WHERE id = ?`).run(r.id),
  )
})

await test('cc_df_update_guard: revogada não volta para ativa', () => {
  const r = linha(nova('5', { numero: 1 }))
  assert.throws(() =>
    db.prepare(`UPDATE cc_declaracoes_ferias SET estado = 'ativa' WHERE id = ?`).run(r.id),
  )
})

await test('cc_df_delete_guard: exclusão é rejeitada', () => {
  const r = linha(nova('5', { numero: 1 }))
  assert.throws(() => db.prepare(`DELETE FROM cc_declaracoes_ferias WHERE id = ?`).run(r.id))
})

await test('cc_rf_declaracao_guard: revogação exige declaração ativa', () => {
  assert.throws(() =>
    inserir(
      nova('8', {
        estado: 'revogada',
        revogada_por: 'inexistente',
        periodo: '2021-01-01',
        numero: 2,
        id: 'd8',
      }),
    ),
  )
})

await test('cc_rf_declaracao_guard: revogação de pessoa distinta é rejeitada', () => {
  assert.throws(() =>
    inserir(
      nova('9', {
        estado: 'revogada',
        revogada_por: linha(nova('1')).id,
        pessoa_id: 'p2',
        periodo: '2020-01-01',
        numero: 1,
        id: 'd9',
      }),
    ),
  )
})

await test('revogação válida: novo registro imutável apontando para ativa', () => {
  const ativa = linha(nova('1'))
  inserir(
    nova('10', {
      estado: 'revogada',
      revogada_por: ativa.id,
      numero: 3,
      id: 'd10',
    }),
  )
  const r = linha(nova('10', { numero: 3 }))
  assert.equal(r.estado, 'revogada')
  assert.equal(r.revogada_por, ativa.id)
})

await test('baseDeclaravel exige base confirmada na revisão vigente', () => {
  const bases = {
    '2024-01-01': {
      estado: 'confirmado',
      direito: 30,
      gozoAnterior: 0,
      abonoAnterior: 0,
      justificativa: 'x',
    },
    '2025-01-01': { estado: 'desconhecido' },
  }
  assert.doesNotThrow(() => d.baseDeclaravel(bases, '2024-01-01'))
  assert.throws(() => d.baseDeclaravel(bases, '2025-01-01'), /base confirmada/)
  assert.throws(() => d.baseDeclaravel(bases, '2026-01-01'), /base confirmada/)
})

await test('prepararDeclaracaoFerias monta corpo válido', () => {
  const body = d.prepararDeclaracaoFerias(
    {
      vinculo_id: 'v1',
      origem: 'funcionario',
      pessoa_id: 'p1',
      periodo: '2024-01-01',
      tipo: 'quitacao_parcial',
      justificativa: 'Documento arquivado',
    },
    1,
    'externo-1',
  )
  assert.equal(body.tipo, 'quitacao_parcial')
  assert.equal(body.estado, 'ativa')
  assert.equal(body.id, 'externo-1')
  assert.equal(body.numero, 1)
  assert.equal(body.dados.periodo, '2024-01-01')
})

await test('prepararDeclaracaoFerias recusa tipo inválido', () => {
  assert.throws(() =>
    d.prepararDeclaracaoFerias(
      {
        vinculo_id: 'v1',
        origem: 'funcionario',
        pessoa_id: 'p1',
        periodo: '2024-01-01',
        tipo: 'outro',
        justificativa: 'x',
      },
      1,
      'x',
    ),
  )
})

await test('prepararDeclaracaoFerias recusa campos inválidos', () => {
  assert.throws(() => d.prepararDeclaracaoFerias({ vinculo_id: 'v1' }, 1, 'x'))
  assert.throws(() =>
    d.prepararDeclaracaoFerias(
      {
        vinculo_id: 'v1',
        origem: 'funcionario',
        pessoa_id: 'p1',
        periodo: 'data-invalida',
        tipo: 'quitacao_total',
        justificativa: 'x',
      },
      1,
      'x',
    ),
  )
})

await test('prepararRevogacaoDeclaracao exige declaração ativa', () => {
  const original = { ...nova('1'), estado: 'revogada' }
  assert.throws(() => d.prepararRevogacaoDeclaracao(original, 'Revisão de erro', 'r1', 2))
  const ativa = nova('1')
  const r = d.prepararRevogacaoDeclaracao(ativa, 'Revisão de erro', 'r1', 2)
  assert.equal(r.tipo, ativa.tipo)
  assert.equal(r.periodo, ativa.periodo)
})

await test('declaracaoAtiva retorna apenas ativa do período', () => {
  const decls = [
    { ...nova('1'), estado: 'revogada' },
    nova('3', { periodo: '2025-01-01', numero: 2, id: 'd3' }),
  ]
  assert.equal(d.declaracaoAtiva(decls, '2024-01-01'), null)
  const ativa = d.declaracaoAtiva(decls, '2025-01-01')
  assert.equal(ativa.id, 'd3')
})

await test('situacaoDeclaracao consolida estado por período', () => {
  const decls = [
    { ...nova('1'), estado: 'revogada' },
    nova('3', { periodo: '2025-01-01', numero: 2, id: 'd3' }),
  ]
  const rev = d.situacaoDeclaracao(decls, '2024-01-01')
  assert.equal(rev.declarada, false)
  assert.equal(rev.revogada, true)
  const at = d.situacaoDeclaracao(decls, '2025-01-01')
  assert.equal(at.declarada, true)
  assert.equal(at.id, 'd3')
  const nenhum = d.situacaoDeclaracao(decls, '2019-01-01')
  assert.equal(nenhum.declarada, false)
  assert.equal(nenhum.revogada, false)
})

await test('declaração não cria gozo, valor ou data de pagamento', () => {
  // A lib não exporta nenhum criador de eventos financeiros nem de gozo.
  const src = readFileSync(join(root, 'src/lib/ccFeriasDeclaracoes.ts'), 'utf8')
  assert.ok(!src.includes('cc_eventos_ferias'))
  assert.ok(!src.includes('cc_revisoes_ferias'))
  assert.ok(!src.includes('cc_participantes'))
  assert.ok(!src.includes('cc_contracheques'))
})

await test('saldo permanece inalterado (lib não altera bases/historico)', () => {
  const bases = {
    '2024-01-01': {
      estado: 'confirmado',
      direito: 30,
      gozoAnterior: 0,
      abonoAnterior: 0,
      justificativa: 'x',
    },
  }
  const antes = JSON.stringify(bases)
  d.baseDeclaravel(bases, '2024-01-01')
  d.prepararDeclaracaoFerias(
    {
      vinculo_id: 'v1',
      origem: 'funcionario',
      pessa_id: 'p1',
      periodo: '2024-01-01',
      tipo: 'quitacao_total',
      justificativa: 'x',
    },
    1,
    'x',
  )
  assert.equal(JSON.stringify(bases), antes)
})

await test('ausência de declaração não implica inadimplência (situacaoDeclaracao não infera pagamento)', () => {
  const r = d.situacaoDeclaracao([], '2024-01-01')
  assert.equal(r.declarada, false)
  assert.equal(r.revogada, false)
  // Nenhum campo de "inadimplente"/"nao_pago" existe na lib.
  const src = readFileSync(join(root, 'src/lib/ccFeriasDeclaracoes.ts'), 'utf8')
  assert.ok(!src.includes('inadimplente'))
  assert.ok(!src.includes('nao_pago'))
})

await test('prepararDeclaracaoFerias preserva operadores ?? e ?. (sem substituição semântica)', () => {
  const src = readFileSync(join(root, 'src/lib/ccFeriasDeclaracoes.ts'), 'utf8')
  assert.ok(!src.includes('??').match === undefined)
  const ok = /d\?\.id|d\?\./.test(src) || /\?\?/.test(src)
  assert.ok(ok)
})

await test('lib sem I/O (sem import de pocketbase)', () => {
  const src = readFileSync(join(root, 'src/lib/ccFerjaDeclaracoes.ts'), 'utf8')
  assert.ok(!src.includes("from '@/lib/pocketbase/client'"))
})

await test('lib de serviço delega gravação ao PocketBase com requestKey null e sem retry', () => {
  const src = readFileSync(join(root, 'src/services/ccFeriasDeclaracoes.ts'), 'utf8')
  assert.ok(src.includes('requestKey: null'))
  assert.ok(!src.includes('retry'))
  assert.ok(!src.includes('while'))
  assert.ok(!src.includes('for (let i = 0; i < 3'))
})

await test('componente FeriasDeclaracao montado em Ferias.tsx', () => {
  const src = readFileSync(join(root, 'src/components/contracheques/Ferias.tsx'), 'utf8')
  assert.ok(src.includes('import FeriasDeclaracao from'))
  assert.ok(src.includes('<FeriasDeclaracao'))
})

await test('FeriasResumo.tsx exibe declaração ativa para períodos sem datas', () => {
  const src = readFileSync(join(root, 'src/components/contracheques/FeriasResumo.tsx'), 'utf8')
  assert.ok(src.includes('situacaoDeclaracao'))
  assert.ok(src.includes('não implica inadimplência'))
})

await test('identidade (origem, pessoa_id, vinculo_id) preservada no corpo', () => {
  const body = d.prepararDeclaracaoFerias(
    {
      vinculo_id: 'vABC',
      origem: 'colaborador',
      pessoa_id: 'pXYZ',
      periodo: '2024-01-01',
      tipo: 'quitacao_total',
      justificativa: 'doc',
    },
    7,
    'ext',
  )
  assert.equal(body.vinculo_id, 'vABC')
  assert.equal(body.origem, 'colaborador')
  assert.equal(body.pessoa_id, 'pXYZ')
  assert.equal(body.numero, 7)
})

await test('revogação preserva identidade e justificativa própria', () => {
  const ativa = nova('1')
  const r = d.prepararRevogacaoDeclaracao(ativa, 'Correção após conferência', 'r2', 4)
  assert.equal(r.vinculo_id, ativa.vinculo_id)
  assert.equal(r.origem, ativa.origem)
  assert.equal(r.pessoa_id, ativa.pessoa_id)
  assert.equal(r.periodo, ativa.periodo)
  assert.equal(r.justificativa, 'Correção após conferência')
})

await test('cc_df_insert_guard: identidade divergente de cc_revisoes_ferias é rejeitada', () => {
  // O trigger exige que cc_revisoes_ferias tenha registro com mesma identidade.
  db.exec(
    `CREATE TABLE IF NOT EXISTS cc_revisoes_ferias (id TEXT PRIMARY KEY, origem TEXT, pessoa_id TEXT, numero REAL)`,
  )
  db.prepare(
    `INSERT INTO cc_revisoes_ferias (id, origem, pessoa_id, numero) VALUES ('r1', 'funcionario', 'p1', 1)`,
  ).run()
  // p2 não tem revisão: criação nova em p2 agora deve falhar.
  assert.throws(() =>
    inserir(
      nova('11', {
        pessoa_id: 'p2',
        numero: 2,
        periodo: '2020-01-01',
        id: 'd11',
      }),
    ),
  )
})

await test('declaração com revisão vigente existente é aceita (identidade confirmada)', () => {
  inserir(
    nova('12', {
      periodo: '2019-01-01',
      numero: 3,
      id: 'd12',
    }),
  )
  assert.ok(linha(nova('12', { numero: 3 })))
})

console.log('')
console.log(`F6B: ${n - fail}/${n} testes`)
db.close()
rmSync(tmp, { recursive: true, force: true })
if (fail) process.exit(1)
