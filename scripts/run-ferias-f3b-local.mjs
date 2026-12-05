/** Teste isolado do contrato financeiro preliminar. Não acessa PocketBase. */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url),
  root = fileURLToPath(new URL('../', import.meta.url)),
  dir = mkdtempSync(join(tmpdir(), 'ferias-f3b-'))
let total = 0,
  fail = 0
function test(name, fn) {
  total++
  try {
    fn()
    console.log('PASS ' + name)
  } catch (e) {
    fail++
    console.error('FAIL ' + name + ' ' + e.stack)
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
        'ES2020',
        '--module',
        'commonjs',
        '--outDir',
        dir,
        join(root, 'src/lib/ccFeriasTrilhaFinanceira.ts'),
      ],
      { stdio: 'inherit', cwd: dir },
    )
  const {
    apurarTrilhaFinanceira: run,
    prepararMemoriaFerias: prep,
    conferirMemoriaFerias: check,
    validarNovoEventoTrilhaFerias: novo,
  } = require(join(dir, 'ccFeriasTrilhaFinanceira.js'))
  const { TABELA_TRIBUTOS_13O_2026: t } = require(join(dir, 'ccTributosDecimo.js'))
  const today = '2026-12-05',
    data = '2026-11-27'
  const entrada = {
    admissao: '2024-01-01',
    concessao: '2026-11-25',
    gozo: { inicio: '2026-12-01', fim: '2026-12-30' },
    pagamentoPrevisto: data,
    vigencias: [{ id: 'a', inicio: '2024-01-01', valorCentavos: 235000 }],
    historico: [],
    semVariaveisConfirmado: 'Confirmado',
    direitoDias: 30,
    saldoDisponivelDias: 30,
    tabelas: [t],
  }
  const ctx = {
    admissao: entrada.admissao,
    revisaoDireitosId: 'rev1',
    gozo: {
      ...entrada.gozo,
      id: 'gozo1',
      periodo: '2025-01-01',
      estado: 'programado',
      modalidade: 'individual',
    },
  }
  const mk = (tipo, n, anterior, extras = {}) => ({
    tipo,
    id: 'e' + n,
    numero: n,
    anterior,
    data,
    motivo: 'Confirmação de teste',
    ...extras,
  })
  const c = mk('calculo', 1, 'base', {
      data: '2026-11-25',
      revisaoDireitosId: 'rev1',
      ...prep(entrada),
    }),
    liq = c.memoria.liquidoEstimadoCentavos
  const q = mk('quitacao', 2, 'e1', { calculoId: 'e1', valorCentavos: liq }),
    a = mk('antecipacao', 2, 'e1', { data: '2026-11-26', valorCentavos: 50000 }),
    qa = mk('quitacao', 3, 'e2', {
      calculoId: 'e1',
      valorCentavos: liq - 50000,
      conciliacaoAntecipacoes: 'Tributos conferidos manualmente',
    })
  const go = (ev) => run(ctx, ev, today),
    bad = (ev) => assert.throws(() => go(ev)),
    eq = assert.equal
  test('trilha vazia: histórico desconhecido', () => eq(go([]).situacao, 'historico_desconhecido'))
  test('trilha vazia: pago nulo e não zero', () => eq(go([]).pagoCentavos, null))
  test('cálculo completo sem pagamento', () =>
    eq(go([c]).situacao, 'calculado_sem_pagamento_confirmado'))
  test('valor calculado preservado', () => eq(go([c]).calculo.memoria.liquidoEstimadoCentavos, liq))
  test('preparação copia os insumos', () => {
    let e = structuredClone(entrada)
    let p = prep(e)
    e.vigencias[0].valorCentavos++
    eq(p.entrada.vigencias[0].valorCentavos, 235000)
  })
  test('memória adulterada rejeitada', () =>
    bad([{ ...c, memoria: { ...c.memoria, brutoCentavos: 1 } }]))
  test('memória incompleta rejeitada', () => assert.throws(() => prep({ ...entrada, tabelas: [] })))
  test('histórico desconhecido não aceito para cálculo', () =>
    assert.throws(() => prep({ ...entrada, semVariaveisConfirmado: undefined })))
  test('memória íntegra revalidada', () =>
    eq(check(c.entrada, c.memoria).liquidoEstimadoCentavos, liq))
  test('ordem de chaves JSON indiferente', () =>
    eq(
      check(c.entrada, Object.fromEntries(Object.entries(c.memoria).reverse())).brutoCentavos,
      c.memoria.brutoCentavos,
    ))
  test('gozo diferente rejeitado', () =>
    bad([{ ...c, ...prep({ ...entrada, gozo: { inicio: '2026-12-02', fim: '2026-12-30' } }) }]))
  test('admissão diferente rejeitada', () =>
    bad([{ ...c, ...prep({ ...entrada, admissao: '2024-02-01' }) }]))
  test('quitação correta', () => eq(go([c, q]).situacao, 'quitacao_registrada'))
  test('saldo quitado zero', () => eq(go([c, q]).saldoCentavos, 0))
  test('quitação sem cálculo', () => bad([{ ...q, numero: 1, anterior: 'base' }]))
  test('quitação por valor inferior', () => bad([c, { ...q, valorCentavos: liq - 1 }]))
  test('quitação por valor superior', () => bad([c, { ...q, valorCentavos: liq + 1 }]))
  test('quitação data diferente da memória', () => bad([c, { ...q, data: '2026-11-28' }]))
  test('quitação em data anterior ao cálculo', () => bad([{ ...c, data: '2026-11-28' }, q]))
  test('quitação duplicada', () => bad([c, q, { ...q, id: 'e3', numero: 3, anterior: 'e2' }]))
  test('antecipação parcial preservada', () => eq(go([c, a]).saldoCentavos, liq - 50000))
  test('antecipação sem cálculo admitida', () =>
    eq(go([{ ...a, id: 'e1', numero: 1, anterior: 'base' }]).pagoCentavos, 50000))
  test('antecipação duplicada valor e data', () =>
    bad([c, a, { ...a, id: 'e3', numero: 3, anterior: 'e2' }]))
  test('antecipação após quitação rejeitada', () =>
    bad([c, q, { ...a, id: 'e3', numero: 3, anterior: 'e2' }]))
  test('antecipação zero rejeitada', () => bad([c, { ...a, valorCentavos: 0 }]))
  test('antecipação fracionária rejeitada', () => bad([c, { ...a, valorCentavos: 1.5 }]))
  test('antecipação negativa rejeitada', () => bad([c, { ...a, valorCentavos: -1 }]))
  test('quitação com antecipação conciliada', () =>
    eq(go([c, a, qa]).situacao, 'quitacao_registrada'))
  test('antecipação sem conciliação bloqueia quitação', () =>
    bad([c, a, { ...qa, conciliacaoAntecipacoes: undefined }]))
  test('antecipação superior ao líquido sinaliza excedente', () =>
    eq(go([c, { ...a, valorCentavos: liq + 1 }]).situacao, 'excedente_a_conferir'))
  test('quitação em data anterior à antecipação rejeitada', () =>
    bad([c, { ...a, data: '2026-11-28' }, qa]))
  test('histórico quitado sem valor conhecido', () => {
    const s = go([mk('historico_quitado', 1, 'base', { valorCentavos: null })])
    eq(s.historicoQuitado, true)
    eq(s.pagoCentavos, null)
    eq(s.saldoCentavos, null)
  })
  test('histórico quitado com valor conhecido', () =>
    eq(go([mk('historico_quitado', 1, 'base', { valorCentavos: 12345 })]).pagoCentavos, 12345))
  test('histórico não se soma a cálculo ativo', () =>
    bad([c, mk('historico_quitado', 2, 'e1', { valorCentavos: null })]))
  test('histórico quitado bloqueia lançamento novo', () =>
    bad([mk('historico_quitado', 1, 'base', { valorCentavos: null }), a]))
  test('cálculo idêntico rejeitado', () => bad([c, { ...c, id: 'e2', numero: 2, anterior: 'e1' }]))
  const c2 = mk('calculo', 3, 'e2', {
    data: '2026-12-03',
    revisaoDireitosId: 'rev2',
    ...prep({
      ...entrada,
      pagamentoPrevisto: '2026-12-04',
      vigencias: [{ ...entrada.vigencias[0], valorCentavos: 250000 }],
    }),
  })
  test('recalculo conserva quitação antiga', () => eq(go([c, q, c2]).pagoCentavos, liq))
  test('recalculo indica diferença', () =>
    eq(go([c, q, c2]).saldoCentavos, c2.memoria.liquidoEstimadoCentavos - liq))
  test('diferença após quitação não gera segunda quitação automática', () =>
    bad([
      c,
      q,
      c2,
      mk('quitacao', 4, 'e3', {
        data: '2026-12-04',
        calculoId: 'e3',
        valorCentavos: c2.memoria.liquidoEstimadoCentavos - liq,
        conciliacaoAntecipacoes: 'Retenções conferidas',
      }),
    ]))
  test('anulação da quitação preserva cálculo', () =>
    eq(go([c, q, mk('anulacao', 3, 'e2', { alvo: 'e2' })]).calculo.id, 'e1'))
  test('anulação fora de ordem rejeitada', () =>
    bad([c, q, mk('anulacao', 3, 'e2', { alvo: 'e1' })]))
  test('anulação dupla rejeitada', () =>
    bad([c, q, mk('anulacao', 3, 'e2', { alvo: 'e2' }), mk('anulacao', 4, 'e3', { alvo: 'e2' })]))
  test('sequência divergente', () => bad([{ ...c, numero: 2 }]))
  test('antecessor divergente', () => bad([c, { ...q, anterior: 'outro' }]))
  test('ID duplicado', () => bad([c, { ...q, id: 'e1' }]))
  test('data futura', () => bad([{ ...c, data: '2026-12-06' }]))
  test('data civil inexistente', () => bad([{ ...c, data: '2026-02-30' }]))
  test('motivo obrigatório', () => bad([{ ...c, motivo: '' }]))
  test('tipo desconhecido', () => bad([{ ...c, tipo: 'invalido' }]))
  test('gozo cancelado sinalizado para camada de persistência', () =>
    eq(
      run({ ...ctx, gozo: { ...ctx.gozo, estado: 'cancelado' } }, [c, q], today).gozoCancelado,
      true,
    ))
  test('nova operação em gozo cancelado bloqueada', () =>
    assert.throws(() => novo({ ...ctx, gozo: { ...ctx.gozo, estado: 'cancelado' } }, [], c, today)))
  test('nova memória exige revisão atual', () =>
    assert.throws(() => novo({ ...ctx, revisaoDireitosId: 'rev2' }, [], c, today)))
  test('quitação exige memória na revisão atual', () =>
    assert.throws(() => novo({ ...ctx, revisaoDireitosId: 'rev2' }, [c], q, today)))
  test('memória idêntica permitida se revisão mudou', () =>
    eq(
      novo(
        { ...ctx, revisaoDireitosId: 'rev2' },
        [c],
        { ...c, id: 'e2', numero: 2, anterior: 'e1', revisaoDireitosId: 'rev2' },
        today,
      ).calculo.id,
      'e2',
    ))
  console.log(`F3B local: ${total - fail}/${total} aprovados; ${fail} falhas.`)
  if (fail) process.exitCode = 1
} finally {
  rmSync(dir, { recursive: true, force: true })
}
