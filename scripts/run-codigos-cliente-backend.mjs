/** Executa migration, hooks e rota reais em JS VM com PocketBase simulado.
 * Não conecta ao banco do escritório. Não prova a gramática/runtime Goja real. */
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { randomInt } from 'node:crypto'
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const COL = 'codigos_seguranca_cliente',
  JUD = 'Protocolado Judicial',
  EXT = 'Extinto sem resolução do mérito'
const clone = (x) => JSON.parse(JSON.stringify(x))
const p = (id, extras = {}) => ({
  id,
  nome: 'Cliente Fictício ' + id,
  status: JUD,
  created: '2026-01-01 10:00:00.000Z',
  contratos: ['contrato1'],
  ...extras,
})
const antigo = p('antigo', { decisao: EXT })
const novo = p('novo', { caso_origem: 'antigo', protocolo_anterior: 'antigo' })
const adm = p('adm', {
  status: 'Protocolado Administrativo',
  caso_origem: 'antigo',
  protocolo_anterior: 'antigo',
})
const adminDepois = p('novo', { caso_origem: 'adm', protocolo_anterior: 'adm' })
let total = 0,
  falhas = 0
function teste(nome, fn) {
  total++
  try {
    fn()
    console.log('PASS ' + nome)
  } catch (e) {
    falhas++
    console.error('FAIL ' + nome + ': ' + e.message)
  }
}

let up, down
vm.runInNewContext(read('pocketbase/migrations/0134_codigos_seguranca_cliente.js'), {
  migrate: (u, d) => {
    up = u
    down = d
  },
  Collection: function (x) {
    Object.assign(this, x)
  },
})
const saved = []
up({ save: (r) => saved.push(clone(r)) })
const col = saved[0]
teste('Migration cria somente a coleção nova, sem ler/gravar registros', () => {
  assert.equal(saved.length, 1)
  assert.equal(col.name, COL)
})
teste('Cinco regras padrão bloqueadas (null), sem API CRUD aberta', () => {
  for (const key of ['listRule', 'viewRule', 'createRule', 'updateRule', 'deleteRule'])
    assert.equal(col[key], null)
})
teste('Indices impõem unicidade global, de combinação e de ativo por protocolo', () => {
  assert.equal(col.indexes.filter((x) => x.startsWith('CREATE UNIQUE INDEX')).length, 3)
  assert.ok(col.indexes.some((x) => x.includes("(protocolo) WHERE situacao = 'ativo'")))
})
teste('Down não apaga histórico', () => assert.throws(() => down({}), /plano autorizado/))
teste('Espelho schema inclui mesmas regras, campos e índices', () => {
  const s = JSON.parse(read('src/lib/pocketbase/schema.json')).collections.find(
    (x) => x.name === COL,
  )
  assert.deepEqual(s.indexes, col.indexes)
  assert.deepEqual(
    s.fields.map((f) => [f.name, f.type, f.required]),
    col.fields.map((f) => [f.name, f.type, !!f.required]),
  )
  assert.deepEqual(Object.values(s.apiRules), [null, null, null, null, null])
})

function fixture(protocolos = [], options = {}) {
  let db = {
    protocolo: clone(protocolos),
    users: [
      { id: 'g', perfil: 'gestor' },
      { id: 'c', perfil: 'colaborador' },
      { id: 'c2', perfil: 'colaborador' },
      { id: 'x', perfil: '' },
    ],
    [COL]: [],
  }
  const hooks = {},
    logs = [],
    queue = [...(options.random || [])],
    saves = []
  let seq = 0,
    failNextCreate = false,
    randomFail = false
  function rec(data, coll, before) {
    const obj = clone(data)
    return {
      get id() {
        return obj.id
      },
      raw: obj,
      coll,
      getString: (k) => String(obj[k] ?? ''),
      getStringSlice: (k) => [...(obj[k] || [])],
      set: (k, v) => {
        obj[k] = v
      },
      collection: () => ({ name: coll }),
      original: () => rec(before || data, coll),
    }
  }
  function appFor(target) {
    return {
      findRecordsByFilter: (name, filter, sort, max, off) => {
        assert.equal(filter, '')
        assert.equal(max, 0)
        assert.equal(off, 0)
        return target[name].map((x) => rec(x, name))
      },
      findCollectionByNameOrId: (name) => {
        assert.equal(name, COL)
        return { name }
      },
      findRecordById: (name, id) => {
        const x = target[name].find((r) => r.id === id)
        if (!x) throw Error('not found')
        return rec(x, name)
      },
      save: (r) => {
        assert.equal(r.coll, COL, 'não grava protocolo/users')
        const rows = target[COL]
        if (!r.id) {
          if (failNextCreate) {
            failNextCreate = false
            throw Error('simulated save fail')
          }
          r.raw.id = 'cod' + ++seq
        }
        if (
          rows.some(
            (x) =>
              x.id !== r.id &&
              (x.codigo === r.raw.codigo ||
                x.chave === r.raw.chave ||
                (x.protocolo === r.raw.protocolo &&
                  x.situacao === 'ativo' &&
                  r.raw.situacao === 'ativo')),
          )
        )
          throw Error('unique constraint')
        const ix = rows.findIndex((x) => x.id === r.id)
        if (ix >= 0) rows[ix] = clone(r.raw)
        else rows.push(clone(r.raw))
        saves.push({ id: r.id, situacao: r.raw.situacao })
      },
    }
  }
  const app = {
    runInTransaction: (fn) => {
      const next = clone(db)
      fn(appFor(next))
      db = next
    },
  }
  vm.runInNewContext(read('pocketbase/hooks/codigos_seguranca_cliente.js'), {
    onRecordAfterCreateSuccess: (fn, c) => {
      assert.equal(c, 'protocolo')
      hooks.create = fn
    },
    onRecordAfterUpdateSuccess: (fn, c) => {
      assert.equal(c, 'protocolo')
      hooks.update = fn
    },
    routerAdd: (method, path, fn) => {
      assert.equal(method, 'POST')
      assert.equal(path, '/backend/v1/gasparotto/codigos-cliente/{acao}/{protocolo}/{versao}')
      hooks.route = fn
    },
    Record: function (c) {
      return rec({}, c.name)
    },
    $security: {
      randomStringWithAlphabet: (n, alphabet) => {
        assert.equal(n, 4)
        assert.equal(alphabet, '0123456789abcdef')
        if (randomFail) throw Error('CSPRNG unavailable')
        const num = queue.length ? queue.shift() : randomInt(65536)
        return num.toString(16).padStart(4, '0')
      },
    },
    console: { error: (x) => logs.push(String(x)) },
  })
  function event(tipo, data, antes = data) {
    const ix = db.protocolo.findIndex((x) => x.id === data.id)
    if (ix >= 0) db.protocolo[ix] = clone(data)
    else db.protocolo.push(clone(data))
    let next = 0
    hooks[tipo]({ app, record: rec(data, 'protocolo', antes), next: () => next++ })
    assert.equal(next, 1)
  }
  function route(acao, id = '-', versao = '-', user = 'g', collection = 'users') {
    const headers = {}
    let response
    hooks.route({
      app,
      auth: user ? { id: user, collection: () => ({ name: collection }) } : null,
      request: { pathValue: (k) => ({ acao, protocolo: id, versao })[k] },
      response: {
        header: () => ({
          set: (k, v) => {
            headers[k] = v
          },
        }),
      },
      json: (status, body) => {
        response = { status, body: clone(body), headers }
      },
    })
    assert.ok(response)
    assert.equal(headers['Cache-Control'], 'no-store, private')
    return response
  }
  return {
    event,
    route,
    logs,
    saves,
    get rows() {
      return clone(db[COL])
    },
    active: (id) =>
      clone(db[COL].find((x) => x.protocolo === id && x.situacao === 'ativo') || null),
    remove: (id) => {
      db.protocolo = db.protocolo.filter((p) => p.id !== id)
    },
    profile: (id, perfil) => {
      db.users.find((x) => x.id === id).perfil = perfil
    },
    failCreate: () => {
      failNextCreate = true
    },
    failRandom: () => {
      randomFail = true
    },
  }
}
teste('Novo judicial: três palavras, ativa, sem envio', () => {
  const f = fixture()
  f.event('create', p('a'))
  const r = f.active('a')
  assert.ok(r)
  assert.equal(r.codigo.split(' – ').length, 3)
  assert.equal(new Set(r.codigo.split(' – ')).size, 3)
  assert.ok(r.gerado_em)
  assert.equal(r.enviado_em, undefined)
})
teste('Prov. Inicial/administrativo/requerimento não geram', () => {
  const f = fixture()
  for (const [i, status] of [
    'Prov. Inicial',
    'Protocolado Administrativo',
    'Requerimento Adm.',
    'Calculado',
  ].entries())
    f.event('create', p('a' + i, { status }))
  assert.equal(f.rows.length, 0)
})
teste('Transição de status gera, edição ordinária não', () => {
  const f = fixture()
  const antes = p('a', { status: 'Prov. Inicial' })
  f.event('create', antes)
  f.event('update', p('a'), antes)
  const atual = f.active('a')
  f.event('update', p('a', { nome: 'Ajuste' }), p('a'))
  assert.equal(f.rows.length, 1)
  assert.equal(f.active('a').id, atual.id)
})
teste('Judicial histórico salvo sem transição aguarda lote', () => {
  const f = fixture([p('a')])
  f.event('update', p('a'), p('a'))
  assert.equal(f.rows.length, 0)
})
teste('Retorno ao judicial não troca código existente', () => {
  const f = fixture()
  f.event('create', p('a'))
  const antes = f.active('a')
  f.event('update', p('a', { status: 'Prov. Inicial' }), p('a'))
  assert.equal(f.route('revelar', 'a').status, 409)
  f.event('update', p('a'), p('a', { status: 'Prov. Inicial' }))
  assert.equal(f.active('a').id, antes.id)
})
teste('Colisão inclusive permutação descartada; sorteio com rejeição', () => {
  const f = fixture([], { random: [65535, 0, 1, 2, 2, 0, 1, 3, 4, 5] })
  f.event('create', p('a'))
  f.event('create', p('b'))
  assert.equal(f.rows.length, 2)
  assert.notEqual(f.active('a').chave, f.active('b').chave)
})
teste('Judicial substitui apenas antecessor extinto; histórico preservado', () => {
  const f = fixture()
  f.event('create', antigo)
  const old = f.active('antigo')
  f.event('create', p('outro', { contratos: ['c2'] }))
  const independente = f.active('outro')
  f.event('create', novo)
  assert.equal(f.active('antigo'), null)
  assert.equal(f.rows.find((x) => x.id === old.id).motivo_substituicao, 'novo_ajuizamento')
  assert.equal(f.active('outro').id, independente.id)
  assert.ok(f.active('novo'))
  assert.notEqual(f.active('novo').codigo, old.codigo)
})
teste('Continuação administrativa não revoga; judicial posterior revoga', () => {
  const f = fixture()
  f.event('create', antigo)
  f.event('create', adm)
  assert.ok(f.active('antigo'))
  assert.equal(f.active('adm'), null)
  f.event('update', { ...adm, status: JUD }, adm)
  assert.ok(f.active('adm'))
  assert.equal(f.active('antigo'), null)
})
teste('Cadeia administrativa intermediária tem substituição comprovada', () => {
  const f = fixture()
  f.event('create', antigo)
  f.event('create', adm)
  f.event('create', adminDepois)
  assert.equal(f.active('antigo'), null)
  assert.ok(f.active('novo'))
})
teste('Antecessor não extinto não perde o código', () => {
  const f = fixture()
  f.event('create', { ...antigo, decisao: 'Aguardando' })
  f.event('create', novo)
  assert.ok(f.active('antigo'))
  assert.ok(f.active('novo'))
})
teste('Contrato divergente não revoga anterior', () => {
  const f = fixture()
  f.event('create', antigo)
  f.event('create', { ...novo, contratos: ['diferente'] })
  assert.ok(f.active('antigo'))
  assert.ok(f.active('novo'))
})
teste('Não reativa código de protocolo substituído em salvamento ou lote', () => {
  const f = fixture()
  f.event('create', antigo)
  f.event('create', novo)
  f.event('update', antigo, p('antigo', { status: 'Prov. Inicial' }))
  f.route('lote', '-', 'confirmar')
  assert.equal(f.active('antigo'), null)
  assert.equal(f.rows.length, 2)
})
teste('Falha de geração preserva protocolo e histórico; sem dados secretos no log', () => {
  const f = fixture()
  f.event('create', antigo)
  f.failCreate()
  f.event('create', novo)
  assert.ok(f.active('antigo'))
  assert.equal(f.active('novo'), null)
  assert.equal(f.route('revelar', 'antigo').status, 409)
  assert.ok(f.logs.length)
  assert.ok(!f.logs.join(' ').includes(f.active('antigo').codigo))
})
teste('CSPRNG indisponível não usa fallback inseguro', () => {
  const f = fixture()
  f.failRandom()
  f.event('create', p('a'))
  assert.equal(f.rows.length, 0)
  assert.ok(f.logs.length)
})
teste('Lote gestor gera só judiciais elegíveis, inclusive extinto sem sucessor', () => {
  const f = fixture([
    antigo,
    adm,
    adminDepois,
    p('indep'),
    p('extinto-sem-sucessor', { decisao: EXT }),
    p('p-adm', { status: 'Protocolado Administrativo' }),
  ])
  assert.equal(f.route('lote', '-', 'confirmar').body.gerados, 3)
  assert.equal(f.active('antigo'), null)
  assert.ok(f.active('novo'))
  assert.ok(f.active('indep'))
  assert.ok(f.active('extinto-sem-sucessor'))
  assert.equal(f.active('p-adm'), null)
})
teste('Segunda execução do lote é idempotente', () => {
  const f = fixture([p('a'), p('b')])
  f.route('lote', '-', 'confirmar')
  const antes = f.rows
  assert.equal(f.route('lote', '-', 'confirmar').body.gerados, 0)
  assert.deepEqual(f.rows, antes)
})
teste('Lote sem confirmação não escreve', () => {
  const f = fixture([p('a')])
  assert.equal(f.route('lote').status, 400)
  assert.equal(f.rows.length, 0)
})
teste('Anônimo e outra coleção de autenticação recusados em todas as rotas', () => {
  const f = fixture()
  for (const a of ['listar', 'revelar', 'marcar', 'lote', 'substituir']) {
    assert.equal(f.route(a, '-', 'confirmar', null).status, 401)
    assert.equal(f.route(a, '-', 'confirmar', 'g', 'outra').status, 401)
  }
})
teste('Colaborador não gera em lote nem rotaciona; gestor revogado perde permissão', () => {
  const f = fixture()
  f.event('create', p('a'))
  const r = f.active('a')
  assert.equal(f.route('lote', '-', 'confirmar', 'c').status, 403)
  assert.equal(f.route('substituir', 'a', r.id, 'c').status, 403)
  f.profile('g', 'colaborador')
  assert.equal(f.route('lote', '-', 'confirmar', 'g').status, 403)
})
teste('Perfil desconhecido não revela/lista', () => {
  const f = fixture()
  f.event('create', p('a'))
  assert.equal(f.route('revelar', 'a', '-', 'x').status, 403)
  assert.equal(f.route('listar', '-', '-', 'x').status, 403)
})
teste('Lista retorna somente metadados; código individual exige ação revelar', () => {
  const f = fixture()
  f.event('create', p('a'))
  const r = f.active('a')
  const lista = f.route('listar', '-', '-', 'c').body.itens
  assert.equal(lista[0].estado, 'aguardando')
  assert.equal(lista[0].codigo, undefined)
  assert.ok(!JSON.stringify(lista).includes(r.codigo))
  const detalhe = f.route('revelar', 'a', '-', 'c').body
  assert.equal(detalhe.codigo, r.codigo)
  assert.equal(detalhe.nome, 'Cliente Fictício a')
})
teste('Revelar não marca; envio usa data/ator do servidor e não expõe palavras', () => {
  const f = fixture()
  f.event('create', p('a'))
  const r = f.active('a')
  f.route('revelar', 'a', '-', 'c')
  assert.equal(f.active('a').enviado_em, undefined)
  const enviado = f.route('marcar', 'a', r.id, 'c')
  assert.equal(enviado.body.estado, 'enviado')
  assert.equal(enviado.body.codigo, undefined)
  assert.equal(f.active('a').enviado_por, 'c')
  assert.ok(f.active('a').enviado_em)
  assert.equal(f.active('a').codigo, r.codigo)
})
teste('Envio repetido não sobrescreve confirmação anterior', () => {
  const f = fixture()
  f.event('create', p('a'))
  const r = f.active('a')
  f.route('marcar', 'a', r.id, 'c')
  const antes = f.active('a')
  const n = f.saves.length
  f.route('marcar', 'a', r.id, 'c2')
  assert.deepEqual(f.active('a'), antes)
  assert.equal(f.saves.length, n)
})
teste('Rotação atômica, preserva envio histórico e exige versão atual', () => {
  const f = fixture()
  f.event('create', p('a'))
  const old = f.active('a')
  f.route('marcar', 'a', old.id, 'c')
  assert.equal(f.route('substituir', 'a', old.id).status, 200)
  const atual = f.active('a')
  assert.notEqual(atual.codigo, old.codigo)
  assert.equal(atual.enviado_em, undefined)
  assert.equal(f.rows.find((x) => x.id === old.id).enviado_por, 'c')
  assert.equal(f.route('marcar', 'a', old.id, 'c').status, 409)
  assert.equal(f.route('substituir', 'a', old.id).status, 409)
})
teste('Falha de criação em rotação reverte revogação', () => {
  const f = fixture()
  f.event('create', p('a'))
  const old = f.active('a')
  f.failCreate()
  assert.equal(f.route('substituir', 'a', old.id).status, 500)
  assert.deepEqual(f.active('a'), old)
  assert.equal(f.rows.length, 1)
})
teste('Protocolo excluído não é revelado ou listado, histórico não é apagado', () => {
  const f = fixture()
  f.event('create', p('a'))
  f.remove('a')
  assert.equal(f.route('revelar', 'a').status, 409)
  assert.equal(f.route('listar').body.itens.length, 0)
  assert.equal(f.rows.length, 1)
})
teste('Rota de código inexistente não inventa dados', () => {
  const f = fixture([p('a')])
  assert.equal(f.route('revelar', 'a').status, 409)
  assert.equal(f.route('listar').body.itens[0].estado, 'indisponivel')
})
console.log('CSC BACKEND TOTAL ' + total + ' | PASS ' + (total - falhas) + ' | FAIL ' + falhas)
if (falhas) process.exitCode = 1
