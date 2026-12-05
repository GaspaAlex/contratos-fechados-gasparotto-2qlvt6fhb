// F5B: somente triggers adicionais; nenhum registro modificado, sem seed/backfill.
migrate(
  (app) => {
    for (const [nome, campos] of [
      ['cc_revisoes_ferias', ['origem', 'pessoa_id', 'dados']],
      ['cc_eventos_ferias', ['origem', 'pessoa_id', 'gozo_id', 'evento_id', 'dados']],
    ]) {
      const col = app.findCollectionByNameOrId(nome)
      for (const campo of campos)
        if (!col.fields.getByName(campo)) throw new Error('F5B: esquema divergente')
    }
    app
      .db()
      .newQuery(`CREATE TRIGGER cc_rf_financeiro_guard BEFORE INSERT ON cc_revisoes_ferias BEGIN
    SELECT CASE WHEN EXISTS (
      SELECT 1 FROM cc_eventos_ferias f
      WHERE f.origem=NEW.origem AND f.pessoa_id=NEW.pessoa_id
      AND json_extract(f.dados,'$.tipo')!='anulacao'
      AND NOT EXISTS (SELECT 1 FROM cc_eventos_ferias a WHERE a.origem=f.origem AND a.pessoa_id=f.pessoa_id AND a.gozo_id=f.gozo_id AND json_extract(a.dados,'$.tipo')='anulacao' AND json_extract(a.dados,'$.alvo')=f.evento_id)
      AND (NOT EXISTS (SELECT 1 FROM json_each(NEW.dados,'$.historico.gozos') g WHERE json_extract(g.value,'$.id')=f.gozo_id AND json_extract(g.value,'$.estado') IN ('programado','efetivado'))
      OR (json_extract(f.dados,'$.abonoId') IS NOT NULL AND NOT EXISTS (SELECT 1 FROM json_each(NEW.dados,'$.historico.abonos') b WHERE json_extract(b.value,'$.id')=json_extract(f.dados,'$.abonoId') AND json_extract(b.value,'$.estado') IN ('programado','efetivado'))))
    ) THEN RAISE(ABORT,'Anule os eventos financeiros ativos vinculados antes de cancelar o movimento') END;
  END`)
      .execute()
    app
      .db()
      .newQuery(`CREATE TRIGGER cc_ef_calculo_quitado_guard BEFORE INSERT ON cc_eventos_ferias WHEN json_extract(NEW.dados,'$.tipo')='calculo' BEGIN
    SELECT CASE WHEN EXISTS (SELECT 1 FROM cc_eventos_ferias f WHERE f.origem=NEW.origem AND f.pessoa_id=NEW.pessoa_id AND f.gozo_id=NEW.gozo_id AND json_extract(f.dados,'$.tipo')='quitacao' AND NOT EXISTS (SELECT 1 FROM cc_eventos_ferias a WHERE a.origem=f.origem AND a.pessoa_id=f.pessoa_id AND a.gozo_id=f.gozo_id AND json_extract(a.dados,'$.tipo')='anulacao' AND json_extract(a.dados,'$.alvo')=f.evento_id)) THEN RAISE(ABORT,'Quitacao ativa: anule antes de recalcular') END;
  END`)
      .execute()
  },
  () => {
    throw new Error('Remocao das protecoes F5B exige plano autorizado.')
  },
)
