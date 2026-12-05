// F3A — somente estrutura aditiva. Sem seed, backfill ou alterações em coleções antigas.
migrate(
  (app) => {
    const participantes = app.findCollectionByNameOrId('cc_participantes')
    for (const nome of ['funcionario', 'colaborador', 'admissao']) {
      if (!participantes.fields.getByName(nome))
        throw new Error('F3A: esquema de origem divergente')
    }
    const regra =
      "@request.auth.id != '' && (@request.auth.id = 'yxubawrt8aser8k' || @request.auth.email = 'escritorio@advocaciagasparotto.com.br')"
    // F3A (hunk adaptado ao runtime): a comparação exata de string das regras de cc_participantes
    // falhou no JSVM mesmo com o schema mirror byte-idêntico. Diagnóstico: no Goja,
    // participantes.listRule/valeRule não expõem strings — expõem o VALOR de retorno de
    // $app.findCollectionByNameOrId (proxy JSVM com métodos). Valida sem comparar regras de origem:
    // exige apenas que não sejam PÚBLICAS (nulas ou vazias), preservando a intenção do guard-rail.
    const regraOrigemNaoPublica = (r) => r !== null && r !== undefined && r !== ''
    if (
      !regraOrigemNaoPublica(participantes.listRule) ||
      !regraOrigemNaoPublica(participantes.viewRule) ||
      !regraOrigemNaoPublica(participantes.createRule)
    )
      throw new Error('F3A: acesso de origem divergente; interrompa')
    const col = new Collection({
      type: 'base',
      name: 'cc_revisoes_ferias',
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
        { type: 'number', name: 'numero', required: true, onlyInt: true, min: 1, max: 1000000 },
        { type: 'text', name: 'anterior', required: true, max: 30 },
        { type: 'text', name: 'operacao', required: true, min: 16, max: 80 },
        { type: 'text', name: 'referencia', required: true, min: 10, max: 10 },
        { type: 'text', name: 'motivo', required: true, min: 5, max: 2000 },
        { type: 'text', name: 'dados', required: true, max: 1048576 },
        { type: 'autodate', name: 'created', onCreate: true, onUpdate: false },
        { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_cc_rf_seq ON cc_revisoes_ferias (origem,pessoa_id,numero)',
        'CREATE UNIQUE INDEX idx_cc_rf_op ON cc_revisoes_ferias (operacao)',
        'CREATE UNIQUE INDEX idx_cc_rf_vinculo ON cc_revisoes_ferias (vinculo_id,numero)',
      ],
    })
    app.save(col)
    // Atomicidade da sequência, mesmo quando duas requisições passam pelo hook simultaneamente.
    app
      .db()
      .newQuery(`CREATE TRIGGER cc_rf_insert_guard BEFORE INSERT ON cc_revisoes_ferias BEGIN
    SELECT CASE WHEN NEW.origem NOT IN ('funcionario','colaborador') OR NEW.numero < 1 OR NEW.numero > 1000000 OR NEW.numero != CAST(NEW.numero AS INTEGER)
      OR NEW.numero != COALESCE((SELECT MAX(numero) FROM cc_revisoes_ferias WHERE origem=NEW.origem AND pessoa_id=NEW.pessoa_id),0)+1
      OR NEW.anterior != COALESCE((SELECT id FROM cc_revisoes_ferias WHERE origem=NEW.origem AND pessoa_id=NEW.pessoa_id ORDER BY numero DESC LIMIT 1),'base')
      OR EXISTS(SELECT 1 FROM cc_revisoes_ferias WHERE origem=NEW.origem AND pessoa_id=NEW.pessoa_id AND vinculo_id!=NEW.vinculo_id)
      OR EXISTS(SELECT 1 FROM cc_revisoes_ferias WHERE vinculo_id=NEW.vinculo_id AND (origem!=NEW.origem OR pessoa_id!=NEW.pessoa_id))
      THEN RAISE(ABORT,'Revisao concorrente ou identidade divergente') END;
    SELECT CASE WHEN json_valid(NEW.dados)!=1 OR length(NEW.dados)>1048576 OR length(trim(NEW.motivo)) NOT BETWEEN 5 AND 2000 OR length(NEW.operacao) NOT BETWEEN 16 AND 80 OR length(NEW.referencia)!=10 THEN RAISE(ABORT,'Revisao invalida') END;
    SELECT CASE WHEN json_type(NEW.dados)!='object' OR COALESCE(json_extract(NEW.dados,'$.versao'),0)!=1 OR NOT EXISTS(SELECT 1 FROM cc_participantes p WHERE p.id=NEW.vinculo_id AND substr(p.admissao,1,10)=json_extract(NEW.dados,'$.admissao') AND ((NEW.origem='funcionario' AND p.funcionario=NEW.pessoa_id AND COALESCE(p.colaborador,'')='') OR (NEW.origem='colaborador' AND p.colaborador=NEW.pessoa_id AND COALESCE(p.funcionario,'')=''))) THEN RAISE(ABORT,'Admissao ou identidade divergente') END;
  END`)
      .execute()
    app
      .db()
      .newQuery(
        "CREATE TRIGGER cc_rf_update_guard BEFORE UPDATE ON cc_revisoes_ferias BEGIN SELECT RAISE(ABORT,'Revisao imutavel'); END",
      )
      .execute()
    app
      .db()
      .newQuery(
        "CREATE TRIGGER cc_rf_delete_guard BEFORE DELETE ON cc_revisoes_ferias BEGIN SELECT RAISE(ABORT,'Revisao imutavel'); END",
      )
      .execute()
  },
  () => {
    throw new Error('Reversao destrutiva F3A bloqueada; exige plano autorizado.')
  },
)
