/** F5A: memória, documento e serviço com SDK simulado. Nenhuma conexão real. */
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
const root = fileURLToPath(new URL('../', import.meta.url)),
  req = createRequire(import.meta.url),
  tmp = mkdtempSync(join(tmpdir(), 'ferias-f5a-'))
let n = 0,
  fail = 0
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
        '--strict',
        strict,
        '--target',
        'ES2020',
        '--module',
        'commonjs',
        '--skipLibCheck',
        '--outDir',
        tmp,
        join(root, 'src/lib/ccFeriasMemorias.ts'),
      ],
      { stdio: 'inherit' },
    )
  const m = req(join(tmp, 'ccFeriasMemorias.js')),
    v = req(join(tmp, 'ccFeriasVisao.js')),
    f = req(join(tmp, 'ccFeriasTrilhaFinanceira.js')),
    t = req(join(tmp, 'ccTributosDecimo.js')).TABELA_TRIBUTOS_13O_2026
  const i = { vinculo_id: 'v1', origem: 'funcionario', pessoa_id: 'p1' },
    adm = '2024-01-01',
    hoje = '2026-12-05',
    motivo = 'Conferência de teste',
    periodo = '2025-01-01',
    gid = 'g1',
    aid = 'a1'
  const estado = {
    versao: 1,
    admissao: adm,
    regime: 'clt',
    bases: {
      [periodo]: {
        estado: 'confirmado',
        direito: 30,
        gozoAnterior: 0,
        abonoAnterior: 0,
        justificativa: motivo,
      },
    },
    reinicios: [],
    historico: {
      gozos: [
        {
          id: gid,
          periodo,
          inicio: '2026-12-10',
          fim: '2026-12-29',
          estado: 'programado',
          modalidade: 'individual',
        },
      ],
      abonos: [{ id: aid, periodo, dias: 10, estado: 'programado' }],
      recessos: [],
      ajustes: [],
    },
  }
  const r = {
    ...i,
    id: 'rev1',
    numero: 1,
    anterior: 'base',
    operacao: 'revisao-000000001',
    referencia: hoje,
    motivo,
    dados: JSON.stringify(estado),
  }
  const entrada = {
    admissao: adm,
    concessao: '2026-12-01',
    gozo: { inicio: '2026-12-10', fim: '2026-12-29' },
    pagamentoPrevisto: hoje,
    vigencias: [{ id: 's1', inicio: adm, valorCentavos: 235000 }],
    historico: [],
    semVariaveisConfirmado: motivo,
    direitoDias: 30,
    saldoDisponivelDias: 30,
    abonoDias: 10,
    tabelas: [t],
  }
  const sim = f.prepararMemoriaFerias(entrada),
    op = 'operacao-000000001'
  const prep = (rs = [], s = sim, ab = aid, rev = r, ts = [t], mot = motivo, o = op) =>
    m.prepararRegistroMemoriaFerias(i, adm, rev, hoje, rs, gid, ab, s, ts, mot, o)
  const body = prep(),
    row = { ...body, id: 'row1' },
    ev = JSON.parse(body.dados)
  await test('registro inicial em ambas as sequências', () => {
    assert.equal(body.numero, 1)
    assert.equal(body.anterior, 'base')
    assert.equal(ev.numero, 1)
    assert.equal(ev.anterior, 'base')
  })
  await test('identidade e vínculos preservados', () => {
    assert.equal(body.vinculo_id, i.vinculo_id)
    assert.equal(body.gozo_id, gid)
    assert.equal(ev.abonoId, aid)
    assert.equal(ev.revisaoDireitosId, r.id)
  })
  await test('não é evento de pagamento', () => {
    assert.equal(ev.tipo, 'calculo')
    assert.equal(m.consultarMemoriasFerias(i, adm, r, hoje, [row], gid).pagoCentavos, null)
  })
  await test('memória congelada idêntica', () => assert.deepEqual(ev.memoria, sim.memoria))
  await test('histórico vazio não significa não pagamento', () =>
    assert.equal(
      m.consultarMemoriasFerias(i, adm, r, hoje, [], gid).situacao,
      'historico_desconhecido',
    ))
  await test('memória duplicada bloqueada', () =>
    assert.throws(() => prep([row], sim, aid, r, [t], motivo, 'operacao-000000002')))
  await test('memória adulterada bloqueada', () =>
    assert.throws(() => prep([], { ...sim, memoria: { ...sim.memoria, brutoCentavos: 1 } })))
  await test('tabela ativa divergente bloqueada', () =>
    assert.throws(() => prep([], sim, aid, r, [])))
  await test('abono divergente bloqueado', () => assert.throws(() => prep([], sim, '')))
  await test('motivo insuficiente bloqueado', () =>
    assert.throws(() => prep([], sim, aid, r, [t], 'a')))
  await test('operação inválida bloqueada', () =>
    assert.throws(() => prep([], sim, aid, r, [t], motivo, 'x')))
  await test('trilha com identidade divergente bloqueada', () =>
    assert.throws(() => m.lerTrilhaFerias(i, [{ ...row, pessoa_id: 'outro' }])))
  await test('trilha com número divergente bloqueada', () =>
    assert.throws(() => m.lerTrilhaFerias(i, [{ ...row, numero: 2 }])))
  await test('trilha com cabeça divergente bloqueada', () =>
    assert.throws(() => m.lerTrilhaFerias(i, [{ ...row, anterior: 'outra' }])))
  await test('trilha com evento divergente bloqueada', () =>
    assert.throws(() => m.lerTrilhaFerias(i, [{ ...row, evento_id: 'outro' }])))
  const sim2 = f.prepararMemoriaFerias({
    ...entrada,
    vigencias: [{ ...entrada.vigencias[0], valorCentavos: 240000 }],
  })
  const body2 = prep([row], sim2, aid, r, [t], motivo, 'operacao-000000002'),
    row2 = { ...body2, id: 'row2' }
  await test('nova memória usa cabeça global e local distintas', () => {
    assert.equal(body2.numero, 2)
    assert.equal(body2.anterior, 'row1')
    assert.equal(JSON.parse(body2.dados).anterior, ev.id)
  })
  await test('documento usa última memória ativa', () =>
    assert.equal(
      m.prepararDemonstrativoFerias(i, adm, r, hoje, [row, row2], gid, 'Pessoa').calculo.id,
      body2.evento_id,
    ))
  await test('documento sem memória bloqueado', () =>
    assert.throws(() => m.prepararDemonstrativoFerias(i, adm, r, hoje, [], gid, 'Pessoa')))
  await test('documento com revisão antiga bloqueado', () =>
    assert.throws(() =>
      m.prepararDemonstrativoFerias(i, adm, { ...r, id: 'rev2' }, hoje, [row], gid, 'Pessoa'),
    ))
  const doc = m.prepararDemonstrativoFerias(
    i,
    adm,
    r,
    hoje,
    [row],
    gid,
    '&lt;script&gt;nome&lt;/script&gt;',
  )
  const html = m.montarDemonstrativoFeriasHtml(doc)
  await test('documento usa identidade institucional e separa seções', () => {
    for (const x of [
      'ADVOCACIA GASPAROTTO',
      '#C9922A',
      'Vencimentos',
      'Descontos estimados',
      'Total de descontos estimados',
      'Rateio por competência',
      'linha-assinatura',
    ])
      assert.ok(html.includes(x), x)
  })
  await test('HTML escapa nome', () => {
    assert.ok(html.includes('&amp;lt;script&amp;gt;nome'))
    assert.ok(!html.includes('&lt;script&gt;nome'))
  })
  await test('documento não confirma pagamento', () => {
    assert.ok(html.includes('não constitui recibo'))
    assert.ok(!html.includes('NÃO COMPROVA PAGAMENTO'))
    assert.ok(!html.includes('DEMONSTRATIVO INTERNO'))
    assert.ok(html.includes('Colaborador(a):'))
  })
  await test('documento exibe líquido, abono, INSS, IRRF e assinatura', () => {
    for (const x of [
      'Líquido estimado',
      'Abono pecuniário',
      'Provisão de INSS',
      'IRRF estimado',
      'Assinatura',
      'Data:',
    ])
      assert.ok(html.includes(x))
  })
  const ant = {
    ...ev,
    tipo: 'antecipacao',
    id: 'antecipacao1',
    numero: 2,
    anterior: ev.id,
    valorCentavos: 10000,
  }
  for (const k of ['entrada', 'memoria', 'revisaoDireitosId', 'abonoId']) delete ant[k]
  const pago = {
    ...row,
    id: 'row2',
    numero: 2,
    anterior: row.id,
    operacao: 'operacao-000000003',
    evento_id: ant.id,
    dados: JSON.stringify(ant),
  }
  await test('não emite documento pré-pagamento após antecipação', () =>
    assert.throws(() => m.prepararDemonstrativoFerias(i, adm, r, hoje, [row, pago], gid, 'Pessoa')))
  await test('não substitui memória após antecipação nesta etapa', () =>
    assert.throws(() => prep([row, pago], sim2, aid, r, [t], motivo, 'operacao-000000004')))
  const estado2 = {
    ...estado,
    historico: {
      ...estado.historico,
      abonos: [],
      gozos: [
        {
          ...estado.historico.gozos[0],
          inicio: '2026-11-15',
          fim: '2026-11-29',
          estado: 'efetivado',
          modalidade: 'historico',
          justificativa: motivo,
        },
        { ...estado.historico.gozos[0], id: 'g2', inicio: '2026-12-10', fim: '2026-12-24' },
      ],
    },
  }
  const rr = { ...r, dados: JSON.stringify(estado2) }
  const simG = (g) =>
    f.prepararMemoriaFerias({
      ...entrada,
      concessao: g.inicio,
      pagamentoPrevisto: g.inicio,
      gozo: { inicio: g.inicio, fim: g.fim },
      abonoDias: 0,
      saldoDisponivelDias: 15,
    })
  await test('numeração global avança e sequência local reinicia para outra concessão', () => {
    const a = m.prepararRegistroMemoriaFerias(
      i,
      adm,
      rr,
      hoje,
      [],
      gid,
      '',
      simG(estado2.historico.gozos[0]),
      [t],
      motivo,
      'operacao-000000011',
    )
    const b = m.prepararRegistroMemoriaFerias(
      i,
      adm,
      rr,
      hoje,
      [{ ...a, id: 'rowA' }],
      'g2',
      '',
      simG(estado2.historico.gozos[1]),
      [t],
      motivo,
      'operacao-000000012',
    )
    assert.equal(b.numero, 2)
    assert.equal(b.anterior, 'rowA')
    assert.equal(JSON.parse(b.dados).numero, 1)
    assert.equal(JSON.parse(b.dados).anterior, 'base')
  })
  // Hook real em VM, sem BigInt e sem banco.
  let handler
  class DataFixa extends Date {
    static now() {
      return Date.parse(hoje + 'T15:00:00Z')
    }
  }
  vm.runInNewContext(readFileSync(join(root, 'pocketbase/hooks/cc_eventos_ferias.js'), 'utf8'), {
    Date: DataFixa,
    BigInt: undefined,
    BadRequestError: Error,
    onRecordCreateExecute: (f) => (handler = f),
    onRecordUpdateExecute: () => {},
    onRecordDeleteExecute: () => {},
  })
  const rec = (id, fields) => ({
    id,
    getString: (k) => String(fields[k] ?? ''),
    getInt: (k) => Math.trunc(fields[k]),
    getFloat: (k) => Number(fields[k]),
  })
  const hook = (body, rs) => {
    let next = 0
    handler({
      record: rec('new', body),
      app: {
        findRecordById: () => rec('v1', { funcionario: 'p1', admissao: adm }),
        findRecordsByFilter: (n) =>
          n === 'cc_revisoes_ferias'
            ? [rec(r.id, r)]
            : n === 'cc_eventos_ferias'
              ? rs.map((x) => rec(x.id, x))
              : n === 'cc_revisoes_tributos_13o'
                ? [rec('t1', { dados: JSON.stringify([t]) })]
                : [],
      },
      next: () => next++,
    })
    assert.equal(next, 1)
  }
  await test('hook real aceita primeira memória', () => hook(body, []))
  await test('hook real aceita segunda memória', () => hook(body2, [row]))
  await test('hook real rejeita gravação concorrente', () => assert.throws(() => hook(body, [row])))
  let ts
  try {
    ts = req('typescript')
  } catch {
    ts = req(join(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim(), 'typescript'))
  }
  const transp = (path) =>
    ts.transpileModule(readFileSync(join(root, path), 'utf8'), {
      fileName: path,
      compilerOptions: {
        target: ts.ScriptTarget.ES2020,
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
      },
      reportDiagnostics: true,
    })
  let rs = [],
    writes = [],
    authorized = true,
    current = r,
    creationFails = false
  const pb = {
    authStore: { isValid: true, record: {} },
    filter: () => '',
    collection: (n) => {
      assert.equal(n, 'cc_eventos_ferias')
      return {
        getFullList: async () => rs,
        create: async (d) => {
          writes.push(d)
          if (creationFails) throw Error('rede')
          return { ...d, id: 'new' }
        },
      }
    },
  }
  const mod = { exports: {} }
  new Function(
    'require',
    'module',
    'exports',
    'crypto',
    transp('src/services/ccFeriasMemorias.ts').outputText,
  )(
    (n) =>
      n.endsWith('/client')
        ? { default: pb }
        : n.endsWith('contrachequesAuth')
          ? { verificarAcessoContracheques: () => (authorized ? 'autorizado' : 'negado') }
          : n.endsWith('/ccFerias')
            ? { buscarRevisaoFerias: async () => current }
            : n.endsWith('ccTabelasTributos13o')
              ? { listarTabelasTributos13o: async () => [t] }
              : n.endsWith('ccFeriasVisao')
                ? { ...v, hojeFerias: () => hoje }
                : m,
    mod,
    mod.exports,
    { randomUUID: () => op },
  )
  const svc = mod.exports,
    save = () => svc.registrarMemoriaFerias(i, adm, r, [], gid, aid, sim, motivo)
  await test('consulta não grava', async () => {
    assert.deepEqual(await svc.listarMemoriasFerias(i), [])
    assert.equal(writes.length, 0)
  })
  await test('acesso não autorizado não grava', async () => {
    authorized = false
    await assert.rejects(save)
    authorized = true
    assert.equal(writes.length, 0)
  })
  await test('revisão alterada não grava', async () => {
    current = { ...r, id: 'rev2' }
    await assert.rejects(save)
    current = r
    assert.equal(writes.length, 0)
  })
  await test('cabeça financeira alterada não grava', async () => {
    rs = [row]
    await assert.rejects(save)
    rs = []
    assert.equal(writes.length, 0)
  })
  await test('registro explícito grava uma única memória', async () => {
    await save()
    assert.equal(writes.length, 1)
    assert.equal(JSON.parse(writes[0].dados).tipo, 'calculo')
  })
  await test('falha de rede não provoca retry', async () => {
    creationFails = true
    await assert.rejects(save)
    assert.equal(writes.length, 2)
    creationFails = false
  })
  await test('impressão exige releitura da cabeça', async () => {
    rs = [row]
    await assert.rejects(() => svc.conferirHistoricoParaImpressao(i, r, []))
    assert.equal(writes.length, 2)
  })
  await test('impressão com releitura válida não grava', async () => {
    assert.deepEqual(await svc.conferirHistoricoParaImpressao(i, r, [row]), [row])
    assert.equal(writes.length, 2)
  })
  for (const path of [
    'src/components/contracheques/FeriasMemorias.tsx',
    'src/components/contracheques/FeriasCalculo.tsx',
    'src/components/contracheques/Ferias.tsx',
    'src/services/ccFeriasMemorias.ts',
  ])
    await test('transpilação ' + path, () =>
      assert.deepEqual(
        transp(path).diagnostics.filter((x) => x.category === ts.DiagnosticCategory.Error),
        [],
      ),
    )
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
console.log(`F5A: ${n - fail}/${n} aprovados; ${fail} falhas.`)
if (fail) process.exitCode = 1
