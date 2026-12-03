// B2c.2 — coleção exclusivamente aditiva, catálogo imutável de tabelas do 13º.
// A tabela de 2026 é a cópia literal do motor da v0.0.1203; não é nova homologação fiscal.
// Não alterar outras coleções, dados de colaboradores ou tabelas mensais.
migrate(
  (app) => {
    const regra =
      "@request.auth.id != '' && (@request.auth.id = 'yxubawrt8aser8k' || @request.auth.email = 'escritorio@advocaciagasparotto.com.br')"
    const col = new Collection({
      type: 'base',
      name: 'cc_tabelas_tributos_13o',
      listRule: regra,
      viewRule: regra,
      createRule: regra,
      updateRule: null,
      deleteRule: null,
      fields: [
        { type: 'text', name: 'chave', required: true, max: 120 },
        { type: 'text', name: 'versao', required: true, max: 120 },
        { type: 'text', name: 'competencia_inicio', required: true, min: 7, max: 7 },
        { type: 'text', name: 'competencia_fim', required: true, min: 7, max: 7 },
        { type: 'text', name: 'dados', required: true, max: 65536 },
        { type: 'autodate', name: 'created', onCreate: true, onUpdate: false },
        { type: 'autodate', name: 'updated', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_cc_tt13_chave ON cc_tabelas_tributos_13o (chave)',
        'CREATE UNIQUE INDEX idx_cc_tt13_versao ON cc_tabelas_tributos_13o (versao)',
        'CREATE INDEX idx_cc_tt13_vigencia ON cc_tabelas_tributos_13o (competencia_inicio, competencia_fim)',
      ],
    })
    app.save(col)
    // SQLite serializa escritas: a verificação de sobreposição é feita no INSERT,
    // e não depende da janela entre a consulta e a gravação no navegador.
    app
      .db()
      .newQuery(`CREATE TRIGGER cc_tt13_insert_guard BEFORE INSERT ON cc_tabelas_tributos_13o
      BEGIN
        SELECT CASE WHEN NEW.competencia_inicio NOT GLOB '[1-9][0-9][0-9][0-9]-[0-9][0-9]'
          OR NEW.competencia_fim NOT GLOB '[1-9][0-9][0-9][0-9]-[0-9][0-9]'
          OR substr(NEW.competencia_inicio,6,2) NOT BETWEEN '01' AND '12'
          OR substr(NEW.competencia_fim,6,2) NOT BETWEEN '01' AND '12'
          OR NEW.competencia_inicio > NEW.competencia_fim
          THEN RAISE(ABORT, 'Vigencia tributaria invalida') END;
        SELECT CASE WHEN EXISTS (SELECT 1 FROM cc_tabelas_tributos_13o AS t
          WHERE t.competencia_inicio <= NEW.competencia_fim AND NEW.competencia_inicio <= t.competencia_fim)
          THEN RAISE(ABORT, 'Vigencias tributarias sobrepostas') END;
      END`)
      .execute()
    app
      .db()
      .newQuery(`CREATE TRIGGER cc_tt13_update_guard BEFORE UPDATE ON cc_tabelas_tributos_13o
      BEGIN SELECT RAISE(ABORT, 'Tabela tributaria imutavel'); END`)
      .execute()
    app
      .db()
      .newQuery(`CREATE TRIGGER cc_tt13_delete_guard BEFORE DELETE ON cc_tabelas_tributos_13o
      BEGIN SELECT RAISE(ABORT, 'Tabela tributaria imutavel'); END`)
      .execute()
    const tabela = {
      id: 'tributos-13o-2026',
      versao: '2026.01',
      competenciaInicio: '2026-01',
      competenciaFim: '2026-12',
      inss: {
        faixas: [
          {
            limiteCentavos: 162100,
            aliquotaPermil: 75,
          },
          {
            limiteCentavos: 290284,
            aliquotaPermil: 90,
          },
          {
            limiteCentavos: 435427,
            aliquotaPermil: 120,
          },
          {
            limiteCentavos: 847555,
            aliquotaPermil: 140,
          },
        ],
        tetoCentavos: 847555,
      },
      irrf: {
        isencaoAteCentavos: 242880,
        faixas: [
          {
            limiteCentavos: 282665,
            aliquotaPermil: 75,
            parcelaDeduzirCentavos: 18216,
          },
          {
            limiteCentavos: 375105,
            aliquotaPermil: 150,
            parcelaDeduzirCentavos: 39416,
          },
          {
            limiteCentavos: 466468,
            aliquotaPermil: 225,
            parcelaDeduzirCentavos: 67549,
          },
          {
            limiteCentavos: null,
            aliquotaPermil: 275,
            parcelaDeduzirCentavos: 90873,
          },
        ],
        valorDependenteCentavos: 18959,
        descontoSimplificadoCentavos: 60720,
      },
      reducao: {
        faixa1AteCentavos: 500000,
        faixa1MaximoCentavos: 31289,
        faixa2AteCentavos: 735000,
        faixa2ParcelaCentavos: 97862,
        faixa2CoeficienteNumerador: 133145,
        faixa2CoeficienteDenominador: 1000000,
      },
      referencias: [
        'Portaria Interministerial MPS/MF nº 13/2026 (tabela INSS)',
        'IN RFB nº 2.110/2022 (13º — competência dezembro; art. 68, parágrafo único)',
        'IN RFB nº 1.500/2014, art. 13, § 3º (ajuste posterior — competência dez/ano)',
        'Manual de Orientação do eSocial, evento S-5001, item 2.13 (truncamento por faixa)',
        'Lei nº 15.270/2025; art. 3º-A, § 3º, da Lei nº 9.250/1995 (redução do IRRF no 13º)',
      ],
    }
    const r = new Record(col)
    r.set('chave', tabela.id)
    r.set('versao', tabela.versao)
    r.set('competencia_inicio', tabela.competenciaInicio)
    r.set('competencia_fim', tabela.competenciaFim)
    r.set('dados', JSON.stringify(tabela))
    app.save(r)
  },
  () => {
    // Nunca apagar catálogo financeiro numa reversão automática. Fix forward.
    throw new Error(
      'Reversao destrutiva do catalogo tributario bloqueada; exige plano de migracao autorizado.',
    )
  },
)
