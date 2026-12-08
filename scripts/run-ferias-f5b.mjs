/** F5B: pagamento, documento e serviço com SDK simulado. Nenhuma conexão real. */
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
  tmp = mkdtempSync(join(tmpdir(), 'ferias-f5b-'))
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
        join(root, 'src/lib/ccFeriasPagamentos.ts'),
      ],
      { stdio: 'inherit' },
    )
  const pg = req(join(tmp, 'ccFeriasPagamentos.js')),
    m = req(join(tmp, 'ccFeriasMemorias.js')),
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
  let seq = 0
  const opNovo = () => `pagamento-teste-${String(++seq).padStart(8, '0')}`
  const pgto = (rs, acao, rev = r, tabs = [t], dia = hoje, g = gid) =>
    pg.prepararPagamentoFerias(i, adm, rev, dia, rs, g, acao, tabs, motivo, opNovo())
  const rr = (b, id) => ({ ...b, id })
  const saldo = sim.memoria.liquidoEstimadoCentavos
  const ant = { tipo: 'antecipacao', data: hoje, valorCentavos: 10000 }
  const a = pgto([row], ant),
    ar = rr(a, 'rowA')
  const quita = {
    tipo: 'quitacao',
    data: hoje,
    valorCentavos: saldo - 10000,
    conciliacaoAntecipacoes: 'Conciliação conferida',
  }
  const q = pgto([row, ar], quita),
    qr = rr(q, 'rowQ')
  const resumo = (rs, rev = r) => m.consultarMemoriasFerias(i, adm, rev, hoje, rs, gid)
  await test('antecipação preserva sequência global e local', () => {
    assert.equal(a.numero, 2)
    assert.equal(a.anterior, row.id)
    assert.equal(JSON.parse(a.dados).anterior, ev.id)
  })
  await test('antecipação não confirma gozo nem quitação', () => {
    assert.equal(resumo([row, ar]).situacao, 'pagamento_registrado')
    assert.equal(resumo([row, ar]).pagoCentavos, 10000)
  })
  await test('antecipação sem memória bloqueada na interface', () =>
    assert.throws(() => pgto([], ant)))
  await test('antecipação com memória desatualizada bloqueada', () =>
    assert.throws(() => pgto([row], ant, { ...r, id: 'rev2' })))
  await test('antecipação duplicada rejeitada', () => assert.throws(() => pgto([row, ar], ant)))
  await test('antecipação zero rejeitada', () =>
    assert.throws(() => pgto([row], { ...ant, valorCentavos: 0 })))
  await test('antecipação negativa rejeitada', () =>
    assert.throws(() => pgto([row], { ...ant, valorCentavos: -1 })))
  await test('data futura rejeitada', () =>
    assert.throws(() => pgto([row], { ...ant, data: '2026-12-06' })))
  await test('quitação exata após antecipação', () => {
    assert.equal(resumo([row, ar, qr]).situacao, 'quitacao_registrada')
    assert.equal(resumo([row, ar, qr]).saldoCentavos, 0)
    assert.equal(resumo([row, ar, qr]).pagoCentavos, saldo)
  })
  await test('quitação exige conciliação de antecipações', () =>
    assert.throws(() => pgto([row, ar], { ...quita, conciliacaoAntecipacoes: '' })))
  await test('quitação menor que saldo rejeitada', () =>
    assert.throws(() => pgto([row, ar], { ...quita, valorCentavos: quita.valorCentavos - 1 })))
  await test('quitação maior que saldo rejeitada', () =>
    assert.throws(() => pgto([row, ar], { ...quita, valorCentavos: quita.valorCentavos + 1 })))
  await test('data divergente da memória rejeitada', () =>
    assert.throws(() => pgto([row, ar], { ...quita, data: '2026-12-04' })))
  await test('memória de revisão antiga rejeitada para quitação', () =>
    assert.throws(() => pgto([row, ar], quita, { ...r, id: 'rev2' })))
  await test('tabela alterada rejeitada para quitação', () =>
    assert.throws(() => pgto([row, ar], quita, r, [])))
  await test('quitação duplicada rejeitada', () => assert.throws(() => pgto([row, ar, qr], quita)))
  await test('antecipação após quitação rejeitada', () =>
    assert.throws(() => pgto([row, ar, qr], { ...ant, valorCentavos: 500 })))
  await test('quitação direta sem antecipação', () =>
    assert.equal(
      resumo([row, rr(pgto([row], { tipo: 'quitacao', data: hoje, valorCentavos: saldo }), 'rowD')])
        .situacao,
      'quitacao_registrada',
    ))
  await test('quitação de saldo zero quando antecipação cobre o líquido', () => {
    const a2 = rr(pgto([row], { ...ant, valorCentavos: saldo }), 'rowZ')
    const q2 = rr(pgto([row, a2], { ...quita, valorCentavos: 0 }), 'rowZ2')
    assert.equal(resumo([row, a2, q2]).situacao, 'quitacao_registrada')
  })
  await test('excedente não pode ser quitado por valor negativo', () => {
    const a2 = rr(pgto([row], { ...ant, valorCentavos: saldo + 1 }), 'rowZ')
    assert.equal(resumo([row, a2]).situacao, 'excedente_a_conferir')
    assert.throws(() => pgto([row, a2], { ...quita, valorCentavos: -1 }))
  })
  const anul = pgto([row, ar, qr], { tipo: 'anulacao', alvo: q.evento_id }),
    anr = rr(anul, 'rowN')
  await test('anulação da quitação preserva antecipação', () => {
    assert.equal(resumo([row, ar, qr, anr]).pagoCentavos, 10000)
    assert.equal(pg.eventosAtivosFerias(i, [row, ar, qr, anr]).length, 2)
  })
  await test('anulação fora de ordem rejeitada', () =>
    assert.throws(() => pgto([row, ar, qr], { tipo: 'anulacao', alvo: a.evento_id })))
  const an2 = rr(pgto([row, ar, qr, anr], { tipo: 'anulacao', alvo: a.evento_id }), 'rowN2')
  const an3 = rr(pgto([row, ar, qr, anr, an2], { tipo: 'anulacao', alvo: row.evento_id }), 'rowN3')
  await test('anulações em ordem inversa liberam concessão', () =>
    assert.doesNotThrow(() =>
      pg.conferirCancelamentoFerias(i, [row, ar, qr, anr, an2, an3], 'gozos', gid),
    ))
  await test('pagamento ativo bloqueia cancelamento vinculado', () =>
    assert.throws(() => pg.conferirCancelamentoFerias(i, [row, ar, qr], 'gozos', gid)))
  await test('abono ativo bloqueia cancelamento vinculado', () =>
    assert.throws(() => pg.conferirCancelamentoFerias(i, [row, ar, qr], 'abonos', aid)))
  await test('movimento alheio não bloqueado', () =>
    pg.conferirCancelamentoFerias(i, [row, ar, qr], 'gozos', 'outro'))
  await test('trilha inválida falha fechada', () =>
    assert.throws(() => pg.conferirCancelamentoFerias(i, [{ ...row, numero: 3 }], 'gozos', gid)))
  await test('trilha local inválida falha fechada', () =>
    assert.throws(() =>
      pg.conferirCancelamentoFerias(
        i,
        [{ ...row, dados: JSON.stringify({ ...ev, numero: 2 }) }],
        'gozos',
        gid,
      ),
    ))
  const rrHist = {
    ...r,
    dados: JSON.stringify({
      ...estado,
      historico: {
        ...estado.historico,
        abonos: [],
        gozos: [
          {
            ...estado.historico.gozos[0],
            inicio: '2026-11-01',
            fim: '2026-11-20',
            estado: 'efetivado',
            modalidade: 'historico',
            justificativa: motivo,
          },
        ],
      },
    }),
  }
  const hist = { tipo: 'historico_quitado', data: '2026-11-01', valorCentavos: null }
  const h = pgto([], hist, rrHist),
    hr = rr(h, 'rowH')
  await test('histórico quitado sem valor conhecido', () => {
    assert.equal(resumo([hr], rrHist).historicoQuitado, true)
    assert.equal(resumo([hr], rrHist).pagoCentavos, null)
  })
  await test('histórico com valor conhecido preservado', () =>
    assert.equal(
      resumo([rr(pgto([], { ...hist, valorCentavos: 12345 }, rrHist), 'rowH2')], rrHist)
        .pagoCentavos,
      12345,
    ))
  await test('histórico exige gozo efetivado', () => assert.throws(() => pgto([], hist)))
  await test('histórico duplicado rejeitado', () => assert.throws(() => pgto([hr], hist, rrHist)))
  await test('recálculo explícito depois de antecipação', () => {
    const sim2 = f.prepararMemoriaFerias({
      ...entrada,
      vigencias: [{ ...entrada.vigencias[0], valorCentavos: 240000 }],
    })
    const b = m.prepararRegistroMemoriaFerias(
      i,
      adm,
      r,
      hoje,
      [row, ar],
      gid,
      aid,
      sim2,
      [t],
      motivo,
      opNovo(),
      true,
    )
    assert.equal(resumo([row, ar, rr(b, 'rowC')]).pagoCentavos, 10000)
  })
  await test('recálculo mesmo explícito após quitação rejeitado', () =>
    assert.throws(() =>
      m.prepararRegistroMemoriaFerias(
        i,
        adm,
        r,
        hoje,
        [row, ar, qr],
        gid,
        aid,
        sim,
        [t],
        motivo,
        opNovo(),
        true,
      ),
    ))
  await test('documento exige quitação ativa', () =>
    assert.throws(() => pg.montarRegistroPagamentoHtml(i, adm, r, hoje, [row, ar], gid, 'Pessoa')))
  await test('documento usa registros confirmados e escapa HTML', () => {
    const html = pg.montarRegistroPagamentoHtml(
      i,
      adm,
      r,
      hoje,
      [row, ar, qr],
      gid,
      '<script>nome</script>',
    )
    assert.ok(html.includes('&lt;script&gt;nome'))
    assert.ok(!html.includes('<script>nome'))
    assert.ok(html.includes('Total registrado'))
    for (const x of [
      'ADVOCACIA GASPAROTTO',
      '#C9922A',
      'Pagamentos registrados',
      'Líquido da memória',
      'linha-assinatura',
    ])
      assert.ok(html.includes(x), x)
    assert.ok(html.includes('não substitui comprovante de transferência'))
    assert.ok(html.includes(q.evento_id))
  })
  await test('documento rejeita quitação anulada', () =>
    assert.throws(() =>
      pg.montarRegistroPagamentoHtml(i, adm, r, hoje, [row, ar, qr, anr], gid, 'Pessoa'),
    ))
  await test('hook real simulado aceita antecipação', () => hook(a, [row]))
  await test('hook real simulado aceita quitação', () => hook(q, [row, ar]))
  await test('hook real simulado aceita anulação', () => hook(anul, [row, ar, qr]))
  await test('hook real simulado rejeita tentativa concorrente', () =>
    assert.throws(() => hook(q, [row, ar, qr])))
  let writes = 0,
    autoriz = true,
    falha = false,
    atuais = [row, ar],
    revAtual = r
  const pb = {
    authStore: { isValid: true, record: {} },
    collection: (n) => {
      assert.equal(n, 'cc_eventos_ferias')
      return {
        create: async (d) => {
          writes++
          if (falha) throw Error('rede')
          return { ...d, id: 'nova' }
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
    transp('src/services/ccFeriasPagamentos.ts').outputText,
  )(
    (n) =>
      n.endsWith('/client')
        ? { default: pb }
        : n.endsWith('contrachequesAuth')
          ? { verificarAcessoContracheques: () => (autoriz ? 'autorizado' : 'negado') }
          : n.endsWith('ccTabelasTributos13o')
            ? { listarTabelasTributos13o: async () => [t] }
            : n.endsWith('/ccFeriasMemorias')
              ? {
                  conferirHistoricoParaImpressao: async (i, r, rs) => {
                    if (r.id !== revAtual.id || JSON.stringify(rs) !== JSON.stringify(atuais))
                      throw Error('desatualizado')
                    return atuais
                  },
                }
              : n.endsWith('ccFeriasVisao')
                ? { ...v, hojeFerias: () => hoje }
                : pg,
    mod,
    mod.exports,
    { randomUUID: opNovo },
  )
  const salvar = () =>
    mod.exports.registrarPagamentoFerias(i, adm, r, [row, ar], gid, quita, motivo)
  await test('serviço rejeita acesso não autorizado', async () => {
    autoriz = false
    await assert.rejects(salvar)
    autoriz = true
    assert.equal(writes, 0)
  })
  await test('serviço rejeita revisão desatualizada', async () => {
    revAtual = { ...r, id: 'rev2' }
    await assert.rejects(salvar)
    revAtual = r
    assert.equal(writes, 0)
  })
  await test('serviço rejeita trilha desatualizada', async () => {
    atuais = [row, ar, qr]
    await assert.rejects(salvar)
    atuais = [row, ar]
    assert.equal(writes, 0)
  })
  await test('serviço grava somente uma confirmação explícita', async () => {
    await salvar()
    assert.equal(writes, 1)
  })
  await test('serviço não repete após falha incerta', async () => {
    falha = true
    await assert.rejects(salvar)
    assert.equal(writes, 2)
  })
  for (const path of [
    'src/components/contracheques/FeriasPagamentos.tsx',
    'src/components/contracheques/FeriasMemorias.tsx',
    'src/components/contracheques/Ferias.tsx',
    'src/services/ccFeriasPagamentos.ts',
    'src/services/ccFerias.ts',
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
console.log(`F5B: ${n - fail}/${n} aprovados; ${fail} falhas.`)
if (fail) process.exitCode = 1
