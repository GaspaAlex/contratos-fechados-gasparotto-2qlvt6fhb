// pocketbase/hooks/seguranca_preparatoria.js
//
// SEC-P — DEFESA EM PROFUNDIDADE (camada 2b da migration 0133)
// ============================================================
// Proteções aplicadas nos REQUEST hooks (só requisições de clientes da API;
// gravações internas do servidor — $app.save em hooks e crons — NÃO passam
// aqui, então o fluxo "novo protocolo do mesmo caso" e o preenchimento de
// caso_continuacoes permanecem intactos):
//   1. protocolo (update): limpa qualquer tentativa de alterar os campos de
//      continuidade (caso_origem, protocolo_anterior, caso_continuacoes,
//      tipo_continuidade) — continuidade nasce uma vez e não muda.
//   2. protocolo (create): limpa caso_continuacoes enviado por cliente (é
//      gerido pelo hook protocolo_novo_mesmo_caso.js); caso_origem,
//      protocolo_anterior e tipo_continuidade continuam graváveis na criação
//      (fluxo legítimo confirmado).
//   3. users (update): impede que não-gestor altere o campo `perfil`
//      (autopromoção). Gestores continuam autorizados a alterar perfil.
//
// COMPATIBILIDADE: usa apenas onRecordUpdateRequest/onRecordCreateRequest com
// filtro por nome de coleção — APIs presentes no runtime atual do PocketBase
// (mesmo padrão do hook leads_aux_acidente_defaults.js, já em produção).
// Se uma destas APIs não existir no runtime, o próprio PocketBase registra o
// erro de carregamento deste arquivo APENAS nele — os demais hooks (arquivos
// separados) continuam carregando normalmente.
//
// ⚠ RUNTIME JSVM (goja): pool separado — toda a lógica vive DENTRO de cada
// callback. ⚠ DEPLOYER: recusa declarações na coluna 0 — cada hook é uma
// única chamada no nível superior (padrão dos demais hooks deste projeto).

// 1) protocolo — UPDATE: campos de continuidade são imutáveis via API.
onRecordUpdateRequest((e) => {
  e.next()

  var CONT = ['caso_origem', 'protocolo_anterior', 'caso_continuacoes', 'tipo_continuidade']
  for (var i = 0; i < CONT.length; i++) {
    if (e.record.dirty(CONT[i])) {
      // Restaura o valor original — alteração de continuidade via API é
      // descartada (a regra da migration 0133 já recusa o pedido com :isset;
      // isto cobre bypass de regra e requisições parciais).
      e.record.set(CONT[i], e.record.original().get(CONT[i]))
      console.log(
        '[SEC-P] protocolo: alteração de continuidade descartada | campo=' +
          CONT[i] +
          ' | id=' +
          e.record.id,
      )
    }
  }
}, 'protocolo')

// 2) protocolo — CREATE: caso_continuacoes é gerido pelo hook interno.
onRecordCreateRequest((e) => {
  e.next()

  var enviadas = e.record.getStringSlice('caso_continuacoes') || []
  if (enviadas.length > 0) {
    e.record.set('caso_continuacoes', [])
    console.log('[SEC-P] protocolo: caso_continuacoes enviado por cliente descartado na criação')
  }
}, 'protocolo')

// 3) users — UPDATE: não-gestor não altera o próprio `perfil`.
onRecordUpdateRequest((e) => {
  e.next()

  var auth = e.requestInfo().auth
  var ehGestor =
    !!auth && auth.collection().name === 'users' && auth.getString('perfil') === 'gestor'
  if (e.record.dirty('perfil') && !ehGestor) {
    e.record.set('perfil', e.record.original().get('perfil'))
    console.log('[SEC-P] users: alteração de perfil por não-gestor descartada | id=' + e.record.id)
  }
}, 'users')
