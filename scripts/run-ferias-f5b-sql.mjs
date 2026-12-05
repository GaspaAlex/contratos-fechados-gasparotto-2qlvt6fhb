/** F5B — execução dos triggers reais de 0128/0129 em SQLite descartável. */
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
let n = 0
const test = (nome, fn) => {
  fn()
  n++
  console.log('PASS SQL ' + nome)
}
function setup() {
  const db = new DatabaseSync(':memory:')
  const queries = []
  let col
  for (const nome of [
    '0128_create_cc_eventos_ferias.js',
    '0129_ferias_integridade_financeira.js',
  ]) {
    let up
    vm.runInNewContext(
      readFileSync(new URL('../pocketbase/migrations/' + nome, import.meta.url), 'utf8'),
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
      save: (c) => (col = c),
      db: () => ({ newQuery: (q) => ({ execute: () => queries.push(q) }) }),
    })
  }
  db.exec(
    'CREATE TABLE cc_participantes(id TEXT PRIMARY KEY,funcionario TEXT,colaborador TEXT,admissao TEXT); CREATE TABLE cc_revisoes_ferias(id TEXT PRIMARY KEY,vinculo_id TEXT,origem TEXT,pessoa_id TEXT,numero INTEGER,dados TEXT)',
  )
  db.exec(
    'CREATE TABLE cc_eventos_ferias(id TEXT PRIMARY KEY,' +
      col.fields
        .map((f) => f.name + ' ' + (f.type === 'number' ? 'INTEGER' : 'TEXT') + ' NOT NULL')
        .join(',') +
      ')',
  )
  for (const q of [...col.indexes, ...queries]) db.exec(q)
  db.exec(
    "INSERT INTO cc_participantes VALUES('v1','p1','','2024-01-01'); INSERT INTO cc_participantes VALUES('v2','p2','','2024-01-01')",
  )
  const dados = (g = 'programado', a = 'programado', omit = false) =>
    JSON.stringify({
      admissao: '2024-01-01',
      historico: {
        gozos: [...(omit ? [] : [{ id: 'g1', estado: g }]), { id: 'g2', estado: 'programado' }],
        abonos: [{ id: 'a1', estado: a }],
      },
    })
  const rev = (id, numero, d, p = 'p1') =>
    db
      .prepare('INSERT INTO cc_revisoes_ferias VALUES(?,?,?,?,?,?)')
      .run(id, p === 'p1' ? 'v1' : 'v2', 'funcionario', p, numero, d)
  rev('rev1', 1, dados())
  rev('revP2', 1, dados(), 'p2')
  const ins = (num, ev, extra = {}) => {
    const p = extra.pessoa_id ?? 'p1',
      head = db
        .prepare('SELECT id FROM cc_eventos_ferias WHERE pessoa_id=? ORDER BY numero DESC LIMIT 1')
        .get(p),
      r = db
        .prepare('SELECT id FROM cc_revisoes_ferias WHERE pessoa_id=? ORDER BY numero DESC LIMIT 1')
        .get(p)
    const d = {
      id: `row${p}${num}`,
      vinculo_id: p === 'p1' ? 'v1' : 'v2',
      origem: 'funcionario',
      pessoa_id: p,
      gozo_id: 'g1',
      evento_id: ev.id,
      numero: num,
      anterior: head?.id ?? 'base',
      revisao_id: r.id,
      operacao: `operacao-${p}-${String(num).padStart(8, '0')}`,
      referencia: '2026-12-05',
      dados: JSON.stringify(ev),
      created: '',
      updated: '',
      ...extra,
    }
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
  return { db, dados, rev, ins }
}
const calc = { id: 'c1', tipo: 'calculo', abonoId: 'a1' },
  quit = { id: 'q1', tipo: 'quitacao' },
  ant = { id: 'pago1', tipo: 'antecipacao' },
  an = (id, alvo) => ({ id, tipo: 'anulacao', alvo })
const caso = (nome, fn) =>
  test(nome, () => {
    const s = setup()
    try {
      fn(s)
    } finally {
      s.db.close()
    }
  })
caso('dois novos triggers presentes junto aos três anteriores', ({ db }) =>
  assert.equal(db.prepare("SELECT count(*) n FROM sqlite_master WHERE type='trigger'").get().n, 5),
)
caso('sem registro financeiro permite cancelamento', ({ rev, dados }) =>
  rev('rev2', 2, dados('cancelado', 'cancelado')),
)
caso('memória ativa impede cancelamento de gozo', ({ ins, rev, dados }) => {
  ins(1, calc)
  assert.throws(() => rev('rev2', 2, dados('cancelado')), /Anule os eventos/)
})
caso('memória ativa impede cancelamento de abono', ({ ins, rev, dados }) => {
  ins(1, calc)
  assert.throws(() => rev('rev2', 2, dados('programado', 'cancelado')), /Anule os eventos/)
})
caso('memória ativa impede desaparecimento de gozo', ({ ins, rev, dados }) => {
  ins(1, calc)
  assert.throws(() => rev('rev2', 2, dados('programado', 'programado', true)), /Anule os eventos/)
})
caso('efetivação de gozo e abono preserva direitos', ({ ins, rev, dados }) => {
  ins(1, calc)
  rev('rev2', 2, dados('efetivado', 'efetivado'))
})
caso('cancelar após anular memória permite revisão', ({ ins, rev, dados }) => {
  ins(1, calc)
  ins(2, an('n1', 'c1'))
  rev('rev2', 2, dados('cancelado', 'cancelado'))
})
caso('anular quitação não libera gozo com memória e antecipação ativas', ({ ins, rev, dados }) => {
  ins(1, calc)
  ins(2, ant)
  ins(3, quit)
  ins(4, an('n1', 'q1'))
  assert.throws(() => rev('rev2', 2, dados('cancelado')), /Anule os eventos/)
})
caso('anulação reversa completa libera gozo e abono', ({ ins, rev, dados }) => {
  ins(1, calc)
  ins(2, ant)
  ins(3, quit)
  ins(4, an('n1', 'q1'))
  ins(5, an('n2', 'pago1'))
  ins(6, an('n3', 'c1'))
  rev('rev2', 2, dados('cancelado', 'cancelado'))
})
caso('pagamento de outra identidade não interfere', ({ ins, rev, dados }) => {
  ins(1, calc)
  rev('revP22', 2, dados('cancelado', 'cancelado'), 'p2')
})
caso('pagamento de outra concessão não interfere', ({ ins, rev, dados }) => {
  ins(1, { ...calc, abonoId: undefined }, { gozo_id: 'g2' })
  rev('rev2', 2, dados('cancelado', 'cancelado'))
})
caso('quitação ativa bloqueia novo cálculo', ({ ins }) => {
  ins(1, calc)
  ins(2, quit)
  assert.throws(() => ins(3, { ...calc, id: 'c2' }), /Quitacao ativa/)
})
caso('quitação anulada permite recálculo', ({ ins }) => {
  ins(1, calc)
  ins(2, quit)
  ins(3, an('n1', 'q1'))
  ins(4, { ...calc, id: 'c2' })
})
caso('quitação em outra concessão não bloqueia novo cálculo', ({ ins }) => {
  ins(1, quit, { gozo_id: 'g2' })
  ins(2, calc)
})
caso(
  'se cancelamento vence a corrida, pagamento com revisão antiga é recusado',
  ({ ins, rev, dados }) => {
    rev('rev2', 2, dados('cancelado'))
    assert.throws(() => ins(1, calc, { revisao_id: 'rev1' }), /Revisao de direitos/)
    assert.throws(() => ins(1, calc), /Revisao de direitos/)
  },
)
caso('se pagamento vence a corrida, cancelamento subsequente é recusado', ({ ins, rev, dados }) => {
  ins(1, ant)
  assert.throws(() => rev('rev2', 2, dados('cancelado')), /Anule os eventos/)
})
console.log(`F5B SQL: ${n}/${n} aprovados; 0 falhas.`)
