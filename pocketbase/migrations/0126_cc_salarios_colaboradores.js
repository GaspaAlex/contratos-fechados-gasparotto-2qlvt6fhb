// B5 — vigências salariais também para colaboradores próprios do módulo.
// Preserva a relação e todos os registros legados; sem seed, sem backfill.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('cc_salarios')
    const funcionarios = app.findCollectionByNameOrId('funcionarios')
    const colaboradores = app.findCollectionByNameOrId('cc_colaboradores')
    const campo = col.fields.getByName('funcionario')
    const antigo = 'idx_cc_salarios_funcionario_inicio'
    if (
      !campo ||
      !campo.required ||
      campo.collectionId !== funcionarios.id ||
      campo.maxSelect !== 1 ||
      col.fields.getByName('colaborador') ||
      !col.indexes.some((i) => i.includes(antigo))
    ) {
      throw new Error('B5: esquema de origem divergente; interrompa e confira antes de alterar.')
    }
    // Os motores existentes usam o ID de origem sem prefixo. Recusar colisões
    // preexistentes entre as duas coleções, sem renomear ou mover pessoas.
    const ids = new Set(
      app.findRecordsByFilter('funcionarios', 'id != ""', '', 0, 0).map((r) => r.id),
    )
    for (const r of app.findRecordsByFilter('cc_colaboradores', 'id != ""', '', 0, 0)) {
      if (ids.has(r.id)) throw new Error('B5: identidade ambígua entre coleções; não prossiga.')
    }
    const snapshot = () =>
      JSON.stringify(
        app
          .findRecordsByFilter('cc_salarios', 'id != ""', 'id', 0, 0)
          .map((r) => [
            r.id,
            r.getString('funcionario'),
            r.getFloat('valor'),
            r.getString('vigencia_inicio'),
            r.getString('vigencia_fim'),
            r.getString('created'),
            r.getString('updated'),
          ]),
      )
    const antes = snapshot()
    campo.required = false
    col.fields.add(
      new RelationField({
        name: 'colaborador',
        collectionId: colaboradores.id,
        maxSelect: 1,
        required: false,
        cascadeDelete: false,
      }),
    )
    col.indexes = col.indexes
      .filter((i) => !i.includes(antigo))
      .concat([
        `CREATE UNIQUE INDEX idx_cc_salarios_funcionario_inicio_preenchido ON cc_salarios (funcionario, vigencia_inicio) WHERE funcionario != ''`,
        `CREATE UNIQUE INDEX idx_cc_salarios_colaborador_inicio ON cc_salarios (colaborador, vigencia_inicio) WHERE colaborador != ''`,
        'CREATE INDEX idx_cc_salarios_colaborador ON cc_salarios (colaborador)',
      ])
    app.save(col)
    if (snapshot() !== antes)
      throw new Error('B5: histórico salarial divergiu; interromper migration.')
    // A relation opcional não pode aceitar ambos ou nenhum. Também impede
    // limpeza silenciosa da identidade por UPDATE e conflitos concorrentes.
    // As mensagens e a validação de datas continuam no hook existente.
    const guarda = `
      SELECT CASE WHEN (COALESCE(NEW.funcionario,'')='') = (COALESCE(NEW.colaborador,'')='')
        THEN RAISE(ABORT,'Escolha exatamente uma identidade salarial') END;
      SELECT CASE WHEN (COALESCE(NEW.funcionario,'')!='' AND (NOT EXISTS(SELECT 1 FROM funcionarios f WHERE f.id=NEW.funcionario) OR EXISTS(SELECT 1 FROM cc_colaboradores c WHERE c.id=NEW.funcionario)))
        OR (COALESCE(NEW.colaborador,'')!='' AND (NOT EXISTS(SELECT 1 FROM cc_colaboradores c WHERE c.id=NEW.colaborador) OR EXISTS(SELECT 1 FROM funcionarios f WHERE f.id=NEW.colaborador)))
        THEN RAISE(ABORT,'Identidade salarial ausente ou ambigua') END;
      SELECT CASE WHEN EXISTS(SELECT 1 FROM cc_salarios s WHERE s.id!=NEW.id
        AND ((COALESCE(NEW.funcionario,'')!='' AND s.funcionario=NEW.funcionario) OR (COALESCE(NEW.colaborador,'')!='' AND s.colaborador=NEW.colaborador))
        AND substr(s.vigencia_inicio,1,10)<=COALESCE(NULLIF(substr(NEW.vigencia_fim,1,10),''),'9999-12-31')
        AND substr(NEW.vigencia_inicio,1,10)<=COALESCE(NULLIF(substr(s.vigencia_fim,1,10),''),'9999-12-31'))
        THEN RAISE(ABORT,'Conflito de vigencia salarial') END;`
    app
      .db()
      .newQuery(
        `CREATE TRIGGER cc_salarios_identidade_insert BEFORE INSERT ON cc_salarios BEGIN ${guarda} END`,
      )
      .execute()
    app
      .db()
      .newQuery(`CREATE TRIGGER cc_salarios_identidade_update BEFORE UPDATE ON cc_salarios BEGIN
      SELECT CASE WHEN COALESCE(OLD.funcionario,'')!=COALESCE(NEW.funcionario,'') OR COALESCE(OLD.colaborador,'')!=COALESCE(NEW.colaborador,'') THEN RAISE(ABORT,'Identidade salarial imutavel') END;
      ${guarda} END`)
      .execute()
  },
  () => {
    throw new Error('Reversão destrutiva B5 bloqueada; exige plano autorizado.')
  },
)
