/** Runner isolado, sem escrever no projeto nem acessar banco.
 * Em projeto: node scripts/run-ferias-f1.mjs (usa TypeScript local).
 * Ambiente externo: TYPESCRIPT_PATH=/caminho/typescript.js node scripts/run-ferias-f1.mjs.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const ts = require(process.env.TYPESCRIPT_PATH || 'typescript')
const fonte = readFileSync(new URL('../src/lib/ccFeriasDireitos.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(fonte, {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
  reportDiagnostics: true,
})
assert.equal(js.diagnostics?.filter((d) => d.category === ts.DiagnosticCategory.Error).length, 0)
const m = await import(
  'data:text/javascript;base64,' + Buffer.from(js.outputText).toString('base64')
)
let total = 0,
  falhas = 0
function teste(nome, fn) {
  total++
  try {
    fn()
    console.log(`PASS ${nome}`)
  } catch (e) {
    falhas++
    console.error(`FAIL ${nome}: ${e.stack}`)
  }
}
const eq = assert.deepEqual,
  throws = assert.throws
const ref = '2026-12-04',
  inicio = '2023-09-09',
  p = m.gerarPeriodos(inicio, ref),
  chave = p[2].chave
const h = (extra = {}) => ({ gozos: [], abonos: [], recessos: [], ajustes: [], ...extra })
const b = (extra = {}) => ({
  estado: 'confirmado',
  direito: 30,
  gozoAnterior: 0,
  abonoAnterior: 0,
  justificativa: 'Conferência',
  ...extra,
})
const g = (extra = {}) => ({
  id: 'g1',
  periodo: chave,
  inicio: '2026-10-01',
  fim: '2026-10-15',
  estado: 'efetivado',
  modalidade: 'individual',
  ...extra,
})
const a = (extra = {}) => ({ id: 'a1', periodo: chave, dias: 10, estado: 'efetivado', ...extra })
const r = (extra = {}) => ({
  id: 'r1',
  inicio: '2026-12-23',
  fim: '2027-01-03',
  estado: 'programado',
  ...extra,
})
for (const [s, ok] of [
  ['2026-02-30', false],
  ['2026-04-31', false],
  ['2024-02-29', true],
  ['2025-02-29', false],
  ['2026-00-01', false],
  ['2026-1-01', false],
  ['0000-01-01', false],
  ['0099-01-01', true],
  ['2026-12-31', true],
])
  teste('data ' + s, () => eq(m.dataValida(s), ok))
teste('intervalo invertido', () => throws(() => m.diasCorridos('2026-12-02', '2026-12-01')))
teste('dia único inclusivo', () => eq(m.diasCorridos(ref, ref), 1))
teste('virada anual', () => eq(m.somarDias('2026-12-31', 1), '2027-01-01'))
teste('bissexto sem deriva', () =>
  eq(
    [1, 2, 3, 4].map((n) => m.aniversario('2024-02-29', n)),
    ['2025-03-01', '2026-03-01', '2027-03-01', '2028-02-29'],
  ),
)
teste('quatro períodos preservados', () => eq(p.length, 4))
teste('fim concessivo correto', () => eq(p[2].fimConcessivo, '2027-09-08'))
teste('dia anterior à aquisição', () =>
  eq(m.gerarPeriodos('2026-08-26', '2027-08-25')[0].estado, 'em_aquisicao'),
)
teste('aquisição no aniversário', () =>
  eq(
    m.gerarPeriodos('2026-08-26', '2027-08-26').map((x) => x.estado),
    ['adquirido', 'em_aquisicao'],
  ),
)
teste('admissão futura', () => eq(m.gerarPeriodos('2027-01-01', ref), []))
teste('reinício confirmado', () => {
  const v = m.gerarPeriodos('2026-06-15', '2027-01-04', [
    { data: '2026-12-22', causa: 'coletivas_confirmadas', justificativa: 'Evento confirmado' },
  ])
  eq(
    v.map((x) => [x.inicio, x.fimAquisitivo, x.estado]),
    [
      ['2026-06-15', '2026-12-21', 'interrompido'],
      ['2026-12-22', '2027-12-21', 'em_aquisicao'],
    ],
  )
})
teste('reinício sem justificativa', () =>
  throws(() =>
    m.gerarPeriodos(inicio, ref, [
      { data: '2024-01-01', causa: 'perda_confirmada', justificativa: '' },
    ]),
  ),
)
teste('reinício duplicado', () => {
  const e = { data: '2024-01-01', causa: 'perda_confirmada', justificativa: 'x' }
  throws(() => m.gerarPeriodos(inicio, ref, [e, e]))
})
for (const [f, d] of [
  [0, 30],
  [5, 30],
  [6, 24],
  [14, 24],
  [15, 18],
  [23, 18],
  [24, 12],
  [32, 12],
  [33, 0],
])
  teste('faltas ' + f, () => eq(m.direitoClt(f), d))
teste('faltas inválidas', () => throws(() => m.direitoClt(-1)))
teste('domestico integral', () => eq(m.direitoAnual('domestico', 0), 30))
teste('domestico parcial confirmado', () => eq(m.direitoAnual('domestico', 0, 14), 14))
teste('domestico faltas exige confirmação', () => throws(() => m.direitoAnual('domestico', 3)))
teste('abono máximo', () => eq([30, 24, 18, 12].map(m.limiteAbono), [10, 8, 6, 4]))
teste('distribuição recesso', () =>
  eq(m.distribuirCompetencias(r()), [
    { competencia: '2026-12', dias: 9 },
    { competencia: '2027-01', dias: 3 },
  ]),
)
teste('fevereiro bissexto', () =>
  eq(m.distribuirCompetencias({ inicio: '2024-02-28', fim: '2024-03-01' }), [
    { competencia: '2024-02', dias: 2 },
    { competencia: '2024-03', dias: 1 },
  ]),
)
teste('fim/inicio sobrepostos', () =>
  eq(
    m.sobrepostos(
      { inicio: '2026-10-01', fim: '2026-10-15' },
      { inicio: '2026-10-15', fim: '2026-10-20' },
    ),
    true,
  ),
)
teste('intervalos adjacentes', () =>
  eq(
    m.sobrepostos(
      { inicio: '2026-10-01', fim: '2026-10-15' },
      { inicio: '2026-10-16', fim: '2026-10-20' },
    ),
    false,
  ),
)
teste('histórico desconhecido', () =>
  eq(m.apurarSaldo(p[2], { estado: 'desconhecido' }, h()), null),
)
teste('aquisitivo em curso não é saldo', () => eq(m.apurarSaldo(p[3], b(), h()), null))
teste('base confirmada zero gozo', () => eq(m.apurarSaldo(p[2], b(), h()).saldoLegal, 30))
teste('gozo parcial preserva saldo', () =>
  eq(m.apurarSaldo(p[2], b(), h({ gozos: [g()] })).saldoLegal, 15),
)
teste('abono e gozo', () =>
  eq(m.apurarSaldo(p[2], b(), h({ gozos: [g()], abonos: [a()] })).saldoLegal, 5),
)
teste('reserva não é gozo', () => {
  const s = m.apurarSaldo(p[2], b(), h({ gozos: [g({ estado: 'programado' })] }))
  eq([s.saldoLegal, s.disponivelProgramar], [30, 15])
})
teste('cancelamento libera reserva', () =>
  eq(m.apurarSaldo(p[2], b(), h({ gozos: [g({ estado: 'cancelado' })] })).disponivelProgramar, 30),
)
teste('excesso de abono', () =>
  throws(() => m.apurarSaldo(p[2], b(), h({ abonos: [a({ dias: 11 })] }))),
)
teste('excesso de saldo', () =>
  throws(() => m.apurarSaldo(p[2], b({ gozoAnterior: 20 }), h({ gozos: [g()] }))),
)
teste('base sem justificativa', () =>
  throws(() => m.apurarSaldo(p[2], b({ justificativa: '' }), h())),
)
teste('recesso não reduz saldo', () =>
  eq(m.apurarSaldo(p[2], b(), h({ recessos: [r()] })).saldoLegal, 30),
)
teste('ajuste administrativo não altera legal', () => {
  const s = m.apurarSaldo(
    p[2],
    b(),
    h({ ajustes: [{ id: 'j', periodo: chave, dias: -12, justificativa: 'Controle interno' }] }),
  )
  eq([s.saldoLegal, s.saldoAdministrativo], [30, 18])
})
teste('ajuste cancelado', () =>
  eq(
    m.apurarSaldo(
      p[2],
      b(),
      h({ ajustes: [{ id: 'j', periodo: chave, dias: -12, justificativa: 'x', cancelado: true }] }),
    ).saldoAdministrativo,
    30,
  ),
)
teste('identificador duplicado', () =>
  throws(() => m.validarHistorico(h({ gozos: [g(), g()] }), p, ref)),
)
teste('gozo futuro não efetivado', () =>
  throws(() =>
    m.validarHistorico(h({ gozos: [g({ inicio: '2027-01-01', fim: '2027-01-15' })] }), p, ref),
  ),
)
teste('gozo anterior à aquisição', () =>
  throws(() =>
    m.validarHistorico(h({ gozos: [g({ inicio: '2026-08-01', fim: '2026-08-15' })] }), p, ref),
  ),
)
teste('sobreposição entre períodos', () =>
  throws(() =>
    m.validarHistorico(h({ gozos: [g(), g({ id: 'g2', periodo: p[1].chave })] }), p, ref),
  ),
)
teste('recesso e férias sobrepostos', () =>
  throws(() =>
    m.validarHistorico(
      h({ gozos: [g()], recessos: [r({ inicio: '2026-10-10', fim: '2026-10-20' })] }),
      p,
      ref,
    ),
  ),
)
teste('recesso cancelado não conflita', () =>
  m.validarHistorico(
    h({
      gozos: [g()],
      recessos: [r({ inicio: '2026-10-10', fim: '2026-10-20', estado: 'cancelado' })],
    }),
    p,
    ref,
  ),
)
teste('recesso ainda programado não gera ajuste vinculado', () =>
  throws(() =>
    m.validarHistorico(
      h({
        recessos: [r()],
        ajustes: [{ id: 'j', periodo: chave, dias: -12, justificativa: 'x', recessoId: 'r1' }],
      }),
      p,
      ref,
    ),
  ),
)
teste('recesso vinculado único', () => {
  const hist = h({
    recessos: [r({ estado: 'efetivado' })],
    ajustes: [{ id: 'j', periodo: chave, dias: -12, justificativa: 'x', recessoId: 'r1' }],
  })
  m.validarHistorico(hist, p, '2027-01-04')
  throws(() =>
    m.validarHistorico(
      { ...hist, ajustes: [...hist.ajustes, { ...hist.ajustes[0], id: 'j2' }] },
      p,
      '2027-01-04',
    ),
  )
})
for (const [reg, total, part, ok] of [
  ['clt', 30, [30], true],
  ['clt', 30, [20, 10], true],
  ['clt', 30, [14, 8, 8], true],
  ['clt', 30, [10, 10, 10], false],
  ['clt', 30, [26, 4], false],
  ['clt', 30, [10], true],
  ['clt', 30, [10, 10], false],
  ['clt', 20, [14, 6], true],
  ['clt', 12, [12], true],
  ['domestico', 30, [15, 15], true],
  ['domestico', 30, [14, 8, 8], false],
  ['domestico', 30, [13, 17], true],
])
  teste('fracionamento ' + reg + ' ' + total + ' ' + part, () =>
    eq(m.fracionamentoIndividual(reg, total, part, true), ok),
  )
teste('fracionamento sem concordância', () =>
  eq(m.fracionamentoIndividual('clt', 30, [15, 15], false), false),
)
teste('Natal início proibido', () =>
  eq(m.validarInicioFerias('2026-12-23', ['2026-12-25'], [0]), false),
)
teste('início antes do DSR', () => eq(m.validarInicioFerias('2026-12-18', [], [0]), false))
teste('início 22/12', () => eq(m.validarInicioFerias('2026-12-22', ['2026-12-25'], [0]), true))
teste('prazos individuais', () =>
  eq(m.prazosFerias('2027-02-01', 'individual'), { aviso: '2027-01-02', pagamento: '2027-01-30' }),
)
teste('prazos coletivos', () =>
  eq(m.prazosFerias('2026-12-22', 'coletiva'), { aviso: '2026-12-07', pagamento: '2026-12-20' }),
)
teste('dias fora do prazo parcial', () =>
  eq(m.diasGozoForaPrazo({ inicio: '2027-09-01', fim: '2027-09-15' }, '2027-09-08'), 7),
)
teste('gozo totalmente tempestivo', () =>
  eq(m.diasGozoForaPrazo({ inicio: '2027-09-01', fim: '2027-09-08' }, '2027-09-08'), 0),
)
teste('alertas antigos desconhecidos', () => {
  const v = m.alertasDireitos(p, {}, ref)
  eq(v.filter((x) => x.tipo === 'historico_pendente').length, 3)
  assert.ok(!v.some((x) => x.tipo === 'vencido'))
})
teste('alerta vencido saldo confirmado', () => {
  const s = m.apurarSaldo(p[0], b(), h())
  eq(m.alertasDireitos(p, { [p[0].chave]: s }, ref)[0].tipo, 'vencido')
})
teste('alerta não ignora gozo parcial', () => {
  const s = m.apurarSaldo(p[2], b(), h({ gozos: [g()] }))
  const v = m.alertasDireitos(p, { [chave]: s }, '2027-08-10').find((x) => x.periodo === chave)
  eq(v.urgencia, 'critico')
  eq(v.ultimaDataInicioTeorica, '2027-08-25')
})
teste('saldo zero sem alerta', () => {
  const s = m.apurarSaldo(p[2], b({ gozoAnterior: 30 }), h())
  assert.ok(!m.alertasDireitos(p, { [chave]: s }, '2027-08-10').some((x) => x.periodo === chave))
})
teste('programação sem confirmação rejeitada', () =>
  throws(() => m.apurarDireitos(inicio, ref, {}, h({ gozos: [g({ estado: 'programado' })] }))),
)
teste('apuração integrada confirmada', () =>
  eq(
    m.apurarDireitos(inicio, ref, { [chave]: b() }, h({ gozos: [g()] })).saldos[chave].saldoLegal,
    15,
  ),
)
teste('proporcional seis avos', () =>
  eq(m.estimarProporcional('2026-06-15', '2026-12-22', 30), { avos: 6, diasTeoricos: 15 }),
)
teste('proporcional quatro avos', () =>
  eq(m.estimarProporcional('2026-08-26', '2026-12-22', 30), { avos: 4, diasTeoricos: 10 }),
)
teste('proporcional três avos', () =>
  eq(m.estimarProporcional('2026-09-25', '2026-12-22', 30), { avos: 3, diasTeoricos: 7.5 }),
)
teste('fração 14 dias não conta', () =>
  eq(m.estimarProporcional('2026-06-15', '2026-06-29', 30).avos, 0),
)
teste('fração 15 dias conta', () =>
  eq(m.estimarProporcional('2026-06-15', '2026-06-30', 30).avos, 1),
)
teste('causa de reinício inválida', () =>
  throws(() =>
    m.gerarPeriodos(inicio, ref, [{ data: '2024-01-01', causa: 'x', justificativa: 'x' }]),
  ),
)
teste('sem vínculo não permite recesso', () =>
  throws(() => m.apurarDireitos('2027-01-01', ref, {}, h({ recessos: [r()] }))),
)
teste('reserva de abono não é abono efetivado', () => {
  const s = m.apurarSaldo(p[2], b(), h({ abonos: [a({ estado: 'programado' })] }))
  eq([s.saldoLegal, s.reservadosAbono, s.disponivelProgramar], [30, 10, 20])
})
teste('recesso efetivado 12 dias, ajuste mantém 30 legais', () => {
  const hist = h({
    recessos: [r({ estado: 'efetivado' })],
    ajustes: [
      {
        id: 'j',
        periodo: chave,
        dias: -12,
        justificativa: 'Controle administrativo',
        recessoId: 'r1',
      },
    ],
  })
  const s = m.apurarDireitos(inicio, '2027-01-04', { [chave]: b() }, hist).saldos[chave]
  eq([s.saldoLegal, s.saldoAdministrativo, s.disponivelProgramar], [30, 18, 30])
})
teste('prazo concessivo 90 dias — informativo', () => {
  const s = m.apurarSaldo(p[2], b(), h())
  const v = m
    .alertasDireitos(p, { [chave]: s }, m.somarDias(p[2].fimConcessivo, -90))
    .find((x) => x.periodo === chave)
  eq(v.urgencia, 'informativo')
})
teste('prazo concessivo 60 dias — atenção', () => {
  const s = m.apurarSaldo(p[2], b(), h())
  const v = m
    .alertasDireitos(p, { [chave]: s }, m.somarDias(p[2].fimConcessivo, -60))
    .find((x) => x.periodo === chave)
  eq(v.urgencia, 'atencao')
})
teste('prazo concessivo 30 dias — crítico', () => {
  const s = m.apurarSaldo(p[2], b(), h())
  const v = m
    .alertasDireitos(p, { [chave]: s }, m.somarDias(p[2].fimConcessivo, -30))
    .find((x) => x.periodo === chave)
  eq(v.urgencia, 'critico')
})
teste('intervalos de períodos contíguos em anos bissextos', () => {
  const v = m.gerarPeriodos('2020-02-29', '2032-03-01')
  for (let i = 1; i < v.length; i++) {
    eq(m.somarDias(v[i - 1].fimAquisitivo, 1), v[i].inicio)
    eq(v[i - 1].inicioConcessivo, v[i].inicio)
    eq(v[i - 1].fimConcessivo, v[i].fimAquisitivo)
  }
})
teste('conservação dos dias por competência em 366 dias', () => {
  const ini = '2024-01-01',
    fim = '2024-12-31'
  eq(
    m.distribuirCompetencias({ inicio: ini, fim }).reduce((s, x) => s + x.dias, 0),
    366,
  )
})
console.log(`F1: ${total - falhas}/${total} aprovados; ${falhas} falhas.`)
if (falhas) process.exitCode = 1
