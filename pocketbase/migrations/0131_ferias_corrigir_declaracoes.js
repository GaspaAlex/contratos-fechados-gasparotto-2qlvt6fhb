/// <reference path="../pb_data/types.d.ts" />
// F6B-C: quarentena da coleção divergente e criação da trilha correta
// cc_declaracoes_ferias_v2, restritiva ao gestor, com 2 índices únicos e
// 4 triggers de guarda. Somente estrutura aditiva; não infere datas, valores ou gozos.
migrate(
  (app) => {
    // Quarentena da colecao divergente, sem excluir nem alterar registros.
    const antiga = app.findCollectionByNameOrId('cc_declaracoes_ferias')
    antiga.listRule = null
    antiga.viewRule = null
    antiga.createRule = null
    antiga.updateRule = null
    antiga.deleteRule = null
    app.save(antiga)
    // Nao ignorar registros preexistentes: a operacao deve ser interrompida.
    // O bloqueio da API tambem deve ser efetuado antes desta migration.
    if (app.findRecordsByFilter('cc_declaracoes_ferias', "id != ''", '', 1, 0).length > 0) {
      throw new Error(
        'F6B-C: colecao antiga contem registros; preservar e auditar antes de continuar.',
      )
    }
    const r = app.findCollectionByNameOrId('cc_revisoes_ferias')
    for (const f of ['vinculo_id', 'origem', 'pessoa_id', 'numero', 'dados']) {
      if (!r.fields.getByName(f)) throw new Error('F6B: esquema de direitos divergente')
    }
    const p = app.findCollectionByNameOrId('cc_participantes')
    for (const f of ['funcionario', 'colaborador', 'admissao']) {
      if (!p.fields.getByName(f)) throw new Error('F6B: esquema de participantes divergente')
    }
    const regra =
      "@request.auth.id != '' && (@request.auth.id = 'yxubawrt8aser8k' || @request.auth.email = 'escritorio@advocaciagasparotto.com.br')"
    const col = new Collection({
      type: 'base',
      name: 'cc_declaracoes_ferias_v2',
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
        { type: 'text', name: 'periodo', required: true, min: 10, max: 10 },
        { type: 'text', name: 'revisao_id', required: true, max: 30 },
        { type: 'number', name: 'numero', required: true, onlyInt: true, min: 1, max: 1000 },
        { type: 'text', name: 'anterior', required: true, max: 30 },
        { type: 'text', name: 'operacao', required: true, min: 16, max: 80 },
        {
          type: 'select',
          name: 'situacao',
          required: true,
          maxSelect: 1,
          values: ['quitado', 'revogado'],
        },
        { type: 'number', name: 'direito', onlyInt: true, min: 0, max: 30 },
        { type: 'number', name: 'gozo_anterior', onlyInt: true, min: 0, max: 30 },
        { type: 'number', name: 'abono_anterior', onlyInt: true, min: 0, max: 10 },
        { type: 'text', name: 'motivo', required: true, min: 5, max: 2000 },
        { type: 'autodate', name: 'created', onCreate: true, onUpdate: false },
        { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_cc_df_seq_v2 ON cc_declaracoes_ferias_v2 (origem,pessoa_id,periodo,numero)',
        'CREATE UNIQUE INDEX idx_cc_df_op_v2 ON cc_declaracoes_ferias_v2 (operacao)',
      ],
    })
    app.save(col)
    app
      .db()
      .newQuery(`CREATE TRIGGER cc_df_insert_guard_v2 BEFORE INSERT ON cc_declaracoes_ferias_v2 BEGIN
    SELECT CASE WHEN NEW.origem NOT IN ('funcionario','colaborador') OR NEW.situacao NOT IN ('quitado','revogado') OR length(trim(NEW.motivo)) NOT BETWEEN 5 AND 2000 OR length(NEW.operacao) NOT BETWEEN 16 AND 80 OR NEW.numero NOT BETWEEN 1 AND 1000 OR NEW.numero!=CAST(NEW.numero AS INTEGER) OR NEW.periodo NOT GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]' THEN RAISE(ABORT,'Declaracao historica invalida') END;
    SELECT CASE WHEN NEW.numero!=COALESCE((SELECT MAX(d.numero) FROM cc_declaracoes_ferias_v2 d WHERE d.origem=NEW.origem AND d.pessoa_id=NEW.pessoa_id AND d.periodo=NEW.periodo),0)+1 OR NEW.anterior!=COALESCE((SELECT d.id FROM cc_declaracoes_ferias_v2 d WHERE d.origem=NEW.origem AND d.pessoa_id=NEW.pessoa_id AND d.periodo=NEW.periodo ORDER BY d.numero DESC LIMIT 1),'base') OR NEW.situacao=COALESCE((SELECT d.situacao FROM cc_declaracoes_ferias_v2 d WHERE d.origem=NEW.origem AND d.pessoa_id=NEW.pessoa_id AND d.periodo=NEW.periodo ORDER BY d.numero DESC LIMIT 1),'revogado') THEN RAISE(ABORT,'Declaracao concorrente ou transicao invalida') END;
    SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM cc_revisoes_ferias r JOIN cc_participantes p ON p.id=r.vinculo_id, json_each(r.dados,'$.bases') b WHERE r.id=NEW.revisao_id AND r.vinculo_id=NEW.vinculo_id AND r.origem=NEW.origem AND r.pessoa_id=NEW.pessoa_id AND r.numero=(SELECT MAX(rr.numero) FROM cc_revisoes_ferias rr WHERE rr.origem=NEW.origem AND rr.pessoa_id=NEW.pessoa_id) AND substr(p.admissao,1,10)=json_extract(r.dados,'$.admissao') AND ((NEW.origem='funcionario' AND p.funcionario=NEW.pessoa_id AND COALESCE(p.colaborador,'')='') OR (NEW.origem='colaborador' AND p.colaborador=NEW.pessoa_id AND COALESCE(p.funcionario,'')='')) AND b.key=NEW.periodo AND json_extract(b.value,'$.estado')='confirmado' AND json_extract(b.value,'$.direito')=NEW.direito AND json_extract(b.value,'$.gozoAnterior')=NEW.gozo_anterior AND json_extract(b.value,'$.abonoAnterior')=NEW.abono_anterior AND NEW.gozo_anterior+NEW.abono_anterior>0) THEN RAISE(ABORT,'Base historica ou identidade divergente; consulte novamente') END;
  END`)
      .execute()
    app
      .db()
      .newQuery(
        "CREATE TRIGGER cc_df_update_guard_v2 BEFORE UPDATE ON cc_declaracoes_ferias_v2 BEGIN SELECT RAISE(ABORT,'Declaracao imutavel'); END",
      )
      .execute()
    app
      .db()
      .newQuery(
        "CREATE TRIGGER cc_df_delete_guard_v2 BEFORE DELETE ON cc_declaracoes_ferias_v2 BEGIN SELECT RAISE(ABORT,'Declaracao imutavel'); END",
      )
      .execute()
    app
      .db()
      .newQuery(`CREATE TRIGGER cc_rf_declaracao_guard_v2 BEFORE INSERT ON cc_revisoes_ferias BEGIN
    SELECT CASE WHEN EXISTS(SELECT 1 FROM cc_declaracoes_ferias_v2 d WHERE d.origem=NEW.origem AND d.pessoa_id=NEW.pessoa_id AND d.situacao='quitado' AND d.numero=(SELECT MAX(dd.numero) FROM cc_declaracoes_ferias_v2 dd WHERE dd.origem=d.origem AND dd.pessoa_id=d.pessoa_id AND dd.periodo=d.periodo) AND NOT EXISTS(SELECT 1 FROM json_each(NEW.dados,'$.bases') b WHERE b.key=d.periodo AND json_extract(b.value,'$.estado')='confirmado' AND json_extract(b.value,'$.direito')=d.direito AND json_extract(b.value,'$.gozoAnterior')=d.gozo_anterior AND json_extract(b.value,'$.abonoAnterior')=d.abono_anterior)) THEN RAISE(ABORT,'Revogue a declaracao historica antes de alterar os dias da base') END;
  END`)
      .execute()
  },
  () => {
    throw new Error('Remocao da trilha de declaracoes exige plano autorizado.')
  },
)
