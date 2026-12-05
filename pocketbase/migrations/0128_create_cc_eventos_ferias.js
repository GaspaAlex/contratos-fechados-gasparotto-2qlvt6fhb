// F3B: estrutura aditiva, sem seed, sem backfill e sem alteração de coleções antigas.
migrate(
  (app) => {
    const origem = app.findCollectionByNameOrId('cc_revisoes_ferias')
    for (const n of ['vinculo_id', 'origem', 'pessoa_id', 'numero', 'dados']) {
      if (!origem.fields.getByName(n)) throw new Error('F3B: esquema F3A divergente')
    }
    const regra =
      "@request.auth.id != '' && (@request.auth.id = 'yxubawrt8aser8k' || @request.auth.email = 'escritorio@advocaciagasparotto.com.br')"
    const col = new Collection({
      type: 'base',
      name: 'cc_eventos_ferias',
      listRule: regra,
      viewRule: regra,
      createRule: regra,
      updateRule: null,
      deleteRule: null,
      fields: [
        { type: 'text', name: 'vinculo_id', required: true, max: 30 },
        {
          type: 'select',
          name: 'origem',
          required: true,
          maxSelect: 1,
          values: ['funcionario', 'colaborador'],
        },
        { type: 'text', name: 'pessoa_id', required: true, max: 30 },
        { type: 'text', name: 'gozo_id', required: true, max: 80 },
        { type: 'text', name: 'evento_id', required: true, max: 80 },
        { type: 'number', name: 'numero', required: true, onlyInt: true, min: 1, max: 2000 },
        { type: 'text', name: 'anterior', required: true, max: 30 },
        { type: 'text', name: 'revisao_id', required: true, max: 30 },
        { type: 'text', name: 'operacao', required: true, min: 16, max: 80 },
        { type: 'text', name: 'referencia', required: true, min: 10, max: 10 },
        { type: 'text', name: 'dados', required: true, max: 1048576 },
        { type: 'autodate', name: 'created', onCreate: true, onUpdate: false },
        { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_cc_ef_seq ON cc_eventos_ferias (origem,pessoa_id,numero)',
        'CREATE UNIQUE INDEX idx_cc_ef_op ON cc_eventos_ferias (operacao)',
        'CREATE UNIQUE INDEX idx_cc_ef_evento ON cc_eventos_ferias (origem,pessoa_id,evento_id)',
        'CREATE UNIQUE INDEX idx_cc_ef_vinculo ON cc_eventos_ferias (vinculo_id,numero)',
      ],
    })
    app.save(col)
    app
      .db()
      .newQuery(`CREATE TRIGGER cc_ef_insert_guard BEFORE INSERT ON cc_eventos_ferias BEGIN
    SELECT CASE WHEN NEW.numero < 1 OR NEW.numero > 2000 OR NEW.numero != CAST(NEW.numero AS INTEGER)
      OR NEW.numero != COALESCE((SELECT MAX(numero) FROM cc_eventos_ferias WHERE origem=NEW.origem AND pessoa_id=NEW.pessoa_id),0)+1
      OR NEW.anterior != COALESCE((SELECT id FROM cc_eventos_ferias WHERE origem=NEW.origem AND pessoa_id=NEW.pessoa_id ORDER BY numero DESC LIMIT 1),'base')
      OR EXISTS(SELECT 1 FROM cc_eventos_ferias WHERE origem=NEW.origem AND pessoa_id=NEW.pessoa_id AND vinculo_id!=NEW.vinculo_id)
      OR EXISTS(SELECT 1 FROM cc_eventos_ferias WHERE vinculo_id=NEW.vinculo_id AND (origem!=NEW.origem OR pessoa_id!=NEW.pessoa_id))
      THEN RAISE(ABORT,'Trilha financeira concorrente ou identidade divergente') END;
    SELECT CASE WHEN json_valid(NEW.dados)!=1 OR length(NEW.dados)>1048576 OR length(NEW.operacao) NOT BETWEEN 16 AND 80 OR length(NEW.referencia)!=10 THEN RAISE(ABORT,'Evento financeiro invalido') END;
    SELECT CASE WHEN json_type(NEW.dados)!='object' OR COALESCE(json_extract(NEW.dados,'$.id'),'')!=NEW.evento_id OR COALESCE(json_extract(NEW.dados,'$.tipo'),'') NOT IN ('calculo','antecipacao','quitacao','historico_quitado','anulacao') THEN RAISE(ABORT,'Dados do evento divergentes') END;
    SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM cc_revisoes_ferias r JOIN cc_participantes p ON p.id=r.vinculo_id WHERE r.id=NEW.revisao_id AND r.vinculo_id=NEW.vinculo_id AND r.origem=NEW.origem AND r.pessoa_id=NEW.pessoa_id AND r.numero=(SELECT MAX(numero) FROM cc_revisoes_ferias WHERE origem=NEW.origem AND pessoa_id=NEW.pessoa_id) AND substr(p.admissao,1,10)=json_extract(r.dados,'$.admissao') AND ((NEW.origem='funcionario' AND p.funcionario=NEW.pessoa_id AND COALESCE(p.colaborador,'')='') OR (NEW.origem='colaborador' AND p.colaborador=NEW.pessoa_id AND COALESCE(p.funcionario,'')='')) AND EXISTS(SELECT 1 FROM json_each(r.dados,'$.historico.gozos') g WHERE json_extract(g.value,'$.id')=NEW.gozo_id AND (json_extract(g.value,'$.estado')!='cancelado' OR json_extract(NEW.dados,'$.tipo')='anulacao'))) THEN RAISE(ABORT,'Revisao de direitos ou gozo desatualizado') END;
  END`)
      .execute()
    app
      .db()
      .newQuery(
        "CREATE TRIGGER cc_ef_update_guard BEFORE UPDATE ON cc_eventos_ferias BEGIN SELECT RAISE(ABORT,'Evento financeiro imutavel'); END",
      )
      .execute()
    app
      .db()
      .newQuery(
        "CREATE TRIGGER cc_ef_delete_guard BEFORE DELETE ON cc_eventos_ferias BEGIN SELECT RAISE(ABORT,'Evento financeiro imutavel'); END",
      )
      .execute()
  },
  () => {
    throw new Error('Reversao destrutiva F3B bloqueada; exige plano autorizado.')
  },
)
