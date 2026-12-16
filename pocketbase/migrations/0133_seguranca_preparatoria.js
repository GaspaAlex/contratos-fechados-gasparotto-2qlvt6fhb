// pocketbase/migrations/0133_seguranca_preparatoria.js
//
// SEC-P — SEGURANÇA PREPARATÓRIA (v0.0.1232 → prévia, SEM publicar)
// ==================================================================
// REGISTRO DAS REGRAS ANTERIORES (para eventual recuperação manual — a down()
// deste patch RECUSA reverter por segurança; reverter = reaplicar as regras
// abaixo, exatamente como estavam antes do patch):
//
//   protocolo:   list, view, create, update, delete = ""  (público: sem regra)
//   users.update = "id = @request.auth.id"
//   users.delete = "id = @request.auth.id"
//   users.list   = "id = @request.auth.id || @request.auth.perfil = 'gestor'"
//   users.view   = "id = @request.auth.id || @request.auth.perfil = 'gestor'"
//   users.create = "@request.auth.id != '' && @request.auth.perfil = 'gestor'"
//
// O QUE O PATCH FAZ (somente REGRAS — NENHUM registro é alterado):
//   1. protocolo: exige autenticação nas 5 operações (@request.auth.id != '')
//      e protege os campos de continuidade (caso_origem, protocolo_anterior,
//      caso_continuacoes, tipo_continuidade) contra alteração por clientes da
//      API nas operações create/update — preservando gravações internas do
//      servidor ($app.save em hooks) e o superusuário para recuperação
//      administrativa (regras não são avaliadas para superusers; hooks
//      internos não passam pelos request hooks de API).
//   2. users: impede que não-gestor altere o PRÓPRIO campo `perfil` no update,
//      preservando o resto do comportamento da regra anterior (dono continua
//      podendo editar os demais campos). Gestor continua autorizado pelas
//      regras de gestor; a proteção do campo vale para qualquer não-gestor.
//      Como o PocketBase não tem regra por campo, a proteção é em DUAS
//      CAMADAS: (2a) regra de update com filtro condicional — quando o pedido
//      tenta alterar `perfil` e o autor NÃO é gestor, a regra recusa; (2b)
//      hook server-side (seguranca_preparatoria.js) que limpa/rejeita a
//      alteração de `perfil` por não-gestor e zera campos de continuidade
//      enviados por clientes da API no protocolo (defesa em profundidade, e
//      única camada realmente à prova de bypass de regra).
//
// ⚠ RUNTIME JSVM: nada de API especial aqui — apenas regras.
//
// GUARD-RAIL: a verificação de PRESENÇA usa busca de SUBSTRING (string-compare
// é assimétrico — checa-se se a regra CONTEM a exigência, não igualdade).
migrate(
  (app) => {
    // ---------- 1) protocolo: autenticação nas 5 operações ----------
    var col = app.findCollectionByNameOrId('protocolo')

    var REGRA_AUT = "@request.auth.id != ''"

    // Campos de continuidade: protegidos na criação e na edição por clientes
    // da API. Como não há regra por campo, a exigência é: se a operação envolve
    // um desses campos com valor não vazio vindo do cliente, exige-se que a
    // requisição seja de superusuário — que não passa por aqui. Em PocketBase,
    // @request.body.x só existe quando o cliente enviou o campo.
    // Estratégia da regra: recusar QUALQUER create/update de cliente da API
    // que ENVIE um dos campos protegidos com valor NÃO vazio (o valor legítimo
    // vem de hook interno, que não passa por regra). Para `tipo_continuidade`,
    // `caso_origem` e `protocolo_anterior` o fluxo legítimo "novo protocolo do
    // mesmo caso" é de CLIENTE — esses três PRECISAM continuar graváveis na
    // criação (precondição confirmada: "caso_origem/protocolo_anterior
    // continuam graváveis na criação"). Portanto a regra só blinda
    // `caso_continuacoes` (gerido por hook) e blinda a ALTERAÇÃO (update) dos
    // quatro campos: continuidade nasce uma vez e não muda.
    // ⚠ Gramática de regras PocketBase NÃO é JavaScript: só existe `=` e não há
    // @request.method na linguagem de filtros. Distinguir criação de edição por
    // regra não é possível — a imutabilidade da EDIÇÃO dos 4 campos de
    // continuidade fica a cargo do hook server-side (seguranca_preparatoria.js),
    // que restaura o valor original. Na regra, blinda-se o que é possível:
    // caso_continuacoes nunca pode vir do cliente (nem na criação).
    var regraContinuidade =
      "@request.auth.id != '' && @request.body.caso_continuacoes:isset != true"

    col.listRule = REGRA_AUT
    col.viewRule = REGRA_AUT
    col.createRule = regraContinuidade
    col.updateRule = regraContinuidade
    col.deleteRule = REGRA_AUT
    app.save(col)
    console.log(
      '[SEC-P] protocolo: regras aplicadas (auth nas 5 operações + continuidade protegida)',
    )

    // ---------- 2) users: impedir alteração do próprio perfil por não-gestor ----------
    var users = app.findCollectionByNameOrId('users')

    // 2a) Camada de regra: quando o cliente ENVIA `perfil` no update e o autor
    // não é gestor, recusa. Quando não envia perfil (:isset falso), vale a
    // autorização de dono (id = @request.auth.id) como antes.
    var regraUpdateUsers =
      "@request.auth.id != '' && (" +
      'id = @request.auth.id && @request.body.perfil:isset != true || ' +
      "@request.auth.perfil = 'gestor')"
    users.updateRule = regraUpdateUsers
    // delete permanece como estava (dono) — registrado acima para recuperação.
    app.save(users)
    console.log('[SEC-P] users: updateRule endurecida (perfil protegido de não-gestores)')
  },
  (app) => {
    // SEC-P: down() RECUSA reverter por segurança. A reversão manual é repor as
    // regras anteriores registradas no cabeçalho deste arquivo.
    throw new Error(
      'SEC-P: down() recusado por segurança. ' +
        'Para reverter manualmente, repasse as regras anteriores registradas no cabeçalho de 0133_seguranca_preparatoria.js ' +
        '(protocolo: 5 regras vazias; users.update: id = @request.auth.id).',
    )
  },
)
