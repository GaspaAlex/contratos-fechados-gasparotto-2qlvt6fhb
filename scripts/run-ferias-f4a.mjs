/** F4A — contrato da visão/cadastro e serviço com SDK simulado. Sem banco real. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../', import.meta.url)),
  req = createRequire(import.meta.url)
const tmp = mkdtempSync(join(tmpdir(), 'ferias-f4a-'))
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
  const exe = tsc ? process.execPath : 'tsc',
    args = tsc ? [tsc] : []
  for (const strict of ['true', 'false'])
    execFileSync(
      exe,
      [
        ...args,
        '--target',
        'ES2020',
        '--module',
        'commonjs',
        '--strict',
        strict,
        '--skipLibCheck',
        '--outDir',
        tmp,
        join(root, 'src/lib/ccFeriasVisao.ts'),
      ],
      { stdio: 'pipe' },
    )
  const { identidadeFerias, hojeFerias, projetarFerias, prepararRevisaoCadastroFerias } = req(
    join(tmp, 'ccFeriasVisao.js'),
  )
  const p = {
      vinculoId: 'vinculo1',
      funcionarioId: 'pessoa1',
      nome: 'Exemplo',
      ativoNoCartao: true,
    },
    i = identidadeFerias(p),
    adm = '2023-09-09',
    hoje = '2026-12-05',
    op = 'operacao-1234567890',
    motivo = 'Confirmação administrativa'
  const regime = { tipo: 'regime', regime: 'clt' },
    base = {
      tipo: 'base',
      periodo: adm,
      base: {
        estado: 'confirmado',
        direito: 30,
        gozoAnterior: 12,
        abonoAnterior: 0,
        justificativa: motivo,
      },
    }
  const prep = (a, acao, m = motivo) => prepararRevisaoCadastroFerias(i, adm, a, hoje, m, op, acao)
  const r = { ...prep(null, regime), id: 'rev1' },
    r2 = { ...prep(r, base), id: 'rev2' }
  await test('identidade funcionário', () =>
    assert.deepEqual(i, { vinculo_id: 'vinculo1', origem: 'funcionario', pessoa_id: 'pessoa1' }))
  await test('identidade independente', () =>
    assert.equal(
      identidadeFerias({ ...p, funcionarioId: undefined, colaboradorId: 'c1' }).origem,
      'colaborador',
    ))
  await test('duas identidades recusadas', () =>
    assert.throws(() => identidadeFerias({ ...p, colaboradorId: 'c1' })))
  await test('identidade ausente recusada', () =>
    assert.throws(() => identidadeFerias({ ...p, funcionarioId: undefined })))
  await test('data civil Brasília antes da meia-noite', () =>
    assert.equal(hojeFerias(new Date('2026-12-06T02:59:59Z')), hoje))
  await test('data civil Brasília após meia-noite', () =>
    assert.equal(hojeFerias(new Date('2026-12-06T03:00:00Z')), '2026-12-06'))
  await test('sem revisão não presume regime', () =>
    assert.equal(projetarFerias(i, adm, null, hoje).estado, null))
  await test('sem revisão projeta quatro períodos', () =>
    assert.equal(projetarFerias(i, adm, null, hoje).periodos.length, 4))
  await test('sem revisão não presume saldo ou vencimento', () => {
    const v = projetarFerias(i, adm, null, hoje)
    assert.ok(Object.values(v.saldos).every((x) => x === null))
    assert.ok(v.alertas.every((a) => a.tipo !== 'vencido'))
  })
  await test('admissão ausente', () => assert.throws(() => projetarFerias(i, null, null, hoje)))
  await test('admissão inexistente', () =>
    assert.throws(() => projetarFerias(i, '2026-02-30', null, hoje)))
  await test('admissão futura', () =>
    assert.throws(() => projetarFerias(i, '2027-01-01', null, hoje)))
  await test('regime explícito e revisão inicial', () => {
    assert.equal(r.numero, 1)
    assert.equal(r.anterior, 'base')
    assert.equal(JSON.parse(r.dados).regime, 'clt')
  })
  await test('regime doméstico sem nomes fixos', () =>
    assert.equal(
      JSON.parse(prep(null, { tipo: 'regime', regime: 'domestico' }).dados).regime,
      'domestico',
    ))
  await test('não substitui regime já salvo', () =>
    assert.throws(() => prep(r, { tipo: 'regime', regime: 'domestico' })))
  await test('base sem regime bloqueada', () => assert.throws(() => prep(null, base)))
  await test('base confirma saldo sem quitar financeiramente', () => {
    const v = projetarFerias(i, adm, r2, hoje)
    assert.equal(v.saldos[adm].saldoLegal, 18)
    assert.equal(v.estado.historico.gozos.length, 0)
    assert.equal(v.saldos['2024-09-09'], null)
  })
  await test('sequência e anterior', () => {
    assert.equal(r2.numero, 2)
    assert.equal(r2.anterior, 'rev1')
  })
  await test('justificativa obrigatória', () => assert.throws(() => prep(r, base, 'x')))
  await test('base excede direito', () =>
    assert.throws(() => prep(r, { ...base, base: { ...base.base, gozoAnterior: 31 } })))
  await test('abono excede limite', () =>
    assert.throws(() => prep(r, { ...base, base: { ...base.base, abonoAnterior: 11 } })))
  await test('base em aquisição bloqueada', () =>
    assert.throws(() => prep(r, { ...base, periodo: '2026-09-09' })))
  await test('período inexistente bloqueado', () =>
    assert.throws(() => prep(r, { ...base, periodo: '2000-01-01' })))
  await test('revisão idêntica bloqueada', () => assert.throws(() => prep(r2, base)))
  await test('base com evento bloqueada', () => {
    const d = JSON.parse(r2.dados)
    d.historico.gozos.push({
      id: 'gozo1',
      periodo: adm,
      inicio: '2024-10-01',
      fim: '2024-10-05',
      estado: 'efetivado',
      modalidade: 'individual',
    })
    assert.throws(() => prep({ ...r2, dados: JSON.stringify(d) }, base), /Período com eventos/)
  })
  await test('identidade de revisão divergente', () =>
    assert.throws(() => projetarFerias(i, adm, { ...r2, pessoa_id: 'outra' }, hoje)))
  await test('admissão da revisão divergente', () =>
    assert.throws(() => projetarFerias(i, '2023-09-10', r2, hoje)))
  await test('JSON inválido falha fechado', () =>
    assert.throws(() => projetarFerias(i, adm, { ...r2, dados: '{' }, hoje)))
  // Transpila o serviço real e injeta somente SDK/auth. Validação pura real.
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
  assert.equal(out.diagnostics.filter((d) => d.category === ts.DiagnosticCategory.Error).length, 0)
  let rows = [],
    writes = [],
    reads = [],
    authorized = true
  const pb = {
    authStore: { isValid: true, record: { id: 'mock' } },
    filter: (s, v) => {
      assert.equal(s, 'origem = {:o} && pessoa_id = {:p}')
      assert.deepEqual(v, { o: i.origem, p: i.pessoa_id })
      return 'mock-filter'
    },
    collection: (n) => {
      assert.equal(n, 'cc_revisoes_ferias')
      return {
        getList: async (...a) => {
          reads.push(a)
          return { items: rows }
        },
        create: async (d) => {
          writes.push(d)
          return { ...d, id: 'new' }
        },
      }
    },
  }
  const mod = { exports: {} }
  new Function('require', 'module', 'exports', out.outputText)(
    (n) =>
      n.endsWith('/client')
        ? { default: pb }
        : n.endsWith('contrachequesAuth')
          ? { verificarAcessoContracheques: () => (authorized ? 'autorizado' : 'nao_autorizado') }
          : req(join(tmp, 'ccFeriasVisao.js')),
    mod,
    mod.exports,
  )
  const svc = mod.exports
  await test('serviço consulta última revisão sem gravar', async () => {
    rows = [r]
    assert.equal(await svc.buscarRevisaoFerias(i), r)
    assert.equal(writes.length, 0)
    assert.equal(reads.at(-1)[2].sort, '-numero')
  })
  await test('serviço sem revisão retorna null', async () => {
    rows = []
    assert.equal(await svc.buscarRevisaoFerias(i), null)
  })
  await test('serviço autorização falha fechado', async () => {
    authorized = false
    const n = reads.length
    await assert.rejects(() => svc.buscarRevisaoFerias(i))
    assert.equal(reads.length, n)
    authorized = true
  })
  await test('serviço concorrência bloqueia criação', async () => {
    rows = [r]
    await assert.rejects(() => svc.salvarCadastroFerias(i, adm, null, motivo, regime))
    assert.equal(writes.length, 0)
  })
  await test('serviço grava apenas revisão explícita', async () => {
    rows = []
    const x = await svc.salvarCadastroFerias(i, adm, null, motivo, regime)
    assert.equal(x.numero, 1)
    assert.equal(writes.length, 1)
    assert.equal(JSON.parse(x.dados).regime, 'clt')
  })
  for (const path of ['src/components/contracheques/Ferias.tsx', 'src/pages/Contracheques.tsx'])
    await test('transpilação TSX ' + path, () => {
      const r = ts.transpileModule(readFileSync(join(root, path), 'utf8'), {
        fileName: path,
        compilerOptions: {
          target: ts.ScriptTarget.ES2020,
          module: ts.ModuleKind.ESNext,
          jsx: ts.JsxEmit.ReactJSX,
        },
        reportDiagnostics: true,
      })
      assert.equal(
        r.diagnostics.filter((d) => d.category === ts.DiagnosticCategory.Error).length,
        0,
      )
    })
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
console.log(`F4A: ${total - fail}/${total} aprovados; ${fail} falhas.`)
if (fail) process.exitCode = 1
