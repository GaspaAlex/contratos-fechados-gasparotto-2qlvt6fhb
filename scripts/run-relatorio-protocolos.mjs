#!/usr/bin/env node
// Cenários sintéticos do HTML de impressão: não abre janela real nem acessa o banco.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// Node recente importa TS diretamente; nas versões anteriores, usa o TS do projeto.
let printReport
try {
  ;({ printReport } = await import('../src/lib/print-report.ts'))
} catch (error) {
  if (error.code !== 'ERR_UNKNOWN_FILE_EXTENSION') throw error
  const ts = createRequire(import.meta.url)('typescript')
  const source = readFileSync(new URL('../src/lib/print-report.ts', import.meta.url), 'utf8')
  const dir = mkdtempSync(join(tmpdir(), 'relatorio-protocolos-'))
  try {
    const target = join(dir, 'print-report.mjs')
    writeFileSync(
      target,
      ts.transpileModule(source, {
        compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
      }).outputText,
    )
    ;({ printReport } = await import(pathToFileURL(target).href))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const columns = [
  { header: '#', accessor: (_item, index) => index + 1 },
  { header: 'Nome', accessor: 'nome' },
  { header: 'Status', accessor: 'status' },
]
const rowDetails = (item) => [
  ...(item.revisar_em ? [{ label: 'Revisar em', value: item.revisar_em, accent: true }] : []),
  ...(item.observacoes?.trim() ? [{ label: 'Observações', value: item.observacoes }] : []),
]
const fixture = (nome, extras = {}) => ({ nome, status: 'Faltando Documentos', ...extras })
const render = (overrides) => {
  let html = ''
  const previousWindow = globalThis.window
  globalThis.window = {
    open: () => ({
      document: {
        open() {},
        write: (value) => {
          html += value
        },
        close() {},
      },
    }),
  }
  try {
    printReport({
      title: 'Relatório de Protocolos',
      columns,
      data: [],
      orientation: 'landscape',
      totalLabel: 'Total de registros',
      ...overrides,
    })
    return html
  } finally {
    if (previousWindow === undefined) delete globalThis.window
    else globalThis.window = previousWindow
  }
}
const count = (text, token) => text.split(token).length - 1
const cases = [
  [
    'Sem opção: estrutura original e ausência total de linhas e CSS novos',
    () => {
      const html = render({ data: [fixture('Cliente A'), fixture('Cliente B')] })
      assert.equal(count(html, '<tbody>'), 1)
      assert.equal(count(html, '<tr><td style='), 2)
      assert.ok(!html.includes('print-record'))
      assert.ok(html.includes('Total de registros: 2'))
    },
  ],
  [
    'Com revisão e observações: colspan certo, grupo único, total correto',
    () => {
      const html = render({
        rowDetails,
        data: [
          fixture('Cliente A', { revisar_em: '08/02/2027', observacoes: 'Retorno agendado.' }),
        ],
      })
      assert.equal(count(html, '<tbody class="print-record">'), 1)
      assert.equal(count(html, '<tr class="print-record-details">'), 1)
      assert.match(html, /<td aria-hidden="true"><\/td><td colspan="2">/)
      assert.ok(html.includes('Revisar em:</strong> <span>08/02/2027'))
      assert.ok(html.includes('Observações:</strong> <span>Retorno agendado.'))
      assert.ok(html.includes('Total de registros: 1'))
    },
  ],
  [
    'Sem acompanhamento ou só espaços: nenhuma linha complementar',
    () => {
      const html = render({
        rowDetails,
        data: [fixture('Cliente A'), fixture('Cliente B', { observacoes: ' \n  ' })],
      })
      assert.equal(count(html, '<tbody class="print-record">'), 2)
      assert.equal(count(html, '<tr class="print-record-details">'), 0)
      assert.ok(html.includes('Total de registros: 2'))
    },
  ],
  [
    'Somente revisão e somente observações: cada item tem sua própria linha',
    () => {
      const html = render({
        rowDetails,
        data: [
          fixture('Cliente A', { revisar_em: '08/02/2027' }),
          fixture('Cliente B', { observacoes: 'Aguardar documentação.' }),
        ],
      })
      assert.equal(count(html, '<tr class="print-record-details">'), 2)
      assert.equal(count(html, 'Revisar em:'), 1)
      assert.equal(count(html, 'Observações:'), 1)
      assert.ok(html.indexOf('08/02/2027') < html.indexOf('Cliente B'))
    },
  ],
  [
    'Observação com tags, aspas, & e parágrafos: íntegra, escapada, sem HTML executável',
    () => {
      const observation = 'Linha 1: <img src=x onerror="alert(1)"> & \'aspas\'\n\nLinha 2: fim.'
      const html = render({
        rowDetails,
        data: [fixture('Cliente A', { observacoes: observation })],
      })
      assert.ok(
        html.includes(
          '&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; &#039;aspas&#039;\n\nLinha 2: fim.',
        ),
      )
      assert.ok(!html.includes('<img src=x'))
      assert.ok(html.includes('white-space: pre-wrap'))
    },
  ],
  [
    'Registro já mascarado: callback recebe exatamente os dados fornecidos',
    () => {
      const masked = Object.freeze(fixture('Cliente oculto', { observacoes: 'Observação oculta' }))
      const html = render({
        rowDetails: (item) => {
          assert.equal(item, masked)
          return rowDetails(item)
        },
        data: [masked],
      })
      assert.ok(html.includes('Cliente oculto'))
      assert.ok(html.includes('Observação oculta'))
    },
  ],
  [
    'Recorte vazio e filtros: mensagem e total zero, sem linha extra',
    () => {
      const html = render({
        rowDetails,
        filters: ['Status: Faltando Documentos', 'Ano: 2026'],
        data: [],
      })
      assert.ok(html.includes('Nenhum registro encontrado.'))
      assert.ok(html.includes('Total de registros: 0'))
      assert.ok(html.includes('Status: Faltando Documentos | Ano: 2026'))
      assert.equal(count(html, '<tr class="print-record-details">'), 0)
    },
  ],
  [
    'Comentário excepcionalmente longo: conteúdo completo e CSS de quebra',
    () => {
      const long = Array.from(
        { length: 250 },
        (_, i) => `Parágrafo ${i + 1} — informação fictícia.`,
      ).join('\n')
      const html = render({ rowDetails, data: [fixture('Cliente A', { observacoes: long })] })
      assert.ok(html.includes(long))
      assert.ok(html.includes('overflow-wrap: anywhere'))
      assert.ok(html.includes('break-inside: avoid'))
      assert.ok(html.includes('Total de registros: 1'))
    },
  ],
]
let passed = 0
for (const [name, run] of cases) {
  run()
  passed++
  console.log(`OK — ${name}`)
}
console.log(
  `Relatório de Protocolos: ${passed}/${cases.length} cenários aprovados (HTML, sem renderização em navegador).`,
)
