/** F3B — índices e triggers efetivos da migration, SQLite descartável (Node 22.13+). */
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
const db = new DatabaseSync(':memory:')
let up,
  colecao,
  queries = [],
  n = 0
vm.runInNewContext(
  readFileSync(
    new URL('../pocketbase/migrations/0128_create_cc_eventos_ferias.js', import.meta.url),
    'utf8',
  ),
  {
    migrate: (f) => (up = f),
    Collection: class {
      constructor(d) {
        Object.assign(this, d)
      }
    },
  },
)
up({
  findCollectionByNameOrId: () => ({ fields: { getByName: () => ({}) } }),
  save: (c) => (colecao = c),
  db: () => ({ newQuery: (q) => ({ execute: () => queries.push(q) }) }),
})
assert.equal(colecao.name, 'cc_eventos_ferias')
assert.equal(colecao.updateRule, null)
assert.equal(colecao.deleteRule, null)
db.exec(
  'CREATE TABLE cc_participantes(id TEXT PRIMARY KEY,funcionario TEXT,colaborador TEXT,admissao TEXT); CREATE TABLE cc_revisoes_ferias(id TEXT PRIMARY KEY,vinculo_id TEXT,origem TEXT,pessoa_id TEXT,numero INTEGER,dados TEXT)',
)
db.exec(
  'CREATE TABLE cc_eventos_ferias(id TEXT PRIMARY KEY,' +
    colecao.fields
      .map((f) => f.name + ' ' + (f.type === 'number' ? 'INTEGER' : 'TEXT') + ' NOT NULL')
      .join(',') +
    ')',
)
for (const q of [...colecao.indexes, ...queries]) db.exec(q)
const p = db.prepare('INSERT INTO cc_participantes VALUES(?,?,?,?)'),
  r = db.prepare('INSERT INTO cc_revisoes_ferias VALUES(?,?,?,?,?,?)')
for (const x of [
  ['v1', 'p1', '', '2024-01-01'],
  ['v2', '', 'p2', '2024-01-01'],
  ['v3', 'p1', '', '2024-01-01'],
])
  p.run(...x)
const dados = (estado) =>
  JSON.stringify({ admissao: '2024-01-01', historico: { gozos: [{ id: 'g1', estado }] } })
r.run('rev1', 'v1', 'funcionario', 'p1', 1, dados('programado'))
r.run('rev2', 'v2', 'colaborador', 'p2', 1, dados('programado'))
const base = {
  id: 'r1',
  vinculo_id: 'v1',
  origem: 'funcionario',
  pessoa_id: 'p1',
  gozo_id: 'g1',
  evento_id: 'e1',
  numero: 1,
  anterior: 'base',
  revisao_id: 'rev1',
  operacao: 'operacao-00000001',
  referencia: '2026-12-05',
  dados: JSON.stringify({ id: 'e1', tipo: 'calculo' }),
  created: '',
  updated: '',
}
const ins = (extra = {}) => {
  const d = { ...base, ...extra }
  db.prepare(
    'INSERT INTO cc_eventos_ferias(' +
      Object.keys(d).join(',') +
      ') VALUES(' +
      Object.keys(d)
        .map(() => '?')
        .join(',') +
      ')',
  ).run(...Object.values(d))
}
const next = {
  id: 'r2',
  numero: 2,
  anterior: 'r1',
  evento_id: 'e2',
  operacao: 'operacao-00000002',
  dados: JSON.stringify({ id: 'e2', tipo: 'quitacao' }),
}
const test = (nome, fn, ok = true) => {
  if (ok) assert.doesNotThrow(fn, nome)
  else assert.throws(fn, nome)
  n++
  console.log('PASS SQL ' + nome)
}
test('primeiro evento', () => ins())
test('sequência concorrente', () => ins({ ...next, numero: 1 }), false)
test('sequência saltada', () => ins({ ...next, numero: 3 }), false)
test('antecessor incorreto', () => ins({ ...next, anterior: 'base' }), false)
test('operação duplicada', () => ins({ ...next, operacao: base.operacao }), false)
test('evento duplicado', () => ins({ ...next, evento_id: 'e1', dados: base.dados }), false)
test('ID JSON divergente', () => ins({ ...next, dados: base.dados }), false)
test(
  'tipo inválido',
  () => ins({ ...next, dados: JSON.stringify({ id: 'e2', tipo: 'outro' }) }),
  false,
)
test('JSON inválido', () => ins({ ...next, dados: '{' }), false)
test('gozo inexistente', () => ins({ ...next, gozo_id: 'outro' }), false)
test('revisão de outra pessoa', () => ins({ ...next, revisao_id: 'rev2' }), false)
test('vínculo alternativo', () => ins({ ...next, vinculo_id: 'v3' }), false)
test('origem inválida', () => ins({ ...next, origem: 'colaborador' }), false)
test('segundo evento', () => ins(next))
test('participante independente', () =>
  ins({
    id: 'r3',
    vinculo_id: 'v2',
    origem: 'colaborador',
    pessoa_id: 'p2',
    revisao_id: 'rev2',
    operacao: 'operacao-00000003',
  }))
r.run('rev3', 'v1', 'funcionario', 'p1', 2, dados('cancelado'))
const terceiro = {
  id: 'r4',
  numero: 3,
  anterior: 'r2',
  evento_id: 'e3',
  operacao: 'operacao-00000004',
  dados: JSON.stringify({ id: 'e3', tipo: 'anulacao' }),
}
test('revisão anterior rejeitada atomicamente', () => ins(terceiro), false)
test(
  'gozo cancelado rejeita quitação',
  () =>
    ins({ ...terceiro, revisao_id: 'rev3', dados: JSON.stringify({ id: 'e3', tipo: 'quitacao' }) }),
  false,
)
test('anulação permitida após cancelamento', () => ins({ ...terceiro, revisao_id: 'rev3' }))
test(
  'update imutável',
  () => db.exec("UPDATE cc_eventos_ferias SET dados='{}' WHERE id='r1'"),
  false,
)
test('delete imutável', () => db.exec("DELETE FROM cc_eventos_ferias WHERE id='r1'"), false)
assert.equal(db.prepare('SELECT count(*) n FROM cc_eventos_ferias').get().n, 4)
console.log(`F3B SQL: ${n}/${n} aprovados; 0 falhas.`)
db.close()
