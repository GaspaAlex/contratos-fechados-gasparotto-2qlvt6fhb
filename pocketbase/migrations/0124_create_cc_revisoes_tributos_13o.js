// B2c.3B.1 — edições imutáveis do catálogo. Base de 2026 preservada.
// Nenhum registro tributário criado nesta migration. Não modificar outras coleções.
migrate(
  (app) => {
    const regra =
      "@request.auth.id != '' && (@request.auth.id = 'yxubawrt8aser8k' || @request.auth.email = 'escritorio@advocaciagasparotto.com.br')"
    const col = new Collection({
      type: 'base',
      name: 'cc_revisoes_tributos_13o',
      listRule: regra,
      viewRule: regra,
      createRule: regra,
      updateRule: null,
      deleteRule: null,
      fields: [
        { type: 'number', name: 'numero', required: true, onlyInt: true, min: 1, max: 1000000 },
        { type: 'text', name: 'anterior', required: true, max: 120 },
        { type: 'text', name: 'motivo', required: true, min: 5, max: 2000 },
        { type: 'text', name: 'dados', required: true, max: 1048576 },
        { type: 'autodate', name: 'created', onCreate: true, onUpdate: false },
        { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_cc_rt13_numero ON cc_revisoes_tributos_13o (numero)',
        'CREATE UNIQUE INDEX idx_cc_rt13_anterior ON cc_revisoes_tributos_13o (anterior)',
      ],
    })
    app.save(col)
    // A base original vira edição zero. Todas as novas tabelas entram nas edições.
    app
      .db()
      .newQuery(`CREATE TRIGGER cc_tt13_base_frozen BEFORE INSERT ON cc_tabelas_tributos_13o
    BEGIN SELECT RAISE(ABORT, 'Catalogo base congelado; registre uma revisao'); END`)
      .execute()
    // A cabeça e a sequência são verificadas atomicamente no INSERT. Não há fork.
    app
      .db()
      .newQuery(`CREATE TRIGGER cc_rt13_insert_guard BEFORE INSERT ON cc_revisoes_tributos_13o
    BEGIN
      SELECT CASE WHEN NEW.numero != COALESCE((SELECT MAX(numero) FROM cc_revisoes_tributos_13o),0)+1
        OR NEW.anterior != COALESCE((SELECT id FROM cc_revisoes_tributos_13o ORDER BY numero DESC LIMIT 1),'base')
        THEN RAISE(ABORT,'Catalogo mudou; consulte novamente') END;
      SELECT CASE WHEN length(trim(NEW.motivo)) < 5 OR length(NEW.motivo) > 2000
        THEN RAISE(ABORT,'Motivo obrigatorio') END;
      SELECT CASE WHEN json_valid(NEW.dados) != 1 THEN RAISE(ABORT,'JSON invalido') END;
      SELECT CASE WHEN json_type(NEW.dados) != 'array' OR json_array_length(NEW.dados) NOT BETWEEN 1 AND 200
        THEN RAISE(ABORT,'Catalogo invalido') END;
    END`)
      .execute()
    app
      .db()
      .newQuery(`CREATE TRIGGER cc_rt13_update_guard BEFORE UPDATE ON cc_revisoes_tributos_13o
    BEGIN SELECT RAISE(ABORT,'Revisao imutavel'); END`)
      .execute()
    app
      .db()
      .newQuery(`CREATE TRIGGER cc_rt13_delete_guard BEFORE DELETE ON cc_revisoes_tributos_13o
    BEGIN SELECT RAISE(ABORT,'Revisao imutavel'); END`)
      .execute()
  },
  () => {
    throw new Error('Reversao destrutiva das revisoes bloqueada; exige plano autorizado.')
  },
)
