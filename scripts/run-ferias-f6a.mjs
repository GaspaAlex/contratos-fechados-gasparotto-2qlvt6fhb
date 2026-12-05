/** F6A: resumo puro e leitura com SDK simulado. Nenhuma conexão externa. */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../', import.meta.url)),
  req = createRequire(import.meta.url),
  tmp = mkdtempSync(join(tmpdir(), 'ferias-f6a-'))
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
        '--target',
        'ES2020',
        '--module',
        'commonjs',
        '--strict',
        strict,
        '--skipLibCheck',
        '--outDir',
        tmp,
        join(root, 'src/lib/ccFeriasResumo.ts'),
      ],
      { stdio: 'inherit' },
    )
  const lib = req(join(tmp, 'ccFeriasResumo.js')),
    v = req(join(tmp, 'ccFeriasVisao.js'))
  const m = req(join(tmp, 'ccFeriasMemorias.js')),
    f = req(join(tmp, 'ccFeriasTrilhaFinanceira.js'))
  const t = req(join(tmp, 'ccTributosDecimo.js')).TABELA_TRIBUTOS_13O_2026
  const i = { vinculo_id: 'v1', origem: 'funcionario', pessoa_id: 'p1' },
    adm = '2024-01-01',
    hoje = '2026-12-05',
    motivo = 'Conferência de teste',
    periodo = '2025-01-01'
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
          id: 'g1',
          periodo,
          inicio: '2026-12-10',
          fim: '2026-12-29',
          estado: 'programado',
          modalidade: 'individual',
        },
      ],
      abonos: [{ id: 'a1', periodo, dias: 10, estado: 'programado' }],
      recessos: [],
      ajustes: [],
    },
  }
  const rev = (s = estado) => ({
    ...i,
    id: 'rev1',
    numero: 1,
    anterior: 'base',
    operacao: 'revisao-000000001',
    referencia: hoje,
    motivo,
    dados: JSON.stringify(s),
  })
  const resumo = (s = estado, rs = []) => lib.resumirFerias(i, adm, rev(s), hoje, rs)
  const alterar = (fn) => {
    const s = structuredClone(estado)
    fn(s)
    return s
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
  const row = {
    ...m.prepararRegistroMemoriaFerias(
      i,
      adm,
      rev(),
      hoje,
      [],
      'g1',
      'a1',
      f.prepararMemoriaFerias(entrada),
      [t],
      motivo,
      'operacao-000000001',
    ),
    id: 'row1',
  }
  await test('sem revisão: não presumir regime, saldo ou pagamento', () => {
    const x = lib.resumirFerias(i, adm, null, hoje, [])
    assert.equal(x.regime, null)
    assert.equal(x.saldoLegalConfirmado, null)
    assert.equal(x.pendentes, 2)
    assert.equal(x.concessoes.length, 0)
  })
  await test('admissão ausente não produz saldo', () =>
    assert.throws(() => lib.resumirFerias(i, null, null, hoje, [])))
  await test('identidade divergente rejeitada', () =>
    assert.throws(() => lib.resumirFerias({ ...i, pessoa_id: 'p2' }, adm, rev(), hoje, [])))
  await test('saldo legal confirmado é parcial', () => {
    const x = resumo()
    assert.equal(x.saldoLegalConfirmado, 30)
    assert.equal(x.pendentes, 1)
  })
  await test('reserva de gozo e abono descontada só da disponibilidade', () =>
    assert.equal(resumo().disponivelConfirmado, 0))
  await test('zero confirmado não é nulo', () => {
    const s = alterar((s) => {
      s.historico.gozos = []
      s.historico.abonos = []
      s.bases[periodo].gozoAnterior = 30
    })
    const x = resumo(s)
    assert.equal(x.saldoLegalConfirmado, 0)
    assert.equal(x.historicosSemDatas, 1)
  })
  await test('histórico sem datas não cria concessão financeira', () => {
    const s = alterar((s) => {
      s.historico.gozos = []
      s.historico.abonos = []
      s.bases[periodo].gozoAnterior = 20
    })
    const x = resumo(s)
    assert.equal(x.historicosSemDatas, 1)
    assert.deepEqual(x.concessoes, [])
  })
  await test('ajuste administrativo não muda saldo legal', () => {
    const s = alterar((s) =>
      s.historico.ajustes.push({ id: 'aj1', periodo, dias: -12, justificativa: motivo }),
    )
    const x = resumo(s)
    assert.equal(x.saldoLegalConfirmado, 30)
    assert.equal(x.saldoAdministrativoConfirmado, 18)
  })
  await test('sem financeiro não presume valor pago zero', () => {
    const c = resumo().concessoes[0]
    assert.equal(c.pagoCentavos, null)
    assert.equal(c.situacao, 'historico_desconhecido')
  })
  await test('memória vigente não confirma pagamento', () => {
    const c = resumo(estado, [row]).concessoes[0]
    assert.equal(c.situacao, 'calculado_sem_pagamento_confirmado')
    assert.equal(c.pagoCentavos, null)
    assert.equal(c.memoriaDesatualizada, false)
  })
  await test('memória anterior sinalizada', () => {
    const r = { ...rev(), id: 'rev2' }
    assert.equal(lib.resumirFerias(i, adm, r, hoje, [row]).concessoes[0].memoriaDesatualizada, true)
  })
  const novoEvento = (evento, prev) => ({
    ...i,
    id: 'row' + (prev.length + 1),
    gozo_id: 'g1',
    evento_id: evento.id,
    numero: prev.length + 1,
    anterior: prev.at(-1)?.id ?? 'base',
    revisao_id: 'rev1',
    operacao: evento.id,
    referencia: hoje,
    dados: JSON.stringify(evento),
  })
  const antecipacao = novoEvento(
    {
      id: 'antecipacao1',
      numero: 2,
      anterior: row.evento_id,
      tipo: 'antecipacao',
      data: hoje,
      motivo,
      valorCentavos: 100000,
    },
    [row],
  )
  const quitacao = novoEvento(
    {
      id: 'quitacao1',
      numero: 3,
      anterior: antecipacao.evento_id,
      tipo: 'quitacao',
      data: hoje,
      motivo,
      calculoId: row.evento_id,
      valorCentavos: JSON.parse(row.dados).memoria.liquidoEstimadoCentavos - 100000,
      conciliacaoAntecipacoes: motivo,
    },
    [row, antecipacao],
  )
  await test('antecipação não equivale à quitação', () => {
    const c = resumo(estado, [row, antecipacao]).concessoes[0]
    assert.equal(c.situacao, 'pagamento_registrado')
    assert.equal(c.pagoCentavos, 100000)
    assert.ok(c.saldoCentavos > 0)
  })
  await test('quitação ativa confirma saldo zero', () => {
    const c = resumo(estado, [row, antecipacao, quitacao]).concessoes[0]
    assert.equal(c.situacao, 'quitacao_registrada')
    assert.equal(c.saldoCentavos, 0)
  })
  await test('anulação restaura situação financeira anterior', () => {
    const a = novoEvento(
      {
        id: 'anulacao1',
        numero: 4,
        anterior: quitacao.evento_id,
        tipo: 'anulacao',
        data: hoje,
        motivo,
        alvo: quitacao.evento_id,
      },
      [row, antecipacao, quitacao],
    )
    assert.equal(
      resumo(estado, [row, antecipacao, quitacao, a]).concessoes[0].situacao,
      'pagamento_registrado',
    )
  })
  await test('quitação histórica sem valor não presume zero', () => {
    const s = alterar((s) => {
      s.historico.gozos[0] = {
        ...s.historico.gozos[0],
        inicio: '2026-11-01',
        fim: '2026-11-20',
        estado: 'efetivado',
        modalidade: 'historico',
        justificativa: motivo,
      }
    })
    const h = novoEvento(
      {
        id: 'hist1',
        numero: 1,
        anterior: 'base',
        tipo: 'historico_quitado',
        data: hoje,
        motivo,
        valorCentavos: null,
      },
      [],
    )
    const c = resumo(s, [h]).concessoes[0]
    assert.equal(c.situacao, 'historico_quitado')
    assert.equal(c.pagoCentavos, null)
  })
  await test('evento financeiro órfão rejeitado', () =>
    assert.throws(() => resumo(estado, [{ ...row, gozo_id: 'outro' }]), /sem concessão/))
  await test('financeiro sem revisão rejeitado', () =>
    assert.throws(() => lib.resumirFerias(i, adm, null, hoje, [row]), /sem concessão/))
  await test('sequência financeira inválida rejeitada', () =>
    assert.throws(() => resumo(estado, [{ ...row, numero: 2 }])))
  await test('gozo cancelado sem financeiro omitido', () => {
    const s = alterar((s) => (s.historico.gozos[0].estado = 'cancelado'))
    assert.deepEqual(resumo(s).concessoes, [])
  })
  await test('gozo cancelado com financeiro ativo não é ocultado', () => {
    const s = alterar((s) => (s.historico.gozos[0].estado = 'cancelado'))
    assert.throws(() => resumo(s, [row]), /cancelada/)
  })
  await test('recesso de virada do ano aparece sem lançamento financeiro', () => {
    const s = alterar((s) =>
      s.historico.recessos.push({
        id: 'r1',
        inicio: '2026-12-30',
        fim: '2027-01-03',
        estado: 'programado',
        observacao: motivo,
      }),
    )
    assert.equal(resumo(s).recessos.length, 1)
  })
  await test('recesso cancelado omitido', () => {
    const s = alterar((s) =>
      s.historico.recessos.push({
        id: 'r1',
        inicio: '2026-12-30',
        fim: '2027-01-03',
        estado: 'cancelado',
        observacao: motivo,
      }),
    )
    assert.deepEqual(resumo(s).recessos, [])
  })
  await test('erro individual não apaga outros participantes', async () => {
    const p = [
      { id: '1', nome: 'A' },
      { id: '2', nome: 'B' },
    ]
    const l = await lib.consultarResumosFerias(p, async (x) => {
      if (x.id === '1') throw Error('Falha')
      return resumo()
    })
    assert.equal(l[0].erro, 'Falha')
    assert.equal(l[1].resumo.saldoLegalConfirmado, 30)
  })
  await test('lista vazia não consulta', async () =>
    assert.deepEqual(
      await lib.consultarResumosFerias([], () => {
        throw Error('Não chamar')
      }),
      [],
    ))
  let ts
  try {
    ts = req('typescript')
  } catch {
    const global = execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim()
    ts = req(join(global, 'typescript'))
  }
  const src = readFileSync(join(root, 'src/services/ccFeriasResumo.ts'), 'utf8')
  const js = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText
  const p = { vinculoId: 'v1', funcionarioId: 'p1', nome: 'Exemplo', ativoNoCartao: true }
  let calls = [],
    changed = false
  const service = { exports: {} }
  new Function('require', 'module', 'exports', js)(
    (name) => {
      if (name === '@/services/ccFerias')
        return {
          buscarRevisaoFerias: async () => {
            calls.push('revisao')
            return changed && calls.length > 2 ? { ...rev(), id: 'rev2' } : rev()
          },
        }
      if (name === '@/services/ccFeriasMemorias')
        return {
          listarMemoriasFerias: async () => {
            calls.push('financeiro')
            return []
          },
        }
      if (name === '@/lib/ccFeriasVisao') return { ...v, hojeFerias: () => hoje }
      if (name === '@/lib/ccFeriasResumo') return lib
      throw Error('Importação inesperada ' + name)
    },
    service,
    service.exports,
  )
  await test('serviço consulta explicitamente e relê revisão', async () => {
    calls = []
    const l = await service.exports.carregarResumoFerias([p], [{ id: 'v1', admissao: adm }])
    assert.deepEqual(calls, ['revisao', 'financeiro', 'revisao'])
    assert.equal(l[0].resumo.saldoLegalConfirmado, 30)
  })
  await test('serviço recusa revisão alterada durante leitura', async () => {
    calls = []
    changed = true
    const l = await service.exports.carregarResumoFerias([p], [{ id: 'v1', admissao: adm }])
    assert.match(l[0].erro, /alterados/)
    changed = false
  })
  for (const arquivo of [
    'src/components/contracheques/FeriasResumo.tsx',
    'src/components/contracheques/Ferias.tsx',
    'src/services/ccFeriasResumo.ts',
  ])
    await test('transpilação ' + arquivo, () => {
      const z = ts.transpileModule(readFileSync(join(root, arquivo), 'utf8'), {
        fileName: arquivo,
        reportDiagnostics: true,
        compilerOptions: {
          jsx: ts.JsxEmit.ReactJSX,
          target: ts.ScriptTarget.ES2020,
          module: ts.ModuleKind.ESNext,
        },
      })
      assert.equal(
        z.diagnostics.filter((d) => d.category === ts.DiagnosticCategory.Error).length,
        0,
      )
    })
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
console.log(`F6A: ${n - fail}/${n} aprovados; ${fail} falhas.`)
if (fail) process.exitCode = 1
