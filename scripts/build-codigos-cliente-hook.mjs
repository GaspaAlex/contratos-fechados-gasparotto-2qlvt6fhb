// Gerador determinístico. O hook entregue já está gerado; não é necessário rodar
// este script no deploy. O Node 24 externo usa tipos removidos nativamente.
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import * as nodeModule from 'node:module'
import { criarRuntime } from './codigos-cliente-runtime.mjs'
const req = createRequire(import.meta.url)
const path = (p) => new URL('../' + p, import.meta.url)
const fonte = readFileSync(path('src/lib/codigosCliente.ts'), 'utf8')
let js
try {
  const ts = req('typescript')
  js = ts.transpileModule(fonte, {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext },
  }).outputText
} catch {
  if (!nodeModule.stripTypeScriptTypes) throw new Error('Use TypeScript do projeto ou Node >=22.13')
  js = nodeModule.stripTypeScriptTypes(fonte)
}
const { BANCO_PALAVRAS, resolverSubstituicoes } = await import(
  'data:text/javascript;base64,' + Buffer.from(js).toString('base64')
)
// Não há dependência de escopo compartilhado ou require de arquivos no JSVM.
const indent = (s) =>
  s
    .split('\n')
    .map((l) => '  ' + l)
    .join('\n')
const bloco = [
  indent(resolverSubstituicoes.toString()),
  indent(criarRuntime.toString()),
  '  const banco = ' + JSON.stringify(BANCO_PALAVRAS),
  '  const runtime = (tx) => criarRuntime(tx, resolverSubstituicoes, banco,',
  "    () => $security.randomStringWithAlphabet(4, '0123456789abcdef'),",
  '    () => new Date().toISOString(), (col) => new Record(col))',
].join('\n')
function auto(evento, update) {
  return (
    evento +
    '(function (e) {\n' +
    '  e.next()\n' +
    "  if (e.record.getString('status') !== 'Protocolado Judicial') return\n" +
    bloco +
    '\n' +
    '  try {\n' +
    (update
      ? "    if (e.record.original().getString('status') === 'Protocolado Judicial') return\n"
      : '') +
    '    e.app.runInTransaction((tx) => { runtime(tx).garantir(e.record.id) })\n' +
    "  } catch (_) {\n    // O protocolo já foi salvo; não induzir segundo cadastro. Gestor pode recuperar no lote.\n    console.error('[CSC] Falha na geração automática; código pendente de geração.')\n  }\n}, 'protocolo')\n"
  )
}
const rota = `routerAdd('POST', '/backend/v1/gasparotto/codigos-cliente/{acao}/{protocolo}/{versao}', function (e) {
  e.response.header().set('Cache-Control', 'no-store, private')
  if (!e.auth || e.auth.collection().name !== 'users') return e.json(401, { error: 'Autenticação necessária.' })
  const acao = e.request.pathValue('acao')
  const id = e.request.pathValue('protocolo')
  const versao = e.request.pathValue('versao')
  if (['listar', 'revelar', 'marcar', 'lote', 'substituir'].indexOf(acao) < 0) return e.json(400, { error: 'Ação inválida.' })
${bloco}
  let status = 200, resposta = null
  try {
    e.app.runInTransaction((tx) => {
      // Perfil atual obtido no servidor, nunca do corpo, query ou estado da UI.
      const usuario = tx.findRecordById('users', e.auth.id)
      const perfil = usuario.getString('perfil')
      if (perfil !== 'gestor' && perfil !== 'colaborador') {
        status = 403; resposta = { error: 'Perfil não autorizado.' }; return
      }
      if ((acao === 'lote' || acao === 'substituir') && perfil !== 'gestor') {
        status = 403; resposta = { error: 'Exclusivo do gestor.' }; return
      }
      if (acao === 'lote' && versao !== 'confirmar') {
        status = 400; resposta = { error: 'Confirmação necessária.' }; return
      }
      const svc = runtime(tx)
      if (acao === 'listar') resposta = { itens: svc.listar() }
      else if (acao === 'revelar') resposta = svc.revelar(id)
      else if (acao === 'marcar') resposta = svc.marcar(id, versao, usuario.id)
      else if (acao === 'lote') resposta = svc.lote(usuario.id)
      else resposta = svc.substituir(id, versao, usuario.id)
      if (!resposta) {
        status = 409; resposta = { error: 'Código indisponível ou alterado; atualize a consulta.' }
      }
    })
    return e.json(status, resposta)
  } catch (_) {
    // Não devolver erros de índices, payloads ou palavras em logs/respostas.
    console.error('[CSC] Falha em operação de códigos.')
    return e.json(500, { error: 'Não foi possível completar a operação. Tente novamente.' })
  }
})
`
const output =
  '// GERADO por scripts/build-codigos-cliente-hook.mjs. Não editar apenas uma cópia dos helpers.\n' +
  auto('onRecordAfterCreateSuccess', false) +
  '\n' +
  auto('onRecordAfterUpdateSuccess', true) +
  '\n' +
  rota
if (process.argv.includes('--check')) {
  // O formatação automática do Skip pode mudar espaços, mas não o comportamento.
  if (readFileSync(path('pocketbase/hooks/codigos_seguranca_cliente.js'), 'utf8') !== output)
    throw new Error('Hook diverge do gerador')
} else writeFileSync(path('pocketbase/hooks/codigos_seguranca_cliente.js'), output)
