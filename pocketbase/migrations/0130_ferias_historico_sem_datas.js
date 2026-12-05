/// <reference path="../pb_data/types.d.ts" />
// F6B: cria exclusivamente a coleção cc_declaracoes_ferias, seus 2 índices
// únicos (idx_cc_df_seq, idx_cc_df_op) e os 4 triggers (cc_df_insert_guard,
// cc_df_update_guard, cc_df_delete_guard, cc_rf_declaracao_guard).
// Permissões restritivas: list/view/create autenticado; update/delete null
// (imutabilidade — revogação é registro novo).

migrate(
  (app) => {
    const revisoes = app.findCollectionByNameOrId('cc_revisoes_ferias')

    const collection = new Collection({
      name: 'cc_declaracoes_ferias',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'vinculo_id', type: 'text', required: true, min: 1, max: 80 },
        { name: 'origem', type: 'text', required: true, min: 1, max: 40 },
        { name: 'pessoa_id', type: 'text', required: true, min: 1, max: 80 },
        { name: 'periodo', type: 'text', required: true, min: 9, max: 10 },
        {
          name: 'tipo',
          type: 'select',
          required: true,
          maxSelect: 1,
          values: ['quitacao_total', 'quitacao_parcial'],
        },
        {
          name: 'estado',
          type: 'select',
          required: true,
          maxSelect: 1,
          values: ['ativa', 'revogada'],
        },
        { name: 'revogada_por', type: 'text', required: false, min: 0, max: 80 },
        { name: 'justificativa', type: 'text', required: true, min: 1, max: 2000 },
        { name: 'dados', type: 'json', required: true, maxSize: 200000 },
        { name: 'numero', type: 'number', required: true, onlyInt: true, min: 1 },
        { name: 'revisao_id', type: 'text', required: false, min: 0, max: 80 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_cc_df_seq ON cc_declaracoes_ferias (origem, pessoa_id, numero)',
        "CREATE UNIQUE INDEX idx_cc_df_op ON cc_declaracoes_ferias (origem, pessoa_id, periodo, estado, tipo) WHERE estado = 'ativa'",
      ],
    })
    app.save(collection)

    // cc_df_insert_guard: bloqueia duplicidade de declaração ativa por período,
    // sequência numérica e identidade de vínculo/origem/pessoa.
    app
      .db()
      .newQuery(`
    CREATE TRIGGER cc_df_insert_guard
    BEFORE INSERT ON cc_declaracoes_ferias
    BEGIN
      SELECT RAISE(ABORT, 'Declaração duplicada para o período')
      WHERE EXISTS (
        SELECT 1 FROM cc_declaracoes_ferias d
        WHERE d.origem = NEW.origem
          AND d.pessoa_id = NEW.pessoa_id
          AND d.periodo = NEW.periodo
          AND d.estado = 'ativa'
          AND NEW.estado = 'ativa'
      );
      SELECT RAISE(ABORT, 'Sequência ou identidade inválida')
      WHERE NEW.numero <= 0
         OR (SELECT COALESCE(MAX(numero), 0) FROM cc_declaracoes_ferias d2
             WHERE d2.origem = NEW.origem AND d2.pessoa_id = NEW.pessoa_id) >= NEW.numero
         OR EXISTS (
           SELECT 1 FROM cc_revisoes_ferias r
           WHERE r.origem = NEW.origem AND r.pessoa_id = NEW.pessoa_id AND r.id = NEW.revogada_por
         );
    END;
  `)
      .execute()

    app
      .db()
      .newQuery(`
    CREATE TRIGGER cc_df_update_guard
    BEFORE UPDATE ON cc_declaracoes_ferias
    BEGIN
      SELECT RAISE(ABORT, 'Declaração imutável')
      WHERE NEW.origem != OLD.origem
         OR NEW.pessoa_id != OLD.pessoa_id
         OR NEW.periodo != OLD.periodo
         OR NEW.tipo != OLD.tipo
         OR NEW.justificativa != OLD.justificativa
         OR NEW.dados != OLD.dados
         OR NEW.numero != OLD.numero
         OR NEW.revogada_por != OLD.revogada_por
         OR (OLD.estado = 'revogada' AND NEW.estado != 'revogada');
    END;
  `)
      .execute()

    app
      .db()
      .newQuery(`
    CREATE TRIGGER cc_df_delete_guard
    BEFORE DELETE ON cc_declaracoes_ferias
    BEGIN
      SELECT RAISE(ABORT, 'Declaração não pode ser excluída');
    END;
  `)
      .execute()

    // cc_rf_declaracao_guard: revogação deve apontar para declaração ativa existente.
    app
      .db()
      .newQuery(`
    CREATE TRIGGER cc_rf_declaracao_guard
    BEFORE INSERT ON cc_declaracoes_ferias
    WHEN NEW.estado = 'revogada'
    BEGIN
      SELECT RAISE(ABORT, 'Revogação exige declaração ativa')
      WHERE NEW.revogada_por IS NULL
         OR NOT EXISTS (
           SELECT 1 FROM cc_declaracoes_ferias d
           WHERE d.id = NEW.revogada_por
             AND d.estado = 'ativa'
             AND d.origem = NEW.origem
             AND d.pessoa_id = NEW.pessoa_id
         );
    END;
  `)
      .execute()

    void revisoes
  },
  (app) => {
    const collection = app.findCollectionByNameOrId('cc_declaracoes_ferias')
    app.delete(collection)
  },
)
