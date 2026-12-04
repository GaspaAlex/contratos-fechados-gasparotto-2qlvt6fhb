// B3.1 — trilha anual imutável do 13º. Sem seed, sem movimentação financeira.
migrate(
  (app) => {
    const regra =
      "@request.auth.id != '' && (@request.auth.id = 'yxubawrt8aser8k' || @request.auth.email = 'escritorio@advocaciagasparotto.com.br')"
    const col = new Collection({
      type: 'base',
      name: 'cc_eventos_13o',
      listRule: regra,
      viewRule: regra,
      createRule: regra,
      updateRule: null,
      deleteRule: null,
      fields: [
        { type: 'text', name: 'vinculo_id', required: true, max: 30 },
        { type: 'text', name: 'funcionario_id', required: true, max: 30 },
        { type: 'number', name: 'ano', required: true, onlyInt: true, min: 1900, max: 2999 },
        { type: 'number', name: 'numero', required: true, onlyInt: true, min: 1, max: 1000000 },
        { type: 'text', name: 'anterior', required: true, max: 30 },
        { type: 'text', name: 'operacao', required: true, min: 16, max: 80 },
        {
          type: 'select',
          name: 'tipo',
          required: true,
          maxSelect: 1,
          values: ['adiantamento', 'quitacao', 'ajuste', 'anulacao'],
        },
        { type: 'text', name: 'alvo', max: 30 },
        { type: 'text', name: 'data_efetiva', required: true, min: 10, max: 10 },
        // Zero é valor válido; não marcar required em NumberField.
        {
          type: 'number',
          name: 'valor_centavos',
          onlyInt: true,
          min: -100000000000,
          max: 100000000000,
        },
        { type: 'text', name: 'motivo', required: true, min: 5, max: 2000 },
        { type: 'text', name: 'dados', required: true, max: 1048576 },
        { type: 'autodate', name: 'created', onCreate: true, onUpdate: false },
        { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_cc_e13_seq ON cc_eventos_13o (funcionario_id,ano,numero)',
        'CREATE UNIQUE INDEX idx_cc_e13_op ON cc_eventos_13o (operacao)',
        'CREATE INDEX idx_cc_e13_alvo ON cc_eventos_13o (alvo)',
      ],
    })
    app.save(col)
    // Serialização atômica por identidade financeira e ano. A validação detalhada
    // das memórias e dos eventos é feita pelo hook, antes do INSERT.
    app
      .db()
      .newQuery(`CREATE TRIGGER cc_e13_insert_guard BEFORE INSERT ON cc_eventos_13o BEGIN
    SELECT CASE WHEN NEW.numero != COALESCE((SELECT MAX(numero) FROM cc_eventos_13o WHERE funcionario_id=NEW.funcionario_id AND ano=NEW.ano),0)+1
      OR NEW.anterior != COALESCE((SELECT id FROM cc_eventos_13o WHERE funcionario_id=NEW.funcionario_id AND ano=NEW.ano ORDER BY numero DESC LIMIT 1),'base')
      OR EXISTS(SELECT 1 FROM cc_eventos_13o WHERE funcionario_id=NEW.funcionario_id AND ano=NEW.ano AND vinculo_id!=NEW.vinculo_id)
      THEN RAISE(ABORT,'Historico mudou ou vinculo divergente') END;
    SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM cc_participantes p WHERE p.id=NEW.vinculo_id AND ((p.funcionario=NEW.funcionario_id AND COALESCE(p.colaborador,'')='') OR (p.colaborador=NEW.funcionario_id AND COALESCE(p.funcionario,'')='')))
      THEN RAISE(ABORT,'Identidade financeira divergente') END;
    SELECT CASE WHEN NEW.tipo NOT IN ('adiantamento','quitacao','ajuste','anulacao') OR typeof(NEW.valor_centavos) NOT IN ('integer','real') OR NEW.valor_centavos != CAST(NEW.valor_centavos AS INTEGER) OR abs(NEW.valor_centavos)>100000000000
      OR length(trim(NEW.motivo)) NOT BETWEEN 5 AND 2000 OR json_valid(NEW.dados)!=1
      THEN RAISE(ABORT,'Evento invalido') END;
    SELECT CASE WHEN json_type(NEW.dados)!='object' OR COALESCE(json_extract(NEW.dados,'$.versao'),0)!=1 OR COALESCE(json_extract(NEW.dados,'$.confirmado'),0)!=1
      THEN RAISE(ABORT,'Confirmacao e dados obrigatorios') END;
    SELECT CASE WHEN NEW.tipo!='anulacao' AND COALESCE(NEW.alvo,'')!='' THEN RAISE(ABORT,'Alvo indevido') END;
    SELECT CASE WHEN NEW.tipo='adiantamento' AND (NEW.valor_centavos<=0 OR EXISTS(SELECT 1 FROM cc_eventos_13o x WHERE x.funcionario_id=NEW.funcionario_id AND x.ano=NEW.ano AND (x.tipo='quitacao' OR (x.tipo='adiantamento' AND x.valor_centavos=NEW.valor_centavos AND x.data_efetiva=NEW.data_efetiva)) AND NOT EXISTS(SELECT 1 FROM cc_eventos_13o z WHERE z.tipo='anulacao' AND z.alvo=x.id))) THEN RAISE(ABORT,'Adiantamento duplicado ou quitacao ativa') END;
    SELECT CASE WHEN NEW.tipo='quitacao' AND (NEW.valor_centavos<0 OR EXISTS(SELECT 1 FROM cc_eventos_13o x WHERE x.funcionario_id=NEW.funcionario_id AND x.ano=NEW.ano AND x.tipo IN ('quitacao','ajuste') AND NOT EXISTS(SELECT 1 FROM cc_eventos_13o z WHERE z.tipo='anulacao' AND z.alvo=x.id))) THEN RAISE(ABORT,'Quitacao duplicada ou negativa') END;
    SELECT CASE WHEN NEW.tipo='quitacao' AND (
      (EXISTS(SELECT 1 FROM cc_revisoes_tributos_13o) AND NOT EXISTS(SELECT 1 FROM json_each((SELECT dados FROM cc_revisoes_tributos_13o ORDER BY numero DESC LIMIT 1)) t WHERE json_extract(t.value,'$.id')=json_extract(NEW.dados,'$.tabela.id') AND json_extract(t.value,'$.versao')=json_extract(NEW.dados,'$.tabela.versao') AND json_extract(t.value,'$.competenciaInicio')<=printf('%04d-12',NEW.ano) AND json_extract(t.value,'$.competenciaFim')>=printf('%04d-12',NEW.ano)))
      OR (NOT EXISTS(SELECT 1 FROM cc_revisoes_tributos_13o) AND NOT EXISTS(SELECT 1 FROM cc_tabelas_tributos_13o t WHERE t.chave=json_extract(NEW.dados,'$.tabela.id') AND t.versao=json_extract(NEW.dados,'$.tabela.versao') AND t.competencia_inicio<=printf('%04d-12',NEW.ano) AND t.competencia_fim>=printf('%04d-12',NEW.ano)))
      ) THEN RAISE(ABORT,'Tabela tributaria mudou; atualize calculos') END;
    SELECT CASE WHEN NEW.tipo='ajuste' AND (NOT EXISTS(SELECT 1 FROM cc_eventos_13o x WHERE x.funcionario_id=NEW.funcionario_id AND x.ano=NEW.ano AND x.tipo='quitacao' AND x.id=json_extract(NEW.dados,'$.quitacaoId') AND NOT EXISTS(SELECT 1 FROM cc_eventos_13o z WHERE z.tipo='anulacao' AND z.alvo=x.id)) OR EXISTS(SELECT 1 FROM cc_eventos_13o x WHERE x.funcionario_id=NEW.funcionario_id AND x.ano=NEW.ano AND x.tipo='ajuste' AND NOT EXISTS(SELECT 1 FROM cc_eventos_13o z WHERE z.tipo='anulacao' AND z.alvo=x.id))) THEN RAISE(ABORT,'Ajuste duplicado ou sem quitacao') END;
    SELECT CASE WHEN NEW.tipo='anulacao' AND (NEW.valor_centavos!=0 OR NOT EXISTS(SELECT 1 FROM cc_eventos_13o x WHERE x.id=NEW.alvo AND x.funcionario_id=NEW.funcionario_id AND x.ano=NEW.ano AND x.tipo!='anulacao' AND NOT EXISTS(SELECT 1 FROM cc_eventos_13o z WHERE z.tipo='anulacao' AND z.alvo=x.id) AND NOT EXISTS(SELECT 1 FROM cc_eventos_13o y WHERE y.funcionario_id=NEW.funcionario_id AND y.ano=NEW.ano AND ((x.tipo='adiantamento' AND y.tipo='quitacao') OR (x.tipo='quitacao' AND y.tipo='ajuste')) AND NOT EXISTS(SELECT 1 FROM cc_eventos_13o z WHERE z.tipo='anulacao' AND z.alvo=y.id)))) THEN RAISE(ABORT,'Anulacao invalida ou registro dependente ativo') END;
  END`)
      .execute()
    app
      .db()
      .newQuery(
        `CREATE TRIGGER cc_e13_update_guard BEFORE UPDATE ON cc_eventos_13o BEGIN SELECT RAISE(ABORT,'Evento financeiro imutavel'); END`,
      )
      .execute()
    app
      .db()
      .newQuery(
        `CREATE TRIGGER cc_e13_delete_guard BEFORE DELETE ON cc_eventos_13o BEGIN SELECT RAISE(ABORT,'Evento financeiro imutavel'); END`,
      )
      .execute()
  },
  () => {
    throw new Error(
      'Reversao destrutiva do historico financeiro bloqueada; exige plano autorizado.',
    )
  },
)
