// BUILD FUNCIONAL — CADASTRO, FÉRIAS E 13º NO MÓDULO CONTRACHEQUES
// ============================================================
// Aditivo — NADA existente é alterado nem destruído:
//   • cc_participantes: campos NOVOS admissao (date), cargo (text) e
//     departamento (text) — o cadastro funcional do módulo. Nada é
//     preenchido automaticamente (o dono informa cada data).
//   • cc_ferias (NOVA) — períodos de férias USUFRUÍDAS (início/fim) por
//     participante (relation→cc_participantes);
//   • cc_13o_pagamentos (NOVA) — confirmação MANUAL de pagamento das
//     parcelas do 13º (relation→cc_participantes, única por ano/parcela).
//
// ACESSO: mesmas regras das outras collections do módulo (cc_salarios 0110,
// cc_participantes 0111, cc_colaboradores 0112) — só o usuário autorizado
// (ID interno estável ou e-mail de fallback). Nenhuma regra pública.
//
// ⚠ Nenhum registro é criado aqui (nada fictício; prévia e produção
// compartilham o banco). Reexecutar é idempotente.

const REGRAS = {
  listRule:
    "@request.auth.id != '' && (@request.auth.id = 'yxubawrt8aser8k' || @request.auth.email = 'escritorio@advocaciagasparotto.com.br')",
  viewRule:
    "@request.auth.id != '' && (@request.auth.id = 'yxubawrt8aser8k' || @request.auth.email = 'escritorio@advocaciagasparotto.com.br')",
  createRule:
    "@request.auth.id != '' && (@request.auth.id = 'yxubawrt8aser8k' || @request.auth.email = 'escritorio@advocaciagasparotto.com.br')",
  updateRule:
    "@request.auth.id != '' && (@request.auth.id = 'yxubawrt8aser8k' || @request.auth.email = 'escritorio@advocaciagasparotto.com.br')",
  deleteRule:
    "@request.auth.id != '' && (@request.auth.id = 'yxubawrt8aser8k' || @request.auth.email = 'escritorio@advocaciagasparotto.com.br')",
}

migrate(
  (app) => {
    // --------------------------------------------------------------
    // 1. cc_participantes: campos do CADASTRO FUNCIONAL (aditivos)
    // --------------------------------------------------------------
    const participantes = app.findCollectionByNameOrId('cc_participantes')
    let mudou = false
    if (!participantes.fields.getByName('admissao')) {
      participantes.fields.add(
        new DateField({ name: 'admissao' }), // sem required: nada é presumido
      )
      mudou = true
    }
    if (!participantes.fields.getByName('cargo')) {
      participantes.fields.add(new TextField({ name: 'cargo', max: 120 }))
      mudou = true
    }
    if (!participantes.fields.getByName('departamento')) {
      participantes.fields.add(new TextField({ name: 'departamento', max: 120 }))
      mudou = true
    }
    if (mudou) app.save(participantes)

    // --------------------------------------------------------------
    // 2. cc_ferias — períodos de férias usufruídas
    // --------------------------------------------------------------
    if (!app.findCollectionByNameOrId('cc_ferias')) {
      const participanteId = app.findCollectionByNameOrId('cc_participantes').id
      app.save(
        new Collection({
          type: 'base',
          name: 'cc_ferias',
          fields: [
            {
              type: 'relation',
              name: 'participante',
              required: true,
              collectionId: participanteId,
              maxSelect: 1,
              cascadeDelete: false,
            },
            { type: 'date', name: 'inicio', required: true },
            { type: 'date', name: 'fim', required: true },
            { type: 'text', name: 'observacao', max: 200 },
            { type: 'autodate', name: 'created', onCreate: true, onUpdate: false },
          ],
          indexes: ['CREATE INDEX idx_cc_ferias_participante ON cc_ferias (participante)'],
          ...REGRAS,
        }),
      )
    }

    // --------------------------------------------------------------
    // 3. cc_13o_pagamentos — confirmação manual das parcelas do 13º
    // --------------------------------------------------------------
    if (!app.findCollectionByNameOrId('cc_13o_pagamentos')) {
      const participanteId = app.findCollectionByNameOrId('cc_participantes').id
      app.save(
        new Collection({
          type: 'base',
          name: 'cc_13o_pagamentos',
          fields: [
            {
              type: 'relation',
              name: 'participante',
              required: true,
              collectionId: participanteId,
              maxSelect: 1,
              cascadeDelete: false,
            },
            { type: 'number', name: 'ano', required: true, onlyInt: true, min: 2000, max: 2100 },
            { type: 'number', name: 'parcela', required: true, onlyInt: true, min: 1, max: 2 },
            { type: 'date', name: 'paga_em', required: true },
            { type: 'autodate', name: 'created', onCreate: true, onUpdate: false },
          ],
          indexes: [
            'CREATE UNIQUE INDEX idx_cc_13o_part_parcela ON cc_13o_pagamentos (participante, ano, parcela)',
          ],
          ...REGRAS,
        }),
      )
    }
  },
  (app) => {
    // Down aditivo e idempotente.
    try {
      app.delete(app.findCollectionByNameOrId('cc_13o_pagamentos'))
    } catch {}
    try {
      app.delete(app.findCollectionByNameOrId('cc_ferias'))
    } catch {}
    try {
      const participantes = app.findCollectionByNameOrId('cc_participantes')
      if (participantes.fields.getByName('admissao')) participantes.fields.removeByName('admissao')
      if (participantes.fields.getByName('cargo')) participantes.fields.removeByName('cargo')
      if (participantes.fields.getByName('departamento'))
        participantes.fields.removeByName('departamento')
      app.save(participantes)
    } catch {}
  },
)
